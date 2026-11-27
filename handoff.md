# Handoff：METRICS 可信度修复（2026-11-08）

> 来源：对 `METRICS.md` / `METRICS_STATUS.md` 的现状评估。
> 背景：工作区里有大量**未提交**改动（`METRICS.md`、`METRICS_STATUS.md`、抽取器、`metric-contract.json` 等，最后一次提交是 10-30 的 `ad9ba5ef`）。开工前先确认这些改动要不要保留或先提交，避免和本任务的修复混在一起。

## 现状一句话

标准文档本身（V/A/C 准入、三层口径、返回状态）是扎实的，`check:metrics` / `check:metrics:pages` / `check:metrics:sources` 也全部通过。但当前进度数字（45 家 0 FAIL、盲测 96.7%）**不能当作生产就绪的依据**，原因有两个：一是存在新的伪证据来源，二是盲测集已被调参污染。另外，`METRICS.md` 第十三节和 STATUS 已经脱节。

---

## 任务 1（P0）：撤掉"补零"伪证据

### 问题
两个回填脚本的 `--zero-unreported` 会在**找不到原始事实**时写入 `DividendsPaid = 0`，而且写入的 `mappingRule` 会被血统判定归为 `pipeline`（等同 `EVIDENCE_EXACT`）：

| 脚本 | 位置 | 写入的 mappingRule | 触发条件 |
| --- | --- | --- | --- |
| `scripts/backfill-dividends-paid.ts` | L141-170 | `sec-xbrl:unreported-zero`（`filed: "0000-00-00"`，无 accn） | SEC XBRL 中该年没有分红事实 |
| `scripts/backfill-cn-dividends-paid.ts` | L146-172 | `akshare:fhps-no-dividend-zero` | AkShare 分红记录里没有该财年（以 NetIncome 年份为准） |

`scripts/lib/financial-lineage.ts` 中的 `AUTOMATED_RULE_RE` 匹配 `^sec-xbrl:` 和 `^akshare:`，所以这些行被算作 `pipeline`。

这违反了 `METRICS.md` 第 11 节第 6 条（"未披露返回 null，禁止补零"）和 10.5 第 5 条（"未披露不得被计为 0"），性质上和 §13.1#1 批评的"伪造兜底 locator"一样。目前已知受影响的是 ADBE（历史年度）和 000006.SZ 深振业（2024–2025），STATUS 3.2 第 3 条称它们因此"100% 闭环"。

### 要做的事
1. **盘点**：查出库中所有 `lineItem = 'DividendsPaid'`、且 `mappingRule` 为 `sec-xbrl:unreported-zero` 或 `akshare:fhps-no-dividend-zero` 的行，按 ticker × 年份列出清单，写入 scratch 或 PR 描述。
2. **删除这些行**（先 dry-run，再 apply）。
3. **对确实没有分红的年份**，改为在 `scripts/lib/metric-gap-classifications.json`（v2）登记 `NOT_OCCURRED` 豁免，并按 v2 schema 带上 `years`、`sourceId`、`locator` 和证据文本（如年报"本年度不派发现金红利"的原文位置）。找不到原文证据的年份就保持缺失（`FAIL` / `insufficient`），不要登记。
4. **去掉 `--zero-unreported` 选项**，或改成只输出"候选豁免清单"、不写 `Financial` 表。
5. **在血统判定里显式拒绝**：在 `classifyFinancialLineage` 中，对 `unreported-zero`、`no-dividend-zero` 一类规则返回 `unverified`（或新增类别），并在 `PROVIDER_SOURCE_KINDS` 短路**之前**判断（否则 akshare 来源会被直接判为 `pipeline`）。
6. **补测试**：在 lineage 测试中加入这两种 mappingRule 的负向用例。
7. 顺便扫一遍其他 backfill 脚本，确认没有类似"缺失即补零"的路径：`grep -rn "value: 0" scripts/backfill-*.ts`。

### 验收
- 库中不存在上述两类 mappingRule 的行。
- `npm run eval:metrics:matrix && npm run triage:metrics` 以及 `npm run eval:metrics:blind` 重跑后，ADBE / 000006.SZ 的分红相关单元要么是带原文证据的 `EXEMPT`，要么如实显示为 `FAIL`。
- `METRICS_STATUS.md` 的数字按重跑结果更新，删除 3.2 第 3 条中"显式 0 行机制"的表述。

---

## 任务 2（P0）：重新冻结一批真正的盲测集

### 问题
`scripts/lib/metric-blind-test-suite.json`（12 家，frozenAt 2026-11-02）首跑严格通过率是 61.9%。之后针对**同一批 12 家**补了字典标签（ADBE 研发、AMT 投资性物业）、回填股数（4 家港股）和补零行，再复跑才得到 96.7%。这正是 §13.1#3 所说的"盲测退化为测试集调参"。而且该文件在 git 中没有提交记录，"冻结"无法追溯。

### 要做的事
1. 把现有 12 家改名为"第三开发集"（例如 `metric-dev-set-3.json`，或在 JSON 中加 `"role": "dev"`），STATUS 中相应改称"开发集复跑结果"。
2. 新选 **≥12 家**（建议 US/CN/HK 各 ≥4，覆盖 industrial / bank / insurance / real_estate / financial_services），要求和 45 家验证集、8 家第二开发集、上述 12 家**完全不重叠**。
3. 生成新的 `metric-blind-test-suite.json`（`version: 2`，`frozenAt` 填当天日期），**先单独提交到 git**，在 STATUS 中记录 commit hash 和文件 sha256。
4. 冻结后**只跑一次** `npm run eval:metrics:blind`，原样记录结果。跑完之后发现的问题只能用于改进规则，再出数字就要另换一批新样本，不能在这批上复跑后宣称"盲测通过率"。
5. 盲测纪律保持不变：不读 `*-verified-facts.json`，不读豁免文件。

### 验收
- 新盲测集的提交早于盲测结果的提交（git log 可证）。
- STATUS 第三节同时列出：开发集复跑成绩（旧 12 家）和真盲测单次成绩（新集），并明确标注两者的性质。

---

## 任务 3（文档）：把第十三节移出标准正文

### 问题
按 `METRICS.md` 2.1 节自己的规则，进度和审计内容不应该留在标准正文里。第十三节（11-02 审计）的数字已经过时：

| 项 | METRICS.md §13 | METRICS_STATUS.md（11-05） |
| --- | --- | --- |
| 45 家 FAIL | 51 | 0 |
| 盲测严格通过率 | 61.9% | 96.7%（且已被污染，见任务 2） |
| P2 | "下一阶段" | 大部分已执行 |

### 要做的事
1. 把 `METRICS.md` 第十三节整节移到 `docs/archive/METRICS_STATUS_HISTORY.md`（标题注明"2026-11-02 审计结论"），或移到 `METRICS_STATUS.md` 的"审计记录"小节。
2. 审计中**沉淀为规则**的内容留在正文第十一节，作为新增条款，例如：
   - 证据强度分级：只有 `EVIDENCE_EXACT` 才能获得 `PIPELINE_PASS`；
   - 豁免必须按年份登记，并带 `sourceId` / `locator`；
   - 不得用"缺失即 0"的合成行充当证据（任务 1 的结论）；
   - 盲测集必须先提交冻结、只跑一次（任务 2 的结论）。
3. 移走后检查正文里还有没有指向"第十三节"的引用。
4. 跑 `npm run check:metrics`，确认契约没有变化（第十三节不含指标表，理论上应 0 diff）。

---

## 任务 4（文档）：约束列中的公司状态迁到 STATUS

### 问题
2.1 节和 13.3 第 7 条声称约束列"已收敛为静态契约属性"，但其中仍有时点性的数据状态：

| 行 | 内容 | 处理 |
| --- | --- | --- |
| L116 总负债 | "历史错误派生行仍需清理" | 删除；如果问题仍存在，记入 STATUS |
| L128 期末股数 | "BRK-B 等缺失" | 删掉 BRK-B 部分，保留"多股权需折算为同一证券口径" |
| L157 期末股数变化 | "BRK-B 等缺失期末股数" | 改为口径约束（如"需同一证券口径的连续序列"） |
| L170 累计并购 | "并购字段覆盖率不足" | 改为口径约束（如"未披露不得计为 0"） |
| L183 市值 | "BRK-B 缺股数" | 删除该句，保留"多股权需统一" |
| L186 BPS | "BRK-B 缺股数" | 删除该句，保留"A/B 股需折算" |
| L188 历史 PB 走廊 | "BPS 缺失导致 BRK-B 走廊为空" | 改为"BPS 不可得时返回空走廊" |
| L194 PB 估值走廊 | "BRK-B 走廊为空" | 同上 |

行号以当前工作区版本为准；改之前请用 `grep -n "BRK-B\|仍需清理\|覆盖率不足" METRICS.md` 重新定位。同时扫一遍"覆盖不足""部分公司缺失"等措辞（如 L124 资本开支、L133 投资性物业、L227 投资资产组合），判断它们是口径约束还是数据状态。

### 要做的事
1. 按上表修改约束列。
2. 如果 BRK-B 股数等问题仍未解决，就在 `METRICS_STATUS.md` 新增"已知数据缺口"小节记录；已经解决的就直接删除。
3. 运行 `npm run sync:metrics && npm run check:metrics`，`check:metrics:pages`、`check:metrics:sources` 也要通过。约束列会进入契约，所以 `metric-contract.json` 出现相应 diff 是正常的。

---

## 附带待确认（不阻塞）

- `check:metrics:pages` 提示财务 dashboard 仍使用 `ROIC` 辅助键（`calculateROIC` 给 canvas 接口用）。需要确认它没有在页面上作为用户可见指标展示；如果有展示，就违反了 12.2 的"移出清单"决定。

## 推荐顺序

任务 1 → 任务 2 → 重跑矩阵和盲测并更新 STATUS → 任务 3 → 任务 4 → 一次性 `sync/check` 后提交。

任务 1 和任务 2 会改变 STATUS 里的数字，所以文档整理（3、4）放在最后，免得改两遍。

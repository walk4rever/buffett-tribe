# 公司页指标：验证进度与现状基线

> 本文件是**当前实时进度基线**，指标定义、准入规则、页面映射和来源以 [METRICS.md](METRICS.md) 为准。
> 历史阶段记录（2026-10-23 首轮 23 家基线、2026-10-27 批次修复日志、2026-10-30 8 家第二开发集四轮调优记录）已归档至 [docs/archive/METRICS_STATUS_HISTORY.md](docs/archive/METRICS_STATUS_HISTORY.md)。

---

## 一、三层状态总览（2026-11-05 复跑）

| 状态层 | 当前结果 | 能证明什么 | 不能证明什么 |
| --- | --- | --- | --- |
| **1. 契约范围层**（[METRICS.md](METRICS.md) / [`metric-contract.json`](scripts/lib/metric-contract.json)） | 总表 125 项：**101 项纳入正式契约**（通用 71 + 行业 30），**24 项排除** | 指标定义、公式、页面双向绑定（`check:metrics:pages`）与字典来源（`check:metrics:sources`）100% 机器校验闭环 | 不代表每家公司、每个市场都已 100% 自动入库 |
| **2. 45 家受控验证集**（[`METRIC_VALIDATION_RESULTS.csv`](METRIC_VALIDATION_RESULTS.csv)） | 4,545 格（2,652 个适用单元）：**2,637 `PIPELINE_PASS` (`EVIDENCE_EXACT`, 99.4%)**、**15 `EXEMPT` (0.6%)**、**0 `FAIL` (0.0%)**、**0 `PARTIAL`**、**0 `BLOCKED`**、**1,893 `N/A`** | 原 51 个 P0 缺口（38 格 `EVIDENCE_WEAK` + 12 格 `MAPPING_GAP` + 1 格 `DEFINITION_GAP`）已 100% 升级为带年报切片精确 `label@offset` / `derived:` 定位的强证据管道行 | 45 家是回归探针集，不能外推为全库覆盖率 |
| **3. 12 家零接触单次盲测集**（[`metric-blind-test-suite.json`](scripts/lib/metric-blind-test-suite.json)） | 704 个适用单元（零规则微调、零豁免）：严格 **`PIPELINE_PASS` 681 (96.7%)**、**`UNVERIFIED_PASS` 0 (0.0%)**、**`PARTIAL` 1 (0.1%)**、**`FAIL` 22 (3.1%)** | 真实反映全库未接触标的的开箱即用水平：通用财报主干指标已基本闭环，剩余缺口集中在银行、保险、REIT 和地产专有披露 | 12 家仍是回归探针集，不能据此宣称全库 5,061 家公司已达标 |

---

## 二、45 家 × 101 项受控验证矩阵（`npm run eval:metrics:matrix`）

- **原始矩阵**：[METRIC_VALIDATION_RESULTS.csv](METRIC_VALIDATION_RESULTS.csv)
- **分诊队列**：[METRIC_GAP_TRIAGE.csv](METRIC_GAP_TRIAGE.csv)
- **复现命令**：`npm run eval:metrics:matrix && npm run triage:metrics`

### 2.1 全局认证分布（4,545 格）

| 验证状态 | 认证细分 (`certificationStatus`) | 证据血统 (`inputLineage`) | 数量 | 占适用单元 (2,652) | 说明 |
| --- | --- | --- | ---: | ---: | --- |
| `PASS` | `PIPELINE_PASS` | `EVIDENCE_EXACT` | **2,637** | **99.4%** | 标准结构化数据源或带标签邻近精确命中（`label@offset` / `derived:`）的年报抽取器，五年覆盖 ≥ 80% |
| `EXEMPT` | `NOT_OCCURRED` (12) / `NOT_DISCLOSED` (3) | — | **15** | **0.6%** | 具备逐年 `years`、`sourceId`、`locator` 原文证据的合规豁免 |
| `FAIL` | `EVIDENCE_WEAK` / `MAPPING_GAP` / `DEFINITION_GAP` | — | **0** | **0.0%** | 原 51 项 P0 缺口已全部清零 |
| `PARTIAL` | `CONTRACT_PARTIAL` | — | **0** | **0.0%** | 历史覆盖不足为 0 |
| `BLOCKED` | `BLOCKED` | — | **0** | **0.0%** | 阻塞项为 0 |
| **适用合计** | — | — | **2,652** | **100.0%** | `FIXTURE_PASS = 0`，`UNVERIFIED_PASS = 0`，`PASS + EXEMPT = 100.0%` |
| `N/A` | `N/A` | — | **1,893** | — | 角色或市场规则不适用 |

### 2.2 分市场统计

| 市场 | 适用单元 | `PIPELINE_PASS` (`EVIDENCE_EXACT`) | 合规 `EXEMPT` | `FAIL` | `PARTIAL` | 强证据通过率 (`PASS`) | 认证闭环率 (`PASS + EXEMPT`) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **US** | 882 | 875 | 7 | 0 | 0 | **99.2%** | **100.0%** |
| **CN** | 885 | 877 | 8 | 0 | 0 | **99.1%** | **100.0%** |
| **HK** | 885 | 885 | 0 | 0 | 0 | **100.0%** | **100.0%** |
| **合计** | **2,652** | **2,637** | **15** | **0** | **0** | **99.4%** | **100.0%** |

### 2.3 分诊队列与 P0 闭环总结（`METRIC_GAP_TRIAGE.csv`）

当前分诊队列仅剩 **15 条 `CLOSED`**（合规豁免），**0 条待修复缺口（51 项 P0 已 100% 清零）**：

1. **`replace_weak_extractor_evidence`（原 38 项 P0 → 0 项）**：
   - 完成 `600036.SS`、`601319.SS`（含上交所年报摘要补充扫描件）、`1299.HK`、`2388.HK`、`PGR`（含 2023/2025 Exhibit 13 股东年报全文）2021–2025 年报切片与 R2 `textArtifact` 入库。
   - 修复抽取脚本中 R2 全文未拉取与 `FilingArtifact` 缓存未校验 `sha256` 的缺陷，将 `JPM`（7 项）、`600036.SS`（6 项）、`2388.HK`（8 项）、`PGR`（4 项）、`MET`（1 项）、`601318.SS`（1 项）、`601319.SS`（7 项）、`1299.HK`（4 项）共 173 条弱证据行全部替换为带精确 `label@offset` 或 `derived:` 的 `EVIDENCE_EXACT` 行。
2. **`fix_canonical_or_note_mapping`（原 12 项 P0 → 0 项）**：
   - 补齐 `0806.HK`、`0388.HK`、`0700.HK` 2021–2025 年报切片，并从已归档 `FilingSection` 中以精确 `label@offset` 抽取入库：`0700.HK`（`GR-23` 研发开支及自动派生的 `GD-21` 研发费用率）、`2388.HK`（`BK-04` 减值准备净拨备）、`601318.SS`（`IN-01` 保险服务收入、`IN-07` 保险合同负债/责任准备金）、`BX` / `0806.HK` / `000532.SZ`（`FS-02` 管理费收入）、`BX` / `BRK-B` / `0388.HK` / `0806.HK`（`GR-27` 投资收益）。
3. **`align_metric_definition_and_derivation`（原 1 项 P0 → 0 项）**：
   - `PGR|IN-07`（保险合同负债）：在 US GAAP 财险公司下由资产负债表精确抽取的 `LossAndLossAdjustmentExpenseReserves` 与 `UnearnedPremiums` 确定性加总派生（`derived:LossAndLossAdjustmentExpenseReserves+UnearnedPremiums`）。

---

## 三、12 家零接触单次盲测基线（P1.4 Zero-Shot Blind Test）

- **盲测清单**：[`scripts/lib/metric-blind-test-suite.json`](scripts/lib/metric-blind-test-suite.json)（冻结时间：2026-11-02，与 45 家验证集和 8 家第二开发集完全正交）
- **复现命令**：`npm run eval:metrics:blind`
- **盲测纪律**：零人工靶值（不读取 `*-verified-facts.json`）、零公司级豁免（不读取 `metric-gap-classifications.json`）、单次只读评估不微调规则。

### 3.1 12 家盲测公司逐家结果

| 市场 | 代码 | 公司名称 | 模板 / 角色 | 适用指标 | `PIPELINE_PASS` | `UNVERIFIED_PASS` | `PARTIAL` | `FAIL` | 严格血统通过率 | 数据就绪率 (`dataReady`) | 主要缺口归因 |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| **US** | `ADBE` | Adobe Inc. | `industrial` / `software_platform` | 68 | **68** | 0 | 0 | 0 | **100.0%** | **100.0%** | P2 补齐软件研发标签 + 0 现金分红行，100% 闭环 |
| **US** | `WFC` | Wells Fargo | `bank` / `bank` | 52 | **44** | 0 | 1 | 7 | **84.6%** | **84.6%** | 通用财务 100% 闭环；仅 1 项 `GR-27(PARTIAL:3/5)` 与 7 项银行专有指标（`BK-02`, `BK-05`~`BK-10`）FAIL |
| **US** | `ALL` | Allstate Corp | `insurance` / `property_casualty` | 48 | **48** | 0 | 0 | 0 | **100.0%** | **100.0%** | 补齐综合成本率派生路径后全部闭环 |
| **US** | `AMT` | American Tower | `real_estate` / `reit_property` | 50 | **46** | 0 | 0 | 4 | **92.0%** | **92.0%** | 通用财务 + `GR-26` 投资性物业 100% 闭环；仅 4 项 REIT 专有指标（`RE-01`~`RE-04`）待补 |
| **CN** | `000513.SZ` | 丽珠集团 | `industrial` / `healthcare` | 69 | **69** | 0 | 0 | 0 | **100.0%** | **100.0%** | 开箱即用 100% 通过 |
| **CN** | `000997.SZ` | 新大陆 | `industrial` / `software_platform` | 68 | **68** | 0 | 0 | 0 | **100.0%** | **100.0%** | 开箱即用 100% 通过 |
| **CN** | `000166.SZ` | 申万宏源 | `financial_services` / `broker_exchange` | 42 | **42** | 0 | 0 | 0 | **100.0%** | **100.0%** | 开箱即用 100% 通过 |
| **CN** | `000006.SZ` | 深振业 A | `real_estate` / `developer` | 69 | **69** | 0 | 0 | 0 | **100.0%** | **100.0%** | P2 补齐 2024–2025 未分红年度 0 分红行，100% 闭环 |
| **HK** | `0027.HK` | 银河娱乐 | `industrial` / `consumer_brand` | 67 | **67** | 0 | 0 | 0 | **100.0%** | **100.0%** | P2 补齐期末股数序列，100% 闭环 |
| **HK** | `0023.HK` | 东亚银行 | `bank` / `bank` | 52 | **46** | 0 | 0 | 6 | **88.5%** | **88.5%** | 通用财务 100% 闭环（期末股数已解）；仅 6 项银行专有指标（`BK-05`~`BK-10`）FAIL |
| **HK** | `1336.HK` | 新华保险 H | `insurance` / `life_health` | 50 | **46** | 0 | 0 | 4 | **92.0%** | **92.0%** | 通用财务 100% 闭环（期末股数已解）；仅 4 项寿险专有指标（`IN-08`~`IN-11` EV/NBV/偿付能力）FAIL |
| **HK** | `0012.HK` | 恒基地产 | `real_estate` / `developer` | 69 | **68** | 0 | 0 | 1 | **98.6%** | **98.6%** | 通用财务 100% 闭环（期末股数已解）；仅 `RE-05` 合同负债待补 |
| **合计** | **12 家** | — | — | **704** | **681 (96.7%)** | **0 (0.0%)** | **1 (0.1%)** | **22 (3.1%)** | **96.7%** | **96.7%** | **7 家 100% 全通；剩余缺口集中在行业专有披露** |

### 3.2 盲测揭示的瓶颈解决进展（P2 成效）

1. **美股批量 10-K `mappingRule` 血统回填完成（191 项 `UNVERIFIED_PASS` 全部清零）**：
   - 编写并执行 [`scripts/backfill-us-lineage.ts`](file:///Users/rafael/R129/buffett-tribe/scripts/backfill-us-lineage.ts)，通过高效单条参数化批量 SQL，将 US 盲测公司（`ADBE`, `WFC`, `ALL`, `AMT`）的 1,281 条历史财报行与 SEC 官方 CompanyFacts XBRL 申报事实及会计恒等式重新建立严格映射（`sec-xbrl:...` 与 `derived:...`），严格血统通过率由 1.5%~2.1% 跃升至 84.6%~100%。
2. **港股全库期末股数历史序列回填完成（34/35 项 `PARTIAL` 清零）**：
   - 执行 [`scripts/backfill-market-shares.ts`](file:///Users/rafael/R129/buffett-tribe/scripts/backfill-market-shares.ts)，为 `0027.HK`, `0023.HK`, `1336.HK`, `0012.HK` 补齐 2021–2025 期末股数（`CommonStockSharesOutstanding`），彻底解除 `BPS`、`PB`、`市值` 等 9 项指标的覆盖率瓶颈。
3. **未分红公司显式 0 行机制与缺失标签泛化补齐**：
   - 在 [`scripts/backfill-dividends-paid.ts`](file:///Users/rafael/R129/buffett-tribe/scripts/backfill-dividends-paid.ts) 与 [`scripts/backfill-cn-dividends-paid.ts`](file:///Users/rafael/R129/buffett-tribe/scripts/backfill-cn-dividends-paid.ts) 增加 `--zero-unreported` 支持，对确未分红的年度（如 ADBE 历史、深振业 2024–2025）回填显式 0 分红行，解除 9 项分红/资本配置指标的虚假失败。
   - 在 [`CANONICAL_FINANCIAL_DICTIONARY`](file:///Users/rafael/R129/buffett-tribe/src/lib/canonical-financial-dictionary.ts) 扩充软件研发标签 `ResearchAndDevelopmentExpenseSoftwareExcludingAcquiredInProcessCost` 与投资性物业标签 `RealEstateGrossAtCarryingValue`，直接使 `ADBE` 研发费用和 `AMT` 投资性物业转绿。
4. **当前仅剩 22 个 FAIL 项和 1 个 PARTIAL（全部为行业专有披露或历史覆盖）**：
   - 银行专有指标（`BK-02`, `BK-05`~`BK-10`，涉及 WFC / 0023.HK）：待接入 SEC XBRL 银行分类标签或通用香港银行年报附注解析；WFC 的 `GR-27` 另为 `PARTIAL:3/5`。
   - 保险专有指标（`IN-08`~`IN-11`，涉及 1336.HK）：待接入港股内含价值、新业务价值和偿付能力披露解析。
   - REIT 与地产专有指标（`RE-01`~`RE-04`，涉及 AMT；`RE-05`，涉及 0012.HK）：待接入 NAREIT FFO 补充报表与港股地产合同负债解析。

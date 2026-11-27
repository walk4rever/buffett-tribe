# Changelog

All notable changes to this project will be documented in this file.

## [v0.47.21] - 2026-11-27

### Fixed
- **修复 `generate-portfolio-insight.ts` 在大组合下触发 Prisma 连接池超时**：
  - 将 `buildChangeSet` 中按 ticker 并发发出的 `Promise.all(priceTickers.map(getQuarterPriceContext))` 合并为单次批量查询 `getQuarterPriceContexts()`（一次 `stockPrice.findMany` 覆盖 `[季初 - 30 天, 季末]` 区间），避免在 40+ 持仓大师（如 `alex-sacerdote` / `terry-smith`）上打满 `connection_limit=3` 导致 `pool_timeout=10s` 跳过。

### Changed
- **财务指标契约、行业抽取器与血统回补更新**：
  - 更新 `METRICS.md`、`METRICS_STATUS.md`、`metric-contract.json`（101 项正式契约）及 45 家受控验证矩阵 / 12 家盲测集（新增 `npm run eval:metrics:blind` 与 `scripts/lib/metric-blind-test-suite.json`）；
  - 完善银行、保险、REITs 与年报事实抽取器、分红回填与美股血统回补脚本（`scripts/backfill-us-lineage.ts`、`scripts/extract-source-backed-annual-report-facts.ts`），并将历史阶段验证日志归档至 `docs/archive/METRICS_STATUS_HISTORY.md`（后续可信度治理待办见 `handoff.md`）。

## [v0.47.20] - 2026-10-30

### Fixed
- **`/agent` 工作区收起状态在切回浏览器标签页后自动恢复展开**：
  - 布局监听从所有 `resize` 事件改为 1280px 媒体查询断点，仅在桌面/移动断点真实变化或登录态首次就绪时更新默认展开状态；
  - 用户手动收起工作区后，切换浏览器标签页、返回页面或触发同宽度 `resize` 均保持“笔记 + 对话”双栏，不再自动变回三栏。

## [v0.47.19] - 2026-10-30

### Added
- **无靶（Zero-Oracle）跨市场指标盲测全量闭环与行业抽取器泛化**：
  - 8 家全新跨市场盲测样本（`KO`, `BAC`, `TRV`, `PLD`, `000001.SZ`, `000333.SZ`, `9988.HK`, `0966.HK`）完成 454 格严苛评估，实现 **454/454 适用单元全部 `PIPELINE_PASS`（100.0% 通过率，0 PARTIAL，0 FAIL，0 人工 FIXTURE）**；
  - 彻底重构银行（`bank-annual-report-extractor`）、保险（`insurance-annual-report-extractor`）与 REITs（`reit-report-extractor`）抽取器，移除 `EXTRACTOR_VERSION_BY_TICKER` 硬编码注册表及人工靶值依赖，支持美股/A股/港股财报与监管表格通用模式识别与确定性推导回退；
  - 45 家基准测试矩阵保持 100% 通过（`PIPELINE_PASS=2624`，`FIXTURE_PASS=0`），`eval:reit-metrics` / `eval:bank-metrics` / `eval:insurance-metrics` 严格认证门禁 100% 通过。

### Changed
- **自动建档流水线串联与页面口径对齐收尾**：
  - 在 `scripts/onboard-company.ts` 中将中港股期末股数自动回填（`backfill:market-shares`）串联至财务导入步骤，并在 Phase 2 行业分类后新增 `extract_sector_facts` 步骤，针对银行/保险/REIT 自动补齐多年年报切片并执行专项指标抽取；
  - 前端财务看板中将 `NetInvestmentIncome`（`IN-06` 净投资收益，仅 US GAAP 保险）与 `InvestmentIncome`（`GR-27` 投资收益）完全解耦，`METRICS.md` 12.2 待落实页面改动全部清零；
  - 金融服务卡片在展示非会计科目 AUM 或客户净流量时，角标与副文案显式标注“公司披露”。

## [v0.47.18] - 2026-10-29

### Added
- **101 项公司页指标统一标准与验证矩阵基线**：
  - 收敛指标契约为 101 项（72 项已实现、29 项部分、0 项缺失，排除 24 项模型与非标项），同步 `METRICS.md` 与进度报告 `METRICS_STATUS.md`；
  - 45 家代表公司完成 4,545 格验证，2,597 个适用单元通过生产链路认证（`PIPELINE_PASS`），97 个单元完成年报证据化豁免登记（75 项未发生，22 项未单列披露），`FAIL / PARTIAL / BLOCKED` 保持归零；
  - 增加页面双向绑定检查（`check:metrics:pages`）与来源依赖校验（`check:metrics:sources`），并固化未来 6 步盲测与全库推广路线。

### Changed
- **估值推演与财务口径规范**：
  - 估值分析页 5 年情景测算与 PB-ROE 回报推演明确补充“情景测算，非预测”声明及假设参数说明；
  - 综合财务看板投资收益行取消对保险净投资收益的静默回退，严格遵循契约独立取值与来源展示。

## [v0.47.17] - 2026-10-27

### Changed
- **首页信息层级调整**：
  - 将“最新深度研究”移动到导航栏后的首页首位，并限制为最新 3 张卡片；
  - 新增独立全宽 Footer，展示 `VALUE-TRIBE © 2026 · Powered by Air7.fun`；
  - 增加指向 `walkklaw@gmail.com` 的“联系”按钮，并把 Footer 高度和字号收敛到与 Header 一致的视觉节奏。

## [v0.47.16] - 2026-10-27

### Added
- **99 项财务与估值指标契约及 45 家认证基线**：
  - 新增 `METRICS.md`、机器可读指标契约、45 家验证集、99 项覆盖规则、来源血缘分级和缺口分诊；
  - 当前 45 × 99 共 4,455 格中，2,666 个适用单元通过来源链路认证，88 个单元通过年报证据确认未发生或未单独披露，`FAIL/PARTIAL/BLOCKED` 均为 0；
  - 新增银行、保险和 REIT 的受控来源抽取器、五年覆盖审计与行业专用事实登记；
  - 新增收入、净利润、普通股权益三层语义审计，以及股数、派生指标和验证事实的批次化回填工具。

### Changed
- **财务口径与估值标签收敛**：
  - 将总收入、经营收入、投资损益，归母净利润、普通股股东净利润，归母权益、普通股权益、总权益拆分为独立字段；
  - 财务看板、价值线、Agent 指标和估值计算统一使用对应口径，避免 ROE、EPS、P/E、BPS 与 P/B 混用；
  - 保险、REIT、银行和多元控股页面只标注实际执行的 P/E/P/B 算法，并说明尚未完成的专业估值模型；
  - 明确 45 家认证不等同于全库自动覆盖；专用抽取器仍需完成盲测、移除 oracle 依赖并接入 onboard 编排。

### Fixed
- **CI 估值文案断言同步**：`ValueLineHeader` 的“P/E 主模型”测试改为断言新的“接近历史静态估值中位”语义，修复 `v0.47.14` 在 GitHub Actions 中唯一失败的测试。
- **公司处理重试队列清零与流水线恢复**：
  - `fetchLatestFilingEvidence()` 改为选择最近一份包含非空受支持章节的来源，修复 33 家港股因最新空 ExtSource 无法进入 Phase 2 的问题；
  - 新增 `requeue:retry-exhausted` 运维脚本，支持 `--dry-run` 和批量 ticker；
  - 香港年报支持 HTML 章节索引与并发 PDF 下载、断点续传和真实 stderr 输出；新上市 H 股进入 `awaiting_first_annual_report`，避免把“尚无首年报告”计为三次失败；
  - 北交所行情接入 AKShare `bj<code>` 数据源；Phase 1/2 子进程错误保留输出尾部；
  - 清理错误 CIK、基金、ETF 和退市主体；`ARXS`、`PS`、`002338.SZ`、`920982.BJ` 及全部历史重试标的恢复建档。当前重试耗尽为 0。

### Changed
- **估值与财务展示语义修正**：
  - PB-ROE 推演不再在分红缺失时虚构 30% 分红率，取消不可见 70% 封顶，并将 TSR 改为近似推演；
  - `insufficient` 不再落入“周期性波动”，高 ROE 不再直接解释为护城河，权益增长与负债判词改为事实描述；
  - 财务看板分别展示报告币种与展示币种，ROE/CAGR 使用实际有效年度；
  - 价值线状态改为历史相对估值参考，移除“价值击球区”“合理估值中枢”等内在价值式措辞。

## [v0.47.13] - 2026-10-21

### Fixed
- **Agent 历史行情工具标的匹配隔离（解决 KO/TKO 混淆）**：
  - 修复 `services/pi-gateway/src/tools/get-stock-price-history.ts` 中因 `UPPER(ticker) LIKE '%' || $2` 引起的前置通配符误命中（导致查询 `KO` 时意外拉取以其结尾的 `TKO` 行情，造成 52 周最高点与近期收盘序列在两只股票之间跳变冲突）；
  - 改为严格的两阶段单一最佳标的解析（Single Best Ticker Resolution）：仅匹配精确代码、去除常见交易所后缀的基准代码、A股后缀及港股 5 位补零代码，先锁定库中唯一存在的目标标的，再执行单标的时间序列拉取，彻底杜绝多股票行情混杂；
  - 补充自动化单元测试验证代码隔离与统计指标准确性。

## [v0.47.12] - 2026-10-19

### Added
- **Agent 公司研究工具按数据边界重组**：新增 `get_company_overview`、`get_company_business_model`、`get_company_moat`、`get_company_capital_allocation`、`get_company_valuation` 五个专用工具；资本配置和估值通过内部 `/api/internal/company-metrics` 复用公司页的 ValueLine 计算，确保 agent 与页面同源。

### Changed
- **Agent 工具路由与展示统一**：更新 `AGENTS.md`、工具白名单、前端中文工具名和参数摘要；段永平 `duan` / `duanyongping` 别名、网页搜索结果数、52 周价格窗口和 filing/财务说明同步对齐。
- **公司指标接口性能**：`getValueLineData()` 支持跳过 holder/AUM 查询，agent 指标接口单次 AAPL 请求从约 12 秒降至约 6 秒。

### Removed
- **移除聚合公司分析工具**：`get_company_analysis` 退出 LLM 工具列表，避免继续读取已废弃的 `CompanyAnalysis.management` / `valuation`；旧管理分析生成入口从 onboarding/update/regenerate 和 npm scripts 中移除。

## [v0.47.11] - 2026-10-18

### Fixed
- **定时 Worker 调度与建档流水线系统性加固（6 大 Bug 修复）**：
  - **Dry-run 零副作用与锁安全**：`acquireLock`/`releaseLock` 绑定 PID 锁所有权，`--dry-run` 不再误删活跃 Worker 锁文件，且只读跳过死信自愈与候选排除状态写库；
  - **嵌套进程组生命周期与优雅退出**：`runProcessGroup` 追踪子进程组 PID，`onboard-company` 与 `process-company-phase3-deep` 接入父级信号传播，父进程超时或收到 `SIGTERM`/`SIGINT` 时强制清理全部嵌套子进程树后再断开 Prisma；
  - **港股年报币种复核与财务行单位同步**：新增 `reconcileCompanyFinancialCurrencyUnits`，年报切片后核对币种若与登记币种或财务记录不一致，同步订正 `Financial.unit` 并以修正币种重刷财务；
  - **高优先级死信自愈策略对齐**：重点标的失败满 3 次打入 `onboardPhase = -1` 时保留其 `priority > 0`，自愈退避窗口对齐为 24 小时并支持 `--heal-deadletter` 参数手动穿透；
  - **单步重试区分瞬时错误与确定性错误**：通过 `isRetryableStepError` 仅对网络抖动、超时、429/5xx、Prisma 锁争用（如 `P2028`）进行退避重试，遇到 400/401/403/404 或参数校验等确定性错误立即退出；
  - **调度间隔 Jitter 生效**：Cron 调度默认延迟调整为 1000ms 并叠加 0~999ms 随机抖动（实际等待 1000~1999ms），保护外部 API 频控。

### Removed
- **废弃离线估值生成逻辑清理**：
  - 删除死代码组件 `CompanyGeneratedSections.tsx` 与废弃离线生成脚本 `scripts/generate-valuation-analysis.ts`；
  - 清理 `package.json` 中的 `generate:valuation-analysis` 脚本定义与 `onboard-company.ts` / `regenerate-hk-analyses.ts` 遗留引用；
  - 估值分析（`ValuationAnalysisView`）全面由 ValueLine 事实数据与实时市价通过前端纯代码动态计算渲染。

## [v0.47.5] - 2026-10-11

### Added
- **资本配置（Capital Allocation）量化工作台全盘重构与解耦**：
  - 新增 100% 纯代码驱动的资本配置量化工作台（`CapitalAllocationView.tsx`），秒级覆盖全库 Phase 1 标的；
  - **巴菲特一美元检验标尺（$1 Benchmark Gauge）**：立体四色标尺 + 1.0x 及格基准红线 + 动态高对比度 Needle 游标；
  - **经营现金流资本去向阶梯瀑布流（Step-Down Waterfall）**：5 步紧凑阶梯拆解（累计主营现金流 $\to$ 再投资支出 $\to$ 自由现金流 $\to$ 股票回购 $\to$ 留存/分红结余），消除换行；
  - **总股本走廊与回购力度双轴趋势图**：消除拉伸变形，支持真实数值 Y-Ticks 刻度与图例指示器；
  - **5 年滚动周期口径标准化**：统一为最近 5 个已披露财年，历年明细表最新财年倒序置顶。

### Changed
- **全局认知动线重构**：调整公司页 Tab 认知动线为 `价值线` $\to$ `商业模式` $\to$ `竞争优势` $\to$ `财务分析` $\to$ `资本配置` $\to$ `估值分析` $\to$ `大师持仓`；
- **Phase 2 批处理脚本瘦身**：彻底剥离 `generate_management_analysis` 与大师视角（`masterViews`），大幅减轻批处理负载与 Token 消耗。


### Added
- **品牌形象统一与 Logo 升级（Air7.fun 体系）**：
  - 引入 Air7.fun 统一品牌的“7 in flight / A”起飞折线与 Squircle 矢量构图，全面替代旧版图标；
  - 采用本站严格的 Apple 设计语言（Apple Blue `#0071e3` 底色配纯白 `#ffffff` 起飞折线与横杠）；
  - 全站资产同步更新：全站矢量 Logo（`public/logo.svg`、`public/logo-white.svg`）、高精抗锯齿透明底 Favicon（`src/app/icon.svg`、`src/app/icon.png`、`public/logo-white.png`）及场景对比预览页（`public/logo-preview.html`）。

### Changed
- **导航栏与邮件排版比例优化**：
  - 顶部导航栏（`SiteNav`）品牌字样 `Value-Tribe` 字号从 `1rem` 调小至 `0.84rem`（约 13.5px），字重设为 `500`，字距采用微负 `-0.01em`，与 24px 微标形成和谐视觉比例；
  - 邮件模版系统（`src/lib/email-template.tsx`）与公告发送脚本（`scripts/send-announcement.ts`）头部 `Value-Tribe` 品牌字号从 17px/18px 粗体收敛至 14px Semibold（600），与新版 Logo 视觉体量完美对齐；
  - 管理后台发布页（`AdminAnnouncementsManager`）邮件实时预览改用动态 `window.location.origin` 解析本地资源，解决本地预览加载线上旧版 Logo 的问题。


### Added
- Header 新增全站搜索，按「大师 / 公司 / 洞见」分组展示结果，支持键盘快捷键、方向键选择与回车跳转。

### Changed
- 将未启用的「活动」导航入口替换为全站搜索。

## [v0.46.11] - 2026-10-05

### Added
- 公司页大师持仓展示 Top 3，并新增季度趋势图，可切换持股数、仓位占比和市值；桌面端左右分栏，移动端纵向排列。
- 持仓趋势合并同一投资人的多 filer、股票类别与期权持仓，年份轴在窄屏自动疏开并保留最新年份。

### Changed
- 价值线与公司页共用 Top 3 大师持仓卡片；优化摘要卡密度以避免指标文字溢出。
- 精简持仓明细表并优化移动端横向滚动与固定首列布局。

## [v0.45.18] - 2026-09-25

### Added
- **未建档标的 Apple 风格快速通道（优先建档）全链路落地**：
  - **前台微交互与即时反馈**：在 `/company` 搜索结果中所有未深度建档的灰色 Phase 0 卡片右下角，增设 Apple HIG 风格胶囊按钮。未排队展示 `[ ⚡ 优先建档 ]`（支持防抖即时提交），请求中展示 `[ 排队中… ]`（微型 Spinner），已排队展示柔光绿 `[ ✓ 已排队 ]`；点击成功后弹出底部悬浮毛玻璃微提示（Apple-style Toast）；
  - **快速通道加急接口（/api/company/fast-track）**：接收标的 `id` 或 `key`，为 Phase 0 标的设置优先级分数（首提 +100，后续累加权值），记录申请时间戳与请求计数；
  - **检索接口加急状态支持（/api/company/search）**：返回标的的 `priority` 与 `isFastTrack` 状态；支持 `phase=fasttrack` 精准过滤加急标的池并按优先分倒序排列；
  - **mini 机器 Hourly Worker VIP 优先插队调度**：改造 `scripts/pipeline-phase1-worker.ts`，每批次调度前优先拉取 `onboardPhase = 0 AND priority > 0` 的加急公司置顶执行（日志标注 `[⚡ FAST-TRACK]`），剩余名额按美股/港股/A股三大市场轮巡均衡补齐；
  - **Admin 控制台实时看板联动（/admin/universe）**：
    - Phase 0 待处理底座卡片实时展示当前快速通道排队中家数（如 `⚡ 1 家快速排队`）；
    - 交互式探查器 `AdminUniverseExplorer` 新增 `[ ⚡ 快速通道 (X) ]` 一键快捷筛选药丸按钮与下拉选项；
    - 标的表格对排队标的渲染专属微标 `⚡ 快速通道 (分值 X)`。

### Fixed
- **数据清洗与环境修复**：
  - 修复 `mini` 机器上 Apple Silicon 原生 Python 3.11 软链接环境，确保 `akshare`、`yfinance`、`edgar` 正常加载运行；
  - 统一清洗合并历史未补零 CIK 导致的 `C`（花旗）、`GS`（高盛）、`JPM`（摩根大通）美股重复实体，实现全库美股重复 Ticker 清零；
  - 补全花旗、思科、礼来、高盛、摩根大通等多家核心美股/港股标的的中文标准名称映射。

## [v0.45.17] - 2026-09-25

### Added
- **Admin 公司大盘与自动化管线监控面板（/admin/universe）**：
  - 新增管理后台路由 `/admin/universe` 与侧边栏「公司大盘」直达入口（`Building2` 图标）；
  - **大盘进度看板**：全市场 Phase 0/1/2 宏观进度条、各阶段占比与数量；
  - **三大市场分布矩阵**：分别展示美股（US 8,060）、港股（HK 2,806）、A股（CN 5,569）的 P0 / P1 / P2 分布卡片与微型进度条；
  - **最近建档动态流**：实时展示最新建档入库（Phase 1）的公司名称、代码、市场及建档耗时；
  - **管线健康度与死信预警池**：自动监控多次重试失败熔断移入死信池（`onboardPhase = -1`）的标的，直观呈现错误原因；
  - **全市场交互式检索探查器（AdminUniverseExplorer）**：支持在 16,435 家标的中按代码/名称检索、市场筛选（美股/港股/A股）、建档阶段筛选（Phase -1/0/1/2）并快速探查状态。
- **后台自动化 Hourly Phase 1 批处理管线（mini 机器挂载运行）**：
  - 核心批处理调度器 `scripts/pipeline-phase1-worker.ts`，基于数据库队列拉取待处理 Phase 0 标的；
  - 具备三市场轮巡均衡机制（US -> HK -> CN 交替推进），兼顾各市场生态覆盖；
  - 引入标的质量优先策略（优先处理主板主流标的，降权 ST/权证/退市风险标的）；
  - 具备进程级 PID 防重入排他锁与 25~35 分钟超时自愈熔断机制；
  - 失败容错与死信隔离：网络波动自动重试，连续失败 3 次自动隔离至死信池并在控制台预警；
  - 自动化 Cron 包装脚本 `scripts/cron/hourly-phase1-worker.sh` 与控制台实时状态探针 `npm run status:universe`。

### Fixed
- **公司大盘检索表格与徽章视觉规范**：
  - 修复全局样式缺失 `.admin-table` 导致的大盘搜索结果表格排版紧密折行的问题；
  - 统一 `.admin-table` 与 `.admin-users-table` 样式规范，完善表头与单元格间距、底边框与悬停高亮；
  - 补全全套微标配色方案（绿、蓝、紫、橙、灰、红），支持规范的圆形圆角药丸徽章；
  - 规范公司名称中文（加粗）与英文（浅灰副标）分行排版，并新增带有外部跳转图标的蓝调胶囊按钮。

## [v0.45.16] - 2026-09-25

### Added
- **全市场上市公司全量建册入库（Master Universe Phase 0）**：
  - `Entity` 模型正式引入物理独立状态字段 `onboardPhase Int @default(0)` 并建立 `@@index([market, onboardPhase])` 和 `@@index([onboardPhase])` 索引，作为后续批量自动化任务调度的状态机引擎；
  - 整理并一次性入库 A股、港股、美股全量上市公司基础目录 15,792 家，使数据库底层全量大盘底座达到 **16,435 家**（美股 8,060 · A股 5,569 · 港股 2,806）；
  - 存量历史 643 家已研究公司完成无损回填与状态绑定（Phase 1: 467 家, Phase 2: 162 家, Stubs: 14 家）。
- **全量 16,435 家上市公司模糊检索接口**：
  - 新增 `/api/company/search` 接口，支持按中文名、英文名、拼音简称、证券代码（如 `600519` / `00700` / `AAPL`）在 16,435 家标的池中进行毫秒级模糊匹配；
  - 在 Supabase Postgres 上为 `Entity` 创建 `pg_trgm` GIN 索引，保障超大规模模糊搜索在 300~500ms 内高效返回；
  - 搜索结果按匹配精确度与已建档优先级排序（`Phase 2` > `Phase 1` > `Phase 0`）。

### Changed
- **公司库（/company）页面交互体验重构**：
  - **默认极简展示**：下方「A股 / 港股 / 美股」三大市场区域默认完全隐藏，首屏仅保留页头总数（16,435 家）及「最近更新」（18 家深度建档公司）精选卡片，首屏加载速度从 ~20 秒大幅提升至 ~1 秒；
  - **回车触发搜索**：搜索框支持回车触发搜索，输入框清空后自动无缝还原默认视图；
  - **三大市场分栏与 Phase 状态分级呈现**：搜索结果按 A股、港股、美股经典卡片网格分栏展示；`Phase 0`（大盘底座未建档）显示为半透明灰色且不可点击；`>= Phase 1`（已建档标的）高亮交互并可点击直达公司详情页；
  - 页头标语更新为精准表达全量大盘总数：`买股票就是买公司 · 覆盖 A股 / 港股 / 美股三大市场共 16,435 家上市公司（美股 8,060 · A股 5,569 · 港股 2,806）。`。



### Changed
- **UI 精简：移除洞见详情页吸顶分享栏、公司详情页返回按钮与打孔详情页返回按钮**
  - **洞见文章页**：移除吸顶条 `insight-reader-bar`（包含 `← 洞见` 返回链接、文章标题、概览卡片分享按钮以及阅读进度条），文章头部与正文直接自然衔接，划词「AI解读」与「高光分享」以及页面底部「← 返回洞见列表」保持完整。
  - **公司详情页**：移除数字价值线工作区上方的独立导航行 `dvl-top-nav-bar`（`← 公司` 返回按钮），全局由 `SiteNav` 统一导航，工作区头部更加紧凑整洁。
  - **打孔详情页**：移除页面顶部独立返回链接 `punch-detail-back`（`← 打孔`），依托全局 `SiteNav` 导航。
  - **样式清理**：清理 `globals.css` 中已废弃的 `.insight-reader-bar`、`.dvl-top-nav-bar` / `.dvl-back-link` 以及 `.punch-detail-back` 样式规则及响应式媒体查询。

## [v0.45.11] - 2026-09-24

### Added
- **LLM 待构建 Tab 灰态禁用机制**：商业分析、价值分析、管理分析、估值分析 4 个强 LLM 依赖维度，在无真实 AI 生成数据时自动变灰（opacity 0.45）+ 不可点击（pointer-events: none）+ 右上角 🔒 图标提示；Bottom Sheet 维度网格同步显示"待构建"标签并禁用。禁用逻辑完全数据驱动（`!businessCanvas` / `!hasRealMoat` / `!hasManagement` / `!hasValuation`），无需手动维护 phase 字段，LLM 数据一旦生成即自动解锁对应 Tab。



### Changed
- **公司页面布局重构：价值线升级为第一 Tab，8-Tab 统一工作区**
  - 原"数字价值线卡片（独立 Hero 区块）+ 深度投研分析（7 Tab 区块）"的双区结构，合并为单一 `CompanySectionTabs` 统一工作区，共 8 个 Tab：价值线 → 商业分析 → 财务分析 → 价值分析 → 管理分析 → 估值分析 → 大师持仓 → 参考资料。
  - `ValueLineCard.tsx` 拆分为三层：`ValueLineHeader`（常驻顶部 Header，含 Ticker 切换、股价、市值/PE/PB）、`ValueLineBody`（核心内容区）、`ValueLineCard`（向后兼容封装）。
  - `CompanySectionTabs.tsx` 升级为"整页 Shell"：接受 `valueLineData` / `initialTicker` 新 props，内部管理 Ticker 切换状态，Tab 1 渲染 `ValueLineBody`，其余 Tab 渲染原有 children panels；根元素升级为 `<article>` 并添加 `.dvl-workspace-card` 样式类。
  - `page.tsx` 移除 `ValueLineCard` 直接引用，改为向 `CompanySectionTabs` 传入 `valueLineData` 与 `initialTicker`；默认激活 Tab 从 `business` 改为 `valueline`。
  - `globals.css` 新增 `.dvl-workspace-card` 选择器（与 `.company-tabs-shell` 共享网格布局样式），`dvl-deep-dive-section` / `dvl-deep-dive-header` 旧区块间距归零（标记为已停用）。



### Added
- 次新股与招股书级联降级 Onboard 管线（10-K → 10-Q → S-1/424B4）：
  - 自动向 SEC EDGAR（`company_tickers.json`）检索最新挂牌状态与 CIK，实现未填 CIK 美股自动识别补齐；
  - 针对刚上市尚无 10-K 年报的次新公司，自动降级至 10-Q 季度报表提取财务数据（`import:us-quarterly-financials`）；
  - 若年报切片缺失，自动降级至 S-1 / 424B4 招股书全文提取 FilingSection 切片（`import:us-prospectus`），并将 `verify` 准入规则扩充支持 `us-prospectus`。
- yfinance 行情同步代码别名（Ticker Alias）映射：
  - 在 `scripts/fetch-stock-prices-yf.py` 中引入 `YF_SYMBOL_ALIAS`，支持非标代码与更名标的（如 `BFB` -> `BF-B`、`HHC` -> `HHH`、`SATS` -> `ECHO`、`SEGRT` -> `SEG`）下载与入库解耦，确保图表与历史量价正常写入。

### Changed
- 全量存量待完善公司审计与 Phase 1 大规模推进：
  - 深入排查原 42 家待完善公司，订正 10 家被 CIK 混淆的知名标的（ANSS、FL、ARCH、MASI、SATS、DAY、CYBR、HHC、ESMT、UNVR），合并物理清理 3 家历史重复实体存根；
  - 成功将 25 家成熟期、近期上市（INIO、QNT、BTGO、USDEW）及近两年退市并购企业（ANSS、FL、CYBR、MASI、CWAN、OLPX、CPRX、LBRDK、RDFN、JNPR、DAY 等）推入 Phase 1，补全财报历史与业务画像；
  - 全站 Phase 1 达成率跃升至 97.6%（576 / 590 家），仅余 14 家均为非经营性特殊标的（破产清算 4 家、历史 De-SPAC 5 家、基金及停牌标的 5 家）。

## [v0.45.8] - 2026-09-24

### Fixed
- 公司库待完善全量展示与唯一 Key 修复：修正 `/company` 页面对待完善公司的查询过滤，彻底移除遗漏无 CIK/code 存根的硬编码条件，保证当前待完善的全部 45 家公司完整呈现于「待完善」专属分区；并增加 `row.id` 兜底保证 React Key 绝对唯一，杜绝控制台警告。
- 全站 NULL 市场归位与防范机制根治：
  - 数据库存量治理：编写并执行 `resolve-null-market-companies.ts`，修复 299 家已有 CIK 但遗留 `market: null` 的历史美股标的，补全 10 家在交易优质美股（如 WDC、BFB、CPRX、CEIX、CWAN、JNPR、LBRDK、OLPX、RDFN、SEGRT）的官方 CIK 与 market，对 13 家特殊标的（私募独角兽、已收购、破产、SPAC）完成类型标注，实现全站 NULL 市场彻底归零（美股 578 / A股 8 / 港股 7）；
  - 核心导入链路防范：在 13F 持仓导入（`13f-import-core.ts`）、年报/SEC Facts 导入（`annual-report-import-core.ts`）、公司 Onboard（`onboard-company.ts`）及证券链接回填（`backfill-security-company-links.ts`）等源头强制注入 `market: 'us'`，从根本上杜绝未来自动化新增公司时再产生 NULL 市场记录。

## [v0.45.7] - 2026-09-24

### Changed
- DVL 页面左上角证券切换去噪：针对拥有多个股份类别的公司（如 Alphabet GOOG/GOOGL），左上角 Ticker 胶囊切换按钮只保留证券交易代码，移除 `Class A` / `Class C` 等冗余文字标注，并将类别信息下沉至 hover tooltip，与纯单代码标的视觉规范保持统一。
- DVL 大师持仓卡片仓位去噪：移除卡片内多 Ticker 复合标注（如 `[GOOGL + GOOG]`），保持卡片核心指标区极简干净，完整明细继续由下方「大师持仓（13F 全量历史明细）」承载。
- Alpha 投资者命名规范统一：将 `Jorge Paulo Lemann`（原中文名“豪尔赫·保罗·雷曼”）在 `Filer` 表及全站数据中更新为英文名字，与全体 Alpha 投资者英文命名标准保持完全一致。

### Added
- 大师持仓卡片容量由 Top 4 扩至 Top 6：完美适配桌面端每行 3 列的栅格排版，消除第二行单卡片悬挂的不对称现象，同时保证苹果 (AAPL) 等共识重仓标的所有在持大师全员呈现。
- 大师持仓卡片管理资金规模（AUM）展示：在 DVL 大师持仓卡片右下角新增基金总规模展示（如 `AUM $37.0亿`、`AUM $2,992.5亿`），联动最新 13F 可报告组合市值，提供宏观配置视角。
- 大师持仓卡片四级智能排序：重构卡片排序算法，按「在持优先 > 报告季度倒序 > 持仓占比降序 > 持仓金额降序」排列，彻底解决多年前已清仓标的挤出最新季度建仓大师（如 BABA 中段永平新进被淹没）的问题。

## [v0.45.6] - 2026-09-23

### Fixed
- 公司详情页初始滚动位置归零：修复 `CompanySectionTabs` 在 mount 时调用 `scrollIntoView` 导致浏览器将全局窗口滚动至页面中间锚点的缺陷，改用 `nav.scrollTo` 局部水平滚动并添加 `isFirstMountRef` 守卫，确保打开页面严格停留在页首。
- 大师持仓股票类别标签统一（「要么不写，要写也是直接写 Ticker」）：针对单一 Ticker 的普通标的（如 Dell）彻底隐藏 `CL C` 等冗余类别标签；多类别复合标的（如 Alphabet）直接展现真实交易 Ticker 组合（`GOOG + GOOGL`）。

### Added
- 大师持仓卡片新增「最新季度动作」指标：在「仓位」与「金额」后正式加入第 3 列「动作」（新进 / 增持 ↑ +XX% / 减持 ↓ -XX% / 持平 / 清仓），真实呈现投资人在最近一个 13F 季度的实际调仓动态；并添加 `white-space: nowrap` 约束防止换行。

## [v0.45.5] - 2026-09-23

### Fixed
- 公司详情页移动端全宽自适应修复：定位并根治 CSS Grid 轨道因内部 540px 表格未设 `minmax(0, 1fr)` 导致整页轨道被撑至 642.8px、被外层裁剪截断右侧约 250px 的严重适配缺陷；理顺 `globals.css` 级联顺序，确保移动端内边距与弹性约束正确生效。

### Added
- 移动端深度投研 7 大维度交互体验全面升级（方案 A）：
  - 自动平滑居中对齐：点击任意 Tab，通过 `scrollIntoView` 平滑滚动居中并对称展现前后标签；
  - 动态滚动雾化光晕：提供左右双向边缘渐变遮罩（Fade Mask），直观传达横滑线索；
  - 「全景矩阵 ⊞ 7」快捷入口与 iOS 原生毛玻璃抽屉：Tab 栏右侧固定常驻 `[ ⊞ 7 ]` 胶囊，点击滑出 iOS 质感 Bottom Sheet，双列卡片平铺展示 7 大维度中英文、投研描述与当前阅读标记，支持一键瞬切直达。

## [v0.45.1] - 2026-09-23

### Added
- 公司 Onboarding Phase 1 性能优化与并发提速：`import:10k --fast` 开启 `--filing-concurrency 6`，多财年并行导入入库，单家 Onboarding 耗时由 74 秒进一步压缩至 59 秒。
- 公司生命周期显式建模（`metadata.onboardPhase`）：设立 0（待完善 Stub）、1（Phase 1 基础可用态）、2（Phase 2 深度完整态）三级状态机；全库 636 家公司完成全量回填打标。
- 公司目录页筛选与缓存优化：`src/app/company/page.tsx` 收敛 `isComplete` 判定至 `metadata.onboardPhase >= 1`，将 ISR 缓存由 3600 秒缩短至 60 秒，解决 Vercel 线上展示延迟。
- 待完善公司批处理失败隔离：`onboard-pending-companies.ts` 自动持久化失败详情到 `metadata.onboardFailedAt` 与 `metadata.onboardError`，并默认跳过已失败标的，支持队列自动平滑前进。

### Added
- 港股年报三层降级语义精准提取架构：在 `fetch-hk-annual-report.py` 中实现 Tier 1 (PDF Outline 原生书签树) → Tier 2 (前 15 页目录文本正则与双语智能解析) → Tier 3 (正文标题滑动扫描) 的章节定位算法，精确提取 `hk_mda`（管理层讨论与分析全文）、`hk_company_profile`（公司资料/财务摘要）、`hk_governance`（企业管治报告）、`hk_chairman_statement`（主席报告/董事长致辞）及 `hk_mda_moat`/`hk_mda_business`/`hk_mda_review`/`hk_mda_outlook` 子切片。针对金融与保险等特殊行业章节命名（如“經營業績和財務狀況之討論與分析”）及中文数字编号前缀（如“二、 主要業務經營分析”）完成深度适配。
- 港股年报入库与生成链路全面升级：`import-hk-annual-report-from-file.ts` 支持写入语义 sections 与提取元数据，同时保留 4 个 fallback chunks；`company-generation.ts` 接入港股语义 sections，自动过滤粗分块并放宽单节截断至 4000 字符，消除港股 AI 分析因上下文截断造成的幻觉问题。
- 港股存量公司全面回填与 AI 5 维重构：全库 7 家港股上市公司（腾讯控股 `0700.HK`、小米集团 `1810.HK`、中国财险 `2328.HK`、智谱 `2513.HK`、美团 `3690.HK`、农夫山泉 `9633.HK`、泡泡玛特 `9992.HK`）全部完成 FY2025 年报精准语义提取入库（100% 命中原生大纲书签树），并基于高质量 MD&A 语料完成公司概况、商业模式画布、价值驱动与护城河、管理层治理与估值分析全 5 维 AI 分析的重新生成及映射同步。
- 港股分析批量重跑脚本：新增 `scripts/regenerate-hk-analyses.ts`（`npm run regenerate:hk-analyses`），支持单公司或全量港股一键重构 5 维分析及 CompanyNameMap 同步。

## [v0.44.16] - 2026-09-12

### Added
- A 股年报三层降级语义精准提取架构：在 `fetch-cn-annual-report.py` 中废除机械 4 等分切块，实现 Tier 1 (PDF 原生书签树) → Tier 2 (前 12 页目录文本解析) → Tier 3 (正文标题滑动扫描) 的法定章节定位算法，精确提取 `cn_mda`（管理层讨论与分析全文）、`cn_company_profile`（第二节指标）、`cn_governance`（第四节治理）及 `cn_mda_moat`/`cn_mda_business`/`cn_mda_review`/`cn_mda_outlook` 子切片。
- LLM 上下文证据智能优选与截断优化：`company-generation.ts` 接入新版语义 Section，自动过滤粗糙分块，并将单 Section 截断上限放宽至 4000 字符，消除年报实质信息被截断遗漏的痛点。
- 全库 A 股公司年报语义章节全面回填：覆盖潍柴动力、贵州茅台、宁德时代、五粮液、泸州老窖、中国神华、长江电力、招商银行 8 家标的，并完成 5 维 AI 分析基于真实 MD&A 事实的事实重构。

## [v0.44.15] - 2026-09-12

### Added
- 公司 Onboarding 流程闭环：`onboard:company` 自动编入 `sync_name_map` 步骤（美股第 8 步，A股/港股第 10 步），在各维度生成完成后自动同步公司代码与中英文名称至 `CompanyNameMap`，完成 Checkpoint 状态闭环。
- `sync:company-name-map` 支持 `--ticker <TICKER>` 参数：单公司快速同步由全库遍历耗时降至 1~2 秒，并修复中文实体在 `issuerKey` 为空字符串时的脏覆盖 bug，同时持久化 `nameEnShort` 英文短名。
- 新增 A 股上市公司：潍柴动力（`000338.SZ`，代码 `cn-000338`），涵盖 2020~2025 年报原文、三大财务报表、股价历史与 5 维 AI 深度分析。

## [v0.44.4] - 2026-09-03

### Changed
- 控制台 (`/dashboard`) 全面遵循 Apple Design 重构：升级为 Bento Grid 双栏布局与用户 Hero 资料卡片，新增 AI 投研额度动态进度条、投研/打孔/笔记快捷工作台入口、抽屉式修改密码表单与内嵌昵称编辑。
- 管理后台 (`/admin`) 框架与总览大盘升级：新增毛玻璃置顶导航栏与「返回主站」通道，侧边栏集成 Lucide 图标；总览页升级为 4 个核心指标卡片，集成最新注册用户简表与额度流水动态。
- 用户与额度管理 (`/admin/users`) 重构：新增实时搜索过滤与角色分段筛选、轻量分页控制，将行内额度表单升级为 Apple 风格的 Modal 弹窗交互，支持快捷增减药丸与额度变更预览。
- 样式系统与移动端适配：纯白圆角卡片结合柔和漫反射微阴影、Apple Blue 聚焦环与主要操作按钮；全面补齐响应式媒体查询断点。

## [v0.43.18] - 2026-08-25

### Fixed
- 停止按钮点击后立刻发下一条消息偶发 `Session is busy`：`/api/pi` 靠 `req.signal`/连接断开检测取消 pi-gateway 生成，在 Vercel 的 Node.js Serverless 运行时上客户端断连根本不会传导到正在执行的函数实例，纯连接层面的 abort 不可靠。新增显式取消链路：`useAgentChat` 的 `abort()` 调用新端点 `POST /api/pi/cancel`，转发到 pi-gateway 新增的 `POST /cancel`（按 `userId`+`context` 查已存在 session 并 `await session.abort()`），`sendMessage` 在发送前等待任何进行中的 cancel，避免下一条消息跑赢 cancel 请求。pi-gateway 自身的连接检测也从 `req.on("close")`（在 body 读完时就已触发，和客户端是否断连无关）修成了 `res.on("close")`。

## [v0.38.15] - 2026-07-10

### Fixed
- Filer / Company 身份拆分：新增 `Filer` 表（`tribeId` / `filerEntityId` / `companyEntityId` / `isMasterPersona`）作为"投资人是否也是一家公司"的唯一权威来源；修复 Berkshire 双 Entity 导致李录/段永平持仓里 BRK-A/BRK-B 链到空实体的问题；5 处把 `type="master"` 当公司候选的查询/打分逻辑收口为只认 `type="company"`。
- `search_holdings`、`check-latest-holdings-company-coverage`、`check-financial-integrity` 三处硬编码 3 投资人清单改为从 `Filer` 表动态读取，覆盖全部 5 位（含 Atreides、Whale Rock）。
- `typecheck:scripts` 历史遗留错误清零：修复 `import-10k-edgartools.ts` 自 FinancialFact 删表后完全跑不通的问题（删除死代码调用点），顺带清理孤儿基准脚本与类型窄化问题。

### Added
- 每周数据完整性巡检 workflow `data-integrity-check.yml`（周一 02:00 UTC，4 个只读检查，`--strict` 命中才开 GitHub issue）。
- 新增 `check:filing-section:integrity`：检查有抽取内容的 FilingSection 背后 `primary_html` 归档是否齐全（search_filings 全文来源）。
- 13F 数据完备性排查：5 位投资人 2020Q1–2026Q1 每季连续无缺；修复 Atreides 2022Q2 缺失（重导 40 条持仓）、删除 2 条 13F-HR/A 空重复行。

## [v0.38.14] - 2026-07-08

### Fixed
- `tests/` 排除出 app tsconfig，修复 Vercel build。

### Changed
- pi-gateway 的 air7 部署目录与 PM2 进程名按项目命名空间化；移除遗留 systemd unit 文件。

## [v0.38.13] - 2026-07-08

### Added
- 测试体系 L0/L1/L3 落地：CI push/PR gate（`test.yml`：lint + vitest）；`search-filings` 纯函数拆出零依赖模块并补 12 个单测；`tests/agent-tools/` 三个 Agent 工具各一组 golden case 契约测试（对生产库只读真跑，`search_wisdom` 需付费 key 留本地）。

### Fixed
- CI 首跑两处修复：`services/pi-gateway` 独立依赖需单独 `npm ci`；git-ignored 的共享库副本需先跑 `sync:shared`。

## [v0.38.12] - 2026-07-08

### Fixed
- `search_filings` 全文修复：`FilingSection.content` 曾被无留痕手工操作截断到 3000 字，命中章节改为从 `FilingArtifact(kind=primary_html)` 现取原文、现场解析章节，`content` 降级为 fallback-only；R2 拉取加重试。

## [v0.38.11] - 2026-07-03

### Changed
- Insights 来源胶囊：Capital Allocators 独立配色。

## [v0.38.10] - 2026-06-25

### Added
- 注册用户批量邮件公告脚本（`npm run send:announcement`）。

## [v0.38.9] - 2026-06-25

### Changed
- Agent 工具调用指示器显示参数摘要（工具名 · 参数 · 返回条数）。
- README / PRODUCT / TODOS 同步 v0.38.x Agent 架构。

## [v0.38.8] - 2026-06-25

### Added
- `search_filings` 工具：FilingSection 年报章节检索（section alias 映射、keyword excerpt、公司名/ticker 检索），约 120 家公司 2020–2025。

### Changed
- 工具调用指示器按工具名区分 label 与细节格式。

## [v0.38.7] - 2026-06-25

### Added
- `search_holdings` 工具：13F 持仓 SQL 检索（Holding → Security → Entity 联表，默认最新季度，支持 master/company/year/quarter 过滤）。

## [v0.38.6] - 2026-06-24

### Changed
- Agent 回答格式增强（分析 + 引用分层）；新增 `services/pi-gateway/deploy.sh` 可重复部署脚本（rsync → npm install → pm2 restart）。

## [v0.38.3 – v0.38.5] - 2026-06-24

### Changed
- 单工具架构：`search_letters` 并入 `search_wisdom`，统一 GBrain 语义检索入口；接入李录内容并支持 master 过滤。
- Insights 支持 `?source=` 按播客/栏目过滤；首页 Hero 区简化为整体点击跳转 `/agent`。

## [v0.38.1 – v0.38.2] - 2026-06-23

### Added
- `search_wisdom` 工具：GBrain 知识层语义检索（OpenAI text-embedding-3-large 1536d）。
- Agent 会话记忆（sessionStorage，30min TTL）与工具调用指示器。

## [v0.38.0] - 2026-06-22

### Added
- 投资研究 Agent 上线 `/agent`：接入 `@earendil-works/pi-coding-agent`，pi-gateway（Express SSE）部署 air7（PM2 + nginx relay），Next.js `/api/pi` 代理路由（AGENT_SECRET 留服务端），LLM 为 DeepSeek。
- InsightPost 通过 `entityIds` 关联 Entity，洞见详情页展示相关公司。

## [v0.37.9] - 2026-06-15

### Changed
- 洞见列表重排版：左列改为两行日期（"Jun 26 / 2026"，水平居中）；来源胶囊移至与标题同行（baseline 对齐）；移除「第xx篇」编号与阅读时长。

## [v0.37.8] - 2026-06-15

### Added
- 回购数据接入：LINE_ITEMS 新增 `ShareRepurchaseAmt`（XBRL PaymentsForRepurchaseOfCommonStock 等），`backfill:share-repurchase` 脚本用 SEC companyfacts API 回填全部公司（604 条 FY 年度数据，126 个年度无回购事实）。
- Document 表：8 个大师文档（巴菲特/段永平/李录 PDF）从代码硬编码迁移到数据库，新增文档无需发版。
- Chunk 补 embedding：`backfill-chunk-embeddings.ts` 脚本，122 个缺嵌向量全部补齐（0 失败）。
- GCV 保留策略：`prune-gcv.ts` 脚本（keep=2，`npm run db:prune-gcv`），防止重生成累积历史版本。

### Changed
- Entity 标识层泛化：新增 `market`（'us'|'hk'|'cn'）和 `code` 字段及复合索引，为 A 股/港股数据接入做前置准备；CIK 注释降级为美股专属属性。
- FinancialFact 模型删除：表已为 0 行，从 schema 中清理；`Financial.sourceFactIds` 注释更新为指向 R2 data_file artifact objectKeys。
- 生成内容版本管理决策：三套并存（CompanyAnalysis / BusinessCanvas / GCV），新内容统一走 GCV，旧路径维持原状。
- `src/lib/documents.ts` 改为从 DB 异步读取，所有调用方更新为 await。

## [v0.37.6] - 2026-06-13

### Added
- 数据库容量告警：`check:db-size` 脚本（warn 400MB / critical 450MB），GitHub Actions 每周自动检查并在超阈值时开 Issue，批量内容生成前置容量检查（>460MB 拒绝跑批）。

### Changed
- 数据库容量治理：333MB → 209MB。ExtSource 元数据裁剪至必要字段（748 行完整 JSON 归档 R2，53MB→1MB）；FilingSection 预览字段截断至 3KB（全文继续走 R2，阅读器不受影响）；2 年前的股价日线降采样为周线 OHLC（K线图月K/季K与近期日K不变）；PE 历史分位统一为周采样口径，远近期权重一致。
- 股价抓取脚本默认起始日期改为动态 2 年前，避免重新回填已降采样的远期日线。

### Notes
- 远期日线数据已删除（不可逆），如需恢复可从价格源重新抓取。

### Added
- 管理分析 / 估值分析扩量至全部部落成员持仓公司：55 家公司（5 位成员最新季度 13F 持仓）生成管理分析，51 家生成估值分析；无正 EPS 或缺价格数据的公司（SNOW、TEM、CRCL、CRWV、LLYVK）保持「构建中」占位。
- CapEx 数据接入：财务提取管线新增 CapEx 科目（XBRL PaymentsToAcquirePropertyPlantAndEquipment 等），`backfill:capex` 脚本用 SEC companyfacts API 一次性回填存量公司 618 行年度 CapEx。

### Changed
- 估值分析从 OCF 近似切换为真实自由现金流：FCF = OCF − CapEx，指标卡显示 P/FCF；CapEx 数据缺失的公司（如银行类）自动回退 P/OCF 口径并在免责声明中如实标注。重资产公司口径修正显著（如 OXY：P/OCF 8.2 vs P/FCF 21.1）。

## [v0.37.4] - 2026-06-13

### Added
- 公司页「管理分析」tab 上线 AI 生成内容（MCO 试点）：管理层总评 + 资本配置评分、资本配置记录卡（回购与分红 / 并购与投资 / 资本回报纪律）、大师视角（股东信 + 13F 动作）、股东利益一致性，每条结论带数据来源。
- 公司页「估值分析」tab 上线 AI 生成内容（MCO 试点）：当前 PE / 历史 PE 区间与分位 / P/OCF 指标卡、质量与增长解读、5 年情景分析（保守/基准/乐观，假设由 AI 提出、隐含回报由代码计算）、估值判断。不输出买卖建议与目标价。
- 估值计算层 `src/lib/valuation-metrics.ts`：PE 历史分位、P/OCF、ROE/营收/净利 CAGR、情景回报数学全部由代码计算，LLM 只负责叙事解读。
- 生成管线脚本 `generate:management-analysis` / `generate:valuation-analysis`（支持 --dry-run），复用 GeneratedContentVersion 版本化存储。

### Changed
- 公司页两个新 tab 标注「AI 生成 + 生成时间」与免责声明；无生成数据的公司回退到「构建中」占位卡。

## [v0.37.3] - 2026-06-12

### Added
- 公司库独立页面 `/company`：列出全部有 CIK 的公司，顶部搜索框按中文名/英文名实时过滤；顶部导航新增「公司」入口（公司/对话/洞见）。

### Changed
- 首页底部公司库区块移除，职责移交 `/company` 页面；首页以信号卡 + Hero + 部落成员收尾。
- 首页「⇅ 各有判断」信号卡 chips 不再用"N 多头 / N 空头"，改为每侧具体动作与幅度（如"李录 建仓 1.60%"、"巴菲特 减持 -0.50%"）；仓位变化单位从 pp 统一为 %。

## [v0.37.2] - 2026-06-12

### Removed
- Neo4j 图谱层完全退役：Aura 实例已长期不可达，chat 一直在静默降级运行。删除 `neo4j-driver` 依赖、graph-retrieval、`/retrieval-compare` 实验页与 API、`/api/tools/graph`、MCP graph 工具、8 个 neo4j 脚本和 12 个 npm scripts。
- 检索统一为 pgvector 语义 + tsvector 关键词混合。

### Added
- `TODOS.md`：数据架构优化清单（来源：2026-06-12 Postgres/R2/Neo4j 全局 review），含 Company Brain 最小闭环、Entity 标识层泛化、容量治理等 P0–P3 事项。

### Notes
- 后续运维：Neo4j Aura 控制台删除实例、Vercel 删除 `NEO4J_*` 环境变量。
- 结构化关系沉淀的后续方向是 Company Brain（Claim 表），见 TODOS.md P0。

## [v0.37.1] - 2026-06-11

### Changed
- 设计一致性收口（依据 APPLE-DESIGN.md 审查）：全站功能蓝统一为 Apple 蓝 `#0071e3`（替换 Tailwind 蓝 #2563eb/#1d4ed8、iOS 蓝 #007AFF、#93c5fd）。
- 阅读界面正文色统一为 `--apple-near-black`/`--apple-body`，消除信件/财报/中译块四种文字灰。
- 股东信阅读列宽 980px → 780px，与财报阅读器 74ch 行宽对齐。
- 财报阅读器正文字号 0.98rem → 1rem，与信件正文齐平。

### Notes
- PRODUCT.md 新增"颜色规则"段落：单一功能蓝、阅读行宽上限、大师品牌色豁免（仅限 master hero 区）、数据语义色 token 化。
- 遗留项（下一轮）：三个阅读器顶栏/侧栏 chrome 结构统一、圆角体系、青铜金 accent token 化。

## [v0.37.0] - 2026-06-11

### Removed
- 语音与数字人功能整体下线，产品范围收缩为纯文字对话。
- 删除 `/api/asr/*`、`/api/tts`、`/api/digital-human/jobs/*` API 路由和 `/avatar` 跳转页。
- 删除 `src/lib/speech/`（火山引擎 ASR 客户端/协议/浏览器录音）与 `src/lib/digital-human*` 模块。
- 删除独立 ASR relay 服务（`relay/` 目录）及 `bench-live-asr-*`、`test-volc-asr` 实验脚本。
- 移除 `ws` / `@types/ws` 依赖和 `.env.example` 中的 ASR/TTS/relay 环境变量。
- 数据库删除 `DigitalHumanProfile` / `DigitalHumanJob` 表（migration `20260611000100_drop_digital_human`，已应用到生产库）。

### Notes
- 修复迁移历史分叉：将失败的 `20260609000100_add_insight_posts` 记录标记为 rolled back，本地 `add_insight_post` 标记为已应用（DB 实际结构已验证一致），`migrate deploy` 恢复可用。
- 文字对话、检索、embedding 链路不受影响；relay 服务器可停机，火山语音 token 可吊销。

## [v0.36.23] - 2026-06-09

### Added
- 新增 Alpha master 分类，Gavin Baker / Atreides Management, LP 作为第一位 Alpha 投资人，与核心大师导航和首页展示分区区分。
- 新增 Gavin Baker master 页面默认画像、Alpha 标签和 13F 披露限制说明；持仓页复用现有 13F 展示并提示 13F 不代表完整 Atreides 组合。
- `import:13f` 支持 `--filer gavin-baker`，Atreides Management, LP 映射 CIK `0001777813`。

### Changed
- 首页和全站导航只把 Buffett、Li Lu、Duan 作为核心部落成员展示，Alpha 投资人放在独立区域。
- 未配置资料库的 master 不再 fallback 到 Buffett 资料分类，改为显示“资料库建设中”。

### Notes
- Gavin Baker 最近 8 个季度 13F 入库命令已准备好：`npm run import:13f -- --filer gavin-baker --quarters 8`。
- 本轮尝试导入时 Supabase pooler 仍返回 `ECHECKOUTTIMEOUT`，轻量 `entity.count()` 也无法取到连接；因此 Atreides 13F 实际入库需等 Supabase Disk IO / pooler 恢复后再执行。

## [v0.36.22] - 2026-06-08

### Fixed
- 首页 Server Component 的公司列表和成员季度查询增加 DB fallback，Supabase pooler 短暂取不到连接时不再让首页 production render 直接 500。

### Notes
- 本地 production 复现到 digest `1088092378`，真实错误为 Supabase pooler `ECHECKOUTTIMEOUT`。修复后首页返回 200，但请求仍可能受 Supabase Disk IO / pooler 健康影响变慢。

## [v0.36.21] - 2026-06-08

### Added
- 新增 `FilingSectionExtractionJob`，按 source 记录结构化年报 section 回填状态：`pending`、`running`、`success`、`failed`、`no_sections`。
- 新增 `npm run backfill:filing-section-jobs`，支持单 worker、低 QPS、pause file、source 级失败记录和小样本回填。
- 新增 R2 object 直读能力，section backfill 优先通过 R2 SDK 读取已归档 `primary_html`，再 fallback 到 URL。

### Changed
- `extract-10k-sections.ts` 导出 source 级处理函数，失败时回滚本 source 本轮部分写入，避免半份年报被误判完成。
- R2 上传和 artifact DB retry 调整为更适合大 section artifact 的保守配置。

### Notes
- 2026-06-08 先跑 20 份 10-K 小样本：18 `success`、2 `no_sections`、0 `failed`。扩大回填前应先观察 Supabase hourly Disk IO。
- 暂不继续混跑 20-F/40-F；这些 filing 类型需要单独队列和 parser 质量复核。

## [v0.36.14] - 2026-06-04

### Added
- `import:10k` 和 `import:10k:all` 增加 `--skip-attachment-archive`，支持先导入 facts/sections/attachment rows，跳过大附件 R2 归档。
- 年报附件归档阶段增加缓存、缺失数量、单附件开始/完成和耗时日志，便于定位重附件 20-F 的进度。

### Fixed
- 修复 Diageo 这类 3 列 `Cross reference to Form 20-F` 表无法提取 sections 的问题。
- 20-F cross-reference parser 支持 `Page(s)`、页码范围和页面页脚形态，避免重附件 20-F 导入完成后 sections 仍为 0。

## [v0.36.13] - 2026-06-03

### Added
- `FilingSection` 增加 section text / blocks / HTML artifact 引用字段，并新增迁移脚本将旧的大字段内容归档到 `FilingArtifact`。
- 新增 `/api/filing-section`，支持年报正文按需从 artifact 懒加载完整 section 内容。
- 新增 table-rendered 10-K item heading 的提取回归测试。

### Changed
- 10-K 导入和 section 提取流程改为将完整正文、结构化 blocks 和 HTML 片段写入 artifact，数据库保留 preview 和轻量结构。
- 年报阅读器过滤内部 `section_*` artifacts，并将正文内 note/小标题样式调整为更接近年报正文的层级标题。

### Fixed
- 改进 10-K item heading 检测，支持 Apple 这类 compact table heading 的章节切分。

## [v0.36.0] - 2026-05-26

### Changed
- 文档口径统一到当前运行面：
  - 新增 [scripts/README.md](/Users/rafael/R129/buffett-tribe/scripts/README.md) 作为主入口脚本编号总览。
  - `PRODUCT.md` 补充 `generate:master-profile`、`generate:portfolio-insight`、`generate:business-canvas` 的正式运行口径。
  - `README.md` 更新当前状态，明确公司页、批处理导入和生成脚本已接入运行面。
- `scripts/generate-business-canvas.ts` 从实验脚本升级为正式入库脚本，并挂入 `package.json`。
- `scripts/generate-master-profile.ts`、`scripts/generate-portfolio-insight.ts` 恢复为正式主入口，并重新纳入 `typecheck:scripts`。

### Fixed
- `scripts/generate-portfolio-insight.ts` 的 `--dry-run` 不再实际调用 AI，只输出 prompt 预览和 would-upsert 信息。

### Removed
- 删除未接入运行面的 Postgres 关系表：`Mention`、`EntityRelation`。
- 删除历史种子脚本：`scripts/seed-business-canvas.ts`。

## [v0.35.27] - 2026-05-23

### Fixed
- `scripts/import-13f.ts` 核心逻辑重写：
  - 不再创建 `type=security` 的 Entity。
  - 按 CUSIP 查找/复用 Security 记录；按 ticker 查找/复用 `type=company` Entity；都找不到则新建 `type=company` + Security。
  - Holding 的 `securityEntityId` 指向 company entity，`securityId` 指向 Security 记录。
  - `upsertFilerEntity` 改为按 `tribeId` 查找（不再按 CIK），避免与 company entity 的 CIK unique 约束冲突。
- `scripts/import-10k-xbrl.ts` 的 `upsertCompanyEntity()`：
  - 按 ticker 查找兼容所有 type（包括存量 `type=security`），找到非 company 时自动升级为 `type=company`。

### Added
- `docs/handoff-entity-security-refactor.md`：完整的四阶段架构重构方案文档。

## [v0.35.26] - 2026-05-23

### Changed
- **BRK-B Master/Company 分离**：
  - Master entity 保留 `tribeId='buffett'` 和 `MasterProfile`，专用于投资人格。
  - 新建 `type=company` BRK-B entity（CIK=1067983），接收所有 10-K 数据。
  - 迁移 11 条 ExtSources(10k)、15,073 FinancialFacts、35 Financials、79 FilingSections、CompanyAnalysis 到公司 entity。
  - 44 条 Holdings（as security）迁移到公司 entity。
  - **补全 BRK-A Security 记录**（CUSIP=084670108, titleOfClass=Class A），与 BRK-B 共享同一 Company entity。
- **补跑 7 家公司 10-K 数据**：BMY、PNC、TEVA、UAL、MTB、SYF、GOLD。
  - 每家公司写入 4-5 年 10-K 的完整 XBRL facts（12K-28K facts/公司）。
  - 更新对应 Security 记录的 `companyEntityId`，消除 7 条 null 值。
- 剩余 8 条 Security 无 companyEntityId（已退市/合并/ETF），保持 null 为合理状态。

## [v0.35.25] - 2026-05-23

### Fixed
- 清理 BRK-B / AAPL / NVDA / PDD / TSLA 的重复 Entity 记录：
  - 将 Holdings（作为被持股票）从旧的无 CIK entity 迁移到有 10-K 数据的主 entity。
  - 删除 5 个空壳重复 entity，确保每家公司只有一条完整记录。
  - 新增 `scripts/merge-duplicate-entity.ts`，支持按 URL 映射合并重复 entity 的 FinancialFact / Financial / FilingSection 数据。
- **修复 Security 表级联删除导致的 Holdings 关联丢失**：
  - 为 5 家公司重新创建 Security 记录（含 cusip 恢复）。
  - 更新 141 条 Holdings 的 `securityId`，消除所有 dangling reference。
  - 零 dangling securityId，零 null securityId。

## [v0.35.24] - 2026-05-23

### Added
- `scripts/import-10k-xbrl.ts` 改造：导入时同时写入所有 XBRL facts 到 `FinancialFact` 原始事实层。
  - CompanyFacts API 返回的全部 us-gaap/ifrs concepts 批量入库。
  - Inline XBRL 解析补充事实，增量入库。
  - 派生层 `Financial` 表继续保留，不受影响。
- 新增 `scripts/extract-10k-sections.ts`：从 `ExtSource.url` 下载 10-K HTML，提取文本章节。
  - 支持提取 Item 1 Business / 1A Risk Factors / 7 MD&A / 7A Market Risk / 8 Notes 等。
  - 自动跳过已提取的章节，支持并发控制和 `--ticker` / `--limit` 参数。
  - 已验证 AAPL 6 年 10-K，成功提取 42 个章节。

### Changed
- `FinancialFact` 表增加唯一约束 `(sourceId, concept, endDate, unit)`，支持 upsert 去重。

## [v0.35.23] - 2026-05-23

### Added
- Prisma schema 扩展 truth-of-source 层，新增三张表支持 10-K 完整数据入库：
  - `FinancialFact`：原始 XBRL 事实层，保留所有 us-gaap/ifrs/dei/srt concepts 的原始数值、时间维度、context/unit、原始 JSON。
  - `FilingSection`：文本章节层，支持 Item 1 Business / 1A Risk Factors / 7 MD&A / 8 Notes / Exhibits 等完整文本。
  - `FilingAttachment`：附件层，记录 Exhibits 序列号、描述、文档类型、URL。
- `Financial` 派生层保留并增强：新增 `sourceFactIds` / `mappingRule` / `confidence` 字段，支持追溯原始事实。
- `ExtSource` 增强关系：新增 `facts` / `sections` / `attachments` 关联。

## [v0.35.22] - 2026-05-23

### Added
- 公司页新增商业画布（Business Model Canvas）：9 格经典布局，带 Lucide 图标，中英文标题折行。
- 商业画布支持动态加载：数据库有数据则显示真实画布，无数据则显示"构建中"占位。
- 新增 `BusinessCanvas` Prisma 模型与种子脚本，已入库 AAPL / KO / MCO 三家真实画布数据。
- 新增 `scripts/generate-business-canvas.ts`，支持用 LLM 基于公司财务数据生成商业画布。

### Changed
- "业务概览"与"商业画布"合并为同一"商业分析"区域，去掉无意义的英文副标题。
- 商业画布采用 5 列经典 BMC 桌面布局，成本结构与收入来源底部并排，分界线对齐价值主张中线。
- 财务分析区域标题精简：去掉 "Compound annual growth" / "Business Model Canvas" 等装饰性英文。

## [v0.35.21] - 2026-05-23

### Changed
- 公司页财务分析模块重构：
  - 通用类公司与金融类公司分两套 8 KPI，同一口径上下一致。
  - 通用类：营收 / 营收同比 / 毛利率 / 营业利润率 / 净利率 / ROE / 经营现金流净额 / 资产负债比。
  - 金融类：净利润 / ROE / ROA / 资产负债比 / 总资产 / 经营现金流净额 / 净利润同比 / 摊薄 EPS。
  - 5 年趋势表移至同一模块内，年份范围直接标注。
  - 新增长期复合增长摘要（CAGR），放在趋势表下方；通用类含营收 / 营业利润 / 净利润 / 经营现金流 CAGR，金融类含净利润 / 摊薄 EPS / 总资产 / 股东权益 CAGR。
  - 去掉 "口径" 字样，标题更简洁。

## [v0.35.20] - 2026-05-23

### Changed
- Latest holdings chart company names now link to company detail pages while preserving the existing compact visual style.
- Latest holdings chart now calculates "Other" from actual remaining holdings instead of rounding against 100%.

### Fixed
- Master profile case names now prefer current holdings metadata, correcting EWBC to display as 华美银行 on Li Lu's page.

## [v0.35.19] - 2026-05-23

### Changed
- Header now uses wider edge-aligned spacing and adds direct tribe member links for Buffett, Li Lu, and Duan Yongping.
- Mobile header keeps account access on the first row and shows tribe member links on a second row.

## [v0.35.18] - 2026-05-23

### Fixed
- Company pages now only calculate holding change percentages against the immediately previous 13F filing, so re-opened positions like Buffett's DAL in 2026 Q1 show as new buys instead of reductions from years-old holdings.

## [v0.35.17] - 2026-05-23

### Added
- PDF reader toolbar refinements: stronger selected states, fit-width/fit-height modes, and page number jump input.
- PDF sidebar tabs for thumbnails and document outline/bookmarks, including outline selection and scroll-follow behavior.
- Back link from PDF reader titles to the corresponding master library section.

### Fixed
- PDF reader hydration mismatch from persisted view mode.
- Continuous/single mode switching, fit-height persistence, thumbnail follow, and current-page tracking edge cases.

## [v0.34.0] - 2026-05-11

### Added
- 全新首页 v2：信号栏（共识持仓/新动作/各有判断）、HeroSearch、部落成员卡片
- 持仓快照页（`/person/[id]/holdings`）：13F 数据展示
- 13F 数据导入脚本（`scripts/import-13f.ts`）
- Prisma schema 新增 13F 持仓表
- 新品牌资源：logo.svg、Buffett/李录/段永平 avatar

### Changed
- 项目目录与 GitHub 仓库统一更名为 `buffett-tribe`
- 首页内置导航栏，移除全局 Header 组件
- 导航栏删除无意义的硬编码 "2025 Q4" 标签

### Removed
- Live Room 功能（`/live`、`/live/room` 页面及 `LiveRoomWorkspace` 组件）

## [v0.2.0] - 2026-03-19

### 项目重命名
- **learn-from-buffett → talk-with-buffett**
- 产品方向升级：从"穿越式阅读"到"与巴菲特对话"

### 新方向
- 核心愿景：虚拟巴菲特人物，基于 59 年信件知识库进行实时对话
- 三步走实现路径：数据结构化 → 对话引擎 → 虚拟人物
- 新增主题时间线概念：按公司/主题跨年份检索巴菲特言论

### 文档更新
- 重写 README.md — 反映新的产品方向和技术路线
- 重写 PLAN.md — 四个 Phase 实现计划（数据结构化、对话引擎、虚拟人、打磨）
- 重写 TODOS.md — 当前冲刺聚焦全量数据结构化

## [v0.1.0] - 2026-03-16

### 新增功能
- 实现移动端响应式设计，修复小屏幕文本重叠问题
- 添加深色模式切换功能，支持本地存储持久化
- 实现高亮标注的本地持久化，刷新后保持
- 添加错误边界组件，提升错误处理能力
- 创建隐私政策、服务条款、联系我们等页面

### 改进
- 优化AI分析加载状态，添加加载动画
- 改进高亮渲染算法，避免重叠问题
- 增强整体用户体验和界面交互

### 修复
- 修复移动端文本重叠问题
- 改进错误处理和反馈机制

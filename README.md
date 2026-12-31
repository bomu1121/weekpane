# WeekPane

文溯（yebian）的独立日报 / 周报插件：选择一个或多个本地 Git 项目（最多 8 个），按天生成日报、按周期生成周报，把 Git 提交与会议需求、遗留方案等必须包含信息取并集，从长期累积的排期池归纳「下周计划」，并把所有日报和周报统一归档到报告库。

WeekPane 的界面和构建完全独立于文溯主仓库；但它是**宿主适配型插件**，运行还依赖文溯里的 `weekpane` RPC、统一的 `pane:` 面板协议和 `workbench` 面板上下文，不能只把前端站点装进任意网页里使用。宿主契约见 [`docs/HOST_INTEGRATION.md`](docs/HOST_INTEGRATION.md)。

## 功能

- 时间预设：上周、本周、近 7 天、自定义。
- 日报：按日期合并当天提交与「必须包含」信息；不选项目也能记录纯文字日报。会议需求、遗留问题与方案等每行作为一条必需项进入提示词和校验；日报只记录今日完成、会议/需求与方案、风险与遗留问题，不生成「明日计划」（周报的「下周计划」保留）。
- 必含项并集：模型通过 `sourceRefs` 引用 `M1...` / `D1...`；漏掉的必含项由宿主自动补入完整归档和公司周报短版，不会被静默丢弃。
- 全分支扫描：本地分支 + 远端引用，保留每条提交的来源。
- 多项目合并：原生目录选择器一次可多选最多 8 个仓库，扫描、证据、生成和历史记录合并为一份周报；也支持继续追加或移除，重复路径不会重复计数。
- 噪声控制：作者筛选、排除 merge、排除机器人提交、生成前逐条排除。
- 证据审查：按天/分支查看提交、文件、增删行和 `E1...En` 证据编号。
- 双产物：公司周报短版按业务栏目分组，以“栏目 + 1、2、3”输出编号条目；完整版保留本周重点、风险、下周计划与证据索引。
- 排期池：长期累积官方排期文档（Excel/CSV、文本/Markdown、PDF、图片 OCR 与粘贴文本），导入前先预览、可逐条编辑负责人/项目/模块/日期/状态后再入库；支持搜索、全部/生效/归档筛选、文档改名、归档/恢复与删除。「我的部分」复用作者筛选（如 `念前、陈亮衡`），并可在导入预览或任务行内手动「算作我的 / 不算我的 / 自动」。
- 下周计划：周报节点 02 按当前周期自动算出目标下周，列出排期池中属于“我的部分”的 `matched` 候选（首次默认全选）与折叠的 `pending` 待定条目（默认不选），可勾选或清空；「下周计划」独立于 Git 完成事项，出现在公司短版、完整归档、HTML 笔记和纯文本复制中，日报不生成计划。历史周报保存生成当时的计划快照，打开时可恢复。
- 周报整合日报：周期内的日报自动列出并默认并入，可逐份勾选；宿主读取报告库里最新调整过的日报 Markdown，避免修改后仍用旧稿。
- 证据约束：完成事项和风险必须引用真实提交；无有效证据的模型条目会被丢弃，整份失败时回退本地草稿。
- 短版可直接编辑、复制整段；完整版可复制、下载 Markdown/HTML 笔记，或直接保存到笔记库的指定文件夹（宿主生成 front matter 和 id，同名自动加序号）。
- 一键复制：日报成稿和完整归档的产物工具栏提供「一键复制」，导出可直接粘贴的纯文本正文（标题、摘要、章节与编号条目），不含 Markdown 标记、元数据行、证据编号和证据索引；复制内容跟随最新手改 Markdown。
- 报告库：宿主把日报和周报统一保存在报告库（SQLite `weekpane_reports` 表，随文溯同步），不再截断到最近 20 份；支持类型/分组/关键词筛选、置顶、编辑标题与标签、在线修改 Markdown 和自动保存。
- 画布工作流：输入范围 → 内容补充 → 生成 → 产物四个节点排在同一块点阵画布上，SVG 贝塞尔连线连接到节点端口；左侧流程栏可收起成 60px 轨道（窄屏变为顶部步骤条），生成时三条连线流动、生成与产物节点高亮并显示进度。

## 仓库定位

这是一个**单插件仓库**。文溯主仓库只保留通用插件宿主和 WeekPane 宿主适配层；本仓库负责面板 UI、构建、安装包和发布。

```text
weekpane/
├─ AGENTS.md               # 仓库协作约束
├─ CONTRIBUTING.md         # 提交格式与分组
├─ plugin/                 # 插件清单与空 Worker 入口
├─ src/                    # Preact 面板源码
├─ public/                 # 构建时复制到 site/ 的静态资源
├─ tools/                  # 校验、本机安装、ZIP 打包
├─ docs/                   # 宿主契约、架构、验收、发布说明
├─ .github/workflows/      # CI 与 tag 发布
├─ CHANGELOG.md
├─ THIRD_PARTY_NOTICES.md
├─ index.html
├─ package.json
└─ vite.config.ts
```

`site/`、`dist/`、`node_modules/` 和本地截图目录不提交。

## 开发

```powershell
cd D:\Develop\weekpane
npm install
npm run typecheck
npm run dev
```

独立 Vite 页面只用于视觉和交互预览。没有文溯父窗口时不会执行真实 Git 扫描，请打开：

```text
http://127.0.0.1:3943/?fixture
```

`?fixture` 使用 `src/lib/mock.ts` 的固定数据，不会调用真实模型。

完整验证：

```powershell
npm run verify
```

它会依次执行 TypeScript 检查、Vite 构建，并校验 manifest、`workbench` 上下文、`week.read` / `week.ai` / `week.archive` 能力、权限、图标、构建产物引用和旧 `weekpane:` 协议残留。

## 安装到文溯

构建并安装到本机插件目录：

```powershell
npm run install:local
```

目标目录固定为：

```text
%APPDATA%\com.yebian.notes\plugins\weekpane.workbench\
```

安装后在文溯「插件」页重新扫描，启用并授予：

- `git:read`：扫描本地 Git 仓库和提交证据
- `ai:use`：调用文溯当前配置的模型
- `notes:write:week`：把完整周报归档写入笔记库中已存在的文件夹

也可以直接在文溯「插件」页点「从 ZIP 安装」，选择 Release 里的 `weekpane.workbench-<version>.zip`。宿主会校验并替换同名插件，保留启用状态与已授权权限。

手动安装时，下载 ZIP 后解压到：

```powershell
Expand-Archive .\weekpane.workbench-<version>.zip "$env:APPDATA\com.yebian.notes\plugins"
```

ZIP 顶层必须是 `weekpane.workbench/`，不能多套一层目录；目录名必须与插件 id 一致。

## 宿主要求

插件清单固定为：

- id：`weekpane.workbench`
- apiVersion：`2`
- minAppVersion：`0.1.0`
- panel context：`workbench`
- panel capabilities：`week.read`、`week.ai`、`week.archive`
- panel local：`index.html`

文溯需要提供 `weekpane_rpc`、`weekpane_pick_repo`，并在 `src/lib/pluginCapabilities.ts` 中注册以下能力与方法：

```text
week.read: listRecent, listSelected, saveSelection, getAuthorFilter, saveAuthorFilter,
           inspect, scan, pickRepo, pickRepos,
           pickScheduleFiles, previewScheduleImport, saveScheduleSource,
           listScheduleSources, getScheduleSource, updateScheduleSource,
           deleteScheduleSource, createScheduleItem, updateScheduleItem,
           deleteScheduleItem, listNextWeekPlanCandidates,
           listReports, loadReport, deleteReport, saveReportDraft, updateReportMeta
week.ai:   generate
week.archive: listFolders, saveArchive
```

`week.read` 需要 `git:read`，`week.ai` 需要 `git:read` + `ai:use`，`week.archive` 需要 `git:read` + `notes:write:week`。其中 `pickScheduleFiles` 由宿主单独的原生命令 `weekpane_pick_schedule_files` 处理，其余方法走既有 `weekpane_rpc`。具体请求、权限和主题消息见 [`docs/HOST_INTEGRATION.md`](docs/HOST_INTEGRATION.md)。

## 本地数据

日报与周报由宿主统一归档到 `yebian.sqlite` 的 `weekpane_reports` 表（整份记录存于 `record_json`），不进入插件 iframe 的 `localStorage`，并随文溯同步体系跨设备同步（行级 LWW，删除走墓碑）：

```text
%APPDATA%\com.yebian.notes\yebian.sqlite  →  weekpane_reports
                                             weekpane_schedule_docs / weekpane_schedule_items
```

旧版 `reports.json` 和 `weekpane/library/*.json` 首次启动时自动迁入数据库，原文件分别保留为 `reports.legacy.json` 与 `weekpane/library.migrated/`；迁移只执行一次，删除过的记录不会被旧文件复活。排期池的文档与条目同样保存在 `yebian.sqlite` 的 `weekpane_schedule_docs` / `weekpane_schedule_items` 两张表中，随文溯同步体系跨设备同步（行级 LWW）；删除排期文档不会改写历史周报里已保存的 `planItems` 快照。最近项目列表和用户当前选中的项目（`selection`，通过 `listSelected` / `saveSelection` 读写）保存在 `weekpane/recent.json`；作者筛选（`authorFilter`，通过 `getAuthorFilter` / `saveAuthorFilter` 读写）也保存在同一个文件里，支持用 `、`、`,`、`;` 或 `|` 分隔多个作者名/邮箱，旧文件没有该字段时继续跟随主项目的 `git config user.name`。插件运行的回环端口每次启动都会变化，所以项目选择和作者筛选必须由宿主保存，不能只放在 `localStorage`。这些本机配置不参与跨设备同步。

## 诚实边界

- Git 提交不等于完整工作。测试是否通过、是否上线、验收结论和用户反馈必须在「必须包含」里人工提供；这些内容会标明“补充”，不冒充 Git 证据。
- 模型条目通过证据校验只代表引用的提交存在，不代表总结一定正确，仍需人读一遍。
- 支持最多 8 个项目合并扫描；项目目前按加入顺序串行扫描；作者筛选支持在「作者」里用 `、` 等分隔多个字面量名字或邮箱，不做自动身份归并和团队协作。
- 排期池导入支持 `.xlsx/.xlsm`、`.csv/.tsv`、`.txt/.md`、`.pdf` 与图片（Windows 本地 OCR）；旧 `.xls` 需另存为 `.xlsx`，Word 文档暂不支持。图片 OCR 结果可能错漏，入库前请在预览里核对修正；单文件上限 20 MB，单文档最多 400 条。
- 下周计划来自排期池中属于“我的部分”的条目（单次最多纳入 24 条），与 Git 提交的完成事项分开归纳；真实模型是否按提示词生成 `planRefs` 仍需在配置模型后人工验收，模型漏选的已勾选条目会由宿主确定性补入。
- 直接保存只写当前笔记库内已存在的文件夹；文件名自动去重，front matter 和 id 由宿主生成。下载按钮仍保留，用于把文件带到别的笔记库。
- 报告库随文溯同步跨设备同步，但同一份报告两端并发编辑是整行 LWW（不合并字段），输出版本进入 `sync_conflicts`；删除报告库记录不会删除已经导出到笔记库的文件。文溯插件页只检查 Release 版本，不会自动下载或安装。
- 真实 AI 成稿取决于本机是否已配置可用的模型和 API Key。

## 发布

```powershell
npm run verify
npm run package
```

产物在 `dist/`：

```text
weekpane.workbench-<version>.zip
weekpane.workbench-<version>.zip.sha256
registry.json
```

`registry.json` 由打包脚本按版本、ZIP 地址和 SHA256 生成，宿主「检查更新」读取它，只显示版本差。版本号必须同时修改 `package.json` 和 `plugin/plugin.json`。推送 `v<version>` tag 会触发 GitHub Release，并上传 ZIP、SHA256 与 registry。完整流程见 [`docs/RELEASING.md`](docs/RELEASING.md)。

## License

MIT。第三方字体许可见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) 和 `licenses/`。

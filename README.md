# WeekPane

文溯（yebian）的独立周报插件：选择一个本地 Git 项目，扫描指定时间窗内所有本地/远端分支的提交，先审查证据，再用文溯当前配置的 AI 模型生成可核对的周报。

WeekPane 的界面和构建完全独立于文溯主仓库；但它是**宿主适配型插件**，运行还依赖文溯里的 `weekpane` RPC、统一的 `pane:` 面板协议和 `workbench` 面板上下文，不能只把前端站点装进任意网页里使用。宿主契约见 [`docs/HOST_INTEGRATION.md`](docs/HOST_INTEGRATION.md)。

## 功能

- 时间预设：上周、本周、近 7 天、自定义。
- 全分支扫描：本地分支 + 远端引用，保留每条提交的来源。
- 噪声控制：作者筛选、排除 merge、排除机器人提交、生成前逐条排除。
- 证据审查：按天/分支查看提交、文件、增删行和 `E1...En` 证据编号。
- 结构化周报：本周重点、实际完成、风险与阻塞、下周计划、证据索引。
- 证据约束：完成事项和风险必须引用真实提交；无有效证据的模型条目会被丢弃，整份失败时回退本地草稿。
- Markdown 预览、编辑、复制、下载。
- 生成记录：宿主保存最近 20 份周报，包含完整扫描快照、筛选条件和手改 Markdown。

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

它会依次执行 TypeScript 检查、Vite 构建，并校验 manifest、`workbench` 上下文、`week.read` / `week.ai` 能力、权限、图标、构建产物引用和旧 `weekpane:` 协议残留。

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
- panel capabilities：`week.read`、`week.ai`
- panel local：`index.html`

文溯需要提供 `weekpane_rpc`、`weekpane_pick_repo`，并在 `src/lib/pluginCapabilities.ts` 中注册以下能力与方法：

```text
week.read: listRecent, inspect, scan, pickRepo,
           listReports, loadReport, deleteReport, saveReportDraft
week.ai:   generate
```

`week.read` 需要 `git:read`，`week.ai` 需要 `git:read` + `ai:use`。具体请求、权限和主题消息见 [`docs/HOST_INTEGRATION.md`](docs/HOST_INTEGRATION.md)。

## 本地数据

周报历史由宿主管理，不进入插件 iframe 的 `localStorage`：

```text
%APPDATA%\com.yebian.notes\weekpane\reports.json
```

最近项目保存在同目录的 `recent.json`。这些数据只在本机，不参与文溯同步。

## 诚实边界

- Git 提交不等于完整工作。测试是否通过、是否上线、验收结论和用户反馈必须在「补充说明」里人工提供。
- 模型条目通过证据校验只代表引用的提交存在，不代表总结一定正确，仍需人读一遍。
- 首版只支持单仓库；不做多仓库聚合、作者别名、Word/PDF 和团队协作。
- 周报历史只在本机，最多 20 份；没有云端归档。文溯插件页只检查 Release 版本，不会自动下载或安装。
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

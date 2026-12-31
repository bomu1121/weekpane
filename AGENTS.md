# AGENTS.md

WeekPane 是文溯（yebian）的独立面板插件仓库。本文件约束在本仓库内的工作方式；与主仓 `AGENTS.md` 冲突时，插件协议以主仓 `docs/PLUGIN_SYSTEM.md` 和 `plugin-sdk/wensu-pane.ts` 为准。

## 开工前

1. 先读 `README.md`、`CONTRIBUTING.md`、`docs/HOST_INTEGRATION.md`。
2. 涉及宿主行为时，再读主仓：
   - `D:\Develop\yebian\docs\PLUGIN_SYSTEM.md` 第 14 节
   - `D:\Develop\yebian\src\lib\pluginCapabilities.ts`
   - `D:\Develop\yebian\plugin-sdk\wensu-pane.ts`
3. 需要看参考实现时读 `D:\Develop\resourcepane`，不要凭记忆抄旧协议。

## 仓库边界

- 宿主 Rust 适配（`weekpane_rpc`、仓库校验、Git 扫描、AI 调用、历史持久化）留在 `D:\Develop\yebian\src-tauri`，不复制进本仓库。
- 本仓库只负责面板 UI、构建、安装包、发布与契约文档。
- 协议变更必须同时同步：`plugin/plugin.json`、`src/lib/wensu-pane.ts`、`src/lib/transport.ts`、`docs/HOST_INTEGRATION.md`，以及主仓 `pluginCapabilities.ts` / `PLUGIN_SYSTEM.md`。只改一边视为未完成。
- 面板只通过 `pane:` 协议访问宿主；不直接调用 Tauri IPC，不读取任意文件系统。

## 开发纪律

- 一次只改一个变量；功能、协议迁移、视觉、文档不要混在同一轮里。
- 改代码前先跑基线：`npm run typecheck`；改完用 `npm run verify` 复测。
- 提交按层分组，格式见 `CONTRIBUTING.md`。
- 不提交 `site/`、`dist/`、`node_modules/`、`shots/`、运行时日志和 `.testrun/`。
- `package.json` 与 `plugin/plugin.json` 的版本必须一致；协议破坏性变更升 minor。
- 不自动 `git commit` / `git push`，除非用户明确要求。

## 常用命令

```powershell
cd D:\Develop\weekpane
npm run typecheck        # 只做类型检查
npm run verify           # 类型 + 构建 + 清单/能力/协议校验
npm run install:local    # 构建并安装到 %APPDATA%\com.yebian.notes\plugins\weekpane.workbench
npm run package          # 生成 dist/weekpane.workbench-<version>.zip 与 sha256
```

宿主侧验证在 `D:\Develop\yebian`：

```powershell
npm run build
cd src-tauri
cargo test --locked --lib --no-default-features weekpane::tests
cargo test --locked --lib --no-default-features plugins::tests
```

## 诚实边界

- 没有配置真实模型 Key 时，不要声称 AI 成稿端到端通过；`?fixture` 只验证界面。
- 证据校验只代表引用提交存在，不代表总结正确。
- 日报、周报保存到宿主 `yebian.sqlite` 的 `weekpane_reports` 表并参与文溯同步；最近项目/项目选择是本机路径，留在 `weekpane/recent.json` 不同步；旧版 `reports.json` 与 `weekpane/library/*.json` 会自动迁移。
- 支持最多 8 个项目合并成一份周报；项目按加入顺序串行扫描；作者筛选支持在「作者」里用 `、` 等分隔多个字面量名字或邮箱，不做自动身份归并、Word/PDF、团队协作。

交付验收按 `docs/ACCEPTANCE.md` 执行；没有跑过的项写“未验证”，不要写“应该可以”。

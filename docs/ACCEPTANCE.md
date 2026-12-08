# 验收清单

每次发版前按顺序执行；没有跑过的项明确写“未验证”，不要用“应该可以”代替。

## 1. 构建与清单

```powershell
cd D:\Develop\weekpane
npm ci
npm run verify
```

必须通过：

- TypeScript 无错误。
- Vite 构建成功，`site/` 资源引用全部为相对路径。
- `plugin.json`：`id=weekpane.workbench`、`apiVersion=2`、`minAppVersion=0.1.0`。
- 面板：`context=workbench`、`capabilities=["week.read","week.ai"]`。
- 权限：`git:read`、`ai:use`。
- 构建产物不再包含 `weekpane:` 旧协议，包含 `pane:rpc`。

## 2. 打包与本机安装

```powershell
npm run package
npm run install:local
```

检查：

- `dist/weekpane.workbench-<version>.zip` 与 `.sha256` 存在。
- ZIP 只有一个顶层目录 `weekpane.workbench/`。
- 安装目录为 `%APPDATA%\com.yebian.notes\plugins\weekpane.workbench\`。
- 安装后 `state.json` 的启用状态与权限保留（升级场景）。

## 3. 宿主侧

```powershell
cd D:\Develop\yebian
npm run build
cd src-tauri
cargo test --locked --lib --no-default-features weekpane::tests
cargo test --locked --lib --no-default-features plugins::tests
```

必须通过；`weekpane::tests` 覆盖路径校验、扫描、历史读写与上限，`plugins::tests` 覆盖能力权限、`minAppVersion` 与 ZIP 安装。

## 4. 真实运行

在 dev WebView2 中打开 `/weekpane`：

1. 插件清单识别 `workbench` 面板，不再报“不支持的操作”。
2. 点「选择目录」弹出文件夹选择器；选择本地 Git 项目。
3. 默认时间窗为上周一到周日；切换到本周、近 7 天、自定义都能重新扫描。
4. 扫描结果包含本地与远端分支；可按天/按分支查看提交证据。
5. 排除单条提交或切换筛选后，当前成稿失效，需要重新生成。
6. 配置真实模型后生成周报；未配置时只能得到本地证据草稿，不得记作 AI 验收通过。
7. 只有顶部「生成周报」一个生成入口；同栏「扫描」只重新扫描，不触发生成。
8. 生成后打开「最近生成」，能恢复扫描快照、筛选条件与手改 Markdown。
9. 修改 Markdown 后等待 700ms，重启应用仍能恢复草稿。
10. 删除一条历史后列表减少，磁盘 `reports.json` 同步更新。
11. 明暗主题切换时，面板颜色和字体跟随宿主；`pane:theme` 无报错。
12. 在插件页用生成的 ZIP 执行「从 ZIP 安装」，返回覆盖成功，启用状态和权限保留。

## 5. 独立预览

```powershell
npm run dev
```

打开 `http://127.0.0.1:3943/?fixture` 与 `?fixture&mode=dark`：

- 三栏布局、纸张排版、证据索引、窄屏折叠正常。
- 预览不调用真实 Git 或模型。

## 6. 记录结论

在 `CHANGELOG.md` 和 GitHub Release 中写明：

- 插件版本与 ZIP 的 SHA256。
- 验证使用的文溯 commit/tag。
- 哪些项是真实模型验收，哪些只是本地草稿或 fixture。
- 已知边界没有变化：单仓库、本机历史最多 20 份、不同步、无自动更新。

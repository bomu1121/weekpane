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
- 面板：`context=workbench`、`capabilities=["week.read","week.ai","week.archive"]`。
- 权限：`git:read`、`ai:use`、`notes:write:week`。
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

必须通过；`weekpane::tests` 覆盖路径校验、扫描、历史读写、归档 front matter 清理与上限，`ops::tests` 覆盖归档文件的唯一命名与写入，`plugins::tests` 覆盖能力权限、`minAppVersion` 与 ZIP 安装。

## 4. 真实运行

在 dev WebView2 中打开 `/weekpane`：

1. 插件清单识别 `workbench` 面板，不再报“不支持的操作”。
2. 点「添加项目」弹出多选文件夹窗口；一次选中两个本地 Git 项目后，项目列表一次出现两个仓库并合并扫描（最多 8 个）。重复路径不产生重复项目；混入非 Git 目录时只提示该目录失败，其他有效项目仍加入。
3. 默认时间窗为上周一到周日；切换到本周、近 7 天、自定义都能重新扫描。
4. 合并扫描结果包含所有项目的本地与远端分支；可按天/按分支查看提交证据，提交行能看到仓库来源，分支分组显示「仓库 · 分支」。
5. 排除单条提交或切换筛选后，当前成稿失效，需要重新生成。
6. 配置真实模型后生成周报；未配置时只能得到本地证据草稿，不得记作 AI 验收通过。
7. 只有顶部「生成」一个生成入口；同栏「扫描」只重新扫描，不触发生成。
8. 生成后默认停在「公司周报」：正文按业务栏目分组，栏目名和编号条目在同一个文本框内可整段修改；复制内容为“栏目 + 1、2、3”，不含证据编号。
9. 切到「完整归档」：能预览完整版，能复制/下载 Markdown/HTML 笔记；保存栏能列出当前笔记库文件夹，选中一个后点「保存」，文件出现在该文件夹，front matter 含 `id/标题/创建日期`，HTML 格式带 `格式/HTML` 和 `周报` 标签；再次保存同名文件自动加序号，不覆盖。
10. 生成后打开「最近生成」，能恢复项目列表、扫描快照、筛选条件、提交排除项与手改 Markdown；旧记录没有 `scan.repos` 时按单项目回退，没有 `briefGroups` 时从 `brief` 或已校验段落回退。
11. 修改 Markdown 后等待 700ms，重启应用仍能恢复草稿。
12. 删除一条历史后列表减少，磁盘 `reports.json` 同步更新。
13. 明暗主题切换时，面板颜色和字体跟随宿主；`pane:theme` 无报错。
14. 在插件页用生成的 ZIP 执行「从 ZIP 安装」，返回覆盖成功，启用状态和权限保留。
15. 刷新宿主后重新打开 `/weekpane`，新加 `notes:write:week` 权限已授权、`week.archive` 能力仍在，保存栏不需要重新扫描即可使用。

## 5. 独立预览

```powershell
npm run dev
```

打开 `http://127.0.0.1:3943/?fixture` 与 `?fixture&mode=dark`：

- 首屏只有项目/周期和一个产物卡片；证据栏默认关闭，点「证据」才打开。
- 公司周报、完整归档、证据抽屉在 1400px、900px 与 760px 以下均无横向溢出。
- 预览不调用真实 Git 或模型。

## 6. 记录结论

在 `CHANGELOG.md` 和 GitHub Release 中写明：

- 插件版本与 ZIP 的 SHA256。
- 验证使用的文溯 commit/tag。
- 哪些项是真实模型验收，哪些只是本地草稿或 fixture。
- 已知边界：最多 8 个项目、串行扫描、本机历史最多 20 份、不同步、无自动更新。

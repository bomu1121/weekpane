# 提交约定

提交信息用 Conventional Commits，主题用中文，一句话说清改了什么：

```
<type>(<scope>): <主题>
```

`type` 只用这几种：

- `feat`：用户能感知的新能力
- `fix`：修正行为
- `refactor`：不改变行为的整理
- `perf`：性能
- `docs`：文档、截图、验收记录
- `test`：测试与基准
- `chore`：构建、依赖、脚本、发布

`scope` 使用本仓库模块名：

- `week`：周报生成、扫描、证据、历史
- `pane`：`pane:` 协议、宿主能力、主题、面板壳
- `history`：生成记录、草稿持久化
- `build`：Vite、校验、打包、安装脚本、CI
- `docs`：README、契约、验收与调研文档

写法：

- 主题不超过 40 个汉字，不加句号，不用 emoji。
- 一个提交只做一件事；功能、协议、文档、构建分开提交。
- 正文只在需要解释“为什么”时写，两三行说清取舍，不要复述 diff。
- `site/`、`dist/`、`node_modules/`、`shots/`、`.testrun/` 不入库。
- 改版本时同时改 `package.json` 与 `plugin/plugin.json`；两者必须一致。
- 破坏性协议变更升 minor，并在 `CHANGELOG.md` 写清迁移方式。

示例：

```
feat(week): 扫描全部分支并按证据生成周报
refactor(pane): 迁移到统一 pane 协议与 week.read/week.ai 能力
fix(history): 草稿保存失败时保留当前成稿
docs: 补充宿主兼容版本与 ZIP 安装说明
```

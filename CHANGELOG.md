# Changelog

## 0.2.0 - 2026-12-08

- Migrate the panel to Wensu's unified `pane:` protocol and `workbench` context.
- Declare `week.read` / `week.ai` capabilities instead of a bespoke `weekly-workbench` context.
- Add `minAppVersion: "0.1.0"` so older hosts fail with a clear message.
- Use the zero-dependency host SDK (`src/lib/wensu-pane.ts`) for ready, painted, RPC, theme and active messages.
- Apply `pane:theme` `theme` / `mode` / `tokens` through `applyThemeTokens()`.
- Package and verify scripts now reject legacy `weekpane:` strings in the built bundle.
- Document ZIP installation from the Wensu plugin page, acceptance steps and repository conventions.
- Verified in dev WebView2: panel loaded through `pane:`, theme tokens applied (`neutral` / `light`), one generate button and one scan button, two history records restored, a real `week.ai` generation finished in 17.8s and saved a third record, and ZIP install returned `replaced=true` with `git:read` / `ai:use` preserved.

Breaking: WeekPane 0.1.x panel manifests (`context: "weekly-workbench"`, `weekpane:` messages) are not used by 0.2.0. The host keeps legacy support during the four-plugin migration, but this plugin now requires the capability registry.

## 0.1.0 - 2026-12-08

- First standalone WeekPane plugin for Wensu.
- Scan every local and remote branch in a bounded time window with commit evidence.
- Review and exclude commits before generating a structured weekly report.
- Use the host-configured AI provider; unsupported output falls back to a local evidence draft.
- Persist the last 20 reports locally, including scan snapshots and edited Markdown drafts.
- Markdown preview, editing, copy and download.
- Local install script and release package (`weekpane.workbench-<version>.zip`).

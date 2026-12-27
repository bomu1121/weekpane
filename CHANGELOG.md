# Changelog

## 0.3.3 - 2026-12-23

- Replace the native `confirm()` with an in-panel confirmation dialog that traps focus and cancels on Esc.
- Fall back to `execCommand('copy')` when the async clipboard API is unavailable, preserving focus on the copy button.

## 0.3.2 - 2026-12-11

- The native project picker now uses multi-folder selection: one action can add several Git projects and immediately scan them into one evidence set.
- Batch-added folders are inspected in order, duplicate paths are skipped, failures are reported without discarding the valid projects, and the 8-project limit still applies.
- Keep the legacy single-folder `pickRepo` host method available for older plugin builds; 0.3.2 uses `pickRepos`.

## 0.3.1 - 2026-12-11

- Add `week.archive`: list note folders in the current vault and save the generated archive into a chosen folder.
- Keep downloads as a fallback; saving is now one action from the full-archive card, with remembered folder and HTML/Markdown format.
- Declare `notes:write:week`; the host owns frontmatter, id, tags and unique filenames, and only writes inside the current vault.
- Strip caller frontmatter before saving; HTML archives get `格式/HTML` + `周报`, Markdown archives get `周报`; bodies over 512 KiB or non-HTML “html” payloads are rejected.
- Surface the saved relative path in the panel; a repeated title becomes `… 2.md` instead of overwriting an existing note.

## 0.3.0 - 2026-12-11

- Redesign the first screen around two outputs: a copy-ready company weekly brief and a full local archive.
- Move author filters, tone, extra context and history into collapsed disclosure rows; hide the evidence pane by default.
- Add `report.brief` with evidence ids, so company-report items remain commit-backed while the copied text stays clean.
- Add Markdown copy/download and an HTML-note download (`格式/HTML` frontmatter + self-contained HTML) for the vault.
- Keep the full archive available for risks, next steps and evidence index; no vault write is performed by the plugin.
- Merge up to 8 selected Git repositories into one scan, one evidence set and one weekly report; the setup pane appends/removes projects and marks the first as the main repo.
- Key commits by `repoPath::hash` so identical short hashes in different repos remain distinct; evidence rows and branch groups show the repository.
- Restore the full project list and composite exclusion keys from history, while keeping old single-repo records compatible.
- Group the company brief by business column (`briefGroups`) instead of one flat heading, so `算力后台` / `算力前台` stay separate with per-column numbering; old `brief` records fall back to a single `本周完成` group.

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

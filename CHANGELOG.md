# Changelog

## Unreleased

- Move the report library from `weekpane/library/*.json` into the host's synced `weekpane_reports` SQLite table, so weekly/daily records, hand-edited Markdown, folders, tags and pin state follow Wensu sync across devices (row-level LWW; deletes propagate as tombstones). Legacy `reports.json` and `weekpane/library/*.json` migrate automatically on first launch, with backups kept under `reports.legacy.json` and `library.migrated/`.
- Persist the selected project list on the host (`listSelected` / `saveSelection` in `weekpane/recent.json`) so reopening WeekPane restores every selected project, including projects added through multi-folder picking. An older `recent.json` without a selection keeps restoring the single most recent project, and hosts that predate the two methods fall back to the previous same-session behaviour.
- Let the author filter match multiple literal author names or emails separated by `、`, `,`, `;` or `|` (OR semantics via repeated `--author` with `--fixed-strings`), and persist it as `authorFilter` in `weekpane/recent.json` through `getAuthorFilter` / `saveAuthorFilter`. An older `recent.json` without the field still boots with the primary repo's `git config user.name`, while an explicit empty filter survives restarts as all authors.
- Make the workflow canvas calmer and less cramped: more padding and vertical rhythm inside every node, a tinted card header and sidebar rail, a softer dot grid, wider columns and gaps, a two-line empty-state paragraph, concise single-project step summaries, and an output input port that follows the generator's outgoing port so the final wire stays level as either card grows.
- Add a persistent schedule pool (`排期池`) workspace backed by the synced `weekpane_schedule_docs` / `weekpane_schedule_items` tables. Import Excel/CSV, text/Markdown, PDF and images (Windows local OCR) or paste text; every import is parsed into an editable preview before the user confirms it. Documents and items can then be searched, filtered by active/archived, renamed, edited inline, added, deleted, archived/restored, and removed; duplicate content is flagged by hash in the preview.
- Decide "my part" from the saved author filter (for example `念前、陈亮衡`) plus self phrases, with a per-item `mineOverride` (`1` force mine, `-1` force not, `0` auto) that wins over automatic matching. Saving a new author filter recomputes existing items unless overridden.
- Generate weekly 「下周计划」 from the schedule pool independently of Git-evidenced completed work. The workflow node lists `matched` candidates for the target next week (selected by default on first entry) and collapsed `pending` items without week dates (not selected by default); `generate` accepts `scheduleItemIds` (up to 24), validates `planRefs`, and deterministically appends any selected item the model omits. The plan appears in the company brief, full archive, HTML note and paste-ready copy without internal `P` references, and weekly records store a `planItems` snapshot so reopening history restores the original selection. Daily reports still never carry a plan.
- Support importing and storing schedule documents up to 20 MB, 400 items per document and 400,000 raw characters; legacy `.xls` is rejected with a hint to save as `.xlsx`.

## 0.4.0 - 2026-12-23

- Add daily reports: pick a day (with or without Git projects), combine the day's commits with required manual notes such as meeting requirements, legacy problems and proposed solutions, and save the result.
- Treat every non-empty line in 「必须包含」 as a required point. The host validates `sourceRefs` (`M1...`) and appends any point the model leaves out to both the full report and the short brief, so manual information cannot be silently dropped.
- Add weekly integration of daily reports: daily reports inside the selected period are listed, selected by default, and can be toggled individually for weekly generation. The host reads the current edited daily Markdown, validates `D1...` references, and fills missing daily points.
- Replace the 20-record `reports.json` list with a per-file report library under `weekpane/library/`; legacy records in `reports.json` migrate automatically into `library/` and the old file is kept as `reports.legacy.json`.
- Add a report-library workspace with all/weekly/daily filters, folder and keyword filtering, sorting, pinning, editable title/folder/tags, safe Markdown preview, and Markdown autosave through `updateReportMeta` / `saveReportDraft`.
- Persist the editable company brief (`briefBody`) alongside the full Markdown draft; old records without it derive the brief from validated sections.
- Daily exports to the vault are tagged `日报` instead of `周报`; HTML note frontmatter, unique naming and the 512 KiB limit stay host-owned.
- Replace the setup-rail/report-pane split with a node canvas workflow: `01 输入范围` → `02 内容补充` → `03 生成` → `04 产物` on a dot-grid stage, connected by SVG bezier wires measured from live node rectangles. The left flow rail compresses to a 60 px icon track, turns into a top step bar under 760 px, and each step scrolls the canvas to its node. During generation all three wires animate, the generator and output nodes enter a running state, and the generator shows inline progress; the topbar keeps only evidence/rescan actions, with the single generate button inside node 03. The report library keeps its compact list/detail layout, and the topbar keeps the 周报 / 日报 / 报告库 tabs.
- Fix the custom weekly range fields overflowing node 01: the start/end date inputs now stack in two labelled rows inside the narrow source node, so Chrome's intrinsic date-input width can no longer push the second input past the card into node 02 or the gap between nodes.
- Remove 「明日计划」 from daily reports: the daily prompt/schema no longer asks for `nextSteps` or plan sections, the host clears `nextSteps` and plan-headed sections from daily results, daily fallbacks only contain completed work, meetings/requirements/solutions and risks, and daily Markdown/HTML exports omit the plan section. Existing daily library records are sanitized when loaded or saved, and their legacy `## 明日计划` section is ignored when merging into a weekly report. Weekly reports keep their 「下周计划」.
- Replace ad-hoc typography with a fixed 7-step type scale (`12/13/14/16/20/24/32px`): UI copy uses sans-serif, report titles/lede use serif, metadata is never below `12px`, and all non-zero letter spacing is removed.
- Add a prominent 「一键复制」 action to the daily document and full weekly archive output toolbar. It copies paste-ready plain text (title, summary, sections, risks/next-week plan and numbered items) without Markdown syntax, metadata bullets, evidence markers or the evidence index; edits in the Markdown source are reflected immediately. The company brief keeps its dedicated 「复制整段」 action.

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

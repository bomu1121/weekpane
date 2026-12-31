# Host integration contract

WeekPane is not a self-contained web app. The iframe renders the workbench, but all Git access, model calls and report persistence are performed by Wensu through a narrow host RPC. This document is the compatibility contract between the two repositories.

## Fixed identifiers

| Field | Value |
| --- | --- |
| Plugin id | `weekpane.workbench` |
| Plugin version | `0.3.x` for the unified pane protocol |
| API version | `2` |
| Minimum Wensu version | `0.1.0` |
| Panel id | `workbench` |
| Panel context | `workbench` |
| Panel capabilities | `week.read`, `week.ai`, `week.archive` |
| Panel entry | `index.html` under `site/` |
| Permissions | `git:read`, `ai:use`, `notes:write:week` |

Changing any of these values requires a coordinated host change. The host rejects unknown capabilities and capabilities whose permissions were not granted.

## Host adapter files

In the Wensu repository, the adapter is split across:

| File | Responsibility |
| --- | --- |
| `src-tauri/src/weekpane.rs` | Git validation/scanning, evidence generation, AI call, report history, schedule-pool parsing/storage and next-week plan candidates |
| `src-tauri/src/lib.rs` | `weekpane_rpc`, `weekpane_pick_repo` and `weekpane_pick_schedule_files` Tauri commands |
| `src/lib/api.ts` | Frontend wrappers for the Tauri commands |
| `src/lib/pluginCapabilities.ts` | `week.read` / `week.ai` / `week.archive` capability registry: permissions, method allow-list, transport |
| `src/components/PluginPanelHost.vue` | Generic `pane:` iframe bridge, capability validation, permission checks |
| `src/views/WeekPaneView.vue` | `/weekpane` route and panel lookup by `week.read` or legacy context |
| `src/components/PluginPaneBoot.vue` | Generic first-paint skeleton for capability panels |

Do not copy host Rust code into this repository. Keep this document and the host implementation in sync.

## Message protocol

The site talks to its parent window, never directly to Tauri IPC. WeekPane 0.2 uses the same protocol as every capability panel.

Plugin to host:

```ts
window.parent.postMessage({ type: 'pane:ready' }, '*')
window.parent.postMessage({ type: 'pane:painted' }, '*')
window.parent.postMessage({
  type: 'pane:rpc',
  id,
  capability: 'week.read' | 'week.ai' | 'week.archive',
  method,
  params,
}, '*')
window.parent.postMessage({ type: 'pane:close' }, '*')
```

Host to plugin:

```ts
{ type: 'pane:rpc-result', id, ok: true, result }
{ type: 'pane:rpc-result', id, ok: false, error }
{ type: 'pane:theme', theme: string, mode: 'light' | 'dark', tokens: Record<string, string> }
{ type: 'pane:active', active: boolean }
```

The host must validate that the message came from the WeekPane iframe, that the plugin is enabled, that the capability is declared in the panel manifest, and that the required permissions are granted.

Theme tokens are the host shell variables copied by `PluginPanelHost.vue`: `--blue`, `--gold`, `--gold-soft`, `--gold-line`, `--warning-ink`, `--green`, `--red`, `--serif`, `--mono`, `--scrollbar-thumb`, `--scrollbar-thumb-hover`, `--shell-canvas`, `--shell-sidebar-bg`, `--shell-rail-bg`, `--shell-surface`, `--shell-ink`, `--shell-ink-2`, `--shell-ink-3`, `--shell-border`, `--shell-border-light`, `--shell-border-strong`, `--shell-hover`, `--shell-pressed`, `--shell-selected`, plus `--sans` / `--shell-font`. The plugin applies them with `applyThemeTokens()` from `src/lib/wensu-pane.ts`.

## Capabilities and RPC methods

| Capability | Method | Permission | Purpose |
| --- | --- | --- | --- |
| `week.read` | `listRecent` | `git:read` | Return recently inspected repositories |
| `week.read` | `listSelected` | `git:read` | Return the persisted project selection (`string[]`), independent of the loopback origin |
| `week.read` | `saveSelection` | `git:read` | Persist the project selection (`paths: string[]`, 0–8 entries, trimmed and de-duplicated) |
| `week.read` | `getAuthorFilter` | `git:read` | Return the persisted author filter (`string` or `null` when never saved) |
| `week.read` | `saveAuthorFilter` | `git:read` | Persist the author filter (`author: string`), normalising up to 200 characters into `、`-joined literal names/emails |
| `week.read` | `inspect` | `git:read` | Validate one directory and return repo/branch metadata |
| `week.read` | `pickRepos` | `git:read` | Open the native multi-folder picker and return every selected project path |
| `week.read` | `pickRepo` | `git:read` | Legacy single-folder picker kept for older plugin builds |
| `week.read` | `scan` | `git:read` | Scan all selected projects and merge their local/remote branches into one evidence set |
| `week.read` | `pickScheduleFiles` | `git:read` | Open the native multi-file picker for schedule documents and return every selected path |
| `week.read` | `previewScheduleImport` | `git:read` | Parse schedule files (`paths`) or pasted `text` into editable preview documents and items without saving |
| `week.read` | `listScheduleSources` | `git:read` | List saved schedule documents with item/mine counts and duplicate hash metadata |
| `week.read` | `getScheduleSource` | `git:read` | Return one schedule document and all of its items |
| `week.read` | `saveScheduleSource` | `git:read` | Persist a confirmed schedule document and its edited items in one transaction |
| `week.read` | `updateScheduleSource` | `git:read` | Edit a document's title, week scope or active/archived status |
| `week.read` | `deleteScheduleSource` | `git:read` | Delete a schedule document and its items; saved report snapshots are untouched |
| `week.read` | `createScheduleItem` | `git:read` | Add one manual schedule item to a document |
| `week.read` | `updateScheduleItem` | `git:read` | Edit one item, including `mineOverride` |
| `week.read` | `deleteScheduleItem` | `git:read` | Delete one item |
| `week.read` | `listNextWeekPlanCandidates` | `git:read` | Return `matched` / `pending` schedule items for the next-week window of a report range |
| `week.read` | `listReports` | `git:read` | List saved report summaries |
| `week.read` | `loadReport` | `git:read` | Restore one full report record |
| `week.read` | `deleteReport` | `git:read` | Delete one saved report |
| `week.read` | `saveReportDraft` | `git:read` | Persist edited Markdown and/or the company brief draft (`markdown?`, `briefBody?`) |
| `week.read` | `updateReportMeta` | `git:read` | Update title, folder, tags and pinned state in the report library |
| `week.ai` | `generate` | `git:read` + `ai:use` | Scan commits, read required points and selected daily reports, call the configured model |
| `week.archive` | `listFolders` | `git:read` + `notes:write:week` | Return note folders inside the current vault |
| `week.archive` | `saveArchive` | `git:read` + `notes:write:week` | Write one generated archive into a selected vault folder |

`week.ai` intentionally contains only `generate`; the plugin never holds an API key. The host allow-list is defined in `src/lib/pluginCapabilities.ts`, not in this repository.

## Scan contract

The host validates the selected directory, resolves the Git worktree, and scans with the equivalent of:

```text
git log --branches --remotes --date-order --source --numstat
```

Important boundaries:

- `refs/stash` must not be included.
- The maximum is 8 selected projects, 6,000 commits and 16 MiB of Git output per repository.
- The model prompt receives repository name and commit evidence, not the absolute worktree path.
- Every model item that claims completion or risk must reference a valid `E1...En` evidence id or a valid required-source id (`M1...` for manual points, `D1...` for points extracted from selected daily reports).
- Manual points come from non-empty lines in `extraContext` and are independent of Git evidence. The host deterministically appends any uncovered `M` / `D` point to both `sections` and `briefGroups`, so the mandatory information is preserved even when the model omits its `sourceRefs`.
- Invalid or unsourced items are dropped. If no valid section remains, the host returns a conservative draft that merges Git evidence and all required points, with a warning.

### Multi-project request and response

`scan` and `generate` accept both `paths: string[]` and the legacy single `path: string`. A non-empty `paths` array wins; paths are trimmed, compared case-insensitively with `/` and `\` normalized, and duplicate entries are removed. The limit is 8 projects. `pickRepos` returns `string[]` from one native multi-folder dialog; the plugin inspects the returned directories in order, skips duplicates, reports invalid folders, and scans all valid projects into one report. `pickRepo` is the legacy single-directory command.

### Selection persistence

The bundled panel is served from a loopback port that changes on every app launch, so the iframe origin cannot keep `localStorage` across restarts. The host persists the selected project paths in `%APPDATA%\com.yebian.notes\weekpane\recent.json` (`selection: string[]`) and exposes them through `listSelected` / `saveSelection`:

- `listSelected` returns the stored paths in selection order. A `recent.json` written by an older host has no `selection` field; it falls back to the single most recent project, matching the previous behaviour. An explicit empty list is returned as `[]` and is not replaced by `recent[0]`.
- `saveSelection` trims paths, drops blanks, de-duplicates case-insensitively with `/` and `\` normalised, rejects control characters, paths longer than 4,096 chars and lists over 8 entries, then rewrites `recent.json` in the same shape as `touch_recent` does. Other `recent.json` fields are preserved.
- The plugin calls `saveSelection` whenever the selection changes (add, multi-pick, remove, restore from a report). If the host does not implement the two methods, the plugin catches the RPC error and keeps the previous same-session `localStorage` behaviour.
- On boot, another project that temporarily fails `inspect` is skipped in this window but stays in the persisted selection so the next launch retries it.

### Author filter persistence and matching

`scan` and `generate` take one `author` string. The host splits it on `、`, `,`, `，`, `;`, `；` and `|`, trims and case-insensitively de-duplicates the terms, then passes each term as one `--author=<term>` argument together with `--fixed-strings`. Terms are matched literally against the Git author name or email, and multiple terms are ORed; an empty filter scans every author.

The workbench persists the filter in `recent.json` (`authorFilter: string`) through `getAuthorFilter` / `saveAuthorFilter`:

- `getAuthorFilter` returns `null` when `recent.json` has no saved filter yet (an older host/file), so the plugin keeps booting with the primary repo's `git config user.name`; it returns `""` for an explicit all-authors choice.
- `saveAuthorFilter({ author })` accepts up to 200 characters with no control characters, rejects a non-empty filter that contains only separators, normalises the result with `、`, and writes it back without disturbing `repos` or `selection`.
- The plugin calls `saveAuthorFilter` when the user edits the author field (including 「使用当前作者」) and restores the saved value on boot. Auto-filled defaults, adding/removing projects and opening history records do not overwrite the saved preference. If the host predates the two methods, the plugin catches the error and keeps the old auto-fill behaviour.

### Schedule pool and next-week plan contract

The schedule pool is a long-lived, user-curated store of official schedule documents: independent of Git evidence and separate from completed work. The host stores it in `yebian.sqlite`:

- `weekpane_schedule_docs`: `id`, `created_at`, `updated_at`, `title`, `source_kind` (`excel` / `csv` / `image` / `text` / `pdf` / `markdown`), `file_name`, `content_hash`, `week_scope`, `status` (`active` / `archived`), `raw_text`, `stored_file`.
- `weekpane_schedule_items`: `id`, `doc_id`, `created_at`, `updated_at`, `sort_order`, `task`, `project`, `module`, `owner`, `week_start`, `week_end`, `week_label`, `status` (`candidate` / `confirmed` / `excluded`), `mine`, `mine_override`, `source_ref`, `raw_text`, `note`.

Both tables are registered in the host sync registry and participate in row-level LWW sync. `mine_override` is `1` (force mine), `-1` (force not mine) or `0` (automatic), and takes precedence over automatic matching in import, create, update, candidate listing and author-filter recomputation.

Import is two-phase. `pickScheduleFiles` returns absolute paths from one native multi-file dialog. `previewScheduleImport({ paths?, text?, title?, weekScope? })` parses the files or pasted text in memory and returns `ScheduleImportPreview { docs, errors, authorTerms }`; each doc carries `sourceKind`, `fileName`, `title`, `rawText`, `weekScope`, `contentHash`, `sourcePath`, `duplicateOf`, `warnings` and editable `items`. Nothing is stored until `saveScheduleSource` receives the confirmed document and its edited items. `updateScheduleSource`, `createScheduleItem`, `updateScheduleItem` and `deleteScheduleItem` maintain the pool afterwards; archiving a document excludes it from candidates without deleting its history.

Supported import formats:

- `.xlsx` / `.xlsm`: built-in OOXML parser (shared strings, inline strings, dates, merged cells). Legacy `.xls` is rejected with a message to save as `.xlsx`.
- `.csv` / `.tsv`, `.txt`, `.md` / `.markdown`: delimited/text table parsing; Markdown tables and plain lines are accepted.
- `.pdf`: text extraction (`pdf_extract`).
- `.png` / `.jpg` / `.jpeg` / `.webp` / `.bmp` / `.gif`: Windows local OCR (`production::local_ocr_frame()`); the result is best-effort and meant to be reviewed and corrected in the preview.

Limits: 20 MB per file, 400 items per document, 400,000 raw characters per document, 2,000 rows × 60 columns per grid. Duplicate content is detected by SHA-256 of the source bytes and surfaced as `duplicateOf` in the preview, not blocked.

“My part” reuses the saved author filter: `authorFilter` terms are matched literally (case-insensitive) against `owner`, or against `rawText` when `owner` is empty, and phrases such as 「我负责」/「我参与」/「我主导」/「我跟进」/「我配合」also count. Saving a new author filter recomputes `mine` for existing items, but `mineOverride` still wins.

`listNextWeekPlanCandidates({ since, until })` derives the target next week from the weekly report range. Only items in `active` documents with `status != excluded` and effective `mine` are considered: items whose `[week_start, week_end]` overlaps the target week are returned under `matched`; items without week dates are returned under `pending`. The host also returns `targetStart`, `targetEnd` and the current `authorTerms`.

The merged `ScanResult` keeps the first project in `path`, `name`, `branch`, `head`, `author`, `email` and `branches` for compatibility. Aggregated fields (`commits`, `authors`, `additions`, `deletions`, `active_days`, `total`, `scanned_branches`) cover every selected project. `name` becomes `repo-a + repo-b`, and `repos: RepoScan[]` keeps each project's path, name, branch, head, authors, branch list and totals.

Each `CommitEvidence` now carries:

```ts
key: string       // "<repoPath>::<hash>", stable across projects
repo: string
repoPath: string
```

`EvidenceRef` carries `key`, `repo` and `hash`. The model still sees `E1...En`; the host maps each id back to the composite key. `excluded` accepts either a legacy hash or the composite key so old history remains usable.

### Daily and weekly-union request fields

`generate` additionally accepts:

```ts
{
  kind?: 'weekly' | 'daily'          // omitted/legacy = weekly
  reportDate?: string                // YYYY-MM-DD for daily
  dailyIds?: string[]                // weekly: saved daily reports to merge
  scheduleItemIds?: string[]         // weekly: selected schedule-pool items for 下周计划
}
```

For a daily report, `reportDate` normalizes the scan window to that local day. A daily report may omit Git paths when `extraContext` contains at least one required point; the host writes an empty scan snapshot named `手动记录`. For a weekly report, `dailyIds` loads the stored daily records (maximum 31), rejects IDs that are missing or not daily reports, extracts bullet points from each daily's current Markdown (falling back to structured items when no Markdown exists), and injects them as `D1...` required points plus a bounded digest. Daily reports can be reopened and edited in the library before regenerating the weekly report.

For a weekly report, `scheduleItemIds` selects schedule-pool items for the 「下周计划」 section (up to 24). The prompt keeps 【下周排期】 separate from Git-evidenced completed work; model `planRefs` are validated, and any selected item the model omits is appended deterministically so plans are not silently dropped. A weekly report can be generated with schedule items alone and no Git commits (the placeholder scan is named `排期计划`). Daily reports ignore `scheduleItemIds` and never carry a plan section.

## Generate result contract

`GenerateResult.report` carries both output shapes:

- `briefGroups`: 1-4 business columns (for example `算力后台` and `算力前台`), each with short completed items. Items carry `evidenceIds` for Git evidence and/or `sourceRefs` (`M1...`, `D1...`) for manual or daily-merged material; items with neither are dropped.
- `brief`: compatibility mirror derived from `briefGroups`; legacy records without groups fall back to `brief` and then validated `sections`.
- `sections` / `risks` / `nextSteps`: the full archive. `sections` must be non-empty after evidence validation or generation falls back to the local draft. `nextSteps`（下周计划）is weekly-only and comes from the schedule pool and selected `scheduleItemIds`, never from Git completion items; items may carry `planRefs` pointing at schedule items. Daily prompts omit `nextSteps`, the host clears daily `nextSteps` and plan-headed sections after parsing/fallback, and legacy daily records have `## 明日计划` stripped when loaded, saved or merged into a weekly report.
- The company brief appends 「下周计划」 at the end, and the full archive / HTML note / paste-ready text include the same plan items. Internal `P`-style `planRefs` are for the workbench source chips and are not rendered into exported Markdown, HTML or copied text.
- Any required point not covered by the model is appended under a deterministic heading (`会议、需求与方案` / `会议、决策与补充` / `日报整合`) with `sourceRefs`. Older history records may contain neither `briefGroups` nor `brief`; the panel derives them from validated sections.

The plugin renders `briefGroups` as multiple `栏目` blocks with `1、2、3` numbering inside each block. The textarea contains the complete copy-ready text, so the user can rename columns or edit items without a second merge step. The full archive renders as Markdown or as a `.md` HTML note with frontmatter `tags: [格式/HTML]`. Saving sends `parent`, `title`, `format` and the generated body; the host owns frontmatter, id, file naming and writes only inside the current vault.

### Archive write contract

`saveArchive` accepts:

```ts
{ parent: string, title: string, format: 'html' | 'markdown', kind?: 'weekly' | 'daily', content: string }
```

The host must:

- resolve `parent` relative to the current vault and require an existing note folder; an empty string means the vault root;
- strip any caller frontmatter, generate `id` / `标题` / `创建日期`, and add `格式/HTML` + `日报`/`周报` tags for HTML or `日报`/`周报` for Markdown according to `kind`;
- reject bodies over 512 KiB, empty bodies, and HTML that does not contain an `<html` document;
- create a new `.md` file with a unique name (` 2`, ` 3`, …), never overwrite an existing note;
- run the incremental index update before returning `{ relPath, id }`.

## History contract

The host stores reports in the user database (`yebian.sqlite`) table `weekpane_reports`: `id` is the primary key, `created_at` / `updated_at` / `title` / `kind` / `report_date` / `folder` / `pinned` are summary columns, and `record_json` carries the full `ReportRecord`. The table is registered in the host sync registry (`SYNCED_TABLES`), so records, draft edits, organization metadata and deletes synchronize with row-level LWW (deletes use tombstones).

On first open after upgrading, legacy records in `reports.json` and per-file records under `%APPDATA%\com.yebian.notes\weekpane\library\` are migrated into `weekpane_reports`; readable legacy files are retained as `reports.legacy.json` and `library.migrated/`. Migration is marked in the local `weekpane_meta` table and runs once, so deleting a report cannot be undone by leftover files.

One record contains:

- id, createdAt, updatedAt, title
- selected project paths/names and scan window (`scan.repos` is authoritative; `repoPath` / `repoName` remain the first project for old records)
- author, merge/bot filters, tone, extra context
- kind (`weekly` / `daily`), report date for dailies, and `dailyIds` merged into a weekly report
- `planItems`: snapshot of the schedule-pool items used for a weekly report's 「下周计划」 at generation time; deleted or later-edited schedule documents do not rewrite history
- library organization: `folder` (default `待整理`), `tags`, `pinned`
- excluded commit hashes or `repoPath::hash` keys
- full `ScanResult`
- full `GenerateResult`
- edited Markdown draft and optional `briefBody` company-brief draft

Limits:

- 2,000,000 characters per Markdown draft
- report library is not truncated to 20 records; rows are listed/sorted dynamically
- selected daily reports per weekly generation: 31

Report history participates in Wensu sync. Concurrent edits to the same report are last-writer-wins at row granularity (the losing version is archived by the host in `sync_conflicts`); first sync uses `updatedAt`. `weekpane/recent.json` remains the host-local recent-repository list and project selection (machine-specific filesystem paths, not synchronized).

## Compatibility checklist

Before publishing a WeekPane release, verify the target Wensu build has:

1. `apiVersion 2` manifest support, including `minAppVersion`.
2. A panel with `context: "workbench"` and `capabilities: ["week.read", "week.ai", "week.archive"]`.
3. The `week.read` / `week.ai` / `week.archive` registry entries in `src/lib/pluginCapabilities.ts`.
4. Both Tauri commands registered.
5. Permission mapping for `git:read`, `ai:use` and `notes:write:week`.
6. `pane:theme` / `pane:active` / `pane:rpc-result` messages.
7. Selection and author-filter persistence commands (`listSelected`, `saveSelection`, `getAuthorFilter`, `saveAuthorFilter`).
8. Schedule-pool commands (`pickScheduleFiles` via `weekpane_pick_schedule_files`, `previewScheduleImport`, `saveScheduleSource`, `listScheduleSources`, `getScheduleSource`, `updateScheduleSource`, `deleteScheduleSource`, `createScheduleItem`, `updateScheduleItem`, `deleteScheduleItem`, `listNextWeekPlanCandidates`) and synced tables `weekpane_schedule_docs` / `weekpane_schedule_items`.
9. Report history commands (`listReports`, `loadReport`, `deleteReport`, `saveReportDraft`, `updateReportMeta`).
10. ZIP installation support if the release is distributed through the plugin page.

Record the tested Wensu commit/tag in the GitHub release notes. The plugin repository alone cannot prove host compatibility.

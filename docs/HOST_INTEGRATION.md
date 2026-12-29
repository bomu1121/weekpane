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
| `src-tauri/src/weekpane.rs` | Git validation/scanning, evidence generation, AI call, history persistence |
| `src-tauri/src/lib.rs` | `weekpane_rpc` and `weekpane_pick_repo` Tauri commands |
| `src/lib/api.ts` | Frontend wrappers for the two commands |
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
| `week.read` | `inspect` | `git:read` | Validate one directory and return repo/branch metadata |
| `week.read` | `pickRepos` | `git:read` | Open the native multi-folder picker and return every selected project path |
| `week.read` | `pickRepo` | `git:read` | Legacy single-folder picker kept for older plugin builds |
| `week.read` | `scan` | `git:read` | Scan all selected projects and merge their local/remote branches into one evidence set |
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
}
```

For a daily report, `reportDate` normalizes the scan window to that local day. A daily report may omit Git paths when `extraContext` contains at least one required point; the host writes an empty scan snapshot named `手动记录`. For a weekly report, `dailyIds` loads the stored daily records (maximum 31), rejects IDs that are missing or not daily reports, extracts bullet points from each daily's current Markdown (falling back to structured items when no Markdown exists), and injects them as `D1...` required points plus a bounded digest. Daily reports can be reopened and edited in the library before regenerating the weekly report.

## Generate result contract

`GenerateResult.report` carries both output shapes:

- `briefGroups`: 1-4 business columns (for example `算力后台` and `算力前台`), each with short completed items. Items carry `evidenceIds` for Git evidence and/or `sourceRefs` (`M1...`, `D1...`) for manual or daily-merged material; items with neither are dropped.
- `brief`: compatibility mirror derived from `briefGroups`; legacy records without groups fall back to `brief` and then validated `sections`.
- `sections` / `risks` / `nextSteps`: the full archive. `sections` must be non-empty after evidence validation or generation falls back to the local draft. `nextSteps`（下周计划）is weekly-only: daily prompts omit it, the host clears daily `nextSteps` and plan-headed sections after parsing/fallback, and legacy daily records have `## 明日计划` stripped when loaded, saved or merged into a weekly report.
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

The host writes:

```text
%APPDATA%\com.yebian.notes\weekpane\library\<report-id>.json
```

On first open after upgrading from ≤0.3.2, records in `reports.json` are migrated into `library/` one file per report; the old file is retained as `reports.legacy.json`.

One record contains:

- id, createdAt, updatedAt, title
- selected project paths/names and scan window (`scan.repos` is authoritative; `repoPath` / `repoName` remain the first project for old records)
- author, merge/bot filters, tone, extra context
- kind (`weekly` / `daily`), report date for dailies, and `dailyIds` merged into a weekly report
- library organization: `folder` (default `待整理`), `tags`, `pinned`
- excluded commit hashes or `repoPath::hash` keys
- full `ScanResult`
- full `GenerateResult`
- edited Markdown draft and optional `briefBody` company-brief draft

Limits:

- 2,000,000 characters per Markdown draft
- report library is not truncated to 20 records; files are listed/sorted dynamically
- selected daily reports per weekly generation: 31

History is local-only and is not synchronized by Wensu. `recent.json` in the same directory remains a separate recent-repository list.

## Compatibility checklist

Before publishing a WeekPane release, verify the target Wensu build has:

1. `apiVersion 2` manifest support, including `minAppVersion`.
2. A panel with `context: "workbench"` and `capabilities: ["week.read", "week.ai", "week.archive"]`.
3. The `week.read` / `week.ai` / `week.archive` registry entries in `src/lib/pluginCapabilities.ts`.
4. Both Tauri commands registered.
5. Permission mapping for `git:read`, `ai:use` and `notes:write:week`.
6. `pane:theme` / `pane:active` / `pane:rpc-result` messages.
7. Report history commands (`listReports`, `loadReport`, `deleteReport`, `saveReportDraft`).
8. ZIP installation support if the release is distributed through the plugin page.

Record the tested Wensu commit/tag in the GitHub release notes. The plugin repository alone cannot prove host compatibility.

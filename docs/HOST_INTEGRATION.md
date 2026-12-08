# Host integration contract

WeekPane is not a self-contained web app. The iframe renders the workbench, but all Git access, model calls and report persistence are performed by Wensu through a narrow host RPC. This document is the compatibility contract between the two repositories.

## Fixed identifiers

| Field | Value |
| --- | --- |
| Plugin id | `weekpane.workbench` |
| Plugin version | `0.2.x` for the unified pane protocol |
| API version | `2` |
| Minimum Wensu version | `0.1.0` |
| Panel id | `workbench` |
| Panel context | `workbench` |
| Panel capabilities | `week.read`, `week.ai` |
| Panel entry | `index.html` under `site/` |
| Permissions | `git:read`, `ai:use` |

Changing any of these values requires a coordinated host change. The host rejects unknown capabilities and capabilities whose permissions were not granted.

## Host adapter files

In the Wensu repository, the adapter is split across:

| File | Responsibility |
| --- | --- |
| `src-tauri/src/weekpane.rs` | Git validation/scanning, evidence generation, AI call, history persistence |
| `src-tauri/src/lib.rs` | `weekpane_rpc` and `weekpane_pick_repo` Tauri commands |
| `src/lib/api.ts` | Frontend wrappers for the two commands |
| `src/lib/pluginCapabilities.ts` | `week.read` / `week.ai` capability registry: permissions, method allow-list, transport |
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
  capability: 'week.read' | 'week.ai',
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
| `week.read` | `pickRepo` | `git:read` | Open the native folder picker in the host |
| `week.read` | `scan` | `git:read` | Scan all local/remote branches in a bounded time window |
| `week.read` | `listReports` | `git:read` | List saved report summaries |
| `week.read` | `loadReport` | `git:read` | Restore one full report record |
| `week.read` | `deleteReport` | `git:read` | Delete one saved report |
| `week.read` | `saveReportDraft` | `git:read` | Persist the edited Markdown draft for one report |
| `week.ai` | `generate` | `git:read` + `ai:use` | Re-scan real commits, build evidence, call the configured model |

`week.ai` intentionally contains only `generate`; the plugin never holds an API key. The host allow-list is defined in `src/lib/pluginCapabilities.ts`, not in this repository.

## Scan contract

The host validates the selected directory, resolves the Git worktree, and scans with the equivalent of:

```text
git log --branches --remotes --date-order --source --numstat
```

Important boundaries:

- `refs/stash` must not be included.
- The maximum is 6,000 commits and 16 MiB of Git output.
- The model prompt receives repository name and commit evidence, not the absolute worktree path.
- Every model item that claims completion or risk must reference a valid `E1...En` evidence id.
- Invalid items are dropped. If no valid section remains, the host returns a local evidence draft and a warning.

## History contract

The host writes:

```text
%APPDATA%\com.yebian.notes\weekpane\reports.json
```

One record contains:

- id, createdAt, updatedAt, title
- repository path/name and scan window
- author, merge/bot filters, tone, extra context
- excluded commit hashes
- full `ScanResult`
- full `GenerateResult`
- edited Markdown draft

Limits:

- 20 most recent reports
- 2,000,000 characters per Markdown draft

History is local-only and is not synchronized by Wensu. `recent.json` in the same directory remains a separate recent-repository list.

## Compatibility checklist

Before publishing a WeekPane release, verify the target Wensu build has:

1. `apiVersion 2` manifest support, including `minAppVersion`.
2. A panel with `context: "workbench"` and `capabilities: ["week.read", "week.ai"]`.
3. The `week.read` / `week.ai` registry entries in `src/lib/pluginCapabilities.ts`.
4. Both Tauri commands registered.
5. Permission mapping for `git:read` and `ai:use`.
6. `pane:theme` / `pane:active` / `pane:rpc-result` messages.
7. Report history commands (`listReports`, `loadReport`, `deleteReport`, `saveReportDraft`).
8. ZIP installation support if the release is distributed through the plugin page.

Record the tested Wensu commit/tag in the GitHub release notes. The plugin repository alone cannot prove host compatibility.

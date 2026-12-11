# Architecture

WeekPane is an output-first workbench rendered inside a sandboxed plugin panel. The default view is a compact setup rail plus two output tabs; commit evidence is a drawer, not a permanent third column.

## Runtime flow

```text
Wensu main window
  └─ PluginPanelHost.vue
      └─ sandboxed iframe
          └─ WeekPane (Preact)
              ├─ SetupPane      project list (up to 8), range, advanced filters, history
              ├─ ReportPane     company brief / full archive + Markdown editor
              └─ EvidencePane   commits grouped by day or branch (on demand)

WeekPane --pane:rpc (week.read/week.ai/week.archive)--> PluginPanelHost
                                              --capability registry--> weekpane_rpc
                                                                       ├─ git CLI
                                                                       ├─ production::clients::chat
                                                                       └─ weekpane/reports.json
```

The iframe never receives a shell, Tauri IPC, or arbitrary filesystem access. It receives only scan results, report records and theme tokens.

## Frontend modules

| File | Responsibility |
| --- | --- |
| `src/App.tsx` | State orchestration, scanning, generation, output mode, history open/delete, draft autosave |
| `src/components/SetupPane.tsx` | Project list (append/remove, main repo), time range; author/filters/tone/history collapsed under disclosure rows |
| `src/components/ReportPane.tsx` | Company brief editor and full archive preview/export actions |
| `src/components/EvidencePane.tsx` | Commit evidence grouped by day/branch, search, exclusion |
| `src/lib/wensu-pane.ts` | Zero-dependency host SDK: `pane:` ready/painted/rpc/theme/active |
| `src/lib/transport.ts` | Capability selection (`week.read` / `week.ai` / `week.archive`), theme application, fixture switch |
| `src/lib/report.ts` | Company brief, Markdown and HTML-note rendering |
| `src/lib/dates.ts` | Last week/this week/7-day/custom ranges and week numbers |
| `src/types.ts` | Host/plugin wire types |
| `src/lib/mock.ts` | Fixture data for standalone visual previews |

## State rules

- A new scan clears the current generated result but does not delete saved history.
- The project list is append-only by default; the first project is the main repo, duplicate paths update in place, and one scan merges every selected repo into the same evidence set.
- Opening a history record restores the saved scan snapshot, result, exclusions and Markdown without re-scanning.
- Excluding or including a commit invalidates the current generated result; the user must generate again.
- The generated Markdown is saved immediately. Later manual edits are debounced by 700 ms.
- If draft saving fails, the generated report remains on screen and the user sees a warning.
- Archive saving only writes on explicit click. The panel lists folders from the host, remembers the last folder/format locally, and shows the returned relative path. The host strips caller frontmatter, generates id/title/date/tags, and picks a unique filename.

## Visual system

The workbench uses host-provided CSS variables from `pane:theme` when embedded and static fallback tokens when previewed standalone. `applyThemeTokens()` copies the host variables onto `<html>` and sets `data-theme` / `data-mode`. The first screen is intentionally narrow in scope: project + period on the left, one output card in the middle. “公司周报” is the primary copy-ready artifact; “完整归档” is for local notes and keeps evidence chips. The evidence pane opens only on demand, so it no longer consumes a permanent third column.

## Protocol boundary

`src/lib/wensu-pane.ts` is copied from `D:\Develop\yebian\plugin-sdk\wensu-pane.ts`. Do not fork the protocol by hand: update the host SDK and this copy together. The manifest declares `context: "workbench"` and `capabilities: ["week.read", "week.ai", "week.archive"]`; the host owns permissions, method allow-lists and transport.

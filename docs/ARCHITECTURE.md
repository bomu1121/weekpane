# Architecture

WeekPane is a three-column workbench rendered inside a sandboxed plugin panel.

## Runtime flow

```text
Wensu main window
  └─ PluginPanelHost.vue
      └─ sandboxed iframe
          └─ WeekPane (Preact)
              ├─ SetupPane      project, range, filters, history
              ├─ ReportPane     paper-style report and Markdown editor
              └─ EvidencePane   commits grouped by day or branch

WeekPane --pane:rpc (week.read/week.ai)--> PluginPanelHost
                                              --capability registry--> weekpane_rpc
                                                                       ├─ git CLI
                                                                       ├─ production::clients::chat
                                                                       └─ weekpane/reports.json
```

The iframe never receives a shell, Tauri IPC, or arbitrary filesystem access. It receives only scan results, report records and theme tokens.

## Frontend modules

| File | Responsibility |
| --- | --- |
| `src/App.tsx` | State orchestration, scanning, generation, history open/delete, draft autosave |
| `src/components/SetupPane.tsx` | Project, time range, author, filters, tone, recent reports |
| `src/components/ReportPane.tsx` | Paper layout, statistics, report sections, Markdown preview/editor |
| `src/components/EvidencePane.tsx` | Commit evidence grouped by day/branch, search, exclusion |
| `src/lib/wensu-pane.ts` | Zero-dependency host SDK: `pane:` ready/painted/rpc/theme/active |
| `src/lib/transport.ts` | Capability selection (`week.read` / `week.ai`), theme application, fixture switch |
| `src/lib/report.ts` | Structured report to Markdown rendering |
| `src/lib/dates.ts` | Last week/this week/7-day/custom ranges and week numbers |
| `src/types.ts` | Host/plugin wire types |
| `src/lib/mock.ts` | Fixture data for standalone visual previews |

## State rules

- A new scan clears the current generated result but does not delete saved history.
- Opening a history record restores the saved scan snapshot, result, exclusions and Markdown without re-scanning.
- Excluding or including a commit invalidates the current generated result; the user must generate again.
- The generated Markdown is saved immediately. Later manual edits are debounced by 700 ms.
- If draft saving fails, the generated report remains on screen and the user sees a warning.

## Visual system

The workbench uses host-provided CSS variables from `pane:theme` when embedded and static fallback tokens when previewed standalone. `applyThemeTokens()` copies the host variables onto `<html>` and sets `data-theme` / `data-mode`. The report is intentionally paper-like rather than a dashboard: one reading column, serif headings, restrained borders, a week stamp, statistics strip and evidence chips. The evidence column is for verification, not the primary reading path.

## Protocol boundary

`src/lib/wensu-pane.ts` is copied from `D:\Develop\yebian\plugin-sdk\wensu-pane.ts`. Do not fork the protocol by hand: update the host SDK and this copy together. The manifest declares `context: "workbench"` and `capabilities: ["week.read", "week.ai"]`; the host owns permissions, method allow-lists and transport.

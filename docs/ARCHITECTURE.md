# Architecture

WeekPane is an output-first daily/weekly workbench rendered inside a sandboxed plugin panel. The topbar switches between 周报、日报 and 报告库; commit evidence is a drawer, not a permanent third column. The weekly/daily workspaces are laid out as a four-node canvas workflow with a collapsible flow rail on the left.

## Runtime flow

```text
Wensu main window
  └─ PluginPanelHost.vue
      └─ sandboxed iframe
          └─ WeekPane (Preact)
              ├─ WorkflowPane   collapsible flow rail + node canvas (sources, context, generate, output)
              ├─ LibraryPane    unified report library: search/filter, organize, preview/edit Markdown
              └─ EvidencePane   commits grouped by day or branch (on demand)

WeekPane --pane:rpc (week.read/week.ai/week.archive)--> PluginPanelHost
                                              --capability registry--> weekpane_rpc
                                                                       ├─ git CLI
                                                                       ├─ production::clients::chat
                                                                       └─ weekpane/library/<id>.json
```

The iframe never receives a shell, Tauri IPC, or arbitrary filesystem access. It receives only scan results, report records and theme tokens.

## Frontend modules

| File | Responsibility |
| --- | --- |
| `src/App.tsx` | Workspace switching, scanning, daily/weekly generation, daily selection, output mode, draft autosave |
| `src/components/WorkflowPane.tsx` | Canvas workflow: flow rail, four nodes (project/range, required info + daily picker, tone/filters/generate, brief/archive/daily output), measured SVG wires, running and output states |
| `src/components/LibraryPane.tsx` | Unified report library: filters/search/sort, grouping/tags/pin, Markdown preview and autosave editor |
| `src/components/EvidencePane.tsx` | Commit evidence grouped by day/branch, search, exclusion |
| `src/lib/wensu-pane.ts` | Zero-dependency host SDK: `pane:` ready/painted/rpc/theme/active |
| `src/lib/transport.ts` | Capability selection (`week.read` / `week.ai` / `week.archive`), theme application, fixture switch |
| `src/lib/report.ts` | Company brief, daily/weekly Markdown and HTML-note rendering |
| `src/lib/markdownPreview.ts` | Escaped, dependency-free Markdown preview for report library |
| `src/lib/dates.ts` | Last week/this week/7-day/custom ranges, daily range, labels |
| `src/types.ts` | Host/plugin wire types |
| `src/lib/mock.ts` | Fixture data for standalone visual previews |

## State rules

- A new scan clears the current generated result but does not delete saved library records.
- Canvas wires are derived from live node rectangles and a `ResizeObserver` on the stage and nodes; the wire SVG sits in a clipped layer and never contributes to the stage's scroll size, so result height changes cannot feed back into the layout.
- Every non-empty line in 「必须包含」 is a required point. The host validates `sourceRefs` and appends any uncovered point to both the full report and the short brief.
- Weekly daily-report selection defaults to all daily reports whose date falls in the period; opening a historical weekly restores its saved `dailyIds` choices.
- Opening a library record back in the workbench restores the saved scan snapshot, result, exclusions, required context and Markdown without re-scanning.
- Excluding or including a commit invalidates the current generated result; the user must generate again.
- Daily reports never carry `nextSteps` or a 「明日计划」 section: the host prompt/schema omits plans, parsed and fallback daily reports are stripped of plan fields/sections, and legacy daily Markdown is cleaned when loaded, saved, exported or folded into a weekly report. Weekly reports keep 「下周计划」.
- The generated Markdown and company brief are saved immediately. Later manual edits are debounced by 700 ms in the workbench and 800 ms in the library.
- If draft saving fails, the generated report remains on screen and the user sees a warning; switching workspace flushes the current draft first.
- Library organization changes are saved explicitly via 「保存整理」 and update `folder` / `tags` / `pinned` / `title` without re-running generation.
- Archive saving only writes on explicit click. The panel lists folders from the host, remembers the last folder/format locally, and shows the returned relative path. The host strips caller frontmatter, generates id/title/date/tags, and picks a unique filename.

## Visual system

The workbench uses host-provided CSS variables from `pane:theme` when embedded and static fallback tokens when previewed standalone. `applyThemeTokens()` copies the host variables onto `<html>` and sets `data-theme` / `data-mode`. The weekly/daily visual system is a canvas workflow: a 204 px left flow rail (project/range, required info and daily picker, tone/filters/generate, output) that collapses to a 60 px icon track and becomes a horizontal step bar below 760 px; a dot-grid stage with four nodes (214/228/214/`minmax(390px, 1fr)`, generator offset 112 px down); and three SVG bezier wires connecting node ports (`sources`, `context` → generator, generator → output at 34% height). Generation turns the wires into flowing dashed accents, highlights the generator and output nodes, and shows inline progress in node 03; the output node renders the company brief editor, full archive or daily document according to the selected artifact, with a wrap-safe toolbar where daily and full-archive outputs expose the primary 「一键复制」 action (`renderReportText()` derives paste-ready plain text from the current Markdown draft, dropping metadata, evidence markers and the evidence index) while the company brief keeps its 「复制整段」 footer action. Below 1300 px the stage tightens to a 1094 px minimum and scrolls inside the canvas rather than the page; clicking a flow step scrolls its node into view. Inside node 01, custom-range start/end date inputs stack as two labelled rows with `min-width: 0` grid tracks so native date controls cannot exceed the 214 px card. Typography is driven by fixed tokens in `styles.css`: `12/13/14/16/20/24/32px` with shared line-height and weight roles; UI chrome uses sans-serif, report titles/lede use serif, and metadata never drops below `12px`. The report library keeps its compact list and editorial detail view; below 760 px it becomes a horizontally scrollable list above a scrollable detail pane, with the organize bar collapsed behind a tag button. The evidence pane opens only on demand.

## Protocol boundary

`src/lib/wensu-pane.ts` is copied from `D:\Develop\yebian\plugin-sdk\wensu-pane.ts`. Do not fork the protocol by hand: update the host SDK and this copy together. The manifest declares `context: "workbench"` and `capabilities: ["week.read", "week.ai", "week.archive"]`; the host owns permissions, method allow-lists and transport.

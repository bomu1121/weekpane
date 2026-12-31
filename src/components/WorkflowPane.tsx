import type { ComponentChildren } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type {
  ArchiveFormat,
  DateRange,
  GenerateResult,
  PlanCandidates,
  RangePreset,
  RecentRepo,
  ReportItem,
  ReportKind,
  ReportSection,
  ReportSummary,
  RepoInfo,
  SavedArchive,
  ScanResult,
  ScheduleItem,
  WeeklyReport,
} from '../types'
import { fullDayLabel, localDate, rangeLabel } from '../lib/dates'
import { commitKey } from '../lib/commits'
import { QuietLoad } from '../lib/quiet-load'
import {
  AlertIcon,
  CalendarIcon,
  CheckIcon,
  ChevronIcon,
  CopyIcon,
  DownloadIcon,
  EditIcon,
  FileIcon,
  FolderIcon,
  GitBranchIcon,
  PanelIcon,
  SparkIcon,
  XIcon,
} from './Icons'

type NodeKey = 'sources' | 'context' | 'generate' | 'output'
type ProgressState = { percent: number; message: string } | null

const STEP_ICONS: Record<NodeKey, typeof GitBranchIcon> = {
  sources: GitBranchIcon,
  context: EditIcon,
  generate: SparkIcon,
  output: FileIcon,
}

type Props = {
  nav?: ComponentChildren
  kind: ReportKind
  reportDate: string
  range: DateRange
  repo: RepoInfo | null
  repos: RepoInfo[]
  recent: RecentRepo[]
  scan: ScanResult | null
  excluded: Set<string>
  eligibleDailies: ReportSummary[]
  excludedDailyIds: Set<string>
  includedDailyIds: string[]
  planCandidates: PlanCandidates | null
  selectedPlanIds: Set<string>
  preset: RangePreset
  customSince: string
  customUntil: string
  author: string
  excludeMerges: boolean
  excludeBots: boolean
  tone: 'standard' | 'concise' | 'detailed'
  extra: string
  outputMode: 'brief' | 'archive'
  result: GenerateResult | null
  markdown: string
  briefBody: string
  editing: boolean
  generating: boolean
  busy: boolean
  progress: ProgressState
  canGenerate: boolean
  folders: string[]
  archiveFolder: string
  archiveFormat: ArchiveFormat
  archiveSaving: boolean
  archiveSaved: SavedArchive | null
  archiveError: string
  reportsCount: number
  onPick: () => void
  onRecent: (path: string) => void
  onRemoveRepo: (path: string) => void
  onPreset: (preset: RangePreset) => void
  onCustomSince: (value: string) => void
  onCustomUntil: (value: string) => void
  onReportDate: (value: string) => void
  onAuthor: (value: string) => void
  onExcludeMerges: (value: boolean) => void
  onExcludeBots: (value: boolean) => void
  onTone: (value: 'standard' | 'concise' | 'detailed') => void
  onExtra: (value: string) => void
  onToggleDaily: (id: string, included: boolean) => void
  onSelectAllDailies: () => void
  onClearDailies: () => void
  onTogglePlan: (id: string, selected: boolean) => void
  onSelectAllPlans: () => void
  onClearPlans: () => void
  onOpenSchedulePool: () => void
  onGenerate: () => void
  onCancelGenerate: () => void
  onToggleEdit: () => void
  onMarkdown: (value: string) => void
  onOutputMode: (mode: 'brief' | 'archive') => void
  onBriefBody: (value: string) => void
  onCopy: () => void
  onCopyBrief: () => void
  onCopyReport: () => void
  onDownload: () => void
  onDownloadHtml: () => void
  onArchiveFolder: (value: string) => void
  onArchiveFormat: (value: ArchiveFormat) => void
  onSaveArchive: () => void
  onOpenEvidence: () => void
  onHighlight: (id: string) => void
}

type Wire = {
  id: string
  d: string
}

const presets: Array<{ id: RangePreset; label: string }> = [
  { id: 'last-week', label: '上周' },
  { id: 'this-week', label: '本周' },
  { id: 'last-7-days', label: '近7天' },
  { id: 'custom', label: '自定义' },
]

function yesterday(): string {
  const date = new Date(Date.now() - 86_400_000)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function visibleSections(report: WeeklyReport, isDaily: boolean): ReportSection[] {
  return report.sections.filter((section) =>
    !(isDaily && /明日计划|次日计划|下一步计划|后续计划|待办计划/.test(section.heading))
    && !(report.risks.length > 0 && /风险|阻塞/.test(section.heading))
    && !(!isDaily && report.nextSteps.length > 0 && /下周|计划/.test(section.heading)))
}

function allReportItems(report: WeeklyReport | undefined, includeNextSteps = true): ReportItem[] {
  if (!report) return []
  return [
    ...(report.briefGroups?.flatMap((group) => group.items) ?? []),
    ...report.sections.flatMap((section) => section.items),
    ...report.risks,
    ...(includeNextSteps ? report.nextSteps : []),
  ]
}

function sourceLabels(item: ReportItem, includePlan = false): string[] {
  const refs = item.sourceRefs || []
  const labels: string[] = []
  if (refs.some((id) => id.startsWith('D'))) labels.push('日报')
  if (refs.some((id) => id.startsWith('M'))) labels.push('补充')
  if (includePlan && (item.planRefs || []).length) labels.push('排期')
  return labels
}

function ItemRefs({ item, onHighlight }: { item: ReportItem; onHighlight: (id: string) => void }) {
  const labels = sourceLabels(item, true)
  if (!item.evidenceIds.length && !labels.length) return null
  return (
    <span class="item-refs">
      {item.evidenceIds.length > 0 && (
        <span class="evidence-chips">
          {item.evidenceIds.map((id) => (
            <button type="button" class="evidence-chip" key={id} onClick={() => onHighlight(id)}>{id}</button>
          ))}
        </span>
      )}
      {labels.length > 0 && (
        <span class="source-chips">
          {labels.map((label) => (
            <span
              class={`source-chip ${label === '补充' ? 'is-manual' : label === '日报' ? 'is-daily' : 'is-plan'}`}
              key={label}
            >{label}</span>
          ))}
        </span>
      )}
    </span>
  )
}

function planWeekText(item: ScheduleItem): string {
  if (item.weekStart && item.weekEnd) {
    return item.weekStart === item.weekEnd ? item.weekStart : `${item.weekStart} ~ ${item.weekEnd}`
  }
  return item.weekStart || item.weekEnd || item.weekLabel || '未标注周次'
}

function PlanRow({
  item,
  checked,
  onToggle,
}: {
  item: ScheduleItem
  checked: boolean
  onToggle: (id: string, selected: boolean) => void
}) {
  const detail = [item.owner, item.project, item.module].filter(Boolean).join(' · ')
  return (
    <label class={`daily-row plan-row ${checked ? 'is-on' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onToggle(item.id, (event.currentTarget as HTMLInputElement).checked)}
      />
      <span class="daily-row-body">
        <span class="daily-row-title">{item.task}</span>
        <span class="daily-row-meta">
          {detail || '未指定负责人'}
          {' · '}
          {planWeekText(item)}
        </span>
      </span>
    </label>
  )
}

function ToolButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: ComponentChildren
}) {
  return (
    <button
      type="button"
      class="wf-icon-btn"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

export function WorkflowPane(props: Props) {
  const isDaily = props.kind === 'daily'
  const [collapsed, setCollapsed] = useState(false)
  const [activeNode, setActiveNode] = useState<NodeKey>('sources')
  const [wires, setWires] = useState<Wire[]>([])
  const [svgSize, setSvgSize] = useState({ width: 0, height: 0 })
  // Distance from the output node's top edge to its input port. Kept in sync
  // with the generator's outgoing port so the last wire stays level no matter
  // how tall either card grows.
  const [outPortTop, setOutPortTop] = useState(245)
  const canvasRef = useRef<HTMLElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const nodeRefs = useRef<Record<string, HTMLElement | null>>({})
  const lastResultRef = useRef('')

  const mustCount = props.extra.split(/\r?\n/).filter((line) => line.trim()).length
  const includedDailies = props.eligibleDailies.filter((item) => !props.excludedDailyIds.has(item.id))
  const scan = props.scan
  const report = props.result?.report
  const reviewed = scan
    ? scan.commits.filter((commit) => !props.excluded.has(commitKey(commit, scan.path)))
    : []
  const sections = report ? visibleSections(report, isDaily) : []
  const briefLines = props.briefBody.split('\n').filter((line) => /^\d+[、.]/.test(line.trim()))
  const briefChars = props.briefBody.replace(/\s/g, '').length
  const items = allReportItems(report, !isDaily)
  const manualCount = new Set(items.flatMap((item) => (item.sourceRefs || []).filter((id) => id.startsWith('M')))).size
  const dailyCount = new Set(items.flatMap((item) => (item.sourceRefs || []).filter((id) => id.startsWith('D')))).size
  const planMatched = props.planCandidates?.matched || []
  const planPending = props.planCandidates?.pending || []
  const planTotal = planMatched.length + planPending.length
  const planSelectedCount = [...planMatched, ...planPending]
    .filter((item) => props.selectedPlanIds.has(item.id)).length
  const planCandidateKey = [...planMatched, ...planPending]
    .map((item) => `${item.id}:${item.updatedAt}`)
    .join('|')

  function bindNode(key: NodeKey) {
    return (element: HTMLElement | null) => {
      if (element) nodeRefs.current[key] = element
      else delete nodeRefs.current[key]
    }
  }

  function focusNode(key: NodeKey): void {
    setActiveNode(key)
    const canvas = canvasRef.current
    const node = nodeRefs.current[key]
    if (!canvas || !node) return
    const canvasRect = canvas.getBoundingClientRect()
    const nodeRect = node.getBoundingClientRect()
    canvas.scrollTo({
      left: Math.max(0, canvas.scrollLeft + nodeRect.left - canvasRect.left - 24),
      top: Math.max(0, canvas.scrollTop + nodeRect.top - canvasRect.top - 20),
      behavior: 'smooth',
    })
  }

  useEffect(() => {
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const stage = stageRef.current
        if (!stage) return
        const stageRect = stage.getBoundingClientRect()
        const box = (key: NodeKey) => {
          const element = nodeRefs.current[key]
          if (!element) return null
          const rect = element.getBoundingClientRect()
          return {
            x: rect.left - stageRect.left,
            y: rect.top - stageRect.top,
            width: rect.width,
            height: rect.height,
          }
        }
        const sources = box('sources')
        const context = box('context')
        const generator = box('generate')
        const output = box('output')
        if (!sources || !context || !generator || !output) return
        const outPort = Math.round(
          Math.max(140, Math.min(output.height - 28, generator.y + generator.height / 2 - output.y)) * 10,
        ) / 10
        const curve = (x1: number, y1: number, x2: number, y2: number) => {
          const dx = Math.min(48, Math.max(0, x2 - x1) * 0.5)
          return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
        }
        const next: Wire[] = [
          {
            id: 'sources-generate',
            d: curve(
              sources.x + sources.width,
              sources.y + sources.height / 2,
              generator.x,
              generator.y + generator.height * 0.66,
            ),
          },
          {
            id: 'context-generate',
            d: curve(
              context.x + context.width,
              context.y + context.height / 2,
              generator.x,
              generator.y + generator.height * 0.36,
            ),
          },
          {
            id: 'generate-output',
            d: curve(
              generator.x + generator.width,
              generator.y + generator.height / 2,
              output.x,
              output.y + outPort,
            ),
          },
        ]
        setOutPortTop((current) => (current === outPort ? current : outPort))
        setWires((current) => (
          current.length === next.length
          && current.every((wire, index) => wire.id === next[index].id && wire.d === next[index].d)
            ? current
            : next
        ))
        setSvgSize((current) => {
          // Never read scrollWidth/scrollHeight here: the wire SVG is a child of
          // the stage, so measuring it would feed its own height back into the
          // next measurement. Client box sizes stay stable.
          const width = stage.clientWidth
          const height = stage.clientHeight
          return current.width === width && current.height === height ? current : { width, height }
        })
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (stageRef.current) observer.observe(stageRef.current)
    for (const element of Object.values(nodeRefs.current)) {
      if (element) observer.observe(element)
    }
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [
    props.kind,
    props.repos.length,
    props.eligibleDailies.length,
    props.result?.historyId,
    props.generating,
    props.editing,
    props.outputMode,
    planSelectedCount,
    planCandidateKey,
  ])

  useEffect(() => {
    const key = props.result?.historyId ? `${props.result.historyId}:${props.result.savedAt}` : ''
    if (!key) {
      lastResultRef.current = ''
      return
    }
    if (key === lastResultRef.current) return
    lastResultRef.current = key
    requestAnimationFrame(() => {
      const canvas = canvasRef.current
      const output = nodeRefs.current.output
      if (!canvas || !output || canvas.scrollWidth <= canvas.clientWidth + 4) return
      const canvasRect = canvas.getBoundingClientRect()
      const nodeRect = output.getBoundingClientRect()
      if (nodeRect.right > canvasRect.right - 12) {
        canvas.scrollTo({
          left: Math.max(0, canvas.scrollLeft + nodeRect.left - canvasRect.left - 18),
          top: canvas.scrollTop,
          behavior: 'smooth',
        })
      }
    })
  }, [props.result?.historyId, props.result?.savedAt])

  const steps = useMemo(
    () => {
      const span = `${props.range.since.slice(5, 10)}–${props.range.until.slice(5, 10)}`
      const sourceSummary = props.repos.length
        ? isDaily
          ? `${props.repos.length > 1 ? `${props.repos.length} 个项目 · ` : ''}${props.reportDate}`
          : `${props.repos.length} 个项目 · ${span}`
        : isDaily
          ? `纯文字 · ${props.reportDate}`
          : '尚未选择项目'
      return [
        {
          id: 'sources' as NodeKey,
          index: '01',
          title: '输入范围',
          summary: sourceSummary,
          done: Boolean(props.repos.length || (isDaily && mustCount)),
        },
        {
          id: 'context' as NodeKey,
          index: '02',
          title: '内容补充',
          summary: `${mustCount || 0} 条补充${!isDaily && props.eligibleDailies.length ? ` · ${includedDailies.length} 份日报` : ''}${!isDaily && planSelectedCount ? ` · ${planSelectedCount} 条下周计划` : ''}`,
          done: Boolean(mustCount || includedDailies.length || (!isDaily && planSelectedCount)),
        },
        {
          id: 'generate' as NodeKey,
          index: '03',
          title: '生成',
          summary: props.generating ? `正在生成${props.progress ? ` ${Math.round(props.progress.percent)}%` : ''}` : props.result ? '已生成' : '等待运行',
          done: Boolean(props.result),
        },
        {
          id: 'output' as NodeKey,
          index: '04',
          title: '产物',
          summary: props.result ? (isDaily ? '日报已就绪' : '短版与归档已就绪') : '等待生成',
          done: Boolean(props.result),
        },
      ]
    },
    [props.repos, props.range.since, props.range.until, props.reportDate, props.eligibleDailies.length, includedDailies.length, mustCount, props.generating, props.progress, props.result, isDaily, planSelectedCount],
  )

  const repoCount = scan?.repos?.length || (scan?.path ? 1 : 0)
  const status = props.generating
    ? `${Math.round(props.progress?.percent || 0)}%`
    : props.result
      ? '已生成'
      : props.canGenerate
        ? '准备就绪'
        : '待补充'

  const saveStrip = props.result ? (
    <div class="save-strip node-save-strip">
      <span class="save-strip-label"><FolderIcon size={15} /> 存入笔记库</span>
      <select
        class="wf-select mini-select"
        value={props.archiveFolder}
        aria-label="选择笔记文件夹"
        onChange={(event) => props.onArchiveFolder((event.currentTarget as HTMLSelectElement).value)}
      >
        <option value="">根目录</option>
        {props.folders.map((folder) => <option value={folder} key={folder}>{folder}</option>)}
      </select>
      <select
        class="wf-select mini-select"
        value={props.archiveFormat}
        aria-label="归档格式"
        onChange={(event) => props.onArchiveFormat((event.currentTarget as HTMLSelectElement).value as ArchiveFormat)}
      >
        <option value="html">HTML 笔记</option>
        <option value="markdown">Markdown</option>
      </select>
      <button type="button" class="wf-btn wf-btn-sm" disabled={props.archiveSaving} onClick={props.onSaveArchive}>
        {props.archiveSaving ? '保存中…' : <><CheckIcon size={14} /> 保存</>}
      </button>
      <span class={`save-strip-note ${props.archiveError ? 'is-error' : props.archiveSaved ? 'is-saved' : ''}`}>
        {props.archiveError
          || (props.archiveSaved
            ? `已保存：${props.archiveSaved.relPath}`
            : `同名自动加序号 · ${isDaily ? '日报' : '周报'}`)}
      </span>
    </div>
  ) : null

  const archiveDocument = report && scan ? (
    <article class="paper report-paper archive-doc flat-paper">
      <header class="archive-doc-head">
        <div class="doc-kicker">
          {isDaily
            ? `${fullDayLabel(props.reportDate)}${scan.name && scan.path ? ` · ${scan.name}` : ''}`
            : `${scan.name || '周报'} · ${rangeLabel({ since: scan.since, until: scan.until })}`}
        </div>
        <h1>{report.title}</h1>
        <div class="doc-meta">
          {!isDaily && scan.scannedBranches > 0 && <span>{scan.scannedBranches} 个分支引用</span>}
          {repoCount > 0 && <span>{repoCount} 个项目</span>}
          <span>{reviewed.length} 条提交</span>
          {manualCount > 0 && <span>{manualCount} 条手动补充</span>}
          {!isDaily && dailyCount > 0 && <span>{dailyCount} 条日报整合</span>}
          {!isDaily && report.nextSteps.length > 0 && <span>{report.nextSteps.length} 条下周计划</span>}
          <span>{props.result?.engine === 'ai' ? '模型成稿' : '保守草稿'}</span>
        </div>
      </header>

      {props.result?.warning && (
        <div class="inline-warning"><AlertIcon size={15} /> {props.result.warning}</div>
      )}

      {report.summary && <p class="doc-lede">{report.summary}</p>}

      <div class="doc-body">
        {sections.map((section) => (
          <section class="archive-section" key={section.heading}>
            <h2>{section.heading}</h2>
            <ul>
              {section.items.map((item, index) => (
                <li key={`${section.heading}-${index}`}>
                  <span class="doc-item-text">{item.summary}</span>
                  <ItemRefs item={item} onHighlight={props.onHighlight} />
                </li>
              ))}
            </ul>
          </section>
        ))}

        {report.risks.length > 0 && (
          <section class="archive-section is-risk">
            <h2><AlertIcon size={15} /> 风险与阻塞</h2>
            <ul>
              {report.risks.map((item, index) => (
                <li key={`risk-${index}`}>
                  <span class="doc-item-text">{item.summary}</span>
                  <ItemRefs item={item} onHighlight={props.onHighlight} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {!isDaily && report.nextSteps.length > 0 && (
          <section class="archive-section is-next">
            <h2>下周计划</h2>
            <ul>
              {report.nextSteps.map((item, index) => (
                <li key={`next-${index}`}>
                  <span class="doc-item-text">{item.summary}</span>
                  <ItemRefs item={item} onHighlight={props.onHighlight} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <footer class="doc-footer">
        <span>{isDaily
          ? '证据在右侧「证据」面板核对；“补充”来自人工输入；日报只记录当天完成事项。'
          : '证据在右侧「证据」面板核对；“补充”和“日报”来自人工输入或已保存日报，下周计划来自排期池。'}</span>
        <span class="doc-model">
          {props.result?.provider} / {props.result?.model}
          {props.result?.usage.priced ? ` · ¥${props.result.usage.estimatedCost.toFixed(4)}` : ''}
        </span>
      </footer>
    </article>
  ) : null

  const markdownEditor = (
    <div class="paper paper-editor flat-paper">
      <div class="editor-head">
        <span>Markdown 源文</span>
        <span>修改自动保存到报告库</span>
      </div>
      <textarea
        class="markdown-editor-textarea"
        value={props.markdown}
        spellcheck={false}
        aria-label="完整 Markdown"
        onInput={(event) => props.onMarkdown((event.currentTarget as HTMLTextAreaElement).value)}
      />
    </div>
  )

  const outputTitle = isDaily ? '日报成稿' : props.outputMode === 'brief' ? '公司短版' : '完整归档'
  const outputStatus = props.generating
    ? '生成中'
    : props.result
      ? isDaily
        ? `${reviewed.length} 条提交`
        : props.outputMode === 'brief'
          ? `${briefLines.length} 条`
          : `${sections.length} 个段落`
      : '等待生成'

  const toolActions = (
    <div class="node-tools">
      <ToolButton label={props.editing ? '预览' : '编辑 Markdown'} disabled={!props.result} onClick={props.onToggleEdit}>
        <EditIcon size={16} />
      </ToolButton>
      <ToolButton label="复制 Markdown" disabled={!props.result} onClick={props.onCopy}>
        <CopyIcon size={16} />
      </ToolButton>
      <ToolButton label="下载 Markdown" disabled={!props.result} onClick={props.onDownload}>
        <DownloadIcon size={16} />
      </ToolButton>
      <ToolButton label="下载 HTML 笔记" disabled={!props.result} onClick={props.onDownloadHtml}>
        <FileIcon size={16} />
      </ToolButton>
    </div>
  )

  return (
    <>
      <aside class={`wf-sidebar flow-sidebar ${collapsed ? 'is-rail-collapsed' : ''}`}>
        {props.nav}
        <header class="wf-sidebar-head flow-side-head">
          {!collapsed && (
            <h1>{isDaily ? '日报流程' : '周报流程'}</h1>
          )}
          <button
            type="button"
            class="wf-icon-btn flow-collapse"
            title={collapsed ? '展开侧栏' : '收起侧栏'}
            aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
            onClick={() => setCollapsed((value) => !value)}
          >
            <PanelIcon size={16} />
          </button>
        </header>

        <nav class="wf-sidebar-nav flow-steps" aria-label="工作流步骤">
          {steps.map((step) => {
            const StepIcon = STEP_ICONS[step.id]
            return (
              <button
                type="button"
                key={step.id}
                class={`wf-sidebar-row flow-step ${activeNode === step.id ? 'is-active' : ''} ${step.done ? 'is-done' : ''}`}
                title={`${step.title}：${step.summary}`}
                onClick={() => focusNode(step.id)}
              >
                <StepIcon size={15} />
                <span class="flow-step-copy">
                  <b>{step.title}</b>
                </span>
                {step.done && (
                  <span class="flow-step-state" title="已完成">
                    <CheckIcon size={12} />
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {!collapsed && (
          <div class="flow-side-stats">
            <div><span>提交</span><b>{scan ? scan.commits.length : '—'}</b></div>
            <div><span>补充</span><b>{mustCount}</b></div>
            <div><span>{isDaily ? '项目' : '日报'}</span><b>{isDaily ? props.repos.length : props.eligibleDailies.length}</b></div>
          </div>
        )}

        <footer class="wf-sidebar-footer flow-side-foot">
          {!collapsed && (
            <>
              <span class="local-note"><i aria-hidden="true" /> 本地报告库</span>
              <b>{props.reportsCount} 份</b>
            </>
          )}
        </footer>
      </aside>

      <main class="wf-main flow-canvas" ref={canvasRef}>
        <div class="flow-stage" ref={stageRef}>
          <div class="flow-wire-layer" aria-hidden="true">
            <svg
              class="flow-wires"
              width={svgSize.width}
              height={svgSize.height}
              viewBox={`0 0 ${Math.max(1, svgSize.width)} ${Math.max(1, svgSize.height)}`}
            >
              {wires.map((wire) => (
                <g key={wire.id}>
                  <path class="flow-wire" d={wire.d} />
                  {props.generating && <path class="flow-wire is-active" d={wire.d} />}
                </g>
              ))}
            </svg>
          </div>

          <section
            ref={bindNode('sources')}
            class={`flow-node node-sources ${activeNode === 'sources' ? 'is-active' : ''}`}
            onPointerDown={() => setActiveNode('sources')}
          >
            <header class="node-head">
              <span class="node-index">01</span>
              <h2>输入范围</h2>
              <span class="node-status">{scan ? `${scan.commits.length} 条提交` : props.busy ? '扫描中' : '未扫描'}</span>
            </header>
            <div class="node-body">
              <div class="node-field-head">
                <span>项目</span>
                <span>{props.repos.length ? `${props.repos.length} / 8` : isDaily ? '可选' : '尚未选择'}</span>
              </div>
              {props.repos.length > 0 ? (
                <div class="repo-stack">
                  {props.repos.map((item, index) => (
                    <div class="repo-row" key={item.path}>
                      <span class="repo-icon"><FolderIcon size={15} /></span>
                      <div class="repo-info">
                        <div class="repo-name-line">
                          <b title={item.name}>{item.name}</b>
                          {index === 0 && <span class="primary-mark">主</span>}
                        </div>
                        <span class="repo-path" title={item.path}>{item.path}</span>
                      </div>
                      <button
                        type="button"
                        class="wf-icon-btn"
                        title={`移除 ${item.name}`}
                        aria-label={`移除 ${item.name}`}
                        onClick={() => props.onRemoveRepo(item.path)}
                      >
                        <XIcon size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div class="repo-empty">
                  <span class="repo-icon"><FolderIcon size={15} /></span>
                  <div>
                    <b>{isDaily ? '可写纯文字日报' : '添加 Git 项目'}</b>
                    <span>{isDaily ? '不选项目也可以直接写会议与方案。' : '支持一次多选，最多 8 个项目。'}</span>
                  </div>
                </div>
              )}
              <div class="repo-actions">
                <button type="button" class="wf-btn wf-btn-block" onClick={props.onPick} title="一次可选择多个 Git 项目目录">
                  <FolderIcon size={15} /> 添加项目
                </button>
                <select
                  class="wf-select repo-recent"
                  aria-label="最近项目"
                  value=""
                  onChange={(event) => {
                    const path = (event.currentTarget as HTMLSelectElement).value
                    if (path) props.onRecent(path)
                    ;(event.currentTarget as HTMLSelectElement).value = ''
                  }}
                >
                  <option value="">最近</option>
                  {props.recent.map((item) => <option value={item.path} key={item.path}>{item.name}</option>)}
                </select>
              </div>
              {props.repo && (
                <div class="branch-line">
                  <GitBranchIcon size={14} />
                  <span class="branch-name">{props.repo.branch || 'detached HEAD'}</span>
                  <span>{props.repo.branches.length} refs</span>
                </div>
              )}

              <div class="node-divider" />

              <div class="node-field-head">
                <span><CalendarIcon size={14} /> {isDaily ? '日期' : '统计周期'}</span>
                <span>{isDaily ? fullDayLabel(props.reportDate) : scan ? `${scan.since.slice(5, 10)} → ${scan.until.slice(5, 10)}` : '本地时间'}</span>
              </div>
              {isDaily ? (
                <div class="day-control">
                  <input
                    class="wf-input"
                    type="date"
                    value={props.reportDate}
                    aria-label="日报日期"
                    onInput={(event) => props.onReportDate((event.currentTarget as HTMLInputElement).value)}
                  />
                  <button type="button" class="wf-btn wf-btn-sm" onClick={() => props.onReportDate(localDate(new Date()))}>今天</button>
                  <button type="button" class="wf-btn wf-btn-sm" onClick={() => props.onReportDate(yesterday())}>昨天</button>
                </div>
              ) : (
                <>
                  <div class="wf-seg segmented">
                    {presets.map((preset) => (
                      <button
                        type="button"
                        key={preset.id}
                        class={props.preset === preset.id ? 'is-active' : ''}
                        onClick={() => props.onPreset(preset.id)}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  {props.preset === 'custom' && (
                    <div class="date-fields">
                      <label>
                        <span>开始</span>
                        <input class="wf-input" type="date" value={props.customSince} onInput={(event) => props.onCustomSince((event.currentTarget as HTMLInputElement).value)} />
                      </label>
                      <label>
                        <span>结束</span>
                        <input class="wf-input" type="date" value={props.customUntil} onInput={(event) => props.onCustomUntil((event.currentTarget as HTMLInputElement).value)} />
                      </label>
                    </div>
                  )}
                </>
              )}
              {scan && (
                <div class="node-stats">
                  <div><b>{reviewed.length}</b><span>纳入提交</span></div>
                  <div><b>{scan.authors.length}</b><span>作者</span></div>
                  <div><b>+{scan.additions}</b><span class="stat-add">新增</span></div>
                  <div><b>-{scan.deletions}</b><span>删除</span></div>
                </div>
              )}
            </div>
            <span class="node-port is-out" aria-hidden="true" />
          </section>

          <section
            ref={bindNode('context')}
            class={`flow-node node-context ${activeNode === 'context' ? 'is-active' : ''}`}
            onPointerDown={() => setActiveNode('context')}
          >
            <header class="node-head">
              <span class="node-index">02</span>
              <h2>内容补充</h2>
              <span class="node-status">{mustCount ? `${mustCount} 条补充` : '每行一条'}</span>
            </header>
            <div class="node-body">
              <div class="node-field-head">
                <span>必须包含</span>
                <span>{mustCount ? `${mustCount} 条` : '可选'}</span>
              </div>
              <div class="include-editor">
                <textarea
                  rows={isDaily ? 6 : 4}
                  value={props.extra}
                  placeholder={isDaily
                    ? '开会确认了什么需求？\n遗留问题打算怎么解决？'
                    : '会议结论、业务结果\n验收情况、后续安排\n每行一条，会和提交一起整理'}
                  onInput={(event) => props.onExtra((event.currentTarget as HTMLTextAreaElement).value)}
                />
              </div>
              <p class="block-hint">
                {isDaily
                  ? '与当天提交取并集，模型漏掉的条目自动补入。'
                  : '与提交、所选日报取并集，并保证进入短版和完整归档。'}
              </p>

              {!isDaily && (
                <>
                  <div class="node-divider" />
                  <div class="node-field-head">
                    <span>并入日报</span>
                    <div class="inline-actions">
                      <span>{props.eligibleDailies.length ? `${includedDailies.length} / ${props.eligibleDailies.length}` : '0'}</span>
                      {props.eligibleDailies.length > 0 && (
                        <>
                          <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm" onClick={props.onSelectAllDailies}>全选</button>
                          <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm" onClick={props.onClearDailies}>清空</button>
                        </>
                      )}
                    </div>
                  </div>
                  {props.eligibleDailies.length > 0 ? (
                    <div class="daily-list">
                      {props.eligibleDailies.map((item) => {
                        const included = !props.excludedDailyIds.has(item.id)
                        return (
                          <label class={`daily-row ${included ? 'is-on' : ''}`} key={item.id}>
                            <input
                              type="checkbox"
                              checked={included}
                              onChange={(event) => props.onToggleDaily(item.id, (event.currentTarget as HTMLInputElement).checked)}
                            />
                            <span class="daily-row-body">
                              <span class="daily-row-title">{item.title}</span>
                              <span class="daily-row-meta">{item.reportDate || item.since.slice(0, 10)} · {item.commits} 条提交</span>
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  ) : (
                    <p class="block-empty">这个周期还没有日报。在「日报」里生成后会自动出现在这里。</p>
                  )}

                  <div class="node-divider" />
                  <div class="node-field-head">
                    <span>下周计划 · 来自排期池</span>
                    <div class="inline-actions">
                      <span>{props.planCandidates ? `${planSelectedCount} / ${planTotal}` : '读取中'}</span>
                      {planTotal > 0 && (
                        <>
                          <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm" onClick={props.onSelectAllPlans}>全选</button>
                          <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm" onClick={props.onClearPlans}>清空</button>
                        </>
                      )}
                    </div>
                  </div>
                  {!props.planCandidates ? (
                    <p class="block-empty">正在读取排期池里的下周安排…</p>
                  ) : planTotal > 0 ? (
                    <>
                      <div class="daily-list plan-list">
                        {planMatched.map((item) => (
                          <PlanRow
                            key={item.id}
                            item={item}
                            checked={props.selectedPlanIds.has(item.id)}
                            onToggle={props.onTogglePlan}
                          />
                        ))}
                        {planPending.length > 0 && (
                          <details class="plan-pending">
                            <summary>待定周次 {planPending.length} 条（默认不纳入）</summary>
                            {planPending.map((item) => (
                              <PlanRow
                                key={item.id}
                                item={item}
                                checked={props.selectedPlanIds.has(item.id)}
                                onToggle={props.onTogglePlan}
                              />
                            ))}
                          </details>
                        )}
                      </div>
                      <div class="plan-foot">
                        <span>下周范围 {props.planCandidates.targetStart} ~ {props.planCandidates.targetEnd}</span>
                        <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm" onClick={props.onOpenSchedulePool}>管理排期池</button>
                      </div>
                    </>
                  ) : (
                    <div class="plan-empty">
                      <p class="block-empty">
                        {props.planCandidates.targetStart} ~ {props.planCandidates.targetEnd} 还没有排期。
                        导入官方排期后会自动列出“我的部分”。
                      </p>
                      <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm" onClick={props.onOpenSchedulePool}>去排期池添加</button>
                    </div>
                  )}
                </>
              )}

              {isDaily && (
                <div class="node-callout">
                  <SparkIcon size={15} />
                  <span>会议、需求、遗留方案和业务结果都可直接写在“必须包含”，生成时会与当天提交合并。</span>
                </div>
              )}
            </div>
            <span class="node-port is-out" aria-hidden="true" />
          </section>

          <section
            ref={bindNode('generate')}
            class={`flow-node node-generator ${activeNode === 'generate' ? 'is-active' : ''} ${props.generating ? 'is-running' : ''}`}
            onPointerDown={() => setActiveNode('generate')}
          >
            <span class="node-port is-in-top" aria-hidden="true" />
            <span class="node-port is-in-bottom" aria-hidden="true" />
            <span class="node-port is-out" aria-hidden="true" />
            <header class="node-head">
              <span class="node-index">03</span>
              <h2>生成</h2>
              <span class={`node-status ${props.generating ? 'is-running' : props.result ? 'is-ready' : ''}`}>{status}</span>
            </header>
            <div class="node-body">
              <div class="node-field-head"><span>语气</span><span>{props.tone === 'detailed' ? '详细' : props.tone === 'concise' ? '精简' : '标准'}</span></div>
              <div class="wf-seg tone-row" role="group" aria-label="写作语气">
                {([
                  ['concise', '精简'],
                  ['standard', '标准'],
                  ['detailed', '详细'],
                ] as const).map(([id, label]) => (
                  <button
                    type="button"
                    key={id}
                    class={props.tone === id ? 'is-active' : ''}
                    onClick={() => props.onTone(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <details class="node-advanced">
                <summary>
                  <span>作者与提交筛选</span>
                  <ChevronIcon size={14} class="advanced-chevron" />
                </summary>
                <div class="node-advanced-body">
                  <label class="wf-field">
                    <span>作者</span>
                    <input
                      class="wf-input"
                      value={props.author}
                      placeholder="留空 = 全部作者，多个用、分隔"
                      spellcheck={false}
                      onInput={(event) => props.onAuthor((event.currentTarget as HTMLInputElement).value)}
                    />
                  </label>
                  {props.repo?.author && (
                    <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm author-pick" onClick={() => props.onAuthor(props.repo?.author || '')}>
                      使用当前作者 · {props.repo.author}
                    </button>
                  )}
                  <div class="check-group">
                    <label class="wf-check">
                      <input type="checkbox" checked={props.excludeMerges} onChange={(event) => props.onExcludeMerges((event.currentTarget as HTMLInputElement).checked)} />
                      <span>排除合并提交</span>
                    </label>
                    <label class="wf-check">
                      <input type="checkbox" checked={props.excludeBots} onChange={(event) => props.onExcludeBots((event.currentTarget as HTMLInputElement).checked)} />
                      <span>排除机器人提交</span>
                    </label>
                  </div>
                </div>
              </details>

              {props.generating ? (
                <div class="gen-running">
                  <div class="gen-progress-head">
                    <span>{props.progress?.message || (isDaily ? '正在生成日报…' : '正在生成周报…')}</span>
                    <b>{Math.round(props.progress?.percent || 0)}%</b>
                  </div>
                  <div class="gen-progress-track">
                    <i style={{ width: `${Math.max(2, props.progress?.percent || 0)}%` }} />
                  </div>
                  <button type="button" class="wf-btn gen-cancel" onClick={props.onCancelGenerate}>取消生成</button>
                </div>
              ) : (
                <div class="gen-idle">
                  <button
                    type="button"
                    class="wf-btn wf-btn-primary gen-cta"
                    disabled={!props.canGenerate || props.busy}
                    onClick={props.onGenerate}
                  >
                    <SparkIcon size={16} />
                    {props.result ? `重新生成${isDaily ? '日报' : '周报'}` : `生成${isDaily ? '日报' : '周报'}`}
                  </button>
                  <p class="gen-hint">
                    {props.canGenerate
                      ? `${scan ? `${reviewed.length} 条提交` : '无代码提交'} · ${mustCount} 条补充${!isDaily && includedDailies.length ? ` · ${includedDailies.length} 份日报` : ''}${!isDaily && planSelectedCount ? ` · ${planSelectedCount} 条下周计划` : ''}`
                      : isDaily
                        ? '先添加项目，或填写“必须包含”。'
                        : '先添加项目、填写“必须包含”，或导入一份可用日报。'}
                  </p>
                </div>
              )}
            </div>
          </section>

          <section
            ref={bindNode('output')}
            class={`flow-node node-output ${activeNode === 'output' ? 'is-active' : ''} ${props.generating ? 'is-running' : ''}`}
            onPointerDown={() => setActiveNode('output')}
          >
            <span class="node-port is-in" aria-hidden="true" style={{ top: `${outPortTop}px` }} />
            <header class="node-head node-output-head">
              <span class="node-index">04</span>
              <h2>{isDaily ? outputTitle : '产物'}</h2>
              <span class={`node-status ${props.generating ? 'is-running' : props.result ? 'is-ready' : ''}`}>{outputStatus}</span>
            </header>
            <div class="node-output-tools">
              <div class="node-output-mode">
                {!isDaily ? (
                  <div class="wf-seg view-switch" role="tablist" aria-label="周报产物">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={props.outputMode === 'brief'}
                      class={props.outputMode === 'brief' ? 'is-active' : ''}
                      onClick={() => props.onOutputMode('brief')}
                    >
                      公司短版
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={props.outputMode === 'archive'}
                      class={props.outputMode === 'archive' ? 'is-active' : ''}
                      onClick={() => props.onOutputMode('archive')}
                    >
                      完整归档
                    </button>
                  </div>
                ) : (
                  <span class="output-kind-note">日报 · 自动归档到报告库</span>
                )}
              </div>
              <div class="node-output-actions">
                {props.result && (isDaily || props.outputMode === 'archive') && (
                  <button
                    type="button"
                    class="wf-btn wf-btn-primary wf-btn-sm report-copy-btn"
                    title="一键复制纯文本正文，可直接粘贴（不含证据编号）"
                    aria-label={isDaily ? '一键复制日报正文' : '一键复制完整周报正文'}
                    onClick={props.onCopyReport}
                  >
                    <CopyIcon size={14} /> 一键复制
                  </button>
                )}
                {scan?.commits.length ? (
                  <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm evidence-trigger" onClick={props.onOpenEvidence}>查看证据</button>
                ) : null}
                {props.result && toolActions}
              </div>
            </div>

            {props.result && (isDaily || props.outputMode === 'archive') && saveStrip}

            <div class="output-node-body">
              {props.generating && (
                <div class="output-generating">
                  <QuietLoad label={isDaily ? '正在合并当天提交与必须包含信息…' : '正在合并提交、日报与必须包含信息…'} />
                </div>
              )}

              {!props.generating && isDaily && (
                props.result && report
                  ? (props.editing ? markdownEditor : archiveDocument)
                  : (
                    <div class="output-empty">
                      <span class="placeholder-kicker">工作日报</span>
                      <h3>把今天值得留下的内容写下来。</h3>
                      <p>先在“输入范围”和“内容补充”里备好信息，再点击生成；日报会进入报告库并等待周报整合。</p>
                    </div>
                  )
              )}

              {!props.generating && !isDaily && props.outputMode === 'brief' && (
                props.result && props.briefBody.trim() ? (
                  <article class="paper brief-paper flat-paper">
                    <header class="paper-head">
                      <div>
                        <span class="paper-kicker">公司周报短版</span>
                        <h1>可直接粘贴的周报正文</h1>
                      </div>
                      <span class="paper-range">{scan ? rangeLabel({ since: scan.since, until: scan.until }) : ''}</span>
                    </header>
                    <textarea
                      class="brief-editor"
                      value={props.briefBody}
                      spellcheck={false}
                      aria-label="公司周报正文"
                      onInput={(event) => props.onBriefBody((event.currentTarget as HTMLTextAreaElement).value)}
                    />
                    <footer class="paper-foot">
                      <span>{briefLines.length} 条 · {briefChars} 字 · 不含证据编号</span>
                      <button type="button" class="wf-btn wf-btn-primary" onClick={props.onCopyBrief}>
                        <CopyIcon size={15} /> 复制整段
                      </button>
                    </footer>
                  </article>
                ) : (
                  <div class="output-empty">
                    <h3>这里会得到可上报的完成事项。</h3>
                    <p>按业务栏目分组编号；会议结论、补充和所选日报一起并入完成事项，风险单列，下周计划来自排期池。</p>
                    <div class="fact-row">
                      <span><b>{reviewed.length}</b> 条提交</span>
                      <span><b>{scan?.scannedBranches || 0}</b> 个分支引用</span>
                      <span><b>{repoCount}</b> 个项目</span>
                    </div>
                  </div>
                )
              )}

              {!props.generating && !isDaily && props.outputMode === 'archive' && (
                props.result && report
                  ? (props.editing ? markdownEditor : archiveDocument)
                  : (
                    <div class="output-empty">
                      <h3>摘要、完成事项、风险与计划，都留在同一份档案里。</h3>
                      <p>生成后可以复制、下载 Markdown，也可以带“周报”标签保存到笔记库。</p>
                    </div>
                  )
              )}
            </div>
          </section>
        </div>
      </main>
    </>
  )
}

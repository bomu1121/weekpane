import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type {
  ArchiveFormat,
  DateRange,
  GenerateResult,
  PlanCandidates,
  RangePreset,
  RecentRepo,
  ReportKind,
  ReportRecord,
  ReportSummary,
  RepoInfo,
  SavedArchive,
  ScanResult,
  ScheduleDocSummary,
} from './types'
import { WorkflowPane } from './components/WorkflowPane'
import { EvidencePane } from './components/EvidencePane'
import { LibraryPane } from './components/LibraryPane'
import { SchedulePane } from './components/SchedulePane'
import { WorkspaceNav } from './components/WorkspaceNav'
import { PanelIcon, RefreshIcon } from './components/Icons'
import { fixtureMode, rpc, signalHydrated, signalPainted, startTransport } from './lib/transport'
import { copyText } from './lib/clipboard'
import { localDate, rangeLabel, resolveDayRange, resolveRange } from './lib/dates'
import { renderBriefBody, renderHtmlNote, renderMarkdown, renderReportText, stripDailyPlanMarkdown } from './lib/report'
import { commitKey } from './lib/commits'

const LAST_REPO = 'weekpane.last-repo'
const LAST_REPOS = 'weekpane.last-repos'
const ARCHIVE_FOLDER = 'weekpane.archive-folder'
const ARCHIVE_FORMAT = 'weekpane.archive-format'

type Workspace = ReportKind | 'library' | 'schedule'

function defaultCustom(): { since: string; until: string } {
  const now = new Date()
  const until = localDate(now)
  const sinceDate = new Date(now.getTime() - 6 * 86_400_000)
  return { since: localDate(sinceDate), until }
}

function calendarDay(value: string): string {
  const matched = value.match(/^(\d{4})[-/](\d{2})[-/](\d{2})/)
  return matched ? `${matched[1]}-${matched[2]}-${matched[3]}` : value
}

function scanMatchesRange(scan: ScanResult | null, range: DateRange): boolean {
  return Boolean(scan)
    && calendarDay(scan!.since) === calendarDay(range.since)
    && calendarDay(scan!.until) === calendarDay(range.until)
}

function placeholderScan(range: DateRange, name = '手动记录'): ScanResult {
  return {
    path: '',
    name,
    branch: '',
    head: '',
    author: '',
    email: '',
    branches: [],
    since: range.since,
    until: range.until,
    commits: [],
    authors: [],
    additions: 0,
    deletions: 0,
    activeDays: [],
    total: 0,
    truncated: false,
    scannedBranches: 0,
    repos: [],
  }
}

export function App() {
  const initial = defaultCustom()
  const [workspace, setWorkspace] = useState<Workspace>('weekly')
  const [recent, setRecent] = useState<RecentRepo[]>([])
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [scheduleDocs, setScheduleDocs] = useState<ScheduleDocSummary[]>([])
  const [planCandidates, setPlanCandidates] = useState<PlanCandidates | null>(null)
  const [selectedPlanIds, setSelectedPlanIds] = useState<Set<string>>(new Set())
  const [planRefreshTick, setPlanRefreshTick] = useState(0)
  const [repos, setRepos] = useState<RepoInfo[]>([])
  const [preset, setPreset] = useState<RangePreset>('last-week')
  const [customSince, setCustomSince] = useState(initial.since)
  const [customUntil, setCustomUntil] = useState(initial.until)
  const [reportDate, setReportDate] = useState(localDate(new Date()))
  const [author, setAuthor] = useState('')
  const [authorCustom, setAuthorCustom] = useState(false)
  const [excludeMerges, setExcludeMerges] = useState(false)
  const [excludeBots, setExcludeBots] = useState(true)
  const [tone, setTone] = useState<'standard' | 'concise' | 'detailed'>('standard')
  const [extra, setExtra] = useState('')
  const [outputMode, setOutputMode] = useState<'brief' | 'archive'>('brief')
  const [briefBody, setBriefBody] = useState('')
  const [scan, setScan] = useState<ScanResult | null>(null)
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [excludedDailyIds, setExcludedDailyIds] = useState<Set<string>>(new Set())
  const [result, setResult] = useState<GenerateResult | null>(null)
  const [resultKind, setResultKind] = useState<ReportKind | null>(null)
  const [markdown, setMarkdown] = useState('')
  const [activeReportId, setActiveReportId] = useState('')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [progress, setProgress] = useState<{ percent: number; message: string } | null>(null)
  const generateAbort = useRef<AbortController | null>(null)
  const scanRequestRef = useRef(0)
  const authorSaveTimer = useRef<number | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [evidenceOpen, setEvidenceOpen] = useState(false)
  const [highlight, setHighlight] = useState('')
  const [folders, setFolders] = useState<string[]>([])
  const [foldersLoaded, setFoldersLoaded] = useState(false)
  const [archiveFolder, setArchiveFolder] = useState('')
  const [archiveFormat, setArchiveFormat] = useState<ArchiveFormat>(() =>
    localStorage.getItem(ARCHIVE_FORMAT) === 'markdown' ? 'markdown' : 'html')
  const [archiveSaving, setArchiveSaving] = useState(false)
  const [archiveSaved, setArchiveSaved] = useState<SavedArchive | null>(null)
  const [archiveError, setArchiveError] = useState('')
  const savedDraftRef = useRef({ id: '', markdown: '', brief: '' })
  const planScopeRef = useRef('')
  const knownCandidateIdsRef = useRef<Set<string>>(new Set())
  const pendingPlanRestoreRef = useRef<string[] | null>(null)
  const repo = repos[0] || null

  const workbenchKind: ReportKind = workspace === 'daily' ? 'daily' : 'weekly'
  const range: DateRange = useMemo(
    () => workspace === 'daily'
      ? resolveDayRange(reportDate)
      : resolveRange(preset, customSince, customUntil),
    [workspace, reportDate, preset, customSince, customUntil],
  )

  const eligibleDailies = useMemo(() => {
    if (workbenchKind !== 'weekly') return []
    const start = range.since.slice(0, 10)
    const end = range.until.slice(0, 10)
    return reports
      .filter((item) => {
        if (item.kind !== 'daily') return false
        const date = item.reportDate || item.since.slice(0, 10)
        return date >= start && date <= end
      })
      .sort((left, right) =>
        (right.reportDate || right.since).localeCompare(left.reportDate || left.since)
        || right.createdAt - left.createdAt)
  }, [reports, workbenchKind, range.since, range.until])

  const includedDailyIds = useMemo(
    () => eligibleDailies.filter((item) => !excludedDailyIds.has(item.id)).map((item) => item.id),
    [eligibleDailies, excludedDailyIds],
  )

  const selectedScheduleIds = useMemo(() => {
    if (!planCandidates) return []
    return [...planCandidates.matched, ...planCandidates.pending]
      .filter((item) => selectedPlanIds.has(item.id))
      .map((item) => item.id)
  }, [planCandidates, selectedPlanIds])

  const planAuthorTerms = planCandidates?.authorTerms || []

  const displayScan: ScanResult | null = useMemo(() => {
    if (scan) return scan
    if (workspace === 'daily' || generating || (result && resultKind === workspace)) {
      return placeholderScan(range, workspace === 'daily' ? '手动记录' : '日报整合')
    }
    return null
  }, [scan, workspace, generating, result, resultKind, range])

  function flash(message: string): void {
    setNotice(message)
    window.setTimeout(() => setNotice((current) => (current === message ? '' : current)), 2400)
  }

  function upsertReport(summary: ReportSummary): void {
    setReports((current) => [summary, ...current.filter((item) => item.id !== summary.id)])
  }

  async function loadScheduleDocs(): Promise<void> {
    try {
      const list = await rpc.listScheduleSources()
      setScheduleDocs(list)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    }
  }

  async function handleScheduleChanged(): Promise<void> {
    await loadScheduleDocs()
    setPlanRefreshTick((value) => value + 1)
  }

  function togglePlan(id: string, selected: boolean): void {
    setSelectedPlanIds((current) => {
      const next = new Set(current)
      if (selected) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function selectAllPlans(): void {
    if (!planCandidates) return
    setSelectedPlanIds(new Set(planCandidates.matched.map((item) => item.id)))
  }

  function clearPlans(): void {
    setSelectedPlanIds(new Set())
  }

  function scanParamsFor(paths: string[], authorValue = author, dateRange: DateRange = range) {
    return {
      paths,
      path: paths[0] || '',
      since: dateRange.since,
      until: dateRange.until,
      author: authorValue.trim(),
      excludeMerges,
      excludeBots,
    }
  }

  function clearOutput(): void {
    setScan(null)
    setExcluded(new Set())
    setResult(null)
    setResultKind(null)
    setMarkdown('')
    setBriefBody('')
    setActiveReportId('')
    setEditing(false)
    setArchiveSaved(null)
  }

  function persistActiveDraft(): void {
    if (!activeReportId || !result || !markdown) return
    const kindNow = resultKind || (workspace === 'daily' ? 'daily' : 'weekly')
    const nextBrief = kindNow === 'weekly' ? briefBody : ''
    const saved = savedDraftRef.current
    if (saved.id === activeReportId && saved.markdown === markdown && saved.brief === nextBrief) return
    void rpc.saveReportDraft(activeReportId, markdown, kindNow === 'weekly' ? briefBody : undefined)
      .then((summary) => {
        savedDraftRef.current = { id: activeReportId, markdown, brief: nextBrief }
        upsertReport(summary)
      })
      .catch(() => {})
  }

  // The bundled panel runs on a loopback origin that changes on every app
  // launch, so localStorage only lasts for this window. The host keeps the
  // real selection in weekpane/recent.json; localStorage stays as a
  // same-session fallback for hosts that predate listSelected/saveSelection.
  function cacheSelection(paths: string[]): void {
    if (paths.length) {
      localStorage.setItem(LAST_REPO, paths[0])
      localStorage.setItem(LAST_REPOS, JSON.stringify(paths))
    } else {
      localStorage.removeItem(LAST_REPO)
      localStorage.removeItem(LAST_REPOS)
    }
  }

  function rememberSelection(paths: string[]): void {
    cacheSelection(paths)
    if (!fixtureMode) void rpc.saveSelection(paths).catch(() => {})
  }

  function applyAuthor(next: string, persist: boolean): void {
    setAuthor(next)
    if (!persist) return
    setAuthorCustom(true)
    if (authorSaveTimer.current !== null) window.clearTimeout(authorSaveTimer.current)
    authorSaveTimer.current = window.setTimeout(() => {
      authorSaveTimer.current = null
      void rpc.saveAuthorFilter(next).catch(() => {})
    }, 300)
  }

  async function scanFor(
    paths: string[],
    authorValue = author,
    dateRange: DateRange = range,
  ): Promise<void> {
    const requestId = ++scanRequestRef.current
    setBusy(true)
    setError('')
    setHighlight('')
    try {
      if (!paths.length) {
        clearOutput()
        return
      }
      const data = await rpc.scan(scanParamsFor(paths, authorValue, dateRange))
      if (requestId !== scanRequestRef.current) return
      setScan(data)
      setExcluded(new Set())
      setResult(null)
      setResultKind(null)
      setMarkdown('')
      setBriefBody('')
      setActiveReportId('')
      setEditing(false)
      setArchiveSaved(null)
    } catch (cause) {
      if (requestId === scanRequestRef.current) {
        setError(cause instanceof Error ? cause.message : String(cause))
      }
    } finally {
      if (requestId === scanRequestRef.current) setBusy(false)
    }
  }

  function currentDateRange(): DateRange {
    return workspace === 'daily'
      ? resolveDayRange(reportDate)
      : resolveRange(preset, customSince, customUntil)
  }

  async function inspectAndScan(path: string, add = false): Promise<void> {
    setBusy(true)
    setError('')
    try {
      const info = await rpc.inspect(path)
      if (add && !repos.some((item) => item.path === info.path) && repos.length >= 8) {
        setError('一次最多添加 8 个项目；请先移除一个再继续。')
        return
      }
      const next = add
        ? (repos.some((item) => item.path === info.path)
          ? repos.map((item) => (item.path === info.path ? info : item))
          : [...repos, info])
        : [info]
      const previous = repos[0]
      let nextAuthor = (authorCustom || add) ? author : info.author
      if (!authorCustom && add && next.length > 1 && previous && nextAuthor === previous.author && info.author !== previous.author) {
        nextAuthor = ''
      }
      setRepos(next)
      setRecent(info.recent)
      setAuthor(nextAuthor)
      rememberSelection(next.map((item) => item.path))
      await scanFor(next.map((item) => item.path), nextAuthor, currentDateRange())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      setBusy(false)
    }
  }

  async function inspectManyAndScan(paths: string[]): Promise<void> {
    setBusy(true)
    setError('')
    try {
      const unique = [...new Set(paths.map((path) => path.trim()).filter(Boolean))]
      const next = [...repos]
      const failures: string[] = []
      let lastInfo: RepoInfo | null = null

      for (const path of unique) {
        if (next.some((item) => item.path === path)) continue
        if (next.length >= 8) {
          failures.push('一次最多添加 8 个项目，其余目录已忽略')
          break
        }
        try {
          const info = await rpc.inspect(path)
          if (!next.some((item) => item.path === info.path)) {
            next.push(info)
            lastInfo = info
          }
        } catch (cause) {
          failures.push(`${path}：${cause instanceof Error ? cause.message : String(cause)}`)
        }
      }

      if (!lastInfo) {
        setError(failures[0] || '没有新增可用项目。')
        setBusy(false)
        return
      }

      const previous = repos[0]
      let nextAuthor = author
      const added = lastInfo as RepoInfo
      if (!authorCustom && next.length > 1 && previous && nextAuthor === previous.author && added.author !== previous.author) {
        nextAuthor = ''
      }
      setRepos(next)
      setRecent(added.recent)
      setAuthor(nextAuthor)
      rememberSelection(next.map((item) => item.path))
      if (failures.length) flash(`部分目录未添加：${failures.join('；')}`)
      await scanFor(next.map((item) => item.path), nextAuthor, currentDateRange())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      setBusy(false)
    }
  }

  async function pickRepos(): Promise<void> {
    try {
      const paths = await rpc.pickRepos()
      if (paths.length) await inspectManyAndScan(paths)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    }
  }

  function choosePreset(next: RangePreset): void {
    setPreset(next)
    if (!repos.length) return
    const nextRange = resolveRange(next, customSince, customUntil)
    void scanFor(repos.map((item) => item.path), author, nextRange)
  }

  function chooseCustomDate(since: string, until: string): void {
    setCustomSince(since)
    setCustomUntil(until)
    if (!repos.length || !since || !until) return
    const nextRange = resolveRange('custom', since, until)
    if (new Date(nextRange.since).getTime() > new Date(nextRange.until).getTime()) return
    void scanFor(repos.map((item) => item.path), author, nextRange)
  }

  function chooseReportDate(next: string): void {
    setReportDate(next || localDate(new Date()))
    if (!repos.length) return
    void scanFor(repos.map((item) => item.path), author, resolveDayRange(next || localDate(new Date())))
  }

  function removeRepo(path: string): void {
    const removed = repos.find((item) => item.path === path)
    const next = repos.filter((item) => item.path !== path)
    setRepos(next)
    rememberSelection(next.map((item) => item.path))
    if (next[0]) {
      const nextAuthor = !authorCustom && removed && author === removed.author ? next[0].author : author
      setAuthor(nextAuthor)
      void scanFor(next.map((item) => item.path), nextAuthor, currentDateRange())
    } else {
      if (!authorCustom) setAuthor('')
      void scanFor([])
    }
  }

  function switchWorkspace(next: Workspace): void {
    if (next === workspace) return
    persistActiveDraft()
    setEvidenceOpen(false)
    if (next === 'library' || next === 'schedule') {
      setWorkspace(next)
      return
    }
    setWorkspace(next)
    if (result && resultKind === next) return
    if (repos.length) {
      const nextRange = next === 'daily'
        ? resolveDayRange(reportDate)
        : resolveRange(preset, customSince, customUntil)
      void scanFor(repos.map((item) => item.path), author, nextRange)
    } else {
      clearOutput()
    }
  }

  function cancelGenerate(): void {
    generateAbort.current?.abort()
  }

  async function generate(): Promise<void> {
    if (workspace === 'library' || workspace === 'schedule' || generating || busy) return
    const kindNow = workspace
    const currentRange = range
    if (repos.length && !scanMatchesRange(scan, currentRange)) {
      setError('统计周期已变化，请等待重新扫描完成后再生成。')
      return
    }
    pendingPlanRestoreRef.current = null
    const controller = new AbortController()
    generateAbort.current = controller
    setGenerating(true)
    setError('')
    setProgress({ percent: 0, message: kindNow === 'daily' ? '正在准备日报…' : '正在准备周报…' })
    try {
      const data = await rpc.generate(
        {
          ...scanParamsFor(repos.map((item) => item.path), author, currentRange),
          excluded: [...excluded],
          extraContext: extra,
          tone,
          kind: kindNow,
          reportDate: kindNow === 'daily' ? reportDate : '',
          dailyIds: kindNow === 'weekly' ? includedDailyIds : [],
          scheduleItemIds: kindNow === 'weekly' ? selectedScheduleIds : [],
        },
        {
          signal: controller.signal,
          onProgress: (item) => setProgress({ percent: item.percent, message: item.message }),
        },
      )
      // The host rescans with the exact request above before generating.
      // Render the draft against that persisted scan so its period, counts,
      // evidence and plan all describe the same report.
      let generatedScan: ScanResult | null = null
      if (data.historyId) {
        try {
          generatedScan = (await rpc.loadReport(data.historyId)).scan
        } catch {
          generatedScan = null
        }
      }
      const renderScan = generatedScan
        ?? (scan && scanMatchesRange(scan, currentRange) ? scan : placeholderScan(
          currentRange,
          kindNow === 'daily' ? '手动记录' : '日报整合',
        ))
      const nextMarkdown = renderMarkdown(data, renderScan, kindNow, reportDate)
      const nextBrief = kindNow === 'weekly' ? renderBriefBody(data.report) : ''
      setResult(data)
      setResultKind(kindNow)
      setMarkdown(nextMarkdown)
      setBriefBody(nextBrief)
      setArchiveSaved(null)
      setOutputMode(kindNow === 'weekly' ? 'brief' : 'archive')
      setActiveReportId(data.historyId)
      setEditing(false)
      if (window.innerWidth <= 1180) setEvidenceOpen(false)
      let saveWarning = ''
      if (data.historyId) {
        try {
          const summary = await rpc.saveReportDraft(
            data.historyId,
            nextMarkdown,
            kindNow === 'weekly' ? nextBrief : undefined,
          )
          savedDraftRef.current = {
            id: data.historyId,
            markdown: nextMarkdown,
            brief: kindNow === 'weekly' ? nextBrief : '',
          }
          upsertReport(summary)
        } catch (cause) {
          saveWarning = `报告已生成，但草稿保存失败：${cause instanceof Error ? cause.message : String(cause)}`
        }
      }
      flash((data.warning
        || saveWarning
        || (data.engine === 'ai'
          ? (kindNow === 'daily' ? '日报已生成并归档' : '周报已生成并归档')
          : '已生成保守草稿并归档')).slice(0, 260))
    } catch (cause) {
      if (controller.signal.aborted) flash('已取消生成')
      else setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      if (generateAbort.current === controller) generateAbort.current = null
      setGenerating(false)
      setProgress(null)
    }
  }

  async function copyMarkdown(): Promise<void> {
    if (!markdown) return
    if (await copyText(markdown)) {
      flash('Markdown 已复制')
    } else {
      setError('剪贴板不可用，请进入编辑模式手动复制')
    }
  }

  async function copyBrief(): Promise<void> {
    if (!result || !briefBody.trim()) return
    if (await copyText(briefBody.trim())) {
      flash('公司周报已复制，可直接粘贴')
    } else {
      setError('剪贴板不可用，请手动选择文本复制')
    }
  }

  async function copyReport(): Promise<void> {
    if (!result) return
    const kindNow = resultKind || (workspace === 'daily' ? 'daily' : 'weekly')
    const text = renderReportText(markdown, kindNow)
    if (!text) return
    if (await copyText(text)) {
      flash(kindNow === 'daily' ? '日报已复制，可直接粘贴' : '完整周报已复制，可直接粘贴')
    } else {
      setError('剪贴板不可用，请进入编辑模式手动复制')
    }
  }

  function downloadMarkdown(): void {
    const name = workspace === 'daily'
      ? `日报-${reportDate}.md`
      : `${repo?.name || 'weekpane'}-周报-${scan?.since.slice(0, 10) || ''}.md`
    downloadText(markdown, name, 'text/markdown;charset=utf-8')
  }

  function downloadHtmlNote(): void {
    if (!result || !displayScan) return
    const kindNow: ReportKind = workspace === 'daily'
      ? 'daily'
      : workspace === 'weekly'
        ? 'weekly'
        : (resultKind || 'weekly')
    const name = kindNow === 'daily'
      ? `日报-${reportDate || displayScan.since.slice(0, 10)}-HTML笔记.md`
      : `${repo?.name || 'weekpane'}-周报-${displayScan.since.slice(0, 10)}-HTML笔记.md`
    downloadText(renderHtmlNote(result, displayScan, kindNow, reportDate), name, 'text/markdown;charset=utf-8')
  }

  function downloadText(content: string, filename: string, type: string): void {
    if (!content) return
    const blob = new Blob([content], { type })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function loadArchiveFolders(): Promise<void> {
    setFoldersLoaded(true)
    setArchiveError('')
    try {
      const list = await rpc.listFolders()
      setFolders(list)
      const stored = localStorage.getItem(ARCHIVE_FOLDER)
      let preferred = stored !== null
        ? stored
        : list.includes('待整理')
          ? '待整理'
          : list[0] || ''
      if (preferred && !list.includes(preferred)) {
        preferred = list.includes('待整理') ? '待整理' : list[0] || ''
      }
      setArchiveFolder(preferred)
    } catch (cause) {
      setArchiveError(`读取笔记文件夹失败：${cause instanceof Error ? cause.message : String(cause)}`)
    }
  }

  function chooseArchiveFolder(value: string): void {
    setArchiveFolder(value)
    setArchiveSaved(null)
    localStorage.setItem(ARCHIVE_FOLDER, value)
  }

  function chooseArchiveFormat(value: ArchiveFormat): void {
    setArchiveFormat(value)
    setArchiveSaved(null)
    localStorage.setItem(ARCHIVE_FORMAT, value)
  }

  function archiveTitle(): string {
    const source = archiveFormat === 'markdown' ? markdown : result?.report.title || ''
    const h1 = source.match(/^#\s+(.+)$/m)?.[1]
    const raw = h1 || result?.report.title || (workspace === 'daily'
      ? `工作日报 ${reportDate}`
      : `${repo?.name || 'weekpane'} 周报 ${scan?.since.slice(0, 10) || ''}`)
    return raw
      .replace(/[\\/:*?"<>|]/g, '-')
      .replace(/[. ]+$/g, '')
      .trim()
      .slice(0, 100) || (workspace === 'daily' ? '工作日报' : '周报')
  }

  async function saveArchive(): Promise<void> {
    if (!result || !displayScan) return
    const kindNow: ReportKind = workspace === 'daily'
      ? 'daily'
      : workspace === 'weekly'
        ? 'weekly'
        : (resultKind || 'weekly')
    setArchiveSaving(true)
    setArchiveError('')
    try {
      const saved = await rpc.saveArchive({
        parent: archiveFolder,
        title: archiveTitle(),
        format: archiveFormat,
        kind: kindNow,
        content: archiveFormat === 'html'
          ? renderHtmlNote(result, displayScan, kindNow, reportDate)
          : markdown,
      })
      setArchiveSaved(saved)
      flash(`已保存到笔记库：${saved.relPath}`)
    } catch (cause) {
      setArchiveError(`保存失败：${cause instanceof Error ? cause.message : String(cause)}`)
    } finally {
      setArchiveSaving(false)
    }
  }

  function toggleCommit(key: string): void {
    setResult(null)
    setResultKind(null)
    setMarkdown('')
    setBriefBody('')
    setActiveReportId('')
    setEditing(false)
    setArchiveSaved(null)
    setExcluded((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function selectAll(selected: boolean): void {
    if (!scan) return
    setResult(null)
    setResultKind(null)
    setMarkdown('')
    setBriefBody('')
    setActiveReportId('')
    setEditing(false)
    setArchiveSaved(null)
    setExcluded(selected ? new Set() : new Set(scan.commits.map((commit) => commitKey(commit, scan.path))))
  }

  function highlightEvidence(id: string): void {
    setHighlight('')
    window.setTimeout(() => setHighlight(id), 0)
    setEvidenceOpen(true)
  }

  function toggleDaily(id: string, included: boolean): void {
    setExcludedDailyIds((current) => {
      const next = new Set(current)
      if (included) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function selectAllDailies(): void {
    setExcludedDailyIds((current) => {
      const next = new Set(current)
      for (const item of eligibleDailies) next.delete(item.id)
      return next
    })
  }

  function clearDailies(): void {
    setExcludedDailyIds((current) => {
      const next = new Set(current)
      for (const item of eligibleDailies) next.add(item.id)
      return next
    })
  }

  async function openReport(id: string): Promise<void> {
    scanRequestRef.current += 1
    setBusy(true)
    setError('')
    try {
      const record: ReportRecord = await rpc.loadReport(id)
      const kindNow: ReportKind = record.kind === 'daily' ? 'daily' : 'weekly'
      const date = record.reportDate || record.scan.since.slice(0, 10)
      const repoScans = record.scan.repos?.length ? record.scan.repos : [record.scan]
      const restoredRepos: RepoInfo[] = repoScans
        .filter((item) => item.path)
        .map((item) => ({
          path: item.path,
          name: item.name,
          branch: item.branch,
          head: item.head,
          author: item.author,
          email: item.email,
          branches: item.branches,
          recent,
        }))
      setRepos(restoredRepos)
      if (kindNow === 'daily') {
        pendingPlanRestoreRef.current = null
        setWorkspace('daily')
        setReportDate(date)
      } else {
        const restoredIds = new Set(record.dailyIds || [])
        const start = record.scan.since.slice(0, 10)
        const end = record.scan.until.slice(0, 10)
        const eligible = reports.filter((item) => {
          if (item.kind !== 'daily') return false
          const itemDate = item.reportDate || item.since.slice(0, 10)
          return itemDate >= start && itemDate <= end
        })
        setExcludedDailyIds(new Set(
          eligible.filter((item) => !restoredIds.has(item.id)).map((item) => item.id),
        ))
        setWorkspace('weekly')
        setPreset('custom')
        setCustomSince(start)
        setCustomUntil(end)
        pendingPlanRestoreRef.current = (record.planItems || []).map((item) => item.id)
        setPlanRefreshTick((value) => value + 1)
      }
      if (authorSaveTimer.current !== null) {
        window.clearTimeout(authorSaveTimer.current)
        authorSaveTimer.current = null
      }
      setAuthor(record.author)
      setAuthorCustom(true)
      setExcludeMerges(record.excludeMerges)
      setExcludeBots(record.excludeBots)
      setTone(record.tone === 'concise' || record.tone === 'detailed' ? record.tone : 'standard')
      setExtra(record.extraContext)
      setScan(record.scan)
      const restoredExcluded = new Set<string>()
      const excludedValues = new Set(record.excluded)
      for (const commit of record.scan.commits) {
        const key = commitKey(commit, record.scan.path)
        if (excludedValues.has(commit.hash) || excludedValues.has(key)) restoredExcluded.add(key)
      }
      setExcluded(restoredExcluded)
      const rawMarkdown = record.markdown || renderMarkdown(record.result, record.scan, kindNow, date)
      const restoredMarkdown = kindNow === 'daily' ? stripDailyPlanMarkdown(rawMarkdown) : rawMarkdown
      const restoredBrief = kindNow === 'weekly'
        ? (record.briefBody || renderBriefBody(record.result.report))
        : ''
      setResult(record.result)
      setResultKind(kindNow)
      setMarkdown(restoredMarkdown)
      setBriefBody(restoredBrief)
      savedDraftRef.current = { id: record.id, markdown: restoredMarkdown, brief: restoredBrief }
      setArchiveSaved(null)
      setActiveReportId(record.id)
      setEditing(false)
      setOutputMode(kindNow === 'weekly' ? 'brief' : 'archive')
      setHighlight('')
      if (restoredRepos.length) {
        rememberSelection(restoredRepos.map((item) => item.path))
      }
      flash(`已打开 ${record.repoName || record.title} 的${kindNow === 'daily' ? '日报' : '周报'}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!activeReportId || !result || !markdown || workspace === 'library') return
    const kindNow = resultKind || (workspace === 'daily' ? 'daily' : 'weekly')
    const nextBrief = kindNow === 'weekly' ? briefBody : ''
    const saved = savedDraftRef.current
    if (saved.id === activeReportId && saved.markdown === markdown && saved.brief === nextBrief) return
    const timer = window.setTimeout(() => {
      const current = savedDraftRef.current
      if (current.id === activeReportId && current.markdown === markdown && current.brief === nextBrief) return
      void rpc.saveReportDraft(activeReportId, markdown, kindNow === 'weekly' ? briefBody : undefined)
        .then((summary) => {
          savedDraftRef.current = { id: activeReportId, markdown, brief: nextBrief }
          upsertReport(summary)
        })
        .catch((cause) => {
          setNotice(`草稿保存失败：${cause instanceof Error ? cause.message : String(cause)}`)
        })
    }, 700)
    return () => window.clearTimeout(timer)
  }, [activeReportId, result, markdown, briefBody, resultKind, workspace])

  useEffect(() => {
    if (workspace === 'library') return
    if ((workspace === 'daily' && !foldersLoaded) || (outputMode === 'archive' && !foldersLoaded)) {
      void loadArchiveFolders()
    }
  }, [workspace, outputMode, foldersLoaded])

  useEffect(() => {
    if (workspace !== 'weekly') return
    let cancelled = false
    setPlanCandidates(null)
    void rpc.listNextWeekPlanCandidates({ since: range.since, until: range.until })
      .then((data) => {
        if (cancelled) return
        const scopeKey = `${data.targetStart}|${data.targetEnd}`
        const allIds = [...data.matched, ...data.pending].map((item) => item.id)
        const available = new Set(allIds)
        const pendingRestore = pendingPlanRestoreRef.current
        pendingPlanRestoreRef.current = null
        setPlanCandidates(data)
        setSelectedPlanIds((previous) => {
          if (pendingRestore !== null) {
            const restored = new Set(pendingRestore)
            planScopeRef.current = scopeKey
            knownCandidateIdsRef.current = available
            return new Set(allIds.filter((id) => restored.has(id)))
          }
          if (planScopeRef.current !== scopeKey) {
            planScopeRef.current = scopeKey
            knownCandidateIdsRef.current = available
            return new Set(data.matched.map((item) => item.id))
          }
          const known = knownCandidateIdsRef.current
          const next = new Set([...previous].filter((id) => available.has(id)))
          for (const item of data.matched) {
            if (!known.has(item.id)) next.add(item.id)
          }
          knownCandidateIdsRef.current = available
          return next
        })
      })
      .catch((cause) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause))
      })
    return () => {
      cancelled = true
    }
  }, [workspace, range.since, range.until, planRefreshTick])

  useEffect(() => {
    const stop = startTransport()
    // The topbar and workflow canvas are complete on this first commit;
    // boot data only fills the local loading states below.
    signalPainted()
    setBusy(true)
    const boot = async () => {
      try {
        const [list, history, storedAuthor, scheduleList] = await Promise.all([
          rpc.listRecent(),
          rpc.listReports().catch(() => [] as ReportSummary[]),
          rpc.getAuthorFilter().catch(() => null),
          rpc.listScheduleSources().catch(() => [] as ScheduleDocSummary[]),
        ])
        setRecent(list)
        setReports(history)
        setScheduleDocs(scheduleList)
        let savedPaths: string[] = []
        if (fixtureMode) {
          savedPaths = ['D:\\Develop\\yebian']
        } else {
          // Prefer the selection persisted by the host. Only when the host
          // does not know the method (older app build) fall back to the
          // same-session localStorage shortcut.
          let hostSelection: string[] | null = null
          try {
            const response = await rpc.listSelected()
            if (Array.isArray(response)) {
              hostSelection = response.filter((item): item is string => typeof item === 'string')
            }
          } catch {
            hostSelection = null
          }
          if (hostSelection) {
            savedPaths = hostSelection
          } else {
            try {
              const parsed = JSON.parse(localStorage.getItem(LAST_REPOS) || '[]')
              if (Array.isArray(parsed)) savedPaths = parsed.filter((item): item is string => typeof item === 'string')
            } catch {
              savedPaths = []
            }
            if (!savedPaths.length) {
              const fallback = localStorage.getItem(LAST_REPO) || list[0]?.path || ''
              if (fallback) savedPaths = [fallback]
            }
          }
        }
        const loaded: RepoInfo[] = []
        const failed: string[] = []
        for (const path of [...new Set(savedPaths)].slice(0, 8)) {
          try {
            loaded.push(await rpc.inspect(path))
          } catch {
            failed.push(path)
          }
        }
        if (loaded.length) {
          const primary = loaded[0]
          const savedAuthor = typeof storedAuthor === 'string' ? storedAuthor : null
          const initialAuthor = savedAuthor !== null ? savedAuthor : primary.author
          setRepos(loaded)
          setRecent(loaded[loaded.length - 1].recent)
          setAuthor(initialAuthor)
          setAuthorCustom(savedAuthor !== null)
          // Only mirror this window into localStorage. The host selection is
          // written when the user actually changes it, so a legacy fallback
          // (or a project that is temporarily unavailable) is never frozen
          // into recent.json by simply opening the panel.
          cacheSelection(loaded.map((item) => item.path))
          await scanFor(
            loaded.map((item) => item.path),
            initialAuthor,
            resolveRange('last-week', initial.since, initial.until),
          )
          // Set after scanFor: it clears the banner when it starts.
          if (failed.length) setError(`${failed.length} 个上次使用的项目已无法打开，已跳过。`)
        } else if (failed.length) {
          setError('上次使用的项目已无法打开，请重新选择目录。')
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause))
      } finally {
        setBusy(false)
        signalHydrated()
      }
    }
    void boot()
    return stop
    // Boot-time scan uses the initial state on purpose; later scans are explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => () => {
    if (authorSaveTimer.current !== null) window.clearTimeout(authorSaveTimer.current)
  }, [])

  const hasManual = extra.trim().length > 0
  const scanAligned = !repos.length || scanMatchesRange(scan, range)
  const canGenerate = workspace !== 'library'
    && workspace !== 'schedule'
    && !busy
    && !generating
    && scanAligned
    && (Boolean(scan)
      || hasManual
      || (workspace === 'weekly' ? includedDailyIds.length > 0 : false))
  const contextText = workspace === 'library'
    ? `${reports.length} 份已归档`
    : workspace === 'schedule'
      ? `${scheduleDocs.length} 份排期文档`
      : `${repos.length > 1 ? `${repos[0].name} +${repos.length - 1}` : repo?.name || '未选择项目'} · ${rangeLabel(range)}`
  const workspaceTitle = workspace === 'weekly'
    ? '周报'
    : workspace === 'daily'
      ? '日报'
      : workspace === 'library'
        ? '报告库'
        : '排期池'
  const workspaceNav = (
    <WorkspaceNav
      workspace={workspace}
      reportsCount={reports.length}
      scheduleCount={scheduleDocs.length}
      onSelect={switchWorkspace}
    />
  )

  return (
    <div class={`wf-workbench wf-pane weekpane-shell is-${workspace}`}>
      <header class="wf-commandbar wp-commandbar">
        <h1 class="wf-commandbar-title">{workspaceTitle}</h1>
        <div class="wf-commandbar-context topbar-context">
          <span class="context-repo" title={contextText}>{contextText}</span>
        </div>
        <div class="wf-commandbar-actions topbar-actions">
          {(workspace === 'weekly' || workspace === 'daily') && scan && (
            <button
              type="button"
              class="wf-btn wf-btn-ghost top-action"
              title="查看或排除提交证据"
              onClick={() => setEvidenceOpen((value) => !value)}
            >
              <PanelIcon size={14} /><span>证据</span>
              <span class="top-count">{scan.commits.length - excluded.size}</span>
            </button>
          )}
          {(workspace === 'weekly' || workspace === 'daily') && (
            <button
              type="button"
              class="wf-btn wf-btn-ghost top-action"
              onClick={() => void scanFor(repos.map((item) => item.path))}
              disabled={!repos.length || busy}
            >
              <RefreshIcon size={14} /><span>{busy ? '扫描中' : '重新扫描'}</span>
            </button>
          )}
        </div>
      </header>

      {generating && (
        <div class="app-banner is-progress is-floating" role="status" aria-live="polite">
          <span class="app-progress-label">{progress?.message || (workspace === 'daily' ? '正在生成日报…' : '正在生成周报…')}</span>
          <span class="app-progress-track" aria-hidden="true">
            <i class="app-progress-fill" style={{ width: `${Math.max(2, progress?.percent || 0)}%` }} />
          </span>
          <span class="app-progress-pct">{Math.round(progress?.percent || 0)}%</span>
          <button type="button" onClick={cancelGenerate}>取消</button>
        </div>
      )}
      {error && (
        <div class="app-banner is-error is-floating">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>关闭</button>
        </div>
      )}
      {notice && <div class="app-banner is-notice">{notice}</div>}

      {workspace === 'schedule' ? (
        <SchedulePane
          nav={workspaceNav}
          docs={scheduleDocs}
          authorTerms={planAuthorTerms}
          onChanged={handleScheduleChanged}
          onNotify={flash}
        />
      ) : workspace === 'library' ? (
        <LibraryPane
          nav={workspaceNav}
          reports={reports}
          onSummary={upsertReport}
          onDeleted={(id) => {
            setReports((current) => current.filter((item) => item.id !== id))
            if (activeReportId === id) clearOutput()
          }}
          onOpenWorkspace={openReport}
          onNotify={flash}
        />
      ) : (
        <>
          <WorkflowPane
            nav={workspaceNav}
            kind={workbenchKind}
            reportDate={reportDate}
            range={range}
            repo={repo}
            repos={repos}
            recent={recent}
            scan={scan}
            excluded={excluded}
            eligibleDailies={eligibleDailies}
            excludedDailyIds={excludedDailyIds}
            includedDailyIds={includedDailyIds}
            planCandidates={planCandidates}
            selectedPlanIds={selectedPlanIds}
            onTogglePlan={togglePlan}
            onSelectAllPlans={selectAllPlans}
            onClearPlans={clearPlans}
            onOpenSchedulePool={() => switchWorkspace('schedule')}
            preset={preset}
            customSince={customSince}
            customUntil={customUntil}
            author={author}
            excludeMerges={excludeMerges}
            excludeBots={excludeBots}
            tone={tone}
            extra={extra}
            outputMode={outputMode}
            result={result}
            markdown={markdown}
            briefBody={briefBody}
            editing={editing}
            generating={generating}
            busy={busy}
            progress={progress}
            canGenerate={canGenerate}
            folders={folders}
            archiveFolder={archiveFolder}
            archiveFormat={archiveFormat}
            archiveSaving={archiveSaving}
            archiveSaved={archiveSaved}
            archiveError={archiveError}
            reportsCount={reports.length}
            onPick={() => void pickRepos()}
            onRecent={(path) => void inspectAndScan(path, true)}
            onRemoveRepo={removeRepo}
            onPreset={choosePreset}
            onCustomSince={(value) => chooseCustomDate(value, customUntil)}
            onCustomUntil={(value) => chooseCustomDate(customSince, value)}
            onReportDate={chooseReportDate}
            onAuthor={(value) => applyAuthor(value, true)}
            onExcludeMerges={setExcludeMerges}
            onExcludeBots={setExcludeBots}
            onTone={setTone}
            onExtra={setExtra}
            onToggleDaily={toggleDaily}
            onSelectAllDailies={selectAllDailies}
            onClearDailies={clearDailies}
            onGenerate={() => void generate()}
            onCancelGenerate={cancelGenerate}
            onToggleEdit={() => setEditing((value) => !value)}
            onMarkdown={setMarkdown}
            onOutputMode={setOutputMode}
            onBriefBody={setBriefBody}
            onCopy={() => void copyMarkdown()}
            onCopyBrief={() => void copyBrief()}
            onCopyReport={() => void copyReport()}
            onDownload={downloadMarkdown}
            onDownloadHtml={downloadHtmlNote}
            onArchiveFolder={chooseArchiveFolder}
            onArchiveFormat={chooseArchiveFormat}
            onSaveArchive={() => void saveArchive()}
            onOpenEvidence={() => setEvidenceOpen(true)}
            onHighlight={highlightEvidence}
          />

          {scan && evidenceOpen && (
            <>
              <div class="evidence-scrim is-open" onClick={() => setEvidenceOpen(false)} />
              <div class="evidence-slot is-open">
                <EvidencePane
                  scan={scan}
                  result={result}
                  excluded={excluded}
                  highlight={highlight}
                  onToggle={toggleCommit}
                  onAll={selectAll}
                  onClose={() => setEvidenceOpen(false)}
                />
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type {
  ArchiveFormat,
  DateRange,
  GenerateResult,
  RangePreset,
  RecentRepo,
  RepoInfo,
  ReportRecord,
  ReportSummary,
  SavedArchive,
  ScanResult,
} from './types'
import { SetupPane } from './components/SetupPane'
import { ReportPane } from './components/ReportPane'
import { EvidencePane } from './components/EvidencePane'
import { CalendarIcon, PanelIcon, RefreshIcon, SparkIcon } from './components/Icons'
import { ConfirmDialog } from './components/ConfirmDialog'
import { fixtureMode, rpc, signalPainted, startTransport } from './lib/transport'
import { copyText } from './lib/clipboard'
import { localDate, rangeLabel, resolveRange } from './lib/dates'
import { renderBriefBody, renderHtmlNote, renderMarkdown } from './lib/report'
import { commitKey } from './lib/commits'

const LAST_REPO = 'weekpane.last-repo'
const LAST_REPOS = 'weekpane.last-repos'
const ARCHIVE_FOLDER = 'weekpane.archive-folder'
const ARCHIVE_FORMAT = 'weekpane.archive-format'

function defaultCustom(): { since: string; until: string } {
  const now = new Date()
  const until = localDate(now)
  const sinceDate = new Date(now.getTime() - 6 * 86_400_000)
  return { since: localDate(sinceDate), until }
}

export function App() {
  const initial = defaultCustom()
  const [recent, setRecent] = useState<RecentRepo[]>([])
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null)
  const [repos, setRepos] = useState<RepoInfo[]>([])
  const [preset, setPreset] = useState<RangePreset>('last-week')
  const [customSince, setCustomSince] = useState(initial.since)
  const [customUntil, setCustomUntil] = useState(initial.until)
  const [author, setAuthor] = useState('')
  const [excludeMerges, setExcludeMerges] = useState(false)
  const [excludeBots, setExcludeBots] = useState(true)
  const [tone, setTone] = useState<'standard' | 'concise' | 'detailed'>('standard')
  const [extra, setExtra] = useState('')
  const [outputMode, setOutputMode] = useState<'brief' | 'archive'>('brief')
  const [briefBody, setBriefBody] = useState('')
  const [scan, setScan] = useState<ScanResult | null>(null)
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [result, setResult] = useState<GenerateResult | null>(null)
  const [markdown, setMarkdown] = useState('')
  const [activeReportId, setActiveReportId] = useState('')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [progress, setProgress] = useState<{ percent: number; message: string } | null>(null)
  const generateAbort = useRef<AbortController | null>(null)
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
  const repo = repos[0] || null

  const range: DateRange = useMemo(
    () => resolveRange(preset, customSince, customUntil),
    [preset, customSince, customUntil],
  )

  function flash(message: string): void {
    setNotice(message)
    window.setTimeout(() => setNotice((current) => (current === message ? '' : current)), 2400)
  }

  function paramsFor(paths: string[], authorValue = author, dateRange: DateRange = range) {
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

  async function scanFor(paths: string[], authorValue = author, dateRange: DateRange = range): Promise<void> {
    setBusy(true)
    setError('')
    setHighlight('')
    try {
      if (!paths.length) {
        setScan(null)
        setExcluded(new Set())
        setResult(null)
        setMarkdown('')
        setBriefBody('')
        setActiveReportId('')
        return
      }
      const data = await rpc.scan(paramsFor(paths, authorValue, dateRange))
      setScan(data)
      setExcluded(new Set())
      setResult(null)
      setMarkdown('')
      setBriefBody('')
      setActiveReportId('')
      setEditing(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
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
      let nextAuthor = add ? author : info.author
      if (add && next.length > 1 && previous && nextAuthor === previous.author && info.author !== previous.author) {
        nextAuthor = ''
      }
      setRepos(next)
      setRecent(info.recent)
      setAuthor(nextAuthor)
      localStorage.setItem(LAST_REPO, next[0].path)
      localStorage.setItem(LAST_REPOS, JSON.stringify(next.map((item) => item.path)))
      setScan(null)
      setResult(null)
      setMarkdown('')
      setBriefBody('')
      setActiveReportId('')
      await scanFor(next.map((item) => item.path), nextAuthor)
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
      if (next.length > 1 && previous && nextAuthor === previous.author && added.author !== previous.author) {
        nextAuthor = ''
      }
      setRepos(next)
      setRecent(added.recent)
      setAuthor(nextAuthor)
      localStorage.setItem(LAST_REPO, next[0].path)
      localStorage.setItem(LAST_REPOS, JSON.stringify(next.map((item) => item.path)))
      setScan(null)
      setResult(null)
      setMarkdown('')
      setBriefBody('')
      setActiveReportId('')
      if (failures.length) flash(`部分目录未添加：${failures.join('；')}`)
      await scanFor(next.map((item) => item.path), nextAuthor)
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

  function removeRepo(path: string): void {
    const removed = repos.find((item) => item.path === path)
    const next = repos.filter((item) => item.path !== path)
    setRepos(next)
    localStorage.setItem(LAST_REPOS, JSON.stringify(next.map((item) => item.path)))
    if (next[0]) {
      localStorage.setItem(LAST_REPO, next[0].path)
      const nextAuthor = removed && author === removed.author ? next[0].author : author
      setAuthor(nextAuthor)
      setScan(null)
      setResult(null)
      setMarkdown('')
      setBriefBody('')
      setActiveReportId('')
      setEditing(false)
      void scanFor(next.map((item) => item.path), nextAuthor)
    } else {
      setAuthor('')
      localStorage.removeItem(LAST_REPO)
      localStorage.removeItem(LAST_REPOS)
      void scanFor([])
    }
  }

  function cancelGenerate(): void {
    generateAbort.current?.abort()
  }

  async function generate(): Promise<void> {
    if (!repos.length || !scan || generating) return
    const controller = new AbortController()
    generateAbort.current = controller
    setGenerating(true)
    setError('')
    setProgress({ percent: 0, message: '正在准备生成…' })
    try {
      const data = await rpc.generate(
        {
          ...paramsFor(repos.map((item) => item.path)),
          excluded: [...excluded],
          extraContext: extra,
          tone,
        },
        {
          signal: controller.signal,
          onProgress: (item) => setProgress({ percent: item.percent, message: item.message }),
        },
      )
      const nextMarkdown = renderMarkdown(data, scan)
      setResult(data)
      setMarkdown(nextMarkdown)
      setArchiveSaved(null)
      setBriefBody(renderBriefBody(data.report))
      setOutputMode('brief')
      setActiveReportId(data.historyId)
      setEditing(false)
      if (window.innerWidth <= 1180) setEvidenceOpen(false)
      let saveWarning = ''
      if (data.historyId) {
        try {
          const summary = await rpc.saveReportDraft(data.historyId, nextMarkdown)
          setReports((current) => [summary, ...current.filter((item) => item.id !== summary.id)].slice(0, 20))
        } catch (cause) {
          saveWarning = `周报已生成，但草稿保存失败：${cause instanceof Error ? cause.message : String(cause)}`
        }
      }
      flash((data.warning || saveWarning || (data.engine === 'ai' ? '周报已生成并保存' : '已生成本地草稿并保存')).slice(0, 260))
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

  function downloadMarkdown(): void {
    downloadText(markdown, `${repo?.name || 'weekpane'}-周报-${scan?.since.slice(0, 10) || ''}.md`, 'text/markdown;charset=utf-8')
  }

  function downloadHtmlNote(): void {
    if (!result || !scan) return
    const name = `${repo?.name || 'weekpane'}-周报-${scan.since.slice(0, 10)}-HTML笔记.md`
    downloadText(renderHtmlNote(result, scan), name, 'text/markdown;charset=utf-8')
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
    const raw = h1 || result?.report.title || `${repo?.name || 'weekpane'} 周报 ${scan?.since.slice(0, 10) || ''}`
    return raw
      .replace(/[\\/:*?"<>|]/g, '-')
      .replace(/[. ]+$/g, '')
      .trim()
      .slice(0, 100) || '周报'
  }

  async function saveArchive(): Promise<void> {
    if (!result || !scan) return
    setArchiveSaving(true)
    setArchiveError('')
    try {
      const saved = await rpc.saveArchive({
        parent: archiveFolder,
        title: archiveTitle(),
        format: archiveFormat,
        content: archiveFormat === 'html' ? renderHtmlNote(result, scan) : markdown,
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
    setMarkdown('')
    setBriefBody('')
    setActiveReportId('')
    setEditing(false)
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
    setMarkdown('')
    setBriefBody('')
    setActiveReportId('')
    setEditing(false)
    setExcluded(selected ? new Set() : new Set(scan.commits.map((commit) => commitKey(commit, scan.path))))
  }

  function highlightEvidence(id: string): void {
    setHighlight('')
    window.setTimeout(() => setHighlight(id), 0)
    setEvidenceOpen(true)
  }

  async function openReport(id: string): Promise<void> {
    setBusy(true)
    setError('')
    try {
      const record: ReportRecord = await rpc.loadReport(id)
      const repoScans = record.scan.repos?.length ? record.scan.repos : [record.scan]
      const restoredRepos: RepoInfo[] = repoScans.map((item) => ({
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
      setPreset('custom')
      setCustomSince(record.scan.since.slice(0, 10))
      setCustomUntil(record.scan.until.slice(0, 10))
      setAuthor(record.author)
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
      setResult(record.result)
      setMarkdown(record.markdown || renderMarkdown(record.result, record.scan))
      setArchiveSaved(null)
      setBriefBody(renderBriefBody(record.result.report))
      setActiveReportId(record.id)
      setEditing(false)
      setHighlight('')
      localStorage.setItem(LAST_REPO, record.repoPath)
      localStorage.setItem(LAST_REPOS, JSON.stringify(restoredRepos.map((item) => item.path)))
      flash(`已打开 ${record.repoName} 的历史周报`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  function requestRemoveReport(id: string): void {
    const report = reports.find((item) => item.id === id)
    setPendingDelete({ id, title: report?.title || report?.repoName || '这条生成记录' })
  }

  async function removeReport(): Promise<void> {
    const target = pendingDelete
    if (!target) return
    setPendingDelete(null)
    try {
      const removed = await rpc.deleteReport(target.id)
      if (!removed) {
        flash('记录已经不存在')
        return
      }
      setReports((current) => current.filter((item) => item.id !== target.id))
      if (activeReportId === target.id) setActiveReportId('')
      flash('生成记录已删除')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    }
  }

  useEffect(() => {
    if (!activeReportId || !result || !markdown) return
    const timer = window.setTimeout(() => {
      void rpc.saveReportDraft(activeReportId, markdown)
        .then((summary) => {
          setReports((current) => [summary, ...current.filter((item) => item.id !== summary.id)].slice(0, 20))
        })
        .catch((cause) => {
          setNotice(`草稿保存失败：${cause instanceof Error ? cause.message : String(cause)}`)
        })
    }, 700)
    return () => window.clearTimeout(timer)
  }, [activeReportId, result, markdown])

  useEffect(() => {
    if (outputMode === 'archive' && !foldersLoaded) void loadArchiveFolders()
  }, [outputMode, foldersLoaded])

  useEffect(() => {
    const stop = startTransport()
    const boot = async () => {
      try {
        const [list, history] = await Promise.all([
          rpc.listRecent(),
          rpc.listReports().catch(() => [] as ReportSummary[]),
        ])
        setRecent(list)
        setReports(history)
        // The bundled plugin is served from a loopback port that changes on
        // every app launch, so localStorage is only a same-session shortcut.
        // Fall back to the host-owned recent list for the next session.
        let savedPaths: string[] = []
        if (fixtureMode) {
          savedPaths = ['D:\\Develop\\yebian']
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
          setRepos(loaded)
          setRecent(loaded[loaded.length - 1].recent)
          setAuthor(primary.author)
          localStorage.setItem(LAST_REPO, primary.path)
          localStorage.setItem(LAST_REPOS, JSON.stringify(loaded.map((item) => item.path)))
          if (failed.length) setError(`${failed.length} 个上次使用的项目已无法打开，已跳过。`)
          await scanFor(loaded.map((item) => item.path), primary.author)
        } else if (failed.length) {
          setError('上次使用的项目已无法打开，请重新选择目录。')
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause))
      } finally {
        signalPainted()
      }
    }
    void boot()
    return stop
    // Boot-time scan uses the initial state on purpose; later scans are explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div class="app-shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-mark">W</span>
          <span class="brand-name">WeekPane</span>
          <span class="brand-sub">周报工作台</span>
        </div>
        <div class="topbar-context">
          <span class="context-repo">
            {repos.length > 1 ? `${repos[0].name} +${repos.length - 1}` : repo?.name || '未选择项目'}
          </span>
          <span class="context-dot">·</span>
          <span class="context-range"><CalendarIcon size={12} /> {rangeLabel(range)}</span>
        </div>
        <div class="topbar-actions">
          {scan && (
            <button type="button" class="btn btn-ghost btn-sm" onClick={() => setEvidenceOpen((value) => !value)}>
              <PanelIcon size={14} /> 证据 {scan.commits.length - excluded.size}
            </button>
          )}
          <button type="button" class="btn btn-ghost btn-sm" onClick={() => void scanFor(repos.map((item) => item.path))} disabled={!repos.length || busy}>
            <RefreshIcon size={13} /> {busy ? '扫描中' : '扫描'}
          </button>
          <button type="button" class="btn btn-primary btn-sm" onClick={() => void generate()} disabled={!scan || busy || generating}>
            <SparkIcon size={13} /> {generating ? '生成中' : result ? '重新生成' : '生成'}
          </button>
        </div>
      </header>

      {generating && (
        <div class="app-banner is-progress" role="status" aria-live="polite">
          <span class="app-progress-label">{progress?.message || '正在生成周报…'}</span>
          <span class="app-progress-track" aria-hidden="true">
            <i class="app-progress-fill" style={{ width: `${Math.max(2, progress?.percent || 0)}%` }} />
          </span>
          <span class="app-progress-pct">{Math.round(progress?.percent || 0)}%</span>
          <button type="button" onClick={cancelGenerate}>取消</button>
        </div>
      )}
      {error && (
        <div class="app-banner is-error">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>关闭</button>
        </div>
      )}
      {notice && <div class="app-banner is-notice">{notice}</div>}

      <div class={`workbench ${scan && evidenceOpen ? 'has-evidence' : ''}`}>
        <SetupPane
          repo={repo}
          repos={repos}
          recent={recent}
          reports={reports}
          activeReportId={activeReportId}
          preset={preset}
          customSince={customSince}
          customUntil={customUntil}
          author={author}
          excludeMerges={excludeMerges}
          excludeBots={excludeBots}
          tone={tone}
          extra={extra}
          scan={scan}
          onPick={() => void pickRepos()}
          onRecent={(path) => void inspectAndScan(path, true)}
          onRemoveRepo={removeRepo}
          onOpenReport={(id) => void openReport(id)}
          onDeleteReport={requestRemoveReport}
          onPreset={choosePreset}
          onCustomSince={setCustomSince}
          onCustomUntil={setCustomUntil}
          onAuthor={setAuthor}
          onExcludeMerges={setExcludeMerges}
          onExcludeBots={setExcludeBots}
          onTone={setTone}
          onExtra={setExtra}
        />

        <ReportPane
          scan={scan}
          result={result}
          excluded={excluded}
          markdown={markdown}
          editing={editing}
          generating={generating}
          outputMode={outputMode}
          briefBody={briefBody}
          folders={folders}
          archiveFolder={archiveFolder}
          archiveFormat={archiveFormat}
          archiveSaving={archiveSaving}
          archiveSaved={archiveSaved}
          archiveError={archiveError}
          onToggleEdit={() => setEditing((value) => !value)}
          onMarkdown={setMarkdown}
          onOutputMode={setOutputMode}
          onBriefBody={setBriefBody}
          onCopy={() => void copyMarkdown()}
          onCopyBrief={() => void copyBrief()}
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
      </div>

      <ConfirmDialog
        request={
          pendingDelete
            ? {
                title: `删除「${pendingDelete.title}」的生成记录？`,
                detail: '当前页面里的正文不会被清空；已归档到笔记库的文件也不受影响。',
                confirmLabel: '删除记录',
                tone: 'danger',
              }
            : null
        }
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void removeReport()}
      />
    </div>
  )
}

import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type {
  DateRange,
  GenerateResult,
  RangePreset,
  RecentRepo,
  RepoInfo,
  ReportRecord,
  ReportSummary,
  ScanResult,
} from './types'
import { SetupPane } from './components/SetupPane'
import { ReportPane } from './components/ReportPane'
import { EvidencePane } from './components/EvidencePane'
import { CalendarIcon, PanelIcon, RefreshIcon, SparkIcon } from './components/Icons'
import { fixtureMode, rpc, signalPainted, startTransport } from './lib/transport'
import { localDate, rangeLabel, resolveRange } from './lib/dates'
import { renderMarkdown } from './lib/report'

const LAST_REPO = 'weekpane.last-repo'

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
  const [repo, setRepo] = useState<RepoInfo | null>(null)
  const [preset, setPreset] = useState<RangePreset>('last-week')
  const [customSince, setCustomSince] = useState(initial.since)
  const [customUntil, setCustomUntil] = useState(initial.until)
  const [author, setAuthor] = useState('')
  const [excludeMerges, setExcludeMerges] = useState(false)
  const [excludeBots, setExcludeBots] = useState(true)
  const [tone, setTone] = useState<'standard' | 'concise' | 'detailed'>('standard')
  const [extra, setExtra] = useState('')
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
  const [evidenceOpen, setEvidenceOpen] = useState(() => window.innerWidth > 1180)
  const [highlight, setHighlight] = useState('')

  const range: DateRange = useMemo(
    () => resolveRange(preset, customSince, customUntil),
    [preset, customSince, customUntil],
  )

  function flash(message: string): void {
    setNotice(message)
    window.setTimeout(() => setNotice((current) => (current === message ? '' : current)), 2400)
  }

  function paramsFor(path: string, authorValue = author, dateRange: DateRange = range) {
    return {
      path,
      since: dateRange.since,
      until: dateRange.until,
      author: authorValue.trim(),
      excludeMerges,
      excludeBots,
    }
  }

  async function scanFor(path: string, authorValue = author, dateRange: DateRange = range): Promise<void> {
    setBusy(true)
    setError('')
    setHighlight('')
    try {
      const data = await rpc.scan(paramsFor(path, authorValue, dateRange))
      setScan(data)
      setExcluded(new Set())
      setResult(null)
      setMarkdown('')
      setActiveReportId('')
      setEditing(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  async function inspectAndScan(path: string): Promise<void> {
    setBusy(true)
    setError('')
    try {
      const info = await rpc.inspect(path)
      setRepo(info)
      setRecent(info.recent)
      setAuthor(info.author)
      localStorage.setItem(LAST_REPO, info.path)
      setScan(null)
      setResult(null)
      setMarkdown('')
      setActiveReportId('')
      await scanFor(info.path, info.author)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      setBusy(false)
    }
  }

  async function pickRepo(): Promise<void> {
    try {
      const path = await rpc.pickRepo()
      if (path) await inspectAndScan(path)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    }
  }

  function choosePreset(next: RangePreset): void {
    setPreset(next)
    if (!repo) return
    const nextRange = resolveRange(next, customSince, customUntil)
    void scanFor(repo.path, author, nextRange)
  }

  function cancelGenerate(): void {
    generateAbort.current?.abort()
  }

  async function generate(): Promise<void> {
    if (!repo || !scan || generating) return
    const controller = new AbortController()
    generateAbort.current = controller
    setGenerating(true)
    setError('')
    setProgress({ percent: 0, message: '正在准备生成…' })
    try {
      const data = await rpc.generate(
        {
          ...paramsFor(repo.path),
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
    try {
      await navigator.clipboard.writeText(markdown)
      flash('Markdown 已复制')
    } catch {
      setError('剪贴板不可用，请进入编辑模式手动复制')
    }
  }

  function downloadMarkdown(): void {
    if (!markdown) return
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${repo?.name || 'weekpane'}-weekly-${scan?.since.slice(0, 10) || ''}.md`
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function toggleCommit(hash: string): void {
    setResult(null)
    setMarkdown('')
    setActiveReportId('')
    setEditing(false)
    setExcluded((current) => {
      const next = new Set(current)
      if (next.has(hash)) next.delete(hash)
      else next.add(hash)
      return next
    })
  }

  function selectAll(selected: boolean): void {
    if (!scan) return
    setResult(null)
    setMarkdown('')
    setActiveReportId('')
    setEditing(false)
    setExcluded(selected ? new Set() : new Set(scan.commits.map((commit) => commit.hash)))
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
      const restoredRepo: RepoInfo = {
        path: record.scan.path,
        name: record.scan.name,
        branch: record.scan.branch,
        head: record.scan.head,
        author: record.scan.author,
        email: record.scan.email,
        branches: record.scan.branches,
        recent,
      }
      setRepo(restoredRepo)
      setPreset('custom')
      setCustomSince(record.scan.since.slice(0, 10))
      setCustomUntil(record.scan.until.slice(0, 10))
      setAuthor(record.author)
      setExcludeMerges(record.excludeMerges)
      setExcludeBots(record.excludeBots)
      setTone(record.tone === 'concise' || record.tone === 'detailed' ? record.tone : 'standard')
      setExtra(record.extraContext)
      setScan(record.scan)
      setExcluded(new Set(record.excluded))
      setResult(record.result)
      setMarkdown(record.markdown || renderMarkdown(record.result, record.scan))
      setActiveReportId(record.id)
      setEditing(false)
      setHighlight('')
      localStorage.setItem(LAST_REPO, record.repoPath)
      flash(`已打开 ${record.repoName} 的历史周报`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  async function removeReport(id: string): Promise<void> {
    if (!window.confirm('删除这条生成记录？当前页面里的正文不会被清空。')) return
    try {
      const removed = await rpc.deleteReport(id)
      if (!removed) {
        flash('记录已经不存在')
        return
      }
      setReports((current) => current.filter((item) => item.id !== id))
      if (activeReportId === id) setActiveReportId('')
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
        const saved = fixtureMode
          ? 'D:\\Develop\\yebian'
          : localStorage.getItem(LAST_REPO) || list[0]?.path || ''
        if (saved) await inspectAndScan(saved)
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
          <span class="context-repo">{repo?.name || '未选择项目'}</span>
          <span class="context-dot">·</span>
          <span class="context-range"><CalendarIcon size={12} /> {rangeLabel(range)}</span>
        </div>
        <div class="topbar-actions">
          <button type="button" class="btn btn-ghost btn-sm is-mobile" onClick={() => setEvidenceOpen(true)}>
            <PanelIcon size={14} /> 证据 {scan ? scan.commits.length - excluded.size : 0}
          </button>
          <button type="button" class="btn btn-ghost btn-sm" onClick={() => repo && void scanFor(repo.path)} disabled={!repo || busy}>
            <RefreshIcon size={13} /> {busy ? '扫描中' : '扫描'}
          </button>
          <button type="button" class="btn btn-primary btn-sm" onClick={() => void generate()} disabled={!scan || busy || generating}>
            <SparkIcon size={13} /> {generating ? '生成中' : result ? '重新生成' : '生成周报'}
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

      <div class="workbench">
        <SetupPane
          repo={repo}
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
          onPick={() => void pickRepo()}
          onRecent={(path) => void inspectAndScan(path)}
          onOpenReport={(id) => void openReport(id)}
          onDeleteReport={(id) => void removeReport(id)}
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
          onToggleEdit={() => setEditing((value) => !value)}
          onMarkdown={setMarkdown}
          onCopy={() => void copyMarkdown()}
          onDownload={downloadMarkdown}
          onOpenEvidence={() => setEvidenceOpen(true)}
          onHighlight={highlightEvidence}
        />

        {scan && (
          <>
            <div class={`evidence-scrim ${evidenceOpen ? 'is-open' : ''}`} onClick={() => setEvidenceOpen(false)} />
            <div class={`evidence-slot ${evidenceOpen ? 'is-open' : ''}`}>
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
    </div>
  )
}

import type { ComponentChildren } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { ReportKind, ReportRecord, ReportSummary } from '../types'
import { rpc } from '../lib/transport'
import { copyText } from '../lib/clipboard'
import { fullDayLabel } from '../lib/dates'
import { renderBriefBody, renderMarkdown, stripDailyPlanMarkdown } from '../lib/report'
import { markdownToSafeHtml } from '../lib/markdownPreview'
import { ConfirmDialog } from './ConfirmDialog'
import {
  BookIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  PinIcon,
  SearchIcon,
  TagIcon,
  TrashIcon,
  XIcon,
} from './Icons'

type Props = {
  nav?: ComponentChildren
  reports: ReportSummary[]
  onSummary: (summary: ReportSummary) => void
  onDeleted: (id: string) => void
  onOpenWorkspace: (id: string) => Promise<void> | void
  onNotify: (message: string) => void
}

type KindFilter = 'all' | ReportKind
type SortMode = 'updated' | 'created' | 'date'

function reportKind(value: string | undefined): ReportKind {
  return value === 'daily' ? 'daily' : 'weekly'
}

function reportDateOf(item: Pick<ReportSummary, 'reportDate' | 'since'>): string {
  return item.reportDate || item.since.slice(0, 10)
}

function formatUnix(unix: number): string {
  if (!unix) return ''
  const date = new Date(unix * 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getMonth() + 1}/${date.getDate()} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function parseTags(value: string): string[] {
  return [...new Set(
    value
      .split(/[,，\n]/)
      .map((item) => item.trim().replace(/^#/, ''))
      .filter(Boolean),
  )]
}

function periodText(item: ReportSummary): string {
  if (reportKind(item.kind) === 'daily') return fullDayLabel(reportDateOf(item))
  const since = item.since.slice(5, 10)
  const until = item.until.slice(5, 10)
  return since && until ? `${since} → ${until}` : reportDateOf(item)
}

export function LibraryPane(props: Props) {
  const [query, setQuery] = useState('')
  const [kindFilter, setKindFilter] = useState<KindFilter>('all')
  const [folderFilter, setFolderFilter] = useState('all')
  const [sortMode, setSortMode] = useState<SortMode>('updated')
  const [selectedId, setSelectedId] = useState('')
  const [record, setRecord] = useState<ReportRecord | null>(null)
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState('')
  const [title, setTitle] = useState('')
  const [folder, setFolder] = useState('')
  const [tagsText, setTagsText] = useState('')
  const [pinned, setPinned] = useState(false)
  const [metaSaving, setMetaSaving] = useState(false)
  const [organizeOpen, setOrganizeOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<ReportSummary | null>(null)
  const [error, setError] = useState('')
  const selectedRef = useRef('')
  selectedRef.current = selectedId

  const folderOptions = useMemo(
    () => [...new Set(props.reports.map((item) => item.folder || '待整理'))].sort((a, b) => a.localeCompare(b, 'zh-CN')),
    [props.reports],
  )

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const list = props.reports.filter((item) => {
      const kind = reportKind(item.kind)
      if (kindFilter !== 'all' && kind !== kindFilter) return false
      if (folderFilter !== 'all' && (item.folder || '待整理') !== folderFilter) return false
      if (!needle) return true
      return [
        item.title,
        item.repoName,
        item.excerpt || '',
        item.folder || '',
        item.reportDate || '',
        item.since,
        ...(item.tags || []),
      ]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
    list.sort((left, right) => {
      const pin = Number(Boolean(right.pinned)) - Number(Boolean(left.pinned))
      if (pin !== 0) return pin
      if (sortMode === 'created') return right.createdAt - left.createdAt
      if (sortMode === 'date') {
        return reportDateOf(right).localeCompare(reportDateOf(left)) || right.updatedAt - left.updatedAt
      }
      return right.updatedAt - left.updatedAt
    })
    return list
  }, [props.reports, query, kindFilter, folderFilter, sortMode])

  const filteredKey = filtered.map((item) => item.id).join('|')

  async function flushDraft(target = record): Promise<void> {
    if (!target) return
    const current = draft
    if (!current || current === target.markdown) return
    setSaving(true)
    try {
      const summary = await rpc.saveReportDraft(target.id, current)
      if (selectedRef.current === target.id) {
        setRecord((value) => value && value.id === target.id ? { ...value, markdown: current } : value)
        const now = new Date()
        setSavedAt(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`)
      }
      props.onSummary(summary)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setSaving(false)
    }
  }

  async function selectRecord(id: string): Promise<void> {
    if (!id) {
      if (record) await flushDraft(record)
      setSelectedId('')
      setRecord(null)
      setDraft('')
      return
    }
    if (id === selectedRef.current && record) return
    if (record) await flushDraft(record)
    selectedRef.current = id
    setSelectedId(id)
    setLoading(true)
    setError('')
    setEditing(false)
    try {
      const data = await rpc.loadReport(id)
      if (selectedRef.current !== id) return
      const kind = reportKind(data.kind)
      const date = data.reportDate || data.scan.since.slice(0, 10)
      const rawMarkdown = data.markdown || renderMarkdown(data.result, data.scan, kind, date)
      const markdown = kind === 'daily' ? stripDailyPlanMarkdown(rawMarkdown) : rawMarkdown
      const normalized: ReportRecord = {
        ...data,
        kind,
        reportDate: date,
        folder: data.folder || '待整理',
        tags: data.tags || [],
        pinned: Boolean(data.pinned),
        markdown,
      }
      setRecord(normalized)
      setDraft(markdown)
      setTitle(normalized.title)
      setFolder(normalized.folder || '待整理')
      setTagsText((normalized.tags || []).join('，'))
      setPinned(Boolean(normalized.pinned))
      setSavedAt('')
      setOrganizeOpen(false)
    } catch (cause) {
      if (selectedRef.current === id) {
        setError(cause instanceof Error ? cause.message : String(cause))
        setRecord(null)
        setDraft('')
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!filtered.length) {
      if (selectedId) {
        void selectRecord('')
      }
      return
    }
    if (!filtered.some((item) => item.id === selectedId)) {
      void selectRecord(filtered[0].id)
    }
    // Selection follows the filtered list; record content updates should not re-trigger loading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredKey, selectedId])

  useEffect(() => {
    if (!record || !draft || draft === record.markdown) return
    const timer = window.setTimeout(() => {
      void flushDraft(record)
    }, 800)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, record?.id, record?.markdown])

  async function saveMeta(pinOverride?: boolean): Promise<void> {
    if (!record) return
    setMetaSaving(true)
    setError('')
    try {
      const nextTitle = title.trim()
      if (!nextTitle) throw new Error('报告标题不能为空')
      const summary = await rpc.updateReportMeta({
        id: record.id,
        title: nextTitle,
        folder: folder.trim() || '待整理',
        tags: parseTags(tagsText),
        pinned: pinOverride ?? pinned,
      })
      props.onSummary(summary)
      setRecord((value) => value && value.id === summary.id
        ? {
            ...value,
            title: summary.title,
            folder: summary.folder,
            tags: summary.tags,
            pinned: summary.pinned,
            updatedAt: summary.updatedAt,
          }
        : value)
      setTitle(summary.title)
      setFolder(summary.folder)
      setTagsText(summary.tags.join('，'))
      setPinned(summary.pinned)
      props.onNotify(pinOverride === undefined ? '整理信息已保存' : (summary.pinned ? '已置顶' : '已取消置顶'))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setMetaSaving(false)
    }
  }

  async function copyMarkdown(): Promise<void> {
    if (!draft) return
    if (await copyText(draft)) props.onNotify('Markdown 已复制')
    else setError('剪贴板不可用，请进入编辑模式手动复制')
  }

  function downloadMarkdown(): void {
    if (!draft || !record) return
    const name = `${record.title.replace(/[\\/:*?"<>|]/g, '-').replace(/[. ]+$/g, '').slice(0, 80) || 'report'}.md`
    const blob = new Blob([draft], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = name
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function openInWorkspace(): Promise<void> {
    if (!record) return
    await flushDraft(record)
    await props.onOpenWorkspace(record.id)
  }

  async function confirmDelete(): Promise<void> {
    const target = pendingDelete
    if (!target) return
    setPendingDelete(null)
    try {
      const removed = await rpc.deleteReport(target.id)
      if (!removed) {
        props.onDeleted(target.id)
        props.onNotify('记录已经不存在')
        return
      }
      props.onDeleted(target.id)
      if (selectedRef.current === target.id) {
        setSelectedId('')
        setRecord(null)
        setDraft('')
      }
      props.onNotify('报告已从报告库删除')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    }
  }

  const activeKind = record ? reportKind(record.kind) : 'weekly'
  const activeDate = record ? (record.reportDate || record.scan.since.slice(0, 10)) : ''
  const briefText = record && activeKind === 'weekly'
    ? (record.briefBody || renderBriefBody(record.result.report))
    : ''
  const counts = {
    all: props.reports.length,
    weekly: props.reports.filter((item) => reportKind(item.kind) === 'weekly').length,
    daily: props.reports.filter((item) => reportKind(item.kind) === 'daily').length,
  }

  return (
    <>
      <aside class="wf-sidebar library-sidebar">
        {props.nav}
        <header class="wf-sidebar-head library-side-head">
          <div>
            <div class="library-head-kicker">资料库</div>
            <h1>报告库</h1>
          </div>
          <span class="library-total"><BookIcon size={13} /> {counts.all} 份</span>
        </header>

        <div class="library-tools">
          <label class="wf-search library-search">
            <SearchIcon size={13} />
            <input
              value={query}
              placeholder="搜索标题、内容、项目、标签"
              spellcheck={false}
              onInput={(event) => setQuery((event.currentTarget as HTMLInputElement).value)}
            />
            {query && (
              <button type="button" class="wf-search-clear" title="清空" onClick={() => setQuery('')}>
                <XIcon size={12} />
              </button>
            )}
          </label>
          <div class="library-filter-grid">
            <div class="wf-seg library-kind-seg" role="group" aria-label="报告类型">
              {([
                ['all', `全部 ${counts.all}`],
                ['weekly', `周报 ${counts.weekly}`],
                ['daily', `日报 ${counts.daily}`],
              ] as const).map(([id, label]) => (
                <button
                  type="button"
                  key={id}
                  class={kindFilter === id ? 'is-active' : ''}
                  onClick={() => setKindFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <select
              class="wf-select library-select"
              aria-label="按分组筛选"
              value={folderFilter}
              onChange={(event) => setFolderFilter((event.currentTarget as HTMLSelectElement).value)}
            >
              <option value="all">全部分组</option>
              {folderOptions.map((item) => <option value={item} key={item}>{item}</option>)}
            </select>
          </div>
          <div class="library-result-row">
            <span>显示 {filtered.length} / {counts.all}</span>
            <select
              class="wf-select library-select is-compact"
              aria-label="排序方式"
              value={sortMode}
              onChange={(event) => setSortMode((event.currentTarget as HTMLSelectElement).value as SortMode)}
            >
              <option value="updated">按最近调整</option>
              <option value="date">按周期日期</option>
              <option value="created">按创建时间</option>
            </select>
          </div>
        </div>

        <div class="wf-sidebar-nav library-list">
          {filtered.map((item) => {
            const kind = reportKind(item.kind)
            const active = selectedId === item.id
            return (
              <button
                type="button"
                key={item.id}
                class={`library-card ${active ? 'is-active' : ''}`}
                onClick={() => void selectRecord(item.id)}
              >
                <span class="library-card-top">
                  <span class={`kind-badge is-${kind}`}>{kind === 'daily' ? '日报' : '周报'}</span>
                  <span class="library-card-date">{periodText(item)}</span>
                  {item.pinned && <PinIcon size={12} class="library-pin" />}
                </span>
                <strong class="library-card-title">{item.title}</strong>
                {item.excerpt && <span class="library-card-excerpt">{item.excerpt}</span>}
                <span class="library-card-meta">
                  <span>{item.repoName || '未关联项目'}</span>
                  <span>{item.folder || '待整理'}</span>
                </span>
                {(item.tags || []).length > 0 && (
                  <span class="library-card-tags">
                    {(item.tags || []).slice(0, 4).map((tag) => <span key={tag}>{tag}</span>)}
                    {(item.tags || []).length > 4 && <span>+{item.tags.length - 4}</span>}
                  </span>
                )}
              </button>
            )
          })}
          {!filtered.length && (
            <div class="library-list-empty">
              <BookIcon size={20} />
              <strong>{counts.all ? '没有匹配的报告' : '报告库还是空的'}</strong>
              <span>{counts.all ? '换个关键词或筛选条件。' : '生成日报或周报后会自动归档到这里。'}</span>
            </div>
          )}
        </div>
      </aside>

      <main class="wf-main library-detail">
        {error && (
          <div class="app-banner is-error library-error">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')}>关闭</button>
          </div>
        )}

        {loading && !record ? (
          <div class="library-empty-detail"><span>正在读取报告…</span></div>
        ) : !record ? (
          <div class="library-empty-detail">
            <BookIcon size={30} />
            <h2>{counts.all ? '选择左侧报告查看' : '把日报和周报收进同一个库'}</h2>
            <p>{counts.all
              ? '可以在这里预览、编辑 Markdown、调整分组与标签，也可以把报告重新送回工作台继续生成。'
              : '日报、周报会自动保存；支持按类型、分组、标签和关键词筛选，后续生成周报时还能直接并入日报。'}</p>
          </div>
        ) : (
          <>
            <header class="library-detail-head">
              <div class="library-detail-title">
                <div class="library-detail-kicker">
                  <span class={`kind-badge is-${activeKind}`}>{activeKind === 'daily' ? '日报' : '周报'}</span>
                  <span>{activeKind === 'daily' ? fullDayLabel(activeDate) : `${record.scan.since.slice(0, 10)} → ${record.scan.until.slice(0, 10)}`}</span>
                  <span>更新于 {formatUnix(record.updatedAt)}</span>
                </div>
                <h2>{record.title}</h2>
                <div class="library-detail-meta">
                  <span>{record.repoName || '未关联项目'}</span>
                  <span>{record.result.evidence.length} 条提交</span>
                  <span>{record.result.engine === 'ai' ? '模型成稿' : '保守草稿'}</span>
                  {activeKind === 'weekly' && (record.dailyIds || []).length > 0 && (
                    <span>并入 {(record.dailyIds || []).length} 份日报</span>
                  )}
                </div>
              </div>
              <div class="library-detail-actions">
                <button type="button" class="wf-btn wf-btn-primary wf-btn-sm" onClick={() => void openInWorkspace()}>
                  在工作台打开
                </button>
                <button type="button" class="wf-icon-btn" title="复制 Markdown" aria-label="复制 Markdown" onClick={() => void copyMarkdown()}>
                  <CopyIcon size={15} />
                </button>
                <button type="button" class="wf-icon-btn" title="下载 Markdown" aria-label="下载 Markdown" onClick={downloadMarkdown}>
                  <DownloadIcon size={15} />
                </button>
                <button
                  type="button"
                  class="wf-icon-btn organize-toggle"
                  title="整理信息"
                  aria-label="整理信息"
                  aria-expanded={organizeOpen}
                  onClick={() => setOrganizeOpen((value) => !value)}
                >
                  <TagIcon size={15} />
                </button>
                <button type="button" class="wf-icon-btn library-delete-btn" title="删除记录" aria-label="删除记录" onClick={() => setPendingDelete(
                  props.reports.find((item) => item.id === record.id) || {
                    ...record,
                    kind: activeKind,
                    reportDate: activeDate,
                    dailyIds: record.dailyIds || [],
                    folder: record.folder || '待整理',
                    tags: record.tags || [],
                    pinned: Boolean(record.pinned),
                    excerpt: '',
                    commits: record.result.evidence.length,
                    totalCommits: record.scan.commits.length,
                    engine: record.result.engine,
                    provider: record.result.provider,
                    model: record.result.model,
                    estimatedCost: record.result.usage.estimatedCost,
                    currency: record.result.usage.currency,
                    hasMarkdown: Boolean(record.markdown),
                  },
                )}>
                  <TrashIcon size={15} />
                </button>
              </div>
            </header>

            <div class={`library-organize ${organizeOpen ? 'is-open' : ''}`}>
              <label class="wf-field library-org-field is-title">
                <span>标题</span>
                <input class="wf-input" value={title} onInput={(event) => setTitle((event.currentTarget as HTMLInputElement).value)} />
              </label>
              <label class="wf-field library-org-field">
                <span>分组</span>
                <input
                  class="wf-input"
                  list="wp-library-folders"
                  value={folder}
                  placeholder="待整理"
                  onInput={(event) => setFolder((event.currentTarget as HTMLInputElement).value)}
                />
                <datalist id="wp-library-folders">
                  {folderOptions.map((item) => <option value={item} key={item} />)}
                </datalist>
              </label>
              <label class="wf-field library-org-field is-tags">
                <span><TagIcon size={12} /> 标签</span>
                <input
                  class="wf-input"
                  value={tagsText}
                  placeholder="用逗号分隔"
                  onInput={(event) => setTagsText((event.currentTarget as HTMLInputElement).value)}
                />
              </label>
              <button
                type="button"
                class={`wf-btn wf-btn-sm library-pin-btn ${pinned ? 'is-on' : ''}`}
                title={pinned ? '取消置顶' : '置顶这份报告'}
                onClick={() => void saveMeta(!pinned)}
                disabled={metaSaving}
              >
                <PinIcon size={13} /> {pinned ? '已置顶' : '置顶'}
              </button>
              <button
                type="button"
                class="wf-btn wf-btn-primary wf-btn-sm"
                onClick={() => void saveMeta()}
                disabled={metaSaving}
              >
                <CheckIcon size={13} /> {metaSaving ? '保存中…' : '保存整理'}
              </button>
            </div>

            <div class="library-doc-bar">
              <div class="wf-tabs library-doc-tabs" role="tablist" aria-label="报告查看方式">
                <button type="button" role="tab" aria-selected={!editing} class={`wf-tab ${!editing ? 'is-active' : ''}`} onClick={() => setEditing(false)}>
                  预览
                </button>
                <button type="button" role="tab" aria-selected={editing} class={`wf-tab ${editing ? 'is-active' : ''}`} onClick={() => setEditing(true)}>
                  编辑 Markdown
                </button>
              </div>
              <span class={`library-save-state ${saving ? 'is-saving' : savedAt ? 'is-saved' : ''}`}>
                {saving ? '正在保存…' : savedAt ? `已自动保存 ${savedAt}` : '内容修改自动保存到本地报告库'}
              </span>
            </div>

            <div class="library-doc-scroll">
              {editing ? (
                <textarea
                  class="library-markdown-editor"
                  value={draft}
                  spellcheck={false}
                  aria-label="报告 Markdown"
                  onInput={(event) => setDraft((event.currentTarget as HTMLTextAreaElement).value)}
                />
              ) : (
                <div class="library-preview-wrap">
                  {briefText && (
                    <details class="library-brief-box">
                      <summary>公司周报短版</summary>
                      <pre>{briefText}</pre>
                    </details>
                  )}
                  <article
                    class="markdown-preview"
                    dangerouslySetInnerHTML={{ __html: markdownToSafeHtml(draft) }}
                  />
                </div>
              )}
            </div>
          </>
        )}
      </main>

      <ConfirmDialog
        request={pendingDelete
          ? {
              title: `从报告库删除「${pendingDelete.title}」？`,
              detail: '只删除报告库里的本机记录；已经导出到笔记库的文件不会受影响。',
              confirmLabel: '删除记录',
              tone: 'danger',
            }
          : null}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </>
  )
}

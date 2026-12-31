import type { ComponentChildren } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type {
  ScheduleDocDetail,
  ScheduleDocSummary,
  ScheduleDraftItem,
  ScheduleImportDoc,
  ScheduleItem,
  UpdateScheduleItemParams,
} from '../types'
import { rpc } from '../lib/transport'
import { ConfirmDialog } from './ConfirmDialog'
import {
  AlertIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  EditIcon,
  FileIcon,
  PlusIcon,
  SearchIcon,
  SparkIcon,
  TrashIcon,
  XIcon,
} from './Icons'

type Props = {
  nav?: ComponentChildren
  docs: ScheduleDocSummary[]
  authorTerms: string[]
  onChanged: () => Promise<void> | void
  onNotify: (message: string) => void
}

type StatusFilter = 'all' | 'active' | 'archived'
type ItemFilter = 'all' | 'mine' | 'candidate' | 'confirmed' | 'pending' | 'excluded'
type ItemSort = 'smart' | 'week' | 'project'
type FocusFilter = 'all' | 'urgent' | 'complex' | 'blocked'

type WeekRange = {
  start: string
  end: string
}

type ImageDocBrief = {
  scope: string
  tasks: string[]
}

type NewItemState = {
  task: string
  project: string
  module: string
  owner: string
  weekStart: string
  weekEnd: string
  weekLabel: string
  status: string
  mineOverride: number
  note: string
  stage: string
  platform: string
  nature: string
  prerequisite: string
  wave: string
  complexity: string
  deadline: string
  estimatedDays: string
  linkedItems: string
  deliveryNote: string
  checklist: string[]
}

const ITEM_STATUS: Array<[string, string]> = [
  ['candidate', '候选'],
  ['confirmed', '已确认'],
  ['excluded', '已排除'],
]

const MINE_OVERRIDE: Array<[number, string]> = [
  [0, '自动判定'],
  [1, '算作我的'],
  [-1, '不算我的'],
]

const SELF_PHRASES = ['我负责', '我参与', '我主导', '我跟进', '我来负责', '我这边负责', '我配合', '我推动', '我承接']
const TASK_COLLATOR = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })

function emptyDraft(): ScheduleDraftItem {
  return {
    task: '',
    project: '',
    module: '',
    owner: '',
    weekStart: '',
    weekEnd: '',
    weekLabel: '',
    status: 'candidate',
    mine: false,
    mineOverride: 0,
    sourceRef: '',
    rawText: '',
    note: '',
    stage: '',
    platform: '',
    nature: '',
    prerequisite: '',
    wave: '',
    complexity: '',
    deadline: '',
    estimatedDays: '',
    linkedItems: '',
    deliveryNote: '',
    checklist: [],
  }
}

function emptyNewItem(): NewItemState {
  return {
    task: '',
    project: '',
    module: '',
    owner: '',
    weekStart: '',
    weekEnd: '',
    weekLabel: '',
    status: 'candidate',
    mineOverride: 0,
    note: '',
    stage: '',
    platform: '',
    nature: '',
    prerequisite: '',
    wave: '',
    complexity: '',
    deadline: '',
    estimatedDays: '',
    linkedItems: '',
    deliveryNote: '',
    checklist: [],
  }
}

function sourceKindLabel(kind: string): string {
  if (kind === 'excel') return 'Excel'
  if (kind === 'csv') return 'CSV'
  if (kind === 'image') return '图片'
  if (kind === 'pdf') return 'PDF'
  if (kind === 'markdown') return 'MD'
  return '文本'
}

function sourceKindClass(kind: string): string {
  if (['excel', 'csv', 'image', 'pdf', 'markdown', 'text'].includes(kind)) return kind
  return 'text'
}

function structuredDocBrief(items: ScheduleItem[]): string {
  const stages = new Set(items.map((item) => item.stage.trim()).filter(Boolean)).size
  const checklists = items.filter((item) => item.checklist.length > 0).length
  return [
    stages ? `${stages} 个阶段` : '',
    checklists ? `${checklists} 项带执行清单` : '',
  ].filter(Boolean).join(' · ')
}

function imageDocBrief(items: ScheduleItem[]): ImageDocBrief {
  const mine = items.filter((item) => item.mine && item.status !== 'excluded')
  if (!mine.length) return { scope: '暂未匹配到你的任务', tasks: [] }
  const roleCounts = new Map<string, number>()
  const names = mine.map((item) => {
    const role = item.owner.match(/^([^：:]+)[：:]/)?.[1].trim() || ''
    if (role) roleCounts.set(role, (roleCounts.get(role) || 0) + 1)
    const roleSuffix = role ? ` · ${role}` : ''
    return (roleSuffix && item.task.endsWith(roleSuffix) ? item.task.slice(0, -roleSuffix.length) : item.task).trim()
  }).filter(Boolean)
  const roles = [...roleCounts.entries()]
  const scope = roles.length === 1 && roles[0][1] === mine.length
    ? `${roles[0][0]} ${mine.length} 项`
    : `我的 ${mine.length} 项${roles.length ? `（${roles.map(([role, count]) => `${role} ${count}`).join(' · ')}）` : ''}`
  return { scope, tasks: names }
}

function itemStatusLabel(status: string): string {
  return ITEM_STATUS.find(([value]) => value === status)?.[1] || '候选'
}

function guessMine(override: number, owner: string, rawText: string, terms: string[]): boolean {
  if (override === 1) return true
  if (override === -1) return false
  const combined = `${owner} ${rawText}`
  if (SELF_PHRASES.some((phrase) => combined.includes(phrase))) return true
  const haystack = (owner.trim() ? owner : rawText).toLowerCase()
  return terms.some((term) => {
    const needle = term.trim().toLowerCase()
    return Boolean(needle) && haystack.includes(needle)
  })
}

function weekText(item: { weekStart: string; weekEnd: string; weekLabel: string }): string {
  if (item.weekStart && item.weekEnd) {
    return item.weekStart === item.weekEnd ? item.weekStart : `${item.weekStart} ~ ${item.weekEnd}`
  }
  return item.weekStart || item.weekEnd || item.weekLabel || '未标注周次'
}

function formatUnix(unix: number): string {
  if (!unix) return ''
  const date = new Date(unix * 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getMonth() + 1}/${date.getDate()} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function dateKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function weekRangeForOffset(anchor: Date, offsetWeeks: number): WeekRange {
  const day = anchor.getDay()
  const monday = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())
  monday.setDate(monday.getDate() + (day === 0 ? -6 : 1 - day) + offsetWeeks * 7)
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
  return { start: dateKey(monday), end: dateKey(sunday) }
}

function parseWeekRange(value: string): WeekRange | null {
  const match = value.match(/(\d{4}-\d{2}-\d{2})\s*(?:~|～|至|到|—|–)\s*(\d{4}-\d{2}-\d{2})/)
  if (!match || match[1] > match[2]) return null
  return { start: match[1], end: match[2] }
}

function rangesOverlap(left: WeekRange, right: WeekRange): boolean {
  return left.start <= right.end && left.end >= right.start
}

function dayDistance(left: string, right: string): number {
  const start = Date.parse(`${left}T00:00:00Z`)
  const end = Date.parse(`${right}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0
  return Math.max(0, Math.round(Math.abs(start - end) / 86_400_000))
}

function deadlineDistance(deadline: string, today: string): number | null {
  if (!deadline || !today) return null
  const target = Date.parse(`${deadline}T00:00:00Z`)
  const base = Date.parse(`${today}T00:00:00Z`)
  if (!Number.isFinite(target) || !Number.isFinite(base)) return null
  return Math.round((target - base) / 86_400_000)
}

function isHighComplexity(item: { complexity: string }): boolean {
  return /高|复杂|hard|high/i.test(item.complexity)
}

function matchesFocus(item: ScheduleItem, focus: FocusFilter, today: string): boolean {
  if (focus === 'all') return true
  if (item.status === 'excluded') return false
  if (focus === 'urgent') {
    const days = deadlineDistance(item.deadline, today)
    return days !== null && days <= 3
  }
  if (focus === 'complex') return isHighComplexity(item)
  return Boolean(item.prerequisite.trim())
}

function formatEstimate(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  return /[天日d]$/i.test(trimmed) ? trimmed : `${trimmed} 天`
}

function coverageRange(items: Array<{ weekStart: string; weekEnd: string; deadline: string }>): WeekRange | null {
  let start = ''
  let end = ''
  for (const item of items) {
    const first = item.weekStart || item.deadline
    const last = item.weekEnd || item.deadline
    if (first && (!start || first < start)) start = first
    if (item.deadline && (!end || item.deadline > end)) end = item.deadline
    if (last && (!end || last > end)) end = last
  }
  if (!start || !end || start > end) return null
  return { start, end }
}

function scopeRelation(scope: string, currentWeek: WeekRange, nextWeek: WeekRange): string {
  const range = parseWeekRange(scope)
  if (!range) return '周次待定'
  if (rangesOverlap(range, nextWeek)) return '下周相关'
  if (rangesOverlap(range, currentWeek)) return '本周排期'
  if (range.start > nextWeek.end) return '后续排期'
  if (range.end < currentWeek.start) return '历史排期'
  return '跨周排期'
}

function docRelevance(doc: ScheduleDocSummary, currentWeek: WeekRange, nextWeek: WeekRange): number {
  const archivePenalty = doc.status === 'archived' ? 10_000 : 0
  const range = parseWeekRange(doc.weekScope)
  if (!range) return archivePenalty + 500
  if (rangesOverlap(range, nextWeek)) return archivePenalty
  if (rangesOverlap(range, currentWeek)) return archivePenalty + 20
  if (range.start > nextWeek.end) return archivePenalty + 40 + Math.min(dayDistance(nextWeek.end, range.start), 300)
  if (range.end < currentWeek.start) return archivePenalty + 300 + Math.min(dayDistance(range.end, currentWeek.start), 300)
  return archivePenalty + 80
}

function pickSmartDocument(docs: ScheduleDocSummary[], currentWeek: WeekRange, nextWeek: WeekRange): string {
  if (!docs.length) return ''
  return [...docs].sort((left, right) =>
    docRelevance(left, currentWeek, nextWeek) - docRelevance(right, currentWeek, nextWeek)
    || Number(right.status === 'active') - Number(left.status === 'active')
    || right.updatedAt - left.updatedAt
    || TASK_COLLATOR.compare(left.title, right.title))[0].id
}

function normalizedTask(value: string): string {
  return value.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')
}

function compactRange(range: WeekRange): string {
  return `${range.start.slice(5).replace('-', '/')} – ${range.end.slice(5).replace('-', '/')}`
}

function relationTone(relation: string): string {
  if (relation === '下周相关') return 'next'
  if (relation === '本周排期') return 'current'
  if (relation === '周次待定') return 'pending'
  if (relation === '历史排期' || relation === '已归档') return 'past'
  if (relation === '跨周排期') return 'span'
  return 'later'
}

function compactWeek(value: { weekStart: string; weekEnd: string; weekLabel: string }): string {
  if (value.weekStart && value.weekEnd && value.weekStart <= value.weekEnd) {
    return value.weekStart === value.weekEnd ? value.weekStart : compactRange({ start: value.weekStart, end: value.weekEnd })
  }
  const parsed = parseWeekRange(value.weekLabel)
  if (parsed) return compactRange(parsed)
  return value.weekLabel || '周次待补'
}

function itemWeekRange(item: { weekStart: string; weekEnd: string; weekLabel: string }): WeekRange | null {
  if (item.weekStart && item.weekEnd && item.weekStart <= item.weekEnd) {
    return { start: item.weekStart, end: item.weekEnd }
  }
  return parseWeekRange(item.weekLabel)
}

function itemRelation(item: ScheduleItem, currentWeek: WeekRange, nextWeek: WeekRange): string {
  const range = itemWeekRange(item)
  if (!range) return '周次待定'
  return scopeRelation(`${range.start} ~ ${range.end}`, currentWeek, nextWeek)
}

function itemRank(item: ScheduleItem, currentWeek: WeekRange, nextWeek: WeekRange, today: string): number {
  if (item.status === 'excluded') return 900
  const range = itemWeekRange(item)
  const due = deadlineDistance(item.deadline, today)
  if (item.mine && due !== null && due <= 3) {
    return -50 + Math.max(-7, due) + (isHighComplexity(item) ? -1 : 0)
  }
  if (!range) {
    if (item.mine) return (item.status === 'candidate' ? 0 : 8) + (isHighComplexity(item) ? -0.5 : 0)
    return 22
  }
  if (rangesOverlap(range, nextWeek)) {
    if (item.mine) return (item.status === 'candidate' ? 4 : 10) + (isHighComplexity(item) ? -0.5 : 0)
    return 24
  }
  if (rangesOverlap(range, currentWeek)) {
    if (item.mine) return item.status === 'candidate' ? 6 : 12
    return 30
  }
  if (range.start > nextWeek.end) {
    const distance = Math.min(dayDistance(nextWeek.end, range.start), 300)
    return (item.mine ? (item.status === 'candidate' ? 14 : 18) : 40) + distance
  }
  if (range.end < currentWeek.start) {
    const distance = Math.min(dayDistance(range.end, currentWeek.start), 300)
    return (item.mine ? 50 : 60) + distance
  }
  return item.mine ? 16 : 35
}

function weekSuggestion(item: ScheduleItem, currentWeek: WeekRange, nextWeek: WeekRange): { label: string; patch: Omit<UpdateScheduleItemParams, 'id'> } | null {
  if (itemWeekRange(item)) return null
  const source = `${item.task} ${item.note} ${item.weekLabel}`
  if (/下周|下星期|下礼拜|next\s*week/i.test(source)) {
    return {
      label: `定为下周 · ${compactRange(nextWeek)}`,
      patch: { weekStart: nextWeek.start, weekEnd: nextWeek.end, weekLabel: `${nextWeek.start} ~ ${nextWeek.end}` },
    }
  }
  if (/本周|这周|本星期|this\s*week/i.test(source)) {
    return {
      label: `定为本周 · ${compactRange(currentWeek)}`,
      patch: { weekStart: currentWeek.start, weekEnd: currentWeek.end, weekLabel: `${currentWeek.start} ~ ${currentWeek.end}` },
    }
  }
  return null
}

function duplicateItemIds(items: ScheduleItem[]): Set<string> {
  const groups = new Map<string, string[]>()
  for (const item of items) {
    if (item.status === 'excluded') continue
    const key = normalizedTask(item.task)
    if (!key) continue
    groups.set(key, [...(groups.get(key) || []), item.id])
  }
  const duplicates = new Set<string>()
  for (const ids of groups.values()) {
    if (ids.length > 1) ids.forEach((id) => duplicates.add(id))
  }
  return duplicates
}

function matchesItemFilter(item: ScheduleItem, filter: ItemFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'mine') return item.mine && item.status !== 'excluded'
  if (filter === 'candidate') return item.mine && item.status === 'candidate'
  if (filter === 'confirmed') return item.mine && item.status === 'confirmed'
  if (filter === 'pending') return item.mine && item.status !== 'excluded' && !itemWeekRange(item)
  return item.status === 'excluded'
}

const ITEM_FILTERS: Array<[ItemFilter, string]> = [
  ['all', '全部'],
  ['mine', '我的'],
  ['candidate', '待我确认'],
  ['confirmed', '已确认'],
  ['pending', '周次待定'],
  ['excluded', '已排除'],
]

export function SchedulePane(props: Props) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [itemQuery, setItemQuery] = useState('')
  const [itemFilter, setItemFilter] = useState<ItemFilter>('all')
  const [itemSort, setItemSort] = useState<ItemSort>('smart')
  const [focusFilter, setFocusFilter] = useState<FocusFilter>('all')
  const [quickBusyId, setQuickBusyId] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [detail, setDetail] = useState<ScheduleDocDetail | null>(null)
  const [imageBriefs, setImageBriefs] = useState<Record<string, ImageDocBrief>>({})
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [docTitle, setDocTitle] = useState('')
  const [docScope, setDocScope] = useState('')
  const [metaSaving, setMetaSaving] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [pasteTitle, setPasteTitle] = useState('')
  const [pasteScope, setPasteScope] = useState('')
  const [previewDocs, setPreviewDocs] = useState<ScheduleImportDoc[] | null>(null)
  const [previewErrors, setPreviewErrors] = useState<string[]>([])
  const [previewTerms, setPreviewTerms] = useState<string[]>([])
  const [previewFilter, setPreviewFilter] = useState<'all' | 'mine' | 'issues'>('all')
  const [previewEditing, setPreviewEditing] = useState('')
  const [savingPreview, setSavingPreview] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [newItem, setNewItem] = useState<NewItemState>(emptyNewItem)
  const [itemBusy, setItemBusy] = useState(false)
  const [itemDraft, setItemDraft] = useState<ScheduleItem | null>(null)
  const [pendingDelete, setPendingDelete] = useState(false)
  const selectedRef = useRef('')
  selectedRef.current = selectedId

  const documentKey = props.docs.map((doc) => `${doc.id}:${doc.updatedAt}`).join('|')
  const imageDocsKey = props.docs
    .filter((doc) => doc.sourceKind === 'image')
    .map((doc) => `${doc.id}:${doc.updatedAt}`)
    .join('|')
  const terms = previewDocs !== null && previewTerms.length ? previewTerms : props.authorTerms
  const weeks = useMemo(() => ({
    current: weekRangeForOffset(new Date(), 0),
    next: weekRangeForOffset(new Date(), 1),
  }), [])
  const currentWeek = weeks.current
  const nextWeek = weeks.next
  const todayKey = useMemo(() => dateKey(new Date()), [])

  useEffect(() => {
    const docs = props.docs.filter((doc) => doc.sourceKind === 'image')
    if (!docs.length) {
      setImageBriefs({})
      return
    }
    let cancelled = false
    void Promise.all(docs.map(async (doc) => {
      try {
        const data = await rpc.getScheduleSource(doc.id)
        return [doc.id, imageDocBrief(data.items)] as const
      } catch {
        return null
      }
    })).then((entries) => {
      if (cancelled) return
      const next: Record<string, ImageDocBrief> = {}
      for (const entry of entries) {
        if (entry) next[entry[0]] = entry[1]
      }
      setImageBriefs(next)
    })
    return () => { cancelled = true }
    // The key carries the image document ids and versions; avoid refetching on unrelated list renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageDocsKey])

  useEffect(() => {
    if (!detail) return
    setImageBriefs((current) => ({ ...current, [detail.doc.id]: imageDocBrief(detail.items) }))
  }, [detail])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const rank = (doc: ScheduleDocSummary) => docRelevance(doc, currentWeek, nextWeek)
    return props.docs
      .filter((doc) => {
        if (statusFilter === 'active' && doc.status !== 'active') return false
        if (statusFilter === 'archived' && doc.status !== 'archived') return false
        if (!needle) return true
        return [doc.title, doc.fileName, doc.weekScope, doc.excerpt, doc.sourceKind]
          .join(' ')
          .toLowerCase()
          .includes(needle)
      })
      .sort((left, right) =>
        rank(left) - rank(right)
        || Number(right.status === 'active') - Number(left.status === 'active')
        || right.updatedAt - left.updatedAt
        || TASK_COLLATOR.compare(left.title, right.title))
  }, [props.docs, query, statusFilter, currentWeek, nextWeek])

  const counts = useMemo(() => ({
    all: props.docs.length,
    active: props.docs.filter((doc) => doc.status === 'active').length,
    archived: props.docs.filter((doc) => doc.status === 'archived').length,
  }), [props.docs])

  const docStats = useMemo(() => {
    const items = detail?.items || []
    const activeMine = items.filter((item) => item.mine && item.status !== 'excluded')
    return {
      all: items.length,
      mine: activeMine.length,
      candidate: activeMine.filter((item) => item.status === 'candidate').length,
      confirmed: activeMine.filter((item) => item.status === 'confirmed').length,
      pending: activeMine.filter((item) => !itemWeekRange(item)).length,
      excluded: items.filter((item) => item.status === 'excluded').length,
    }
  }, [detail])

  const duplicateIds = useMemo(() => duplicateItemIds(detail?.items || []), [detail])

  const focusCounts = useMemo(() => {
    const base = (detail?.items || []).filter((item) => item.status !== 'excluded' && matchesItemFilter(item, itemFilter))
    return {
      all: base.length,
      urgent: base.filter((item) => matchesFocus(item, 'urgent', todayKey)).length,
      complex: base.filter((item) => matchesFocus(item, 'complex', todayKey)).length,
      blocked: base.filter((item) => matchesFocus(item, 'blocked', todayKey)).length,
    }
  }, [detail, itemFilter, todayKey])

  const visibleItems = useMemo(() => {
    if (!detail) return []
    const needle = itemQuery.trim().toLowerCase()
    const list = detail.items.filter((item) => {
      if (!matchesItemFilter(item, itemFilter)) return false
      if (!matchesFocus(item, focusFilter, todayKey)) return false
      if (!needle) return true
      return [
        item.task,
        item.project,
        item.module,
        item.owner,
        item.note,
        item.weekLabel,
        item.sourceRef,
        item.stage,
        item.platform,
        item.nature,
        item.prerequisite,
        item.wave,
        item.complexity,
        item.deadline,
        item.estimatedDays,
        item.linkedItems,
        item.deliveryNote,
        item.checklist.join(' '),
      ]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
    return [...list].sort((left, right) => {
      const excludedOrder = Number(left.status === 'excluded') - Number(right.status === 'excluded')
      if (excludedOrder) return excludedOrder
      if (itemSort === 'smart') {
        return itemRank(left, currentWeek, nextWeek, todayKey) - itemRank(right, currentWeek, nextWeek, todayKey)
          || TASK_COLLATOR.compare(left.project, right.project)
          || TASK_COLLATOR.compare(left.task, right.task)
      }
      if (itemSort === 'week') {
        const leftRange = itemWeekRange(left)
        const rightRange = itemWeekRange(right)
        return Number(!leftRange) - Number(!rightRange)
          || (leftRange?.start || '').localeCompare(rightRange?.start || '')
          || TASK_COLLATOR.compare(left.task, right.task)
      }
      return TASK_COLLATOR.compare(left.project || '未归属项目', right.project || '未归属项目')
        || TASK_COLLATOR.compare(left.task, right.task)
    })
  }, [detail, itemQuery, itemFilter, itemSort, focusFilter, currentWeek, nextWeek, todayKey])

  const previewStats = useMemo(() => {
    let total = 0
    let mine = 0
    let issues = 0
    for (const doc of previewDocs || []) {
      const scope = parseWeekRange(doc.weekScope)
      for (const item of doc.items) {
        total += 1
        if (guessMine(item.mineOverride, item.owner, item.rawText || item.task, terms)) mine += 1
        if (!item.owner.trim() || !(itemWeekRange(item) || scope)) issues += 1
      }
    }
    return { total, mine, issues }
  }, [previewDocs, terms])

  async function openDoc(id: string): Promise<void> {
    if (!id) {
      selectedRef.current = ''
      setSelectedId('')
      setDetail(null)
      return
    }
    if (selectedRef.current === id && detail?.doc.id === id && !loadingDetail) return
    selectedRef.current = id
    setSelectedId(id)
    setLoadingDetail(true)
    setError('')
    setItemQuery('')
    setItemFilter('all')
    setFocusFilter('all')
    setAddOpen(false)
    setItemDraft(null)
    try {
      const data = await rpc.getScheduleSource(id)
      if (selectedRef.current !== id) return
      setDetail(data)
      setDocTitle(data.doc.title)
      setDocScope(data.doc.weekScope)
    } catch (cause) {
      if (selectedRef.current === id) {
        setError(cause instanceof Error ? cause.message : String(cause))
        setDetail(null)
      }
    } finally {
      setLoadingDetail(false)
    }
  }

  useEffect(() => {
    if (!props.docs.length) {
      if (selectedId) {
        selectedRef.current = ''
        setSelectedId('')
        setDetail(null)
      }
      return
    }
    if (!props.docs.some((doc) => doc.id === selectedId)) {
      void openDoc(pickSmartDocument(props.docs, currentWeek, nextWeek))
    }
    // Selection follows the document list; detail edits do not re-trigger loading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentKey, selectedId])

  async function startPreview(params: { paths?: string[]; text?: string; title?: string; weekScope?: string }): Promise<void> {
    setBusy(true)
    setError('')
    try {
      const preview = await rpc.previewScheduleImport(params)
      setPreviewDocs(preview.docs)
      setPreviewErrors(preview.errors)
      setPreviewTerms(preview.authorTerms)
      setPreviewFilter('all')
      setPreviewEditing('')
      setPasteOpen(false)
      if (!preview.docs.length && preview.errors.length) {
        setError(preview.errors.join('；'))
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }

  async function importFiles(): Promise<void> {
    if (previewDocs !== null) return
    try {
      const paths = await rpc.pickScheduleFiles()
      if (!paths.length) return
      await startPreview({ paths })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    }
  }

  async function previewPasted(): Promise<void> {
    if (!pasteText.trim()) {
      setError('请先粘贴排期文本或 Markdown 表格')
      return
    }
    await startPreview({
      text: pasteText,
      title: pasteTitle.trim(),
      weekScope: pasteScope.trim(),
    })
  }

  function cancelPreview(): void {
    setPreviewDocs(null)
    setPreviewErrors([])
    setPreviewEditing('')
    setPreviewFilter('all')
    setError('')
  }

  function patchPreviewDoc(index: number, patch: Partial<ScheduleImportDoc>): void {
    setPreviewDocs((list) => list && list.map((doc, at) => (at === index ? { ...doc, ...patch } : doc)))
  }

  function patchPreviewItem(docIndex: number, itemIndex: number, patch: Partial<ScheduleDraftItem>): void {
    setPreviewDocs((list) => list && list.map((doc, at) => {
      if (at !== docIndex) return doc
      return { ...doc, items: doc.items.map((item, position) => (position === itemIndex ? { ...item, ...patch } : item)) }
    }))
  }

  function addPreviewItem(docIndex: number): void {
    const nextIndex = previewDocs?.[docIndex]?.items.length ?? 0
    setPreviewEditing(`${docIndex}:${nextIndex}`)
    setPreviewDocs((list) => list && list.map((doc, at) => (
      at === docIndex ? { ...doc, items: [...doc.items, emptyDraft()] } : doc
    )))
  }

  function removePreviewItem(docIndex: number, itemIndex: number): void {
    setPreviewEditing('')
    setPreviewDocs((list) => list && list.map((doc, at) => (
      at === docIndex ? { ...doc, items: doc.items.filter((_, position) => position !== itemIndex) } : doc
    )))
  }

  function applyPreviewScope(docIndex: number): void {
    const doc = previewDocs?.[docIndex]
    const scope = doc ? parseWeekRange(doc.weekScope) : null
    if (!scope) return
    patchPreviewDoc(docIndex, {
      items: doc!.items.map((item) => itemWeekRange(item)
        ? item
        : { ...item, weekStart: scope.start, weekEnd: scope.end, weekLabel: `${scope.start} ~ ${scope.end}` }),
    })
  }

  async function savePreview(): Promise<void> {
    if (previewDocs === null || savingPreview) return
    const docs = previewDocs
    if (!docs.length) {
      setError('预览中没有可保存的排期文档')
      return
    }
    setSavingPreview(true)
    setError('')
    const remaining: ScheduleImportDoc[] = []
    const failures: string[] = []
    let savedCount = 0
    let lastSavedId = ''
    for (const doc of docs) {
      const items = doc.items
        .map((item) => ({
          ...item,
          task: item.task.trim(),
          owner: item.owner.trim(),
          project: item.project.trim(),
          module: item.module.trim(),
          note: item.note.trim(),
          stage: item.stage.trim(),
          platform: item.platform.trim(),
          nature: item.nature.trim(),
          prerequisite: item.prerequisite.trim(),
          wave: item.wave.trim(),
          complexity: item.complexity.trim(),
          deadline: item.deadline.trim(),
          estimatedDays: item.estimatedDays.trim(),
          linkedItems: item.linkedItems.trim(),
          deliveryNote: item.deliveryNote.trim(),
          checklist: item.checklist.map((entry) => entry.trim()).filter(Boolean),
        }))
        .filter((item) => item.task)
      if (!items.length && !doc.rawText.trim()) {
        failures.push(`${doc.title || doc.fileName || '未命名排期'}：没有可保存的排期内容`)
        remaining.push(doc)
        continue
      }
      try {
        const saved = await rpc.saveScheduleSource({
          title: doc.title.trim() || doc.fileName || '未命名排期',
          sourceKind: doc.sourceKind,
          fileName: doc.fileName,
          contentHash: doc.contentHash,
          rawText: doc.rawText,
          weekScope: doc.weekScope.trim(),
          sourcePath: doc.sourcePath || undefined,
          items,
        })
        savedCount += 1
        lastSavedId = saved.doc.id
      } catch (cause) {
        failures.push(`${doc.title || doc.fileName || '未命名排期'}：${cause instanceof Error ? cause.message : String(cause)}`)
        remaining.push(doc)
      }
    }
    setSavingPreview(false)
    if (savedCount > 0) {
      await props.onChanged()
      props.onNotify(`已保存 ${savedCount} 份排期文档`)
      if (lastSavedId) {
        selectedRef.current = ''
        await openDoc(lastSavedId)
      }
    }
    if (failures.length) {
      setPreviewDocs(remaining.length ? remaining : null)
      setPreviewErrors(failures)
      if (!savedCount) setError(failures.join('；'))
    } else {
      setPreviewDocs(null)
      setPreviewErrors([])
    }
  }

  async function saveMeta(): Promise<void> {
    if (!detail || metaSaving) return
    const nextTitle = docTitle.trim()
    if (!nextTitle) {
      setError('排期文档标题不能为空')
      return
    }
    setMetaSaving(true)
    setError('')
    try {
      const summary = await rpc.updateScheduleSource({
        id: detail.doc.id,
        title: nextTitle,
        weekScope: docScope.trim(),
      })
      setDetail((current) => current && current.doc.id === summary.id
        ? { ...current, doc: { ...current.doc, title: summary.title, weekScope: summary.weekScope, updatedAt: summary.updatedAt } }
        : current)
      setDocTitle(summary.title)
      setDocScope(summary.weekScope)
      await props.onChanged()
      props.onNotify('排期文档信息已保存')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setMetaSaving(false)
    }
  }

  async function toggleArchive(): Promise<void> {
    if (!detail || metaSaving) return
    const nextStatus = detail.doc.status === 'active' ? 'archived' : 'active'
    setMetaSaving(true)
    setError('')
    try {
      const summary = await rpc.updateScheduleSource({ id: detail.doc.id, status: nextStatus })
      setDetail((current) => current && current.doc.id === summary.id
        ? { ...current, doc: { ...current.doc, status: summary.status, updatedAt: summary.updatedAt } }
        : current)
      await props.onChanged()
      props.onNotify(nextStatus === 'archived' ? '文档已归档，不再进入下周计划候选' : '文档已恢复生效')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setMetaSaving(false)
    }
  }

  async function deleteDoc(): Promise<void> {
    const current = detail
    setPendingDelete(false)
    if (!current) return
    setMetaSaving(true)
    setError('')
    try {
      const removed = await rpc.deleteScheduleSource(current.doc.id)
      if (!removed) props.onNotify('排期文档已经不存在')
      await props.onChanged()
      if (removed) props.onNotify('排期文档已从排期池删除')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setMetaSaving(false)
    }
  }

  async function reloadDetail(): Promise<void> {
    const id = selectedRef.current
    if (!id) return
    const data = await rpc.getScheduleSource(id)
    if (selectedRef.current !== id) return
    setDetail(data)
    setDocTitle(data.doc.title)
    setDocScope(data.doc.weekScope)
  }

  async function createItem(): Promise<void> {
    if (!detail || itemBusy) return
    if (!newItem.task.trim()) {
      setError('任务内容不能为空')
      return
    }
    setItemBusy(true)
    setError('')
    try {
      await rpc.createScheduleItem({
        docId: detail.doc.id,
        task: newItem.task.trim(),
        project: newItem.project.trim(),
        module: newItem.module.trim(),
        owner: newItem.owner.trim(),
        weekStart: newItem.weekStart,
        weekEnd: newItem.weekEnd,
        weekLabel: newItem.weekLabel.trim(),
        status: newItem.status,
        mineOverride: newItem.mineOverride,
        note: newItem.note.trim(),
        stage: newItem.stage.trim(),
        platform: newItem.platform.trim(),
        nature: newItem.nature.trim(),
        prerequisite: newItem.prerequisite.trim(),
        wave: newItem.wave.trim(),
        complexity: newItem.complexity.trim(),
        deadline: newItem.deadline.trim(),
        estimatedDays: newItem.estimatedDays.trim(),
        linkedItems: newItem.linkedItems.trim(),
        deliveryNote: newItem.deliveryNote.trim(),
        checklist: newItem.checklist.map((entry) => entry.trim()).filter(Boolean),
      })
      setNewItem(emptyNewItem())
      setAddOpen(false)
      await reloadDetail()
      await props.onChanged()
      props.onNotify('排期任务已添加')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setItemBusy(false)
    }
  }

  async function saveItemEdit(): Promise<void> {
    if (!itemDraft || itemBusy) return
    if (!itemDraft.task.trim()) {
      setError('任务内容不能为空')
      return
    }
    setItemBusy(true)
    setError('')
    try {
      await rpc.updateScheduleItem({
        id: itemDraft.id,
        task: itemDraft.task.trim(),
        project: itemDraft.project.trim(),
        module: itemDraft.module.trim(),
        owner: itemDraft.owner.trim(),
        weekStart: itemDraft.weekStart,
        weekEnd: itemDraft.weekEnd,
        weekLabel: itemDraft.weekLabel.trim(),
        status: itemDraft.status,
        mineOverride: itemDraft.mineOverride,
        note: itemDraft.note.trim(),
        stage: itemDraft.stage.trim(),
        platform: itemDraft.platform.trim(),
        nature: itemDraft.nature.trim(),
        prerequisite: itemDraft.prerequisite.trim(),
        wave: itemDraft.wave.trim(),
        complexity: itemDraft.complexity.trim(),
        deadline: itemDraft.deadline.trim(),
        estimatedDays: itemDraft.estimatedDays.trim(),
        linkedItems: itemDraft.linkedItems.trim(),
        deliveryNote: itemDraft.deliveryNote.trim(),
        checklist: itemDraft.checklist.map((entry) => entry.trim()).filter(Boolean),
      })
      setItemDraft(null)
      await reloadDetail()
      await props.onChanged()
      props.onNotify('排期任务已更新')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setItemBusy(false)
    }
  }

  async function quickUpdateItem(item: ScheduleItem, patch: Partial<UpdateScheduleItemParams>, message: string): Promise<void> {
    if (quickBusyId) return
    setQuickBusyId(item.id)
    setError('')
    try {
      const updated = await rpc.updateScheduleItem({ id: item.id, ...patch })
      setDetail((current) => current && current.doc.id === item.docId
        ? { ...current, items: current.items.map((entry) => entry.id === updated.id ? updated : entry) }
        : current)
      await props.onChanged()
      props.onNotify(message)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setQuickBusyId('')
    }
  }

  async function deleteItem(id: string): Promise<void> {
    if (itemBusy) return
    setItemBusy(true)
    setError('')
    try {
      const removed = await rpc.deleteScheduleItem(id)
      if (itemDraft?.id === id) setItemDraft(null)
      await reloadDetail()
      await props.onChanged()
      props.onNotify(removed ? '排期任务已删除' : '排期任务已经不存在')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setItemBusy(false)
    }
  }

  function selectDoc(id: string): void {
    if (previewDocs !== null) return
    setPasteOpen(false)
    void openDoc(id)
  }

  const activeTerms = terms.length ? terms : props.authorTerms
  const metaDirty = Boolean(detail && (docTitle.trim() !== detail.doc.title || docScope.trim() !== detail.doc.weekScope))
  const detailRelation = detail ? (detail.doc.status === 'archived' ? '已归档' : scopeRelation(detail.doc.weekScope, currentWeek, nextWeek)) : ''
  const activeFilterLabel = ITEM_FILTERS.find(([id]) => id === itemFilter)?.[1] || '全部'
  const FOCUS_LABELS: Record<FocusFilter, string> = {
    all: '全部关注',
    urgent: '临近截止',
    complex: '高复杂度',
    blocked: '有前置依赖',
  }
  const detailCoverage = detail ? coverageRange(detail.items) : null
  const detailScopeText = detail
    ? (parseWeekRange(detail.doc.weekScope)
      ? detail.doc.weekScope
      : detailCoverage ? `任务覆盖 ${detailCoverage.start} ~ ${detailCoverage.end}` : '文档未标注适用周次，任务会逐条识别。')
    : ''
  const activeViewLabel = focusFilter === 'all' ? activeFilterLabel : `${activeFilterLabel} · ${FOCUS_LABELS[focusFilter]}`

  const renderItemFields = (
    value: {
      task: string
      project: string
      module: string
      owner: string
      weekStart: string
      weekEnd: string
      weekLabel: string
      status: string
      mineOverride: number
      note: string
      stage: string
      platform: string
      nature: string
      prerequisite: string
      wave: string
      complexity: string
      deadline: string
      estimatedDays: string
      linkedItems: string
      deliveryNote: string
      checklist: string[]
    },
    update: (patch: Partial<NewItemState>) => void,
    options: { compact?: boolean } = {},
  ) => (
    <div class={`schedule-fields ${options.compact ? 'is-compact' : ''}`}>
      <label class="wf-field schedule-field is-task">
        <span>任务</span>
        <input class="wf-input"
          value={value.task}
          placeholder="下周要推进的任务"
          onInput={(event) => update({ task: (event.currentTarget as HTMLInputElement).value })}
        />
      </label>
      <label class="wf-field schedule-field">
        <span>负责人</span>
        <input class="wf-input"
          value={value.owner}
          placeholder="留空则按原文识别"
          onInput={(event) => update({ owner: (event.currentTarget as HTMLInputElement).value })}
        />
      </label>
      <label class="wf-field schedule-field">
        <span>项目</span>
        <input class="wf-input" value={value.project} onInput={(event) => update({ project: (event.currentTarget as HTMLInputElement).value })} />
      </label>
      <label class="wf-field schedule-field">
        <span>模块</span>
        <input class="wf-input" value={value.module} onInput={(event) => update({ module: (event.currentTarget as HTMLInputElement).value })} />
      </label>
      <label class="wf-field schedule-field">
        <span>阶段 / 子工作流</span>
        <input class="wf-input" value={value.stage} placeholder="如 1.数据与权限底座" onInput={(event) => update({ stage: (event.currentTarget as HTMLInputElement).value })} />
      </label>
      <label class="wf-field schedule-field">
        <span>所属端</span>
        <input class="wf-input" value={value.platform} placeholder="后端 / 前端 / 用户端" onInput={(event) => update({ platform: (event.currentTarget as HTMLInputElement).value })} />
      </label>
      <label class="wf-field schedule-field">
        <span>性质</span>
        <input class="wf-input" value={value.nature} placeholder="新增功能 / 联调验收" onInput={(event) => update({ nature: (event.currentTarget as HTMLInputElement).value })} />
      </label>
      <label class="wf-field schedule-field">
        <span>波次</span>
        <input class="wf-input" value={value.wave} placeholder="如 前置契约" onInput={(event) => update({ wave: (event.currentTarget as HTMLInputElement).value })} />
      </label>
      <label class="wf-field schedule-field">
        <span>复杂度</span>
        <input class="wf-input" value={value.complexity} placeholder="高 / 中 / 低" onInput={(event) => update({ complexity: (event.currentTarget as HTMLInputElement).value })} />
      </label>
      <label class="wf-field schedule-field">
        <span>预估工作日</span>
        <input class="wf-input" value={value.estimatedDays} placeholder="如 2" onInput={(event) => update({ estimatedDays: (event.currentTarget as HTMLInputElement).value })} />
      </label>
      <label class="wf-field schedule-field">
        <span>开始</span>
        <input class="wf-input" type="date" value={value.weekStart} onInput={(event) => update({ weekStart: (event.currentTarget as HTMLInputElement).value })} />
      </label>
      <label class="wf-field schedule-field">
        <span>结束</span>
        <input class="wf-input" type="date" value={value.weekEnd} onInput={(event) => update({ weekEnd: (event.currentTarget as HTMLInputElement).value })} />
      </label>
      <label class="wf-field schedule-field">
        <span>提测 / 交付截止</span>
        <input class="wf-input" type="date" value={value.deadline} onInput={(event) => update({ deadline: (event.currentTarget as HTMLInputElement).value })} />
      </label>
      <label class="wf-field schedule-field is-wide">
        <span>必需前置 / 依赖</span>
        <input class="wf-input" value={value.prerequisite} placeholder="留空表示无前置依赖" onInput={(event) => update({ prerequisite: (event.currentTarget as HTMLInputElement).value })} />
      </label>
      <label class="wf-field schedule-field">
        <span>关联需求</span>
        <input class="wf-input" value={value.linkedItems} placeholder="如 Q01、Q02" onInput={(event) => update({ linkedItems: (event.currentTarget as HTMLInputElement).value })} />
      </label>
      <label class="wf-field schedule-field">
        <span>状态</span>
        <select class="wf-select" value={value.status} onChange={(event) => update({ status: (event.currentTarget as HTMLSelectElement).value })}>
          {ITEM_STATUS.map(([id, label]) => <option value={id} key={id}>{label}</option>)}
        </select>
      </label>
      <label class="wf-field schedule-field">
        <span>我的部分</span>
        <select class="wf-select"
          value={String(value.mineOverride)}
          onChange={(event) => update({ mineOverride: Number((event.currentTarget as HTMLSelectElement).value) })}
        >
          {MINE_OVERRIDE.map(([id, label]) => <option value={String(id)} key={String(id)}>{label}</option>)}
        </select>
      </label>
      <label class="wf-field schedule-field is-wide">
        <span>交付要点</span>
        <textarea class="wf-textarea"
          rows={2}
          value={value.deliveryNote}
          placeholder="完成后需要达到的交付标准"
          onInput={(event) => update({ deliveryNote: (event.currentTarget as HTMLTextAreaElement).value })}
        />
      </label>
      <label class="wf-field schedule-field is-wide is-checklist">
        <span>执行清单 <i>每行一项</i></span>
        <textarea class="wf-textarea"
          rows={3}
          value={value.checklist.join('\n')}
          placeholder={'准备教师账号\n冻结接口字段'}
          onInput={(event) => update({ checklist: (event.currentTarget as HTMLTextAreaElement).value.split('\n') })}
        />
      </label>
      <label class="wf-field schedule-field is-note">
        <span>备注</span>
        <input class="wf-input" value={value.note} placeholder="可选" onInput={(event) => update({ note: (event.currentTarget as HTMLInputElement).value })} />
      </label>
    </div>
  )

  return (
    <>
      <aside class="wf-sidebar library-sidebar schedule-sidebar">
        {props.nav}
        <header class="wf-sidebar-head library-side-head schedule-side-head">
          <div>
            <div class="library-head-kicker schedule-head-kicker"><SparkIcon size={12} /> 排期池</div>
            <h1>官方排期</h1>
            <p class="schedule-side-sub">下周 · {compactRange(nextWeek)}</p>
          </div>
          <span class="library-total"><CalendarIcon size={13} /> {counts.all} 份</span>
        </header>

        <div class="library-tools">
          <label class="wf-search">
            <SearchIcon size={13} />
            <input
              value={query}
              placeholder="搜索标题、文件名、周次"
              spellcheck={false}
              onInput={(event) => setQuery((event.currentTarget as HTMLInputElement).value)}
            />
            {query && (
              <button type="button" class="wf-search-clear" title="清空" onClick={() => setQuery('')}>
                <XIcon size={12} />
              </button>
            )}
          </label>
          <div class="schedule-import-row">
            <button
              type="button"
              class="wf-btn wf-btn-primary wf-btn-sm"
              disabled={busy || previewDocs !== null}
              onClick={() => void importFiles()}
            >
              <FileIcon size={14} /> {busy ? '解析中…' : '导入文件'}
            </button>
            <button
              type="button"
              class={`wf-btn wf-btn-sm ${pasteOpen ? 'wf-btn-primary' : ''}`}
              aria-pressed={pasteOpen}
              disabled={previewDocs !== null}
              onClick={() => {
                setError('')
                setPasteOpen((open) => !open)
              }}
            >
              {pasteOpen ? '关闭粘贴' : '粘贴文本'}
            </button>
          </div>
          <div class="wf-seg library-kind-seg schedule-kind-seg" role="group" aria-label="排期文档状态">
            {([
              ['all', `全部 ${counts.all}`],
              ['active', `生效 ${counts.active}`],
              ['archived', `归档 ${counts.archived}`],
            ] as const).map(([id, label]) => (
              <button
                type="button"
                key={id}
                class={statusFilter === id ? 'is-active' : ''}
                onClick={() => setStatusFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {counts.all > 0 && (
          <div class="wf-sidebar-label schedule-list-label">
            <span>{filtered.length} 份文档</span>
            <span>按下周相关度排序</span>
          </div>
        )}
        <div class="wf-sidebar-nav library-list">
          {filtered.map((doc) => {
            const active = selectedId === doc.id && detail?.doc.id === doc.id
            const relation = doc.status === 'archived' ? '已归档' : scopeRelation(doc.weekScope, currentWeek, nextWeek)
            const coverage = doc.itemCount ? Math.max(0, Math.min(100, Math.round((doc.mineCount / doc.itemCount) * 100))) : 0
            const structured = doc.sourceKind === 'excel' || doc.sourceKind === 'csv'
            const imageBrief = doc.sourceKind === 'image'
              ? (active ? imageDocBrief(detail.items) : imageBriefs[doc.id] || null)
              : null
            const brief = structured ? (active ? structuredDocBrief(detail.items) : '') : doc.excerpt
            return (
              <button
                type="button"
                key={doc.id}
                class={`library-card schedule-card ${active ? 'is-active' : ''} ${doc.status === 'archived' ? 'is-archived' : ''} ${previewDocs !== null ? 'is-locked' : ''}`}
                aria-disabled={previewDocs !== null}
                title={previewDocs !== null ? '先完成或取消当前导入预览' : doc.title}
                onClick={() => selectDoc(doc.id)}
              >
                <span class="library-card-top">
                  <span class={`schedule-source-badge is-${sourceKindClass(doc.sourceKind)}`}>{sourceKindLabel(doc.sourceKind)}</span>
                  <span class={`schedule-card-relevance is-${relationTone(relation)}`}>{relation}</span>
                </span>
                <strong class="library-card-title">{doc.title}</strong>
                {imageBrief ? (
                  <span class="schedule-card-brief" title={[imageBrief.scope, ...imageBrief.tasks].join('：')}>
                    <span class="schedule-card-brief-scope">{imageBrief.scope}</span>
                    {imageBrief.tasks.length > 0 && <span class="schedule-card-brief-tasks">{imageBrief.tasks.join('、')}</span>}
                  </span>
                ) : brief && <span class="library-card-excerpt">{brief}</span>}
                <span class="schedule-card-progress" aria-hidden="true"><i style={{ width: `${coverage}%` }} /></span>
                <span class="library-card-meta">
                  <span><b>{doc.mineCount}</b> 条与我有关</span>
                  <span>共 {doc.itemCount} 条</span>
                </span>
              </button>
            )
          })}
          {!filtered.length && (
            <div class="library-list-empty">
              <FileIcon size={20} />
              <strong>{counts.all ? '没有匹配的排期文档' : '排期池还是空的'}</strong>
              <span>{counts.all
                ? '换个关键词，或切回全部文档。'
                : '导入文件或粘贴文本，排期会长期留在这里。'}</span>
              {counts.all > 0 && (
                <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm" onClick={() => { setQuery(''); setStatusFilter('all') }}>清除筛选</button>
              )}
            </div>
          )}
        </div>
        <footer class="wf-sidebar-footer schedule-terms">
          <span><SparkIcon size={11} /> 自动归属名单</span>
          <b>{activeTerms.length ? activeTerms.join('、') : '跟随作者筛选'}</b>
        </footer>
      </aside>

      <main class="wf-main library-detail schedule-detail">
        {error && (
          <div class="app-banner is-error library-error">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')}>关闭</button>
          </div>
        )}

        {previewDocs !== null ? (
          <>
            <header class="library-detail-head schedule-detail-head schedule-preview-head">
              <div class="library-detail-title">
                <div class="library-detail-kicker">
                  <span class="kind-badge is-weekly">导入预览</span>
                  <span>{previewDocs.length} 份文档</span>
                  <span>尚未写入排期池</span>
                </div>
                <h2>校对解析结果</h2>
                <p class="schedule-head-summary">自动识别结果已整理好，只需处理标记为待补全的条目。</p>
              </div>
              <div class="library-detail-actions">
                <button type="button" class="wf-btn wf-btn-sm" disabled={savingPreview} onClick={cancelPreview}>放弃预览</button>
                <button
                  type="button"
                  class="wf-btn wf-btn-primary wf-btn-sm"
                  disabled={savingPreview || !previewDocs.length}
                  onClick={() => void savePreview()}
                >
                  <CheckIcon size={13} /> {savingPreview ? '保存中…' : '确认导入'}
                </button>
              </div>
            </header>

            <div class="library-doc-scroll schedule-scroll">
              {previewErrors.length > 0 && (
                <div class="inline-warning schedule-preview-warnings">
                  <AlertIcon size={15} />
                  <span>{previewErrors.join('；')}</span>
                </div>
              )}
              <section class="schedule-preview-overview" aria-label="解析概览">
                <div class="schedule-preview-lead">
                  <span class="schedule-insight-icon"><SparkIcon size={16} /></span>
                  <div>
                    <strong>{previewStats.mine} 条与你的名单匹配</strong>
                    <span>{previewStats.issues ? `还有 ${previewStats.issues} 条缺负责人或周次，展开即可校对。` : '负责人和周次都齐了，可以直接确认导入。'}</span>
                  </div>
                </div>
                <div class="wf-seg schedule-preview-tabs" role="group" aria-label="筛选解析条目">
                  {([
                    ['all', `全部 ${previewStats.total}`],
                    ['mine', `我的 ${previewStats.mine}`],
                    ['issues', `待补全 ${previewStats.issues}`],
                  ] as const).map(([id, label]) => (
                    <button
                      type="button"
                      key={id}
                      class={previewFilter === id ? 'is-active' : ''}
                      aria-pressed={previewFilter === id}
                      onClick={() => setPreviewFilter(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </section>

              {previewDocs.map((doc, docIndex) => {
                const docScope = parseWeekRange(doc.weekScope)
                const missingScope = doc.items.filter((item) => !itemWeekRange(item)).length
                const visibleDrafts = doc.items
                  .map((item, itemIndex) => ({ item, itemIndex, mine: guessMine(item.mineOverride, item.owner, item.rawText || item.task, terms) }))
                  .filter(({ item, mine }) => {
                    if (previewFilter === 'mine') return mine
                    if (previewFilter === 'issues') return !item.owner.trim() || !(itemWeekRange(item) || docScope)
                    return true
                  })
                return (
                <section class="schedule-doc-card schedule-preview-card" key={`${doc.fileName}-${doc.contentHash}-${docIndex}`}>
                  <header class="schedule-doc-card-head">
                    <div class="schedule-doc-card-title">
                      <span class={`schedule-source-badge is-${sourceKindClass(doc.sourceKind)}`}>{sourceKindLabel(doc.sourceKind)}</span>
                      <input
                        class="wf-input schedule-title-input"
                        value={doc.title}
                        aria-label="排期文档标题"
                        placeholder="排期文档标题"
                        onInput={(event) => patchPreviewDoc(docIndex, { title: (event.currentTarget as HTMLInputElement).value })}
                      />
                    </div>
                    <div class="schedule-doc-card-tools">
                      <label class="wf-field schedule-scope-field">
                        <span>适用周次</span>
                        <input class="wf-input"
                          value={doc.weekScope}
                          placeholder="如 2026-12-28 ~ 2027-01-03"
                          onInput={(event) => patchPreviewDoc(docIndex, { weekScope: (event.currentTarget as HTMLInputElement).value })}
                        />
                      </label>
                      <button
                        type="button"
                        class="wf-icon-btn schedule-delete-btn"
                        title="移除这份文档"
                        aria-label="移除这份文档"
                        onClick={() => setPreviewDocs((list) => list && list.filter((_, at) => at !== docIndex))}
                      >
                        <TrashIcon size={15} />
                      </button>
                    </div>
                  </header>

                  <div class="schedule-file-line">
                    <span class="schedule-file-name"><FileIcon size={12} /> {doc.fileName || '粘贴文本'}</span>
                    <span>{doc.items.length} 条任务</span>
                    <span>{doc.rawText.length} 字原文</span>
                    {docScope && missingScope > 0 && (
                      <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm schedule-inline-action" onClick={() => applyPreviewScope(docIndex)}>
                        <SparkIcon size={12} /> 为 {missingScope} 条套用文档周次
                      </button>
                    )}
                  </div>
                  {doc.duplicateOf && (
                    <div class="inline-warning">
                      <AlertIcon size={15} /> 与已入库文档「{doc.duplicateOf}」内容相同，保存后会形成重复文档。
                    </div>
                  )}
                  {doc.warnings.map((warning) => (
                    <div class="inline-warning" key={warning}><AlertIcon size={15} /> {warning}</div>
                  ))}

                  <div class="schedule-draft-list">
                    {visibleDrafts.map(({ item, itemIndex, mine }) => {
                      const key = `${docIndex}:${itemIndex}`
                      const editing = previewEditing === key
                      const range = itemWeekRange(item) || docScope
                      const issue = !item.owner.trim() || !range
                      const previewChecklist = item.checklist.filter((entry) => entry.trim())
                      const previewFacts = [
                        ['阶段', item.stage],
                        ['端', item.platform],
                        ['性质', item.nature],
                        ['波次', item.wave],
                        ['预估', formatEstimate(item.estimatedDays)],
                        ['关联', item.linkedItems],
                      ].filter((entry) => entry[1])
                      const hasPreviewFacts = Boolean(previewFacts.length || item.complexity || item.deadline || item.prerequisite || previewChecklist.length)
                      return (
                        <div class={`schedule-draft-item ${mine ? 'is-mine' : ''}`} key={`${docIndex}-${itemIndex}`}>
                          <div class="schedule-draft-row">
                            <button
                              type="button"
                              class="schedule-draft-summary"
                              aria-expanded={editing}
                              onClick={() => setPreviewEditing(editing ? '' : key)}
                            >
                              <span class="schedule-draft-index">{String(itemIndex + 1).padStart(2, '0')}</span>
                              <span class="schedule-draft-copy">
                                <strong>{item.task || '未填写任务'}</strong>
                                <span class="schedule-draft-meta">
                                  <span>{item.owner || '负责人待补'}</span>
                                  {item.project && <span>{item.project}</span>}
                                  {item.module && <span>{item.module}</span>}
                                  <span class={!range ? 'is-warning' : ''}>{range ? compactRange(range) : '周次待补'}</span>
                                  {item.sourceRef && <span>{item.sourceRef}</span>}
                                </span>
                                {hasPreviewFacts && (
                                  <span class="schedule-draft-facts">
                                    {previewFacts.map(([label, value]) => <span key={label}><i>{label}</i>{value}</span>)}
                                    {item.complexity && <span class={isHighComplexity(item) ? 'is-risk' : ''}><i>复杂度</i>{item.complexity}</span>}
                                    {item.deadline && <span class="is-due"><i>截止</i>{item.deadline}</span>}
                                    {item.prerequisite && <span class="is-blocked"><i>前置</i>{item.prerequisite}</span>}
                                    {previewChecklist.length > 0 && <span class="is-checklist"><i>清单</i>{previewChecklist.length} 项</span>}
                                  </span>
                                )}
                              </span>
                            </button>
                            <div class="schedule-draft-actions">
                              {issue && <span class="schedule-issue-pill">待补全</span>}
                              <span class={`schedule-mine-pill ${mine ? 'is-mine' : ''}`}>{mine ? '我的部分' : '非我负责'}</span>
                              <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm" onClick={() => setPreviewEditing(editing ? '' : key)}>
                                {editing ? '收起' : '校对'}
                              </button>
                              <button
                                type="button"
                                class="wf-icon-btn schedule-icon-btn schedule-delete-btn"
                                title="移除这条任务"
                                aria-label="移除这条任务"
                                onClick={() => removePreviewItem(docIndex, itemIndex)}
                              >
                                <TrashIcon size={14} />
                              </button>
                            </div>
                          </div>
                          {editing && (
                            <div class="schedule-draft-editor">
                              {renderItemFields(item, (patch) => patchPreviewItem(docIndex, itemIndex, patch), { compact: true })}
                            </div>
                          )}
                        </div>
                      )
                    })}
                    {!visibleDrafts.length && doc.items.length > 0 && (
                      <div class="schedule-filter-empty">
                        <span>{previewFilter === 'mine' ? '这份文档里没有识别为你的任务。' : '这份文档没有待补全的条目。'}</span>
                        <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm" onClick={() => setPreviewFilter('all')}>查看全部条目</button>
                      </div>
                    )}
                    {!doc.items.length && (
                      <p class="block-empty">这份文档没有解析出任务。可以添加任务行，或直接保存原文稍后在详情里补充。</p>
                    )}
                  </div>

                  <div class="schedule-doc-card-foot">
                    <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm" onClick={() => addPreviewItem(docIndex)}>
                      <PlusIcon size={13} /> 添加任务行
                    </button>
                    <details class="schedule-raw">
                      <summary>查看解析出的原文</summary>
                      <pre>{doc.rawText}</pre>
                    </details>
                  </div>
                </section>
                )
              })}

              {!previewDocs.length && (
                <div class="schedule-preview-empty">
                  <FileIcon size={24} />
                  <strong>预览中没有文档</strong>
                  <span>可以返回重新选择文件，或粘贴排期文本。</span>
                </div>
              )}
            </div>
          </>
        ) : pasteOpen ? (
          <>
            <header class="library-detail-head">
              <div class="library-detail-title">
                <div class="library-detail-kicker">
                  <span class="kind-badge is-daily">粘贴导入</span>
                  <span>支持纯文本、制表符表格与 Markdown 表格</span>
                </div>
                <h2>粘贴排期文本</h2>
              </div>
              <div class="library-detail-actions">
                <button type="button" class="wf-btn wf-btn-sm" onClick={() => setPasteOpen(false)}>返回</button>
              </div>
            </header>
            <div class="library-doc-scroll schedule-scroll">
              <div class="schedule-paste-card">
                <div class="schedule-paste-meta">
                  <label class="wf-field schedule-field">
                    <span>文档标题</span>
                    <input class="wf-input"
                      value={pasteTitle}
                      placeholder="不填则取第一行"
                      onInput={(event) => setPasteTitle((event.currentTarget as HTMLInputElement).value)}
                    />
                  </label>
                  <label class="wf-field schedule-field">
                    <span>适用周次（可选）</span>
                    <input class="wf-input"
                      value={pasteScope}
                      placeholder="如 2026-12-28 ~ 2027-01-03"
                      onInput={(event) => setPasteScope((event.currentTarget as HTMLInputElement).value)}
                    />
                  </label>
                </div>
                <label class="wf-field schedule-field">
                  <span>排期内容</span>
                  <textarea
                    class="wf-textarea schedule-paste-textarea"
                    rows={12}
                    value={pasteText}
                    spellcheck={false}
                    placeholder={'负责人\t任务\t项目\t周次\n念前\t完成接口联调\t算力后台\t2026-12-28 ~ 2027-01-03\n\n也可以直接粘贴 Markdown 表格或逐行文本。'}
                    onInput={(event) => setPasteText((event.currentTarget as HTMLTextAreaElement).value)}
                  />
                </label>
                <div class="schedule-paste-actions">
                  <span class="schedule-hint">解析后会先进入预览，确认无误再保存。</span>
                  <div>
                    <button type="button" class="wf-btn wf-btn-sm" disabled={busy} onClick={() => setPasteOpen(false)}>取消</button>
                    <button type="button" class="wf-btn wf-btn-primary wf-btn-sm" disabled={busy} onClick={() => void previewPasted()}>
                      {busy ? '解析中…' : '解析预览'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : loadingDetail && !detail ? (
          <div class="library-empty-detail schedule-loading"><span>正在读取排期文档…</span></div>
        ) : !detail ? (
          props.docs.length ? (
            <div class="library-empty-detail schedule-empty-stage is-compact">
              <span class="schedule-empty-mark"><CalendarIcon size={26} /></span>
              <h2>选择一份排期开始整理</h2>
              <p>文档会按与下周的相关度排好，优先展示最需要处理的那份。</p>
            </div>
          ) : (
            <div class="schedule-empty-stage">
              <div class="schedule-empty-copy">
                <span class="schedule-empty-kicker"><SparkIcon size={13} /> 下周计划入口</span>
                <h2>把官方排期，<br />变成你的下周行动。</h2>
                <p>导入排期后，会自动认出你的任务、标出待确认和周次缺失的条目。确认后，它们才会进入周报的下周计划。</p>
                <div class="schedule-empty-actions">
                  <button type="button" class="wf-btn wf-btn-primary" onClick={() => void importFiles()} disabled={busy}>
                    <FileIcon size={15} /> {busy ? '解析中…' : '导入排期文件'}
                  </button>
                  <button type="button" class="wf-btn" onClick={() => setPasteOpen(true)}>
                    <PlusIcon size={14} /> 粘贴排期文本
                  </button>
                </div>
                <div class="schedule-empty-formats">
                  <span>Excel</span><span>CSV</span><span>PDF</span><span>图片 OCR</span><span>Markdown</span>
                </div>
              </div>
              <div class="schedule-empty-aside">
                <div class="schedule-empty-week">
                  <span>下周</span>
                  <strong>{compactRange(nextWeek)}</strong>
                  <small>{nextWeek.start.slice(0, 4)} 年 · 周一至周日</small>
                </div>
                <ol class="schedule-empty-flow">
                  <li><b>01</b><span><strong>收进排期池</strong><small>文件与原文一起保留</small></span></li>
                  <li><b>02</b><span><strong>自动认出你</strong><small>按作者名单与语义归属</small></span></li>
                  <li><b>03</b><span><strong>确认后进入下周</strong><small>待定项不会被悄悄排入</small></span></li>
                </ol>
                <div class="schedule-empty-terms">
                  <span>当前识别名单</span>
                  <b>{activeTerms.length ? activeTerms.join('、') : '跟随周报作者筛选'}</b>
                </div>
              </div>
            </div>
          )
        ) : (
          <>
            <header class="library-detail-head schedule-detail-head">
              <div class="library-detail-title">
                <div class="library-detail-kicker">
                  <span class={`schedule-source-badge is-${sourceKindClass(detail.doc.sourceKind)}`}>{sourceKindLabel(detail.doc.sourceKind)}</span>
                  <span>{detail.doc.fileName || '粘贴文本'}</span>
                  <span class={`schedule-live-state ${detail.doc.status === 'active' ? 'is-active' : ''}`}>{detail.doc.status === 'active' ? '生效中' : '已归档'}</span>
                  <span>更新于 {formatUnix(detail.doc.updatedAt)}</span>
                </div>
                <h2>{detail.doc.title}</h2>
                <p class="schedule-head-summary">
                  <span class={`schedule-card-relevance is-${relationTone(detailRelation)}`}>{detailRelation}</span>
                  <span>{detailScopeText}</span>
                </p>
              </div>
              <div class="library-detail-actions">
                <button
                  type="button"
                  class="wf-btn wf-btn-sm"
                  disabled={metaSaving}
                  onClick={() => void toggleArchive()}
                >
                  {detail.doc.status === 'active' ? '归档' : '恢复生效'}
                </button>
                <button
                  type="button"
                  class="wf-icon-btn schedule-delete-btn"
                  title="删除排期文档"
                  aria-label="删除排期文档"
                  onClick={() => setPendingDelete(true)}
                >
                  <TrashIcon size={15} />
                </button>
              </div>
            </header>

            <section class="schedule-pulse" aria-label="排期概览">
              <div class="schedule-pulse-focus">
                <span class="schedule-pulse-label"><ClockIcon size={13} /> 下周焦点</span>
                <strong>{compactRange(nextWeek)}</strong>
                <small>文档状态：{detailRelation}</small>
              </div>
              <div class="schedule-metrics" role="group" aria-label="按处理状态筛选任务">
                {ITEM_FILTERS.map(([id, label]) => (
                  <button
                    type="button"
                    key={id}
                    class={`schedule-metric is-${id} ${itemFilter === id ? 'is-active' : ''}`}
                    aria-pressed={itemFilter === id}
                    onClick={() => setItemFilter(id)}
                  >
                    <b>{docStats[id]}</b>
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </section>

            <div class="library-doc-scroll schedule-scroll">
              <details class="schedule-docinfo">
                <summary>
                  <span class="schedule-docinfo-title"><FileIcon size={13} /> 文档信息</span>
                  <span class="schedule-docinfo-preview">{detail.doc.title}<i> · {detail.doc.weekScope || '未标注周次'}</i></span>
                  <span class={`schedule-docinfo-state ${metaDirty ? 'is-dirty' : ''}`}>{metaDirty ? '有未保存修改' : '编辑标题与周次'}</span>
                </summary>
                <div class="schedule-organize">
                  <label class="wf-field schedule-field is-title">
                    <span>文档标题</span>
                    <input class="wf-input"
                      value={docTitle}
                      onInput={(event) => setDocTitle((event.currentTarget as HTMLInputElement).value)}
                    />
                  </label>
                  <label class="wf-field schedule-field">
                    <span>适用周次</span>
                    <input class="wf-input"
                      value={docScope}
                      placeholder="如 2026-12-28 ~ 2027-01-03"
                      onInput={(event) => setDocScope((event.currentTarget as HTMLInputElement).value)}
                    />
                  </label>
                  <button
                    type="button"
                    class="wf-btn wf-btn-primary wf-btn-sm"
                    disabled={metaSaving || !metaDirty}
                    onClick={() => void saveMeta()}
                  >
                    <CheckIcon size={13} /> {metaSaving ? '保存中…' : '保存信息'}
                  </button>
                </div>
              </details>

              <div class="schedule-taskbar">
                <label class="wf-search schedule-task-search">
                  <SearchIcon size={14} />
                  <input
                    value={itemQuery}
                    placeholder="搜索任务、模块、负责人、阶段或清单"
                    aria-label="搜索当前文档的任务"
                    spellcheck={false}
                    onInput={(event) => setItemQuery((event.currentTarget as HTMLInputElement).value)}
                  />
                  {itemQuery && (
                    <button type="button" class="wf-search-clear" title="清空任务搜索" aria-label="清空任务搜索" onClick={() => setItemQuery('')}>
                      <XIcon size={12} />
                    </button>
                  )}
                </label>
                <span class="schedule-result-summary">
                  {activeViewLabel} <b>{visibleItems.length}</b>
                  {visibleItems.length !== docStats.all && <i> / {docStats.all}</i>}
                </span>
                {(itemFilter !== 'all' || focusFilter !== 'all' || itemQuery) && (
                  <button
                    type="button"
                    class="wf-btn wf-btn-ghost wf-btn-sm schedule-filter-clear"
                    onClick={() => { setItemFilter('all'); setFocusFilter('all'); setItemQuery('') }}
                  >
                    清除筛选
                  </button>
                )}
                <label class="schedule-sort-field">
                  <span>排序</span>
                  <select class="wf-select" value={itemSort} onChange={(event) => setItemSort((event.currentTarget as HTMLSelectElement).value as ItemSort)}>
                    <option value="smart">智能优先</option>
                    <option value="week">按下周时间</option>
                    <option value="project">按项目分组</option>
                  </select>
                </label>
                <button
                  type="button"
                  class="wf-btn wf-btn-primary wf-btn-sm schedule-add-btn"
                  onClick={() => {
                    setAddOpen((open) => !open)
                    setItemDraft(null)
                    setError('')
                  }}
                >
                  <PlusIcon size={13} /> {addOpen ? '收起新增' : '新增任务'}
                </button>
              </div>

              <div class="schedule-focusbar">
                <span class="schedule-focus-label"><SparkIcon size={12} /> 关注</span>
                <div class="wf-seg schedule-focus-tabs" role="group" aria-label="按关注重点筛选">
                  {(['all', 'urgent', 'complex', 'blocked'] as FocusFilter[]).map((focus) => {
                    const count = focusCounts[focus]
                    return (
                      <button
                        type="button"
                        key={focus}
                        class={`is-${focus} ${focusFilter === focus ? 'is-active' : ''}`}
                        aria-pressed={focusFilter === focus}
                        disabled={focus !== 'all' && count === 0}
                        onClick={() => setFocusFilter(focus)}
                      >
                        <span>{FOCUS_LABELS[focus]}</span>
                        <b>{count}</b>
                      </button>
                    )
                  })}
                </div>
              </div>

              {addOpen && (
                <section class="schedule-item-editor">
                  <header>
                    <strong>新增排期任务</strong>
                    <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm" onClick={() => { setAddOpen(false); setNewItem(emptyNewItem()) }}>取消</button>
                  </header>
                  {renderItemFields(newItem, (patch) => setNewItem((current) => ({ ...current, ...patch })))}
                  <footer>
                    <span class="schedule-hint">不填周次会进入“待定”候选，不会自动排进下周计划。</span>
                    <button type="button" class="wf-btn wf-btn-primary wf-btn-sm" disabled={itemBusy} onClick={() => void createItem()}>
                      {itemBusy ? '保存中…' : '添加任务'}
                    </button>
                  </footer>
                </section>
              )}

              {detail.items.length > 0 ? (
                visibleItems.length > 0 ? (
                  <div class="schedule-items">
                    {visibleItems.map((item) => {
                      const editing = itemDraft?.id === item.id
                      const suggestion = weekSuggestion(item, currentWeek, nextWeek)
                      const relation = itemRelation(item, currentWeek, nextWeek)
                      const missingOwner = !item.owner.trim()
                      const duplicate = duplicateIds.has(item.id)
                      const busy = quickBusyId === item.id
                      const dueDays = deadlineDistance(item.deadline, todayKey)
                      const dueTone = dueDays === null ? '' : dueDays < 0 ? ' is-overdue' : dueDays <= 3 ? ' is-soon' : ''
                      const dueHint = dueDays === null
                        ? ''
                        : dueDays < 0 ? `逾期 ${Math.abs(dueDays)} 天` : dueDays === 0 ? '今天截止' : dueDays <= 3 ? `${dueDays} 天后截止` : ''
                      const complex = isHighComplexity(item)
                      const checklist = item.checklist.filter((entry) => entry.trim())
                      const hasFacts = Boolean(item.stage || item.platform || item.nature || item.wave || item.deadline || item.estimatedDays || item.complexity || item.prerequisite || item.linkedItems)
                      const ownerNext = item.mineOverride === 0 ? (item.mine ? -1 : 1) : (item.mineOverride === 1 ? 0 : 1)
                      const ownerLabel = item.mineOverride === 0
                        ? (item.mine ? '不算我的' : '算作我的')
                        : (item.mine ? '恢复自动归属' : '算作我的')
                      const ownerMessage = ownerNext === 0
                        ? '已恢复按名单自动归属'
                        : ownerNext === 1 ? '已将该任务算作我的' : '已将该任务移出我的部分'
                      return (
                        <article
                          class={`schedule-item is-${item.status} ${item.mine ? 'is-mine' : ''} ${editing ? 'is-editing' : ''} ${duplicate ? 'has-duplicate' : ''}`}
                          key={item.id}
                        >
                          {editing && itemDraft ? (
                            <>
                              <header class="schedule-item-head">
                                <span class="schedule-edit-title"><EditIcon size={13} /> 编辑任务</span>
                                <div class="schedule-item-actions">
                                  <button type="button" class="wf-btn wf-btn-ghost wf-btn-sm" disabled={itemBusy} onClick={() => setItemDraft(null)}>取消</button>
                                  <button type="button" class="wf-btn wf-btn-primary wf-btn-sm" disabled={itemBusy} onClick={() => void saveItemEdit()}>
                                    {itemBusy ? '保存中…' : '保存修改'}
                                  </button>
                                </div>
                              </header>
                              {renderItemFields(itemDraft, (patch) => setItemDraft((current) => current ? { ...current, ...patch } : current), { compact: true })}
                            </>
                          ) : (
                            <>
                              <div class="schedule-item-main">
                                <header class="schedule-item-head">
                                  <div class="schedule-item-heading">
                                    <strong class="schedule-item-task">{item.task}</strong>
                                    {duplicate && <span class="schedule-warning-pill">疑似重复</span>}
                                  </div>
                                  <div class="schedule-item-actions">
                                    {item.mine && <span class="schedule-mine-pill is-mine">我的部分</span>}
                                    <span class={`schedule-item-status is-${item.status}`}>{itemStatusLabel(item.status)}</span>
                                    <button
                                      type="button"
                                      class="wf-icon-btn schedule-icon-btn"
                                      title="编辑任务"
                                      aria-label="编辑任务"
                                      onClick={() => {
                                        setAddOpen(false)
                                        setItemDraft({ ...item })
                                        setError('')
                                      }}
                                    >
                                      <EditIcon size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      class="wf-icon-btn schedule-icon-btn schedule-delete-btn"
                                      title="删除任务"
                                      aria-label="删除任务"
                                      disabled={itemBusy}
                                      onClick={() => void deleteItem(item.id)}
                                    >
                                      <TrashIcon size={14} />
                                    </button>
                                  </div>
                                </header>

                                <div class="schedule-item-meta">
                                  <span class={`schedule-owner-chip ${missingOwner ? 'is-missing' : ''}`}>
                                    {missingOwner && <AlertIcon size={11} />}
                                    {item.owner || '负责人缺失'}
                                  </span>
                                  {item.project && (
                                    <span class="schedule-meta-text">
                                      {item.project}{item.module ? <i> · {item.module}</i> : ''}
                                    </span>
                                  )}
                                  {!item.project && item.module && <span class="schedule-meta-text">{item.module}</span>}
                                  <span class={`schedule-week-chip is-${relationTone(relation)}`} title={weekText(item)}>
                                    <ClockIcon size={12} /> {compactWeek(item)}
                                  </span>
                                  {item.sourceRef && <span class="schedule-source-ref" title={item.sourceRef}>{item.sourceRef}</span>}
                                </div>

                                {hasFacts && (
                                  <div class="schedule-item-facts" aria-label="排期属性">
                                    {item.stage && <span class="schedule-fact is-stage" title="阶段 / 子工作流"><i>阶段</i><b>{item.stage}</b></span>}
                                    {item.platform && <span class="schedule-fact"><i>所属端</i><b>{item.platform}</b></span>}
                                    {item.nature && <span class="schedule-fact"><i>性质</i><b>{item.nature}</b></span>}
                                    {item.wave && <span class="schedule-fact"><i>波次</i><b>{item.wave}</b></span>}
                                    {item.complexity && (
                                      <span class={`schedule-fact is-complexity ${complex ? 'is-high' : ''}`} title="复杂度">
                                        <i>复杂度</i><b>{item.complexity}</b>
                                      </span>
                                    )}
                                    {item.deadline && (
                                      <span class={`schedule-fact is-deadline${dueTone}`} title="提测 / 交付截止">
                                        <i>截止</i><b>{item.deadline}</b>{dueHint && <em>{dueHint}</em>}
                                      </span>
                                    )}
                                    {item.estimatedDays && <span class="schedule-fact is-estimate"><i>预估</i><b>{formatEstimate(item.estimatedDays)}</b></span>}
                                    {item.prerequisite && <span class="schedule-fact is-dependency"><i>前置</i><b>{item.prerequisite}</b></span>}
                                    {item.linkedItems && <span class="schedule-fact is-linked"><i>关联</i><b>{item.linkedItems}</b></span>}
                                  </div>
                                )}

                                {item.note && <p class="schedule-item-note">{item.note}</p>}

                                {(item.deliveryNote.trim() || checklist.length > 0) && (
                                  <div class="schedule-item-delivery">
                                    {item.deliveryNote.trim() && (
                                      <div class="schedule-delivery-note">
                                        <span>交付要点</span>
                                        <p>{item.deliveryNote}</p>
                                      </div>
                                    )}
                                    {checklist.length > 0 && (
                                      <details class="schedule-checklist">
                                        <summary>
                                          <span>执行清单</span>
                                          <b>{checklist.length} 项</b>
                                          <i aria-hidden="true">展开</i>
                                        </summary>
                                        <ol>
                                          {checklist.map((entry, index) => <li key={`${index}-${entry}`}><span>{entry}</span></li>)}
                                        </ol>
                                      </details>
                                    )}
                                  </div>
                                )}

                                {(suggestion || duplicate || missingOwner) && (
                                  <div class="schedule-smart-note">
                                    {suggestion && (
                                      <button
                                        type="button"
                                        class="wf-btn wf-btn-ghost wf-btn-sm schedule-suggest-btn"
                                        disabled={busy}
                                        onClick={() => void quickUpdateItem(item, suggestion.patch, '已根据任务描述补全周次')}
                                      >
                                        <SparkIcon size={13} /> {suggestion.label}
                                      </button>
                                    )}
                                    {duplicate && <span><AlertIcon size={12} /> 同一文档中有同名任务，建议合并或排除其中一条。</span>}
                                    {missingOwner && <span><AlertIcon size={12} /> 负责人为空，当前暂时按原文和名单判断归属。</span>}
                                  </div>
                                )}
                              </div>

                              <footer class="schedule-item-footer">
                                <div class="schedule-triage">
                                  <span>处理</span>
                                  <div class="wf-seg" role="group" aria-label={`${item.task} 的处理状态`}>
                                    {([
                                      ['candidate', '待确认', ClockIcon],
                                      ['confirmed', '确认', CheckIcon],
                                      ['excluded', '排除', XIcon],
                                    ] as const).map(([status, label, Icon]) => (
                                      <button
                                        type="button"
                                        key={status}
                                        class={item.status === status ? `is-active is-${status}` : ''}
                                        aria-pressed={item.status === status}
                                        disabled={busy}
                                        onClick={() => {
                                          if (item.status === status) return
                                          const message = status === 'confirmed'
                                            ? '任务已确认'
                                            : status === 'excluded' ? '任务已排除，不会进入下周计划' : '任务已退回待确认'
                                          void quickUpdateItem(item, { status }, message)
                                        }}
                                      >
                                        <Icon size={12} /> {label}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  class={`wf-btn wf-btn-sm ${ownerNext === 1 ? 'wf-btn-primary' : 'wf-btn-ghost'} schedule-owner-action`}
                                  disabled={busy}
                                  title={item.mineOverride === 0 ? '自动归属规则可以随时覆盖' : '当前为手动归属'}
                                  onClick={() => void quickUpdateItem(item, { mineOverride: ownerNext }, ownerMessage)}
                                >
                                  {ownerNext === 1 ? <PlusIcon size={12} /> : <SparkIcon size={12} />}
                                  {ownerLabel}
                                </button>
                              </footer>
                            </>
                          )}
                        </article>
                      )
                    })}
                  </div>
                ) : (
                  <div class="schedule-filter-empty is-large">
                    <span class="schedule-filter-icon"><SearchIcon size={20} /></span>
                    <strong>没有符合条件的任务</strong>
                    <span>{activeViewLabel}中暂时没有匹配项，换个筛选条件或关键词再看。</span>
                    <button type="button" class="wf-btn wf-btn-sm" onClick={() => { setItemFilter('all'); setFocusFilter('all'); setItemQuery('') }}>
                      清除筛选，查看全部
                    </button>
                  </div>
                )
              ) : (
                <div class="schedule-filter-empty is-large">
                  <span class="schedule-filter-icon"><FileIcon size={20} /></span>
                  <strong>这份排期还没有任务</strong>
                  <span>可以手动补一条，或删除文档后重新导入。</span>
                  <button type="button" class="wf-btn wf-btn-sm" onClick={() => { setAddOpen(true); setItemDraft(null) }}>
                    <PlusIcon size={13} /> 新增第一条任务
                  </button>
                </div>
              )}

              <details class="schedule-raw schedule-raw-detail">
                <summary>查看原文（{detail.doc.rawText.length} 字）</summary>
                <pre>{detail.doc.rawText || '（没有原文）'}</pre>
              </details>
            </div>
          </>
        )}
      </main>

      <ConfirmDialog
        request={pendingDelete && detail
          ? {
              title: `删除排期文档「${detail.doc.title}」？`,
              detail: `会同时删除该文档下的 ${detail.items.length} 条排期任务，且不可恢复；已经生成的周报不受影响。`,
              confirmLabel: '删除文档',
              tone: 'danger',
            }
          : null}
        onCancel={() => setPendingDelete(false)}
        onConfirm={() => void deleteDoc()}
      />
    </>
  )
}

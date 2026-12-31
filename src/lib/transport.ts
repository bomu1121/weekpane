import {
  applyThemeTokens,
  createPaneClient,
  type PaneCallOptions,
  type PaneTheme,
} from './wensu-pane'
import type {
  CreateScheduleItemParams,
  GenerateParams,
  GenerateResult,
  PlanCandidates,
  PreviewScheduleImportParams,
  RecentRepo,
  ReportRecord,
  ReportSummary,
  RepoInfo,
  SaveArchiveParams,
  SaveScheduleSourceParams,
  SavedArchive,
  ScanParams,
  ScanResult,
  ScheduleDocDetail,
  ScheduleDocSummary,
  ScheduleImportPreview,
  ScheduleItem,
  UpdateReportMetaParams,
  UpdateScheduleItemParams,
  UpdateScheduleSourceParams,
} from '../types'

export type RpcMethod =
  | 'listRecent'
  | 'listSelected'
  | 'saveSelection'
  | 'getAuthorFilter'
  | 'saveAuthorFilter'
  | 'inspect'
  | 'pickRepo'
  | 'pickRepos'
  | 'pickScheduleFiles'
  | 'scan'
  | 'generate'
  | 'listReports'
  | 'loadReport'
  | 'deleteReport'
  | 'saveReportDraft'
  | 'updateReportMeta'
  | 'listFolders'
  | 'saveArchive'
  | 'previewScheduleImport'
  | 'saveScheduleSource'
  | 'listScheduleSources'
  | 'getScheduleSource'
  | 'updateScheduleSource'
  | 'deleteScheduleSource'
  | 'createScheduleItem'
  | 'updateScheduleItem'
  | 'deleteScheduleItem'
  | 'listNextWeekPlanCandidates'

type RpcParams = Record<string, unknown>

// `generate` is the only method that reaches the host model. Everything else
// reads Git evidence or local report history. Both capabilities are declared
// in plugin/plugin.json and checked by the host before invocation.
const AI_METHODS = new Set<RpcMethod>(['generate'])
const ARCHIVE_METHODS = new Set<RpcMethod>(['listFolders', 'saveArchive'])

const pane = createPaneClient({ timeoutMs: 120_000, readyTimeoutMs: 1_500 })
let active = true

export const fixtureMode = new URLSearchParams(window.location.search).has('fixture')

export function isEmbedded(): boolean {
  try {
    return window.parent !== window
  } catch {
    return false
  }
}

function call<T>(method: RpcMethod, params: RpcParams, options?: PaneCallOptions): Promise<T> {
  if (fixtureMode) {
    return import('./mock').then((mock) => mock.call(method, params) as Promise<T>)
  }
  if (!isEmbedded()) {
    return Promise.reject(new Error('WeekPane 需要从文溯插件面板打开；独立页面请加 ?fixture。'))
  }
  const capability = AI_METHODS.has(method)
    ? 'week.ai'
    : ARCHIVE_METHODS.has(method)
      ? 'week.archive'
      : 'week.read'
  return pane.call<T>(capability, method, params, { timeoutMs: 120_000, ...options })
}

export function startTransport(): () => void {
  if (fixtureMode) {
    const previewMode = new URLSearchParams(window.location.search).get('mode') === 'dark' ? 'dark' : 'light'
    document.documentElement.dataset.mode = previewMode
    return () => {}
  }
  const stopTheme = pane.onTheme((theme: PaneTheme) => {
    applyThemeTokens(theme)
    const surface = theme.tokens['--shell-surface']
    if (typeof surface === 'string' && surface.trim()) {
      document.documentElement.style.background = surface.trim()
    }
  })
  const stopActive = pane.onActive((next) => {
    active = next
  })
  void pane.ready()
  return () => {
    stopTheme()
    stopActive()
  }
}

export function signalPainted(): void {
  if (fixtureMode) return
  pane.markPainted()
}

export function signalHydrated(): void {
  if (fixtureMode) return
  pane.markHydrated()
}

export function isActive(): boolean {
  return active
}

export const rpc = {
  listRecent: () => call<RecentRepo[]>('listRecent', {}),
  listSelected: () => call<string[]>('listSelected', {}),
  saveSelection: (paths: string[]) => call<string[]>('saveSelection', { paths }),
  getAuthorFilter: () => call<string | null>('getAuthorFilter', {}),
  saveAuthorFilter: (author: string) => call<string>('saveAuthorFilter', { author }),
  inspect: (path: string) => call<RepoInfo>('inspect', { path }),
  pickRepo: () => call<string | null>('pickRepo', {}),
  pickRepos: () => call<string[]>('pickRepos', {}),
  pickScheduleFiles: () => call<string[]>('pickScheduleFiles', {}),
  scan: (params: ScanParams) => call<ScanResult>('scan', { ...params }),
  generate: (params: GenerateParams, options?: PaneCallOptions) =>
    call<GenerateResult>('generate', { ...params }, options),
  listReports: () => call<ReportSummary[]>('listReports', {}),
  loadReport: (id: string) => call<ReportRecord>('loadReport', { id }),
  deleteReport: (id: string) => call<boolean>('deleteReport', { id }),
  saveReportDraft: (id: string, markdown: string, briefBody?: string) =>
    call<ReportSummary>('saveReportDraft', { id, markdown, ...(briefBody !== undefined ? { briefBody } : {}) }),
  updateReportMeta: (params: UpdateReportMetaParams) =>
    call<ReportSummary>('updateReportMeta', { ...params }),
  listFolders: () => call<string[]>('listFolders', {}),
  saveArchive: (params: SaveArchiveParams) => call<SavedArchive>('saveArchive', { ...params }),
  previewScheduleImport: (params: PreviewScheduleImportParams) =>
    call<ScheduleImportPreview>('previewScheduleImport', { ...params }),
  saveScheduleSource: (params: SaveScheduleSourceParams) =>
    call<ScheduleDocDetail>('saveScheduleSource', { ...params }),
  listScheduleSources: () => call<ScheduleDocSummary[]>('listScheduleSources', {}),
  getScheduleSource: (id: string) => call<ScheduleDocDetail>('getScheduleSource', { id }),
  updateScheduleSource: (params: UpdateScheduleSourceParams) =>
    call<ScheduleDocSummary>('updateScheduleSource', { ...params }),
  deleteScheduleSource: (id: string) => call<boolean>('deleteScheduleSource', { id }),
  createScheduleItem: (params: CreateScheduleItemParams) =>
    call<ScheduleItem>('createScheduleItem', { ...params }),
  updateScheduleItem: (params: UpdateScheduleItemParams) =>
    call<ScheduleItem>('updateScheduleItem', { ...params }),
  deleteScheduleItem: (id: string) => call<boolean>('deleteScheduleItem', { id }),
  listNextWeekPlanCandidates: (params: { since: string; until: string }) =>
    call<PlanCandidates>('listNextWeekPlanCandidates', { ...params }),
}

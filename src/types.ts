export type WorkbenchMode = 'light' | 'dark'
export type ReportKind = 'weekly' | 'daily'

export interface RecentRepo {
  path: string
  name: string
  lastUsed: number
}

export interface BranchInfo {
  name: string
  full: string
  kind: 'local' | 'remote' | string
  current: boolean
  updated: number
}

export interface RepoInfo {
  path: string
  name: string
  branch: string
  head: string
  author: string
  email: string
  branches: BranchInfo[]
  recent: RecentRepo[]
}

export interface AuthorInfo {
  name: string
  email: string
  commits: number
}

export interface CommitEvidence {
  key?: string
  repo?: string
  repoPath?: string
  hash: string
  shortHash: string
  author: string
  email: string
  time: number
  iso: string
  source: string
  subject: string
  body: string
  files: string[]
  additions: number
  deletions: number
  merge: boolean
  binary: boolean
}

export interface RepoScan {
  path: string
  name: string
  branch: string
  head: string
  author: string
  email: string
  branches: BranchInfo[]
  additions: number
  deletions: number
  total: number
  truncated: boolean
  scannedBranches: number
}

export interface ScanResult {
  path: string
  name: string
  branch: string
  head: string
  author: string
  email: string
  branches: BranchInfo[]
  since: string
  until: string
  commits: CommitEvidence[]
  authors: AuthorInfo[]
  additions: number
  deletions: number
  activeDays: string[]
  total: number
  truncated: boolean
  scannedBranches: number
  repos?: RepoScan[]
}

export interface ReportItem {
  summary: string
  evidenceIds: string[]
  sourceRefs?: string[]
  planRefs?: string[]
}

export interface ReportSection {
  heading: string
  items: ReportItem[]
}

export interface WeeklyReport {
  title: string
  summary: string
  brief?: Array<ReportItem | string>
  briefGroups?: ReportSection[]
  sections: ReportSection[]
  risks: ReportItem[]
  nextSteps: ReportItem[]
}

export interface EvidenceRef {
  id: string
  key?: string
  repo?: string
  hash: string
  shortHash: string
  subject: string
  source: string
  iso: string
}

export interface GenerateUsage {
  promptTokens: number
  completionTokens: number
  estimatedCost: number
  currency: string
  priced: boolean
}

export interface GenerateResult {
  report: WeeklyReport
  evidence: EvidenceRef[]
  engine: 'ai' | 'local' | string
  warning: string
  provider: string
  model: string
  usage: GenerateUsage
  historyId: string
  savedAt: number
}

export interface ReportSummary {
  id: string
  createdAt: number
  updatedAt: number
  title: string
  repoName: string
  repoPath: string
  since: string
  until: string
  commits: number
  totalCommits: number
  engine: 'ai' | 'local' | string
  provider: string
  model: string
  estimatedCost: number
  currency: string
  hasMarkdown: boolean
  kind: ReportKind | string
  reportDate: string
  dailyIds: string[]
  folder: string
  tags: string[]
  pinned: boolean
  excerpt: string
}

export interface ReportRecord {
  id: string
  createdAt: number
  updatedAt: number
  title: string
  repoPath: string
  repoName: string
  since: string
  until: string
  author: string
  excludeMerges: boolean
  excludeBots: boolean
  tone: 'standard' | 'concise' | 'detailed' | string
  extraContext: string
  excluded: string[]
  scan: ScanResult
  result: GenerateResult
  markdown: string
  briefBody?: string
  kind?: ReportKind | string
  reportDate?: string
  dailyIds?: string[]
  folder?: string
  tags?: string[]
  pinned?: boolean
  planItems?: ScheduleItem[]
}

export interface ScheduleDoc {
  id: string
  createdAt: number
  updatedAt: number
  title: string
  sourceKind: string
  fileName: string
  contentHash: string
  weekScope: string
  status: string
  rawText: string
}

export interface ScheduleDocSummary {
  id: string
  createdAt: number
  updatedAt: number
  title: string
  sourceKind: string
  fileName: string
  contentHash: string
  weekScope: string
  status: string
  itemCount: number
  mineCount: number
  excerpt: string
}

export interface ScheduleItem {
  id: string
  docId: string
  docTitle: string
  createdAt: number
  updatedAt: number
  sortOrder: number
  task: string
  project: string
  module: string
  owner: string
  weekStart: string
  weekEnd: string
  weekLabel: string
  status: string
  mine: boolean
  mineOverride: number
  sourceRef: string
  rawText: string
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

export interface ScheduleDraftItem {
  task: string
  project: string
  module: string
  owner: string
  weekStart: string
  weekEnd: string
  weekLabel: string
  status: string
  mine: boolean
  mineOverride: number
  sourceRef: string
  rawText: string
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

export interface ScheduleImportDoc {
  sourceKind: string
  fileName: string
  title: string
  rawText: string
  weekScope: string
  contentHash: string
  sourcePath: string
  duplicateOf: string
  warnings: string[]
  items: ScheduleDraftItem[]
}

export interface ScheduleImportPreview {
  docs: ScheduleImportDoc[]
  errors: string[]
  authorTerms: string[]
}

export interface ScheduleDocDetail {
  doc: ScheduleDoc
  items: ScheduleItem[]
}

export interface PlanCandidates {
  targetStart: string
  targetEnd: string
  matched: ScheduleItem[]
  pending: ScheduleItem[]
  authorTerms: string[]
}

export interface PreviewScheduleImportParams {
  paths?: string[]
  text?: string
  title?: string
  weekScope?: string
}

export interface SaveScheduleSourceParams {
  title: string
  sourceKind: string
  fileName: string
  contentHash: string
  rawText: string
  weekScope: string
  sourcePath?: string
  items: ScheduleDraftItem[]
}

export interface UpdateScheduleSourceParams {
  id: string
  title?: string
  weekScope?: string
  status?: string
}

export interface CreateScheduleItemParams {
  docId: string
  task: string
  project?: string
  module?: string
  owner?: string
  weekStart?: string
  weekEnd?: string
  weekLabel?: string
  status?: string
  mineOverride?: number
  note?: string
  stage?: string
  platform?: string
  nature?: string
  prerequisite?: string
  wave?: string
  complexity?: string
  deadline?: string
  estimatedDays?: string
  linkedItems?: string
  deliveryNote?: string
  checklist?: string[]
}

export interface UpdateScheduleItemParams {
  id: string
  task?: string
  project?: string
  module?: string
  owner?: string
  weekStart?: string
  weekEnd?: string
  weekLabel?: string
  status?: string
  mineOverride?: number
  note?: string
  stage?: string
  platform?: string
  nature?: string
  prerequisite?: string
  wave?: string
  complexity?: string
  deadline?: string
  estimatedDays?: string
  linkedItems?: string
  deliveryNote?: string
  checklist?: string[]
}

export type ArchiveFormat = 'html' | 'markdown'

export interface SaveArchiveParams {
  parent: string
  title: string
  format: ArchiveFormat
  content: string
  kind?: ReportKind
}

export interface UpdateReportMetaParams {
  id: string
  title?: string
  folder?: string
  tags?: string[]
  pinned?: boolean
}

export interface SavedArchive {
  relPath: string
  id: string
}

export interface ScanParams {
  paths?: string[]
  path: string
  since: string
  until: string
  author: string
  excludeMerges: boolean
  excludeBots: boolean
}

export interface GenerateParams extends ScanParams {
  excluded: string[]
  extraContext: string
  tone: 'standard' | 'concise' | 'detailed'
  kind?: ReportKind
  reportDate?: string
  dailyIds?: string[]
  scheduleItemIds?: string[]
}

export type RangePreset = 'last-week' | 'this-week' | 'last-7-days' | 'custom'

export interface DateRange {
  since: string
  until: string
}

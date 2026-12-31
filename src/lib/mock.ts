import type {
  CommitEvidence,
  GenerateResult,
  PlanCandidates,
  ReportKind,
  ReportRecord,
  ReportSummary,
  RepoInfo,
  ScanResult,
  ScheduleDoc,
  ScheduleDocDetail,
  ScheduleDocSummary,
  ScheduleDraftItem,
  ScheduleImportDoc,
  ScheduleItem,
} from '../types'

const iso = (day: number, hour: number, minute: number) =>
  `2026-12-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+08:00`

const fixtureDailyDate = (() => {
  const now = new Date()
  const mondayOffset = (now.getDay() + 6) % 7
  const date = new Date(now)
  date.setDate(now.getDate() - mondayOffset - 5)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
})()

const commits: CommitEvidence[] = [
  {
    hash: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678',
    shortHash: 'a1b2c3d',
    author: 'Lin',
    email: 'lin@example.com',
    time: 1796200000,
    iso: iso(1, 9, 42),
    source: 'feat/gitpane-shell',
    subject: 'feat(gitpane): align repo rail with shell tokens',
    body: 'Use host computed colors instead of a local palette.',
    files: ['src/styles.css', 'src/App.tsx', 'src/components/RepoRail.tsx'],
    additions: 186,
    deletions: 74,
    merge: false,
    binary: false,
  },
  {
    hash: 'b2c3d4e5f60718293a4b5c6d7e8f90123456789',
    shortHash: 'b2c3d4e',
    author: 'Lin',
    email: 'lin@example.com',
    time: 1796203600,
    iso: iso(1, 10, 46),
    source: 'feat/gitpane-shell',
    subject: 'fix(gitpane): keep long diff lines horizontally scrollable',
    body: 'The shared grid now measures max-content width.',
    files: ['src/components/DiffPane.tsx', 'src/styles.css', 'tools/shot-themes.mjs'],
    additions: 92,
    deletions: 38,
    merge: false,
    binary: false,
  },
  {
    hash: 'c3d4e5f60718293a4b5c6d7e8f901234567890',
    shortHash: 'c3d4e5f',
    author: 'Lin',
    email: 'lin@example.com',
    time: 1796260000,
    iso: iso(2, 9, 6),
    source: 'feat/native-production-facts-ui',
    subject: 'feat(plugin): add weekly report permission and workbench context',
    body: '',
    files: ['src-tauri/src/plugins.rs', 'src/components/PluginPanelHost.vue'],
    additions: 64,
    deletions: 9,
    merge: false,
    binary: false,
  },
  {
    hash: 'd4e5f60718293a4b5c6d7e8f90123456789012',
    shortHash: 'd4e5f60',
    author: 'Lin',
    email: 'lin@example.com',
    time: 1796263600,
    iso: iso(2, 10, 6),
    source: 'feat/native-production-facts-ui',
    subject: 'feat(weekpane): scan every ref in a bounded time window',
    body: 'Normalize git log output into reviewable evidence.',
    files: ['src-tauri/src/weekpane.rs', 'src/App.vue', 'src/router.ts'],
    additions: 412,
    deletions: 0,
    merge: false,
    binary: false,
  },
  {
    hash: 'e5f60718293a4b5c6d7e8f901234567890123',
    shortHash: 'e5f6071',
    author: 'Ming',
    email: 'ming@example.com',
    time: 1796340000,
    iso: iso(3, 9, 20),
    source: 'fix/reader-anchor',
    subject: 'fix(reader): report stale anchors instead of hiding them',
    body: '',
    files: ['src/views/NoteView.vue', 'src/lib/anchors.ts'],
    additions: 48,
    deletions: 31,
    merge: false,
    binary: false,
  },
  {
    hash: 'f60718293a4b5c6d7e8f9012345678901234',
    shortHash: 'f607182',
    author: 'Ming',
    email: 'ming@example.com',
    time: 1796343600,
    iso: iso(3, 10, 20),
    source: 'fix/reader-anchor',
    subject: 'test(reader): cover moved and ambiguous anchor recovery',
    body: '',
    files: ['tools/verify-anchor.mjs'],
    additions: 121,
    deletions: 12,
    merge: false,
    binary: false,
  },
  {
    hash: '0718293a4b5c6d7e8f90123456789012345678',
    shortHash: '0718293',
    author: 'Lin',
    email: 'lin@example.com',
    time: 1796420000,
    iso: iso(4, 8, 13),
    source: 'main',
    subject: 'docs: record GitPane verification and known limits',
    body: '',
    files: ['README.md', 'docs/experiment-log.txt', 'docs/HANDOFF.md'],
    additions: 38,
    deletions: 3,
    merge: false,
    binary: false,
  },
  {
    hash: '18293a4b5c6d7e8f9012345678901234567890',
    shortHash: '18293a4',
    author: 'Lin',
    email: 'lin@example.com',
    time: 1796423600,
    iso: iso(4, 9, 13),
    source: 'main',
    subject: 'refactor(plugin-host): share workbench theme handshake',
    body: '',
    files: ['src/components/PluginPanelHost.vue', 'src/lib/api.ts'],
    additions: 156,
    deletions: 44,
    merge: false,
    binary: false,
  },
  {
    hash: '293a4b5c6d7e8f901234567890123456789012',
    shortHash: '293a4b5',
    author: 'Lin',
    email: 'lin@example.com',
    time: 1796500000,
    iso: iso(5, 9, 0),
    source: 'main',
    subject: 'feat(weekpane): validate model output against commit evidence',
    body: 'Unsupported items fall back to a local draft.',
    files: ['src-tauri/src/weekpane.rs', 'src/lib/report.ts'],
    additions: 233,
    deletions: 17,
    merge: false,
    binary: false,
  },
  {
    hash: '3a4b5c6d7e8f90123456789012345678901234',
    shortHash: '3a4b5c6',
    author: 'Ming',
    email: 'ming@example.com',
    time: 1796503600,
    iso: iso(5, 10, 0),
    source: 'fix/reader-anchor',
    subject: 'fix(graph): keep selected node visible after reindex',
    body: '',
    files: ['src/views/GraphView.vue', 'src/lib/force.ts'],
    additions: 27,
    deletions: 19,
    merge: false,
    binary: false,
  },
  {
    hash: '4b5c6d7e8f9012345678901234567890123456',
    shortHash: '4b5c6d7',
    author: 'Lin',
    email: 'lin@example.com',
    time: 1796580000,
    iso: iso(6, 9, 42),
    source: 'main',
    subject: 'chore: refresh headless screenshots for workbench shell',
    body: '',
    files: ['tools/shot-themes.mjs', 'shots/headless/neutral-light.png'],
    additions: 12,
    deletions: 8,
    merge: false,
    binary: true,
  },
  {
    hash: '5c6d7e8f901234567890123456789012345678',
    shortHash: '5c6d7e8',
    author: 'Lin',
    email: 'lin@example.com',
    time: 1796583600,
    iso: iso(6, 10, 42),
    source: 'main',
    subject: 'docs: clarify that raw paths never enter the plugin iframe',
    body: '',
    files: ['docs/PLUGIN_SYSTEM.md', 'README.md'],
    additions: 19,
    deletions: 4,
    merge: false,
    binary: false,
  },
]

const repo: RepoInfo = {
  path: 'D:\\Develop\\yebian',
  name: 'yebian',
  branch: 'feat/native-production-facts-ui',
  head: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678',
  author: 'Lin',
  email: 'lin@example.com',
  branches: [
    { name: 'main', full: 'refs/heads/main', kind: 'local', current: false, updated: 1796583600 },
    { name: 'feat/gitpane-shell', full: 'refs/heads/feat/gitpane-shell', kind: 'local', current: false, updated: 1796203600 },
    { name: 'feat/native-production-facts-ui', full: 'refs/heads/feat/native-production-facts-ui', kind: 'local', current: true, updated: 1796263600 },
    { name: 'fix/reader-anchor', full: 'refs/heads/fix/reader-anchor', kind: 'local', current: false, updated: 1796503600 },
    { name: 'origin/main', full: 'refs/remotes/origin/main', kind: 'remote', current: false, updated: 1796583600 },
    { name: 'origin/feat/gitpane-shell', full: 'refs/remotes/origin/feat/gitpane-shell', kind: 'remote', current: false, updated: 1796203600 },
  ],
  recent: [
    { path: 'D:\\Develop\\yebian', name: 'yebian', lastUsed: 1796583600 },
    { path: 'D:\\Develop\\gitpane', name: 'gitpane', lastUsed: 1796500000 },
  ],
}

const scanResult: ScanResult = {
  path: repo.path,
  name: repo.name,
  branch: repo.branch,
  head: repo.head,
  author: repo.author,
  email: repo.email,
  branches: repo.branches,
  since: '2026-12-01T00:00:00+08:00',
  until: '2026-12-07T23:59:59+08:00',
  commits,
  authors: [
    { name: 'Lin', email: 'lin@example.com', commits: 9 },
    { name: 'Ming', email: 'ming@example.com', commits: 3 },
  ],
  additions: 1408,
  deletions: 259,
  activeDays: ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'],
  total: commits.length,
  truncated: false,
  scannedBranches: 4,
}

const generated: GenerateResult = {
  report: {
    title: 'yebian 工作周报',
    summary: '本周把 Git 工作台、插件宿主和阅读器锚点三条线收口，重点在可见性、证据核对和宿主主题一致性。',
    brief: [
      { summary: 'GitPane 仓库栏、长行 diff 与宿主主题完成对齐，补齐横向滚动和窄栏首字母。', evidenceIds: ['E1', 'E2'] },
      { summary: '插件宿主增加周报工作台上下文与 AI 使用权限，复用同一套主题握手。', evidenceIds: ['E3', 'E8'] },
      { summary: 'WeekPane 完成全分支时间窗扫描，并把模型输出逐条绑定到提交证据。', evidenceIds: ['E4', 'E9'] },
      { summary: '阅读器不再静默隐藏失效锚点，改为明确提示并补齐移动、歧义恢复测试。', evidenceIds: ['E5', 'E6'] },
      { summary: '图谱选中节点在重建索引后保持可见，减少重排后的跳失。', evidenceIds: ['E10'] },
    ],
    briefGroups: [
      {
        heading: '桌面端',
        items: [
          { summary: 'GitPane 仓库栏、长行 diff 与宿主主题完成对齐，补齐横向滚动和窄栏首字母。', evidenceIds: ['E1', 'E2'] },
          { summary: '插件宿主增加周报工作台上下文与 AI 使用权限，复用同一套主题握手。', evidenceIds: ['E3', 'E8'] },
        ],
      },
      {
        heading: '笔记与搜索',
        items: [
          { summary: 'WeekPane 完成全分支时间窗扫描，并把模型输出逐条绑定到提交证据。', evidenceIds: ['E4', 'E9'] },
          { summary: '阅读器不再静默隐藏失效锚点，改为明确提示并补齐移动、歧义恢复测试。', evidenceIds: ['E5', 'E6'] },
          { summary: '图谱选中节点在重建索引后保持可见，减少重排后的跳失。', evidenceIds: ['E10'] },
        ],
      },
    ],
    sections: [
      {
        heading: '本周重点',
        items: [
          { summary: 'GitPane 的仓库栏、长行 diff 与宿主主题完成对齐，补齐横向滚动和窄栏首字母。', evidenceIds: ['E1', 'E2'] },
          { summary: '插件宿主增加周报工作台上下文与 AI 使用权限，复用同一套主题握手。', evidenceIds: ['E3', 'E8'] },
          { summary: 'WeekPane 完成全分支时间窗扫描，并把模型输出逐条绑定到提交证据。', evidenceIds: ['E4', 'E9'] },
        ],
      },
      {
        heading: '实际完成',
        items: [
          { summary: '阅读器不再静默隐藏失效锚点，改为明确提示并补齐移动/歧义恢复测试。', evidenceIds: ['E5', 'E6'] },
          { summary: '图谱选中节点在重建索引后保持可见，减少重排后的跳失。', evidenceIds: ['E10'] },
        ],
      },
    ],
    risks: [
      { summary: '周报只能从提交证据推断已完成事项，测试、验收和业务结果仍需人工补充。', evidenceIds: ['E9', 'E12'] },
    ],
    nextSteps: [
      { summary: '把周报入口接进真实插件安装流程，并用真实仓库跑一轮上周数据。', evidenceIds: [] },
      { summary: '补齐空周、超大仓库与多作者筛选的边界验证。', evidenceIds: [] },
    ],
  },
  evidence: commits.map((commit, index) => ({
    id: `E${index + 1}`,
    hash: commit.hash,
    shortHash: commit.shortHash,
    subject: commit.subject,
    source: commit.source,
    iso: commit.iso,
  })),
  engine: 'ai',
  warning: '',
  provider: 'deepseek',
  model: 'deepseek-v4-pro',
  usage: { promptTokens: 8421, completionTokens: 612, estimatedCost: 0.0218, currency: 'CNY', priced: true },
  historyId: 'wr-fixture',
  savedAt: 1796587200,
}

const dailyScan: ScanResult = {
  ...scanResult,
  since: `${fixtureDailyDate}T00:00:00+08:00`,
  until: `${fixtureDailyDate}T23:59:59+08:00`,
  commits: commits.slice(3, 7),
  authors: [{ name: 'Lin', email: 'lin@example.com', commits: 4 }],
  additions: 339,
  deletions: 52,
  activeDays: ['2026-12-06'],
  total: 4,
  scannedBranches: 3,
}

const dailyGenerated: GenerateResult = {
  report: {
    title: `${fixtureDailyDate} 工作日报`,
    summary: '完成插件宿主权限与周报扫描收口，并确认日报归档和非代码补充需求。',
    briefGroups: [
      {
        heading: '今日完成',
        items: [
          { summary: '插件宿主增加周报工作台上下文与 AI 使用权限', evidenceIds: ['E1', 'E2'] },
          { summary: 'WeekPane 完成全分支时间窗扫描并校验提交证据', evidenceIds: ['E3', 'E4'] },
        ],
      },
      {
        heading: '会议与方案',
        items: [
          { summary: '开会确认日报必须支持会议需求与遗留方案', evidenceIds: [], sourceRefs: ['M1'] },
          { summary: '遗留的索引冲突采用按时间分片方案', evidenceIds: [], sourceRefs: ['M2'] },
        ],
      },
    ],
    sections: [
      {
        heading: '今日完成',
        items: [
          { summary: '插件宿主增加周报工作台上下文与 AI 使用权限', evidenceIds: ['E1', 'E2'] },
          { summary: 'WeekPane 完成全分支时间窗扫描并校验提交证据', evidenceIds: ['E3', 'E4'] },
        ],
      },
      {
        heading: '会议、需求与方案',
        items: [
          { summary: '开会确认日报必须支持会议需求与遗留方案', evidenceIds: [], sourceRefs: ['M1'] },
          { summary: '遗留的索引冲突采用按时间分片方案', evidenceIds: [], sourceRefs: ['M2'] },
        ],
      },
    ],
    risks: [
      { summary: '真实模型验收仍需本机配置可用模型', evidenceIds: [], sourceRefs: ['M2'] },
    ],
    nextSteps: [],
  },
  evidence: [
    { id: 'E1', hash: '3a4b5c6d7e8f90123456789012345678901234', shortHash: '3a4b5c6', subject: 'feat(plugin): add weekly report permission and workbench context', source: 'feat/native-production-facts-ui', iso: iso(2, 9, 6) },
    { id: 'E2', hash: '4b5c6d7e8f9012345678901234567890123456', shortHash: '4b5c6d7', subject: 'chore: refresh headless screenshots for workbench shell', source: 'main', iso: iso(6, 9, 42) },
  ],
  engine: 'ai',
  warning: '',
  provider: 'deepseek',
  model: 'deepseek-v4-pro',
  usage: { promptTokens: 6200, completionTokens: 480, estimatedCost: 0.0168, currency: 'CNY', priced: true },
  historyId: 'wr-daily-fixture',
  savedAt: 1796601600,
}

const weeklyRaw: ReportRecord = {
  id: 'wr-fixture',
  createdAt: 1796587200,
  updatedAt: 1796587200,
  title: generated.report.title,
  repoPath: repo.path,
  repoName: repo.name,
  since: scanResult.since,
  until: scanResult.until,
  author: repo.author,
  excludeMerges: false,
  excludeBots: true,
  tone: 'standard',
  extraContext: '和产品确认周报需要保留会议结论',
  excluded: [],
  scan: scanResult,
  result: generated,
  markdown: '',
  briefBody: '',
  kind: 'weekly',
  reportDate: '',
  dailyIds: ['wr-daily-fixture'],
  folder: '待整理',
  tags: ['算力', '插件'],
  pinned: true,
}

const dailyRaw: ReportRecord = {
  id: 'wr-daily-fixture',
  createdAt: 1796601600,
  updatedAt: 1796605200,
  title: dailyGenerated.report.title,
  repoPath: repo.path,
  repoName: repo.name,
  since: dailyScan.since,
  until: dailyScan.until,
  author: repo.author,
  excludeMerges: false,
  excludeBots: true,
  tone: 'standard',
  extraContext: '开会确认日报必须支持会议需求与遗留方案\n遗留的索引冲突采用按时间分片方案',
  excluded: [],
  scan: dailyScan,
  result: dailyGenerated,
  markdown: '',
  briefBody: '',
  kind: 'daily',
  reportDate: fixtureDailyDate,
  dailyIds: [],
  folder: '待整理',
  tags: ['日报', '方案'],
  pinned: false,
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function summaryOf(record: ReportRecord): ReportSummary {
  const kind = (record.kind === 'daily' ? 'daily' : 'weekly') as ReportKind
  return {
    id: record.id,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    title: record.title,
    repoName: record.repoName,
    repoPath: record.repoPath,
    since: record.since,
    until: record.until,
    commits: record.result.evidence.length,
    totalCommits: record.scan.commits.length,
    engine: record.result.engine,
    provider: record.result.provider,
    model: record.result.model,
    estimatedCost: record.result.usage.estimatedCost,
    currency: record.result.usage.currency,
    hasMarkdown: Boolean(record.markdown.trim()),
    kind,
    reportDate: record.reportDate || '',
    dailyIds: record.dailyIds || [],
    folder: record.folder || '待整理',
    tags: record.tags || [],
    pinned: Boolean(record.pinned),
    excerpt: record.result.report.summary.slice(0, 140),
  }
}

function seedRecord(record: ReportRecord): ReportRecord {
  const kind = (record.kind === 'daily' ? 'daily' : 'weekly') as ReportKind
  const date = record.reportDate || record.scan.since.slice(0, 10)
  const next = clone(record)
  next.kind = kind
  next.reportDate = date
  next.markdown = next.markdown || renderMockMarkdown(next)
  return next
}

function renderMockMarkdown(record: ReportRecord): string {
  const report = record.result.report
  const isDaily = record.kind === 'daily'
  const lines = [
    `# ${record.title}`,
    '',
    isDaily ? `- 日期：${record.reportDate}` : `- 统计周期：${record.since.slice(0, 10)} → ${record.until.slice(0, 10)}`,
    `- 项目：${record.repoName}`,
    `- 生成：${record.result.provider} / ${record.result.model}`,
    '',
  ]
  if (report.summary) lines.push(`> ${report.summary}`, '')
  for (const section of report.sections) {
    lines.push(`## ${section.heading}`, '')
    for (const item of section.items) {
      const refs = [...item.evidenceIds, ...(item.sourceRefs || []).map((id) => id.startsWith('M') ? '补充' : '日报')]
      lines.push(`- ${item.summary}${refs.length ? `（${refs.join('、')}）` : ''}`)
    }
    lines.push('')
  }
  if (report.risks.length) {
    lines.push('## 风险与阻塞', '')
    for (const item of report.risks) lines.push(`- ${item.summary}`)
    lines.push('')
  }
  if (!isDaily && report.nextSteps.length) {
    lines.push('## 下周计划', '')
    for (const item of report.nextSteps) lines.push(`- ${item.summary}`)
    lines.push('')
  }
  return lines.join('\n').trim()
}

const records = new Map<string, ReportRecord>(
  [weeklyRaw, dailyRaw].map((record) => {
    const seeded = seedRecord(record)
    return [seeded.id, seeded]
  }),
)

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => window.setTimeout(() => resolve(value), 240))
}

let selectedPaths: string[] = [repo.path]
let savedAuthorFilter: string | null = null

function authorTerms(raw: string): string[] {
  const terms: string[] = []
  const seen = new Set<string>()
  for (const part of raw.trim().split(/[、,，;；|]/)) {
    const term = part.trim().toLowerCase()
    if (!term || seen.has(term)) continue
    seen.add(term)
    terms.push(term)
  }
  return terms
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function mondayOf(date: Date): Date {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const offset = (day.getDay() + 6) % 7
  day.setDate(day.getDate() - offset)
  return day
}

function nextWeekRange(since: string, until: string): { start: string; end: string } {
  const raw = (until || since || '').slice(0, 10)
  const parsed = raw ? new Date(`${raw}T00:00:00`) : new Date()
  const anchor = Number.isNaN(parsed.getTime()) ? new Date() : parsed
  const start = new Date(mondayOf(anchor).getTime() + 7 * 86_400_000)
  const end = new Date(start.getTime() + 6 * 86_400_000)
  return { start: dateKey(start), end: dateKey(end) }
}

const seedMonday = mondayOf(new Date())
const seedWeekStart = dateKey(seedMonday)
const seedWeekEnd = dateKey(new Date(seedMonday.getTime() + 6 * 86_400_000))
const seedWeekLabel = `${seedWeekStart} ~ ${seedWeekEnd}`
const seedDeadline = dateKey(new Date(seedMonday.getTime() + 3 * 86_400_000))

function scheduleMeta() {
  return {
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
    checklist: [] as string[],
  }
}

let scheduleDocs: ScheduleDoc[] = [
  {
    id: 'sd-fixture-1',
    createdAt: 1797000000,
    updatedAt: 1797000000,
    title: '产品研发下周排期',
    sourceKind: 'excel',
    fileName: '产品研发排期.xlsx',
    contentHash: 'fixture-schedule-1',
    weekScope: seedWeekLabel,
    status: 'active',
    rawText: `负责人\t任务\t项目\t模块\t周次\n念前\t完成算力后台接口联调与回归\t算力后台\t接口\t${seedWeekLabel}\n陈亮衡\t补充周报页面交互与排期池说明\t算力前台\t周报\t${seedWeekLabel}\n陈亮衡\t整理下周风险与依赖\t算力后台\t联调\t待定`,
  },
  {
    id: 'sd-fixture-2',
    createdAt: 1797000000,
    updatedAt: 1797000000,
    title: '周会安排截图（OCR）',
    sourceKind: 'image',
    fileName: '周会安排.png',
    contentHash: 'fixture-schedule-2',
    weekScope: '',
    status: 'active',
    rawText: '念前 负责 梳理排期池导入预览流程\n张三 负责 评审新的权限方案',
  },
]

let scheduleItems: ScheduleItem[] = [
  {
    id: 'si-fixture-1',
    docId: 'sd-fixture-1',
    docTitle: '产品研发下周排期',
    createdAt: 1797000000,
    updatedAt: 1797000000,
    sortOrder: 0,
    task: '完成算力后台接口联调与回归',
    project: '算力后台',
    module: '接口',
    owner: '念前',
    weekStart: seedWeekStart,
    weekEnd: seedWeekEnd,
    weekLabel: seedWeekLabel,
    status: 'confirmed',
    mine: true,
    mineOverride: 0,
    sourceRef: '产品研发下周排期!第2行',
    rawText: `念前\t完成算力后台接口联调与回归\t算力后台\t接口\t${seedWeekLabel}`,
    note: '',
    stage: '1.数据与权限底座',
    platform: '后端',
    nature: '联调验收',
    prerequisite: 'J01 接口契约冻结',
    wave: '前置契约',
    complexity: '高',
    deadline: seedDeadline,
    estimatedDays: '3',
    linkedItems: 'Q01、Q02',
    deliveryNote: '接口联调通过并完成回归验证',
    checklist: ['冻结接口字段', '补充异常用例', '提交联调记录'],
  },
  {
    id: 'si-fixture-2',
    docId: 'sd-fixture-1',
    docTitle: '产品研发下周排期',
    createdAt: 1797000000,
    updatedAt: 1797000000,
    sortOrder: 1,
    task: '补充周报页面交互与排期池说明',
    project: '算力前台',
    module: '周报',
    owner: '陈亮衡',
    weekStart: seedWeekStart,
    weekEnd: seedWeekEnd,
    weekLabel: seedWeekLabel,
    status: 'confirmed',
    mine: true,
    mineOverride: 0,
    sourceRef: '产品研发下周排期!第3行',
    rawText: `陈亮衡\t补充周报页面交互与排期池说明\t算力前台\t周报\t${seedWeekLabel}`,
    note: '',
    stage: '2.排期池体验',
    platform: '用户端',
    nature: '功能扩展',
    prerequisite: '',
    wave: '第一批',
    complexity: '中',
    deadline: seedDeadline,
    estimatedDays: '2',
    linkedItems: 'Q04',
    deliveryNote: '页面可完成导入、筛选与确认',
    checklist: ['导入预览可校对', '卡片展示关键字段'],
  },
  {
    id: 'si-fixture-3',
    docId: 'sd-fixture-1',
    docTitle: '产品研发下周排期',
    createdAt: 1797000000,
    updatedAt: 1797000000,
    sortOrder: 2,
    task: '整理下周风险与依赖',
    project: '算力后台',
    module: '联调',
    owner: '陈亮衡',
    weekStart: '',
    weekEnd: '',
    weekLabel: '待定',
    status: 'candidate',
    mine: true,
    mineOverride: 0,
    sourceRef: '产品研发下周排期!第4行',
    rawText: '陈亮衡\t整理下周风险与依赖\t算力后台\t联调\t待定',
    note: '',
    ...scheduleMeta(),
  },
  {
    id: 'si-fixture-4',
    docId: 'sd-fixture-1',
    docTitle: '产品研发下周排期',
    createdAt: 1797000000,
    updatedAt: 1797000000,
    sortOrder: 3,
    task: '评审新的权限方案',
    project: '平台',
    module: '权限',
    owner: '张三',
    weekStart: seedWeekStart,
    weekEnd: seedWeekEnd,
    weekLabel: seedWeekLabel,
    status: 'candidate',
    mine: false,
    mineOverride: 0,
    sourceRef: '产品研发下周排期!第5行',
    rawText: `张三\t评审新的权限方案\t平台\t权限\t${seedWeekLabel}`,
    note: '',
    ...scheduleMeta(),
  },
  {
    id: 'si-fixture-5',
    docId: 'sd-fixture-2',
    docTitle: '周会安排截图（OCR）',
    createdAt: 1797000000,
    updatedAt: 1797000000,
    sortOrder: 0,
    task: '梳理排期池导入预览流程',
    project: 'WeekPane',
    module: '排期池',
    owner: '念前',
    weekStart: '',
    weekEnd: '',
    weekLabel: '',
    status: 'candidate',
    mine: true,
    mineOverride: 0,
    sourceRef: '第1行',
    rawText: '念前 负责 梳理排期池导入预览流程',
    note: '',
    ...scheduleMeta(),
  },
]

let fixtureDocSeq = 10
let fixtureItemSeq = 100

function scheduleTerms(): string[] {
  if (savedAuthorFilter !== null) return authorTerms(savedAuthorFilter)
  return ['念前', '陈亮衡']
}

function effectiveMine(override: number, owner: string, rawText: string, terms: string[]): boolean {
  if (override === 1) return true
  if (override === -1) return false
  if (/我负责|我参与|我主导|我跟进|我来负责/.test(`${owner} ${rawText}`)) return true
  const haystack = (owner.trim() ? owner : rawText).toLowerCase()
  return terms.some((term) => term && haystack.includes(term))
}

function scheduleSummary(doc: ScheduleDoc): ScheduleDocSummary {
  const items = scheduleItems.filter((item) => item.docId === doc.id)
  const mine = items.filter((item) => item.mine).length
  return {
    ...doc,
    itemCount: items.length,
    mineCount: mine,
    excerpt: doc.rawText.replace(/\s+/g, ' ').slice(0, 90),
  }
}

function scheduleDetail(id: string): ScheduleDocDetail {
  const doc = scheduleDocs.find((item) => item.id === id)
  if (!doc) throw new Error('这条排期文档不存在或已被删除')
  return {
    doc: clone(doc),
    items: scheduleItems.filter((item) => item.docId === id).map((item) => clone(item)),
  }
}

function scheduleDraft(line: string, terms: string[]): ScheduleDraftItem {
  const cells = line.split(/\t|\s*\|\s*/).map((cell) => cell.trim()).filter(Boolean)
  const found = terms.find((term) => line.toLowerCase().includes(term)) || ''
  let owner = found
  let task = cells.length > 1 ? cells.slice(1).join(' · ') : line
  if (cells.length > 1 && terms.some((term) => cells[0].includes(term))) {
    owner = cells[0]
    task = cells[1]
  }
  return {
    task,
    project: '',
    module: '',
    owner,
    weekStart: '',
    weekEnd: '',
    weekLabel: '',
    status: 'candidate',
    mine: effectiveMine(0, owner, line, terms),
    mineOverride: 0,
    sourceRef: '',
    rawText: line,
    note: '',
    ...scheduleMeta(),
  }
}

function buildPreviewDoc(
  sourceKind: string,
  fileName: string,
  title: string,
  rawText: string,
  sourcePath: string,
  weekScope: string,
  terms: string[],
): ScheduleImportDoc {
  const contentHash = `fixture-${fileName}-${rawText.length}`
  const existing = scheduleDocs.find((doc) => doc.contentHash === contentHash)
  const lines = rawText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const body = lines.filter((line) => !/负责人|任务|项目|周次/.test(line))
  return {
    sourceKind,
    fileName,
    title,
    rawText,
    weekScope,
    contentHash,
    sourcePath,
    duplicateOf: existing ? existing.title : '',
    warnings: [],
    items: body.map((line) => scheduleDraft(line, terms)),
  }
}

export function call(method: string, params: Record<string, unknown>): Promise<unknown> {
  if (method === 'listRecent') return delay(repo.recent)
  if (method === 'listSelected') return delay([...selectedPaths])
  if (method === 'saveSelection') {
    selectedPaths = Array.isArray(params.paths)
      ? params.paths.filter((item): item is string => typeof item === 'string')
      : []
    return delay([...selectedPaths])
  }
  if (method === 'getAuthorFilter') return delay(savedAuthorFilter)
  if (method === 'saveAuthorFilter') {
    savedAuthorFilter = typeof params.author === 'string' ? params.author.trim() : ''
    const terms = scheduleTerms()
    for (const item of scheduleItems) {
      item.mine = effectiveMine(item.mineOverride, item.owner, item.rawText, terms)
    }
    return delay(savedAuthorFilter)
  }
  if (method === 'listFolders') return delay(['待整理', '开发测试', '周报'])
  if (method === 'pickRepo') return delay(repo.path)
  if (method === 'pickRepos') return delay([repo.path])
  if (method === 'inspect') return delay(repo)
  if (method === 'scan') {
    const terms = authorTerms(typeof params.author === 'string' ? params.author : '')
    const filtered = terms.length
      ? commits.filter((commit) =>
          terms.some((term) =>
            commit.author.toLowerCase().includes(term) || commit.email.toLowerCase().includes(term)))
      : commits
    return delay({
      ...scanResult,
      since: typeof params.since === 'string' && params.since ? params.since : scanResult.since,
      until: typeof params.until === 'string' && params.until ? params.until : scanResult.until,
      commits: filtered,
      total: filtered.length,
    })
  }
  if (method === 'generate') {
    const kind: ReportKind = params.kind === 'daily' ? 'daily' : 'weekly'
    const reportDate = typeof params.reportDate === 'string' && params.reportDate
      ? params.reportDate
      : fixtureDailyDate
    const extraLines = typeof params.extraContext === 'string'
      ? params.extraContext.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
      : []
    const dailyIds = Array.isArray(params.dailyIds)
      ? params.dailyIds.filter((item): item is string => typeof item === 'string')
      : []
    const scheduleItemIds = Array.isArray(params.scheduleItemIds)
      ? params.scheduleItemIds.filter((item): item is string => typeof item === 'string')
      : []
    const requestSince = typeof params.since === 'string' && params.since ? params.since : scanResult.since
    const requestUntil = typeof params.until === 'string' && params.until ? params.until : scanResult.until
    const base = clone(kind === 'daily' ? dailyGenerated : generated)
    const id = kind === 'daily' ? 'wr-daily-fixture' : 'wr-fixture'
    const savedAt = Math.floor(Date.now() / 1000)
    base.historyId = id
    base.savedAt = savedAt
    if (kind === 'daily') base.report.title = `${reportDate} 工作日报`
    const planItems = kind === 'weekly'
      ? scheduleItemIds
          .map((id) => scheduleItems.find((item) => item.id === id))
          .filter((item): item is ScheduleItem => Boolean(item))
      : []
    if (kind === 'weekly') {
      base.report.nextSteps = planItems.map((item, index) => ({
        summary: item.task.trim().slice(0, 80),
        evidenceIds: [],
        planRefs: [`P${index + 1}`],
      }))
    }
    if (extraLines.length) {
      const withoutManual = (items: GenerateResult['report']['sections'][number]['items']) =>
        items.filter((item) => !(item.sourceRefs || []).some((ref) => ref.startsWith('M')))
      base.report.briefGroups = (base.report.briefGroups || [])
        .map((group) => ({ ...group, items: withoutManual(group.items) }))
        .filter((group) => group.items.length > 0)
      base.report.sections = base.report.sections
        .map((section) => ({ ...section, items: withoutManual(section.items) }))
        .filter((section) => section.items.length > 0)
      const sectionHeading = kind === 'daily' ? '会议、需求与方案' : '会议、决策与补充'
      const briefHeading = '会议与方案'
      const items = extraLines.map((summary, index) => ({
        summary,
        evidenceIds: [],
        sourceRefs: [`M${index + 1}`],
      }))
      const existingSection = base.report.sections.find((item) => item.heading === sectionHeading)
      if (existingSection) existingSection.items.push(...items)
      else base.report.sections.push({ heading: sectionHeading, items })
      const existingBrief = (base.report.briefGroups || []).find((item) => item.heading === briefHeading)
      if (existingBrief) existingBrief.items.push(...items)
      else base.report.briefGroups = [...(base.report.briefGroups || []), { heading: briefHeading, items }]
    }
    if (kind === 'weekly' && dailyIds.length) {
      const dailyItem = {
        summary: `已并入 ${dailyIds.length} 份日报（fixture 预览）`,
        evidenceIds: [],
        sourceRefs: ['D1'],
      }
      base.report.sections.push({
        heading: '日报整合',
        items: [dailyItem],
      })
      base.report.briefGroups = [
        ...(base.report.briefGroups || []),
        { heading: '日报补充', items: [dailyItem] },
      ]
    }
    const scanForResult = kind === 'daily'
      ? {
          ...dailyScan,
          since: `${reportDate}T00:00:00+08:00`,
          until: `${reportDate}T23:59:59+08:00`,
        }
      : { ...scanResult, since: requestSince, until: requestUntil }
    const record: ReportRecord = {
      id,
      createdAt: savedAt,
      updatedAt: savedAt,
      title: base.report.title,
      repoPath: repo.path,
      repoName: repo.name,
      since: scanForResult.since,
      until: scanForResult.until,
      author: repo.author,
      excludeMerges: false,
      excludeBots: true,
      tone: 'standard',
      extraContext: extraLines.join('\n'),
      excluded: [],
      scan: scanForResult,
      result: base,
      markdown: '',
      briefBody: '',
      kind,
      reportDate: kind === 'daily' ? reportDate : '',
      dailyIds: kind === 'weekly' ? dailyIds : [],
      planItems: kind === 'weekly' ? planItems : [],
      folder: '待整理',
      tags: [],
      pinned: false,
    }
    records.set(id, record)
    return delay(base)
  }
  if (method === 'listReports') {
    return delay([...records.values()].map(summaryOf).sort((left, right) =>
      Number(Boolean(right.pinned)) - Number(Boolean(left.pinned)) || right.updatedAt - left.updatedAt))
  }
  if (method === 'loadReport') {
    const id = typeof params.id === 'string' ? params.id : ''
    const record = records.get(id)
    if (!record) return Promise.reject(new Error('这条报告记录不存在或已被删除'))
    return delay(clone(record))
  }
  if (method === 'saveReportDraft') {
    const id = typeof params.id === 'string' ? params.id : ''
    const record = records.get(id)
    if (!record) return Promise.reject(new Error('这条报告记录不存在或已被删除'))
    if (typeof params.markdown === 'string') record.markdown = params.markdown
    if (typeof params.briefBody === 'string') record.briefBody = params.briefBody
    record.updatedAt = Math.floor(Date.now() / 1000)
    record.result.savedAt = record.updatedAt
    return delay(summaryOf(record))
  }
  if (method === 'updateReportMeta') {
    const id = typeof params.id === 'string' ? params.id : ''
    const record = records.get(id)
    if (!record) return Promise.reject(new Error('这条报告记录不存在或已被删除'))
    if (typeof params.title === 'string' && params.title.trim()) record.title = params.title.trim()
    if (typeof params.folder === 'string') record.folder = params.folder.trim() || '待整理'
    if (Array.isArray(params.tags)) {
      record.tags = [...new Set(params.tags.filter((item): item is string => typeof item === 'string'))]
    }
    if (typeof params.pinned === 'boolean') record.pinned = params.pinned
    record.updatedAt = Math.floor(Date.now() / 1000)
    return delay(summaryOf(record))
  }
  if (method === 'deleteReport') {
    const id = typeof params.id === 'string' ? params.id : ''
    return delay(records.delete(id))
  }
  if (method === 'saveArchive') {
    const parent = typeof params.parent === 'string' ? params.parent.trim() : ''
    const title = typeof params.title === 'string' && params.title.trim() ? params.title.trim() : '周报'
    return delay({
      relPath: parent ? `${parent}/${title}.md` : `${title}.md`,
      id: 'fixture-archive',
    })
  }
  if (method === 'pickScheduleFiles') {
    return delay(['D:\\排期\\2026-12-28-产品研发排期.xlsx'])
  }
  if (method === 'listScheduleSources') {
    const sorted = [...scheduleDocs].sort((left, right) =>
      Number(right.status === 'active') - Number(left.status === 'active')
      || right.updatedAt - left.updatedAt)
    return delay(sorted.map(scheduleSummary))
  }
  if (method === 'getScheduleSource') {
    const id = typeof params.id === 'string' ? params.id : ''
    try {
      return delay(scheduleDetail(id))
    } catch (cause) {
      return Promise.reject(cause)
    }
  }
  if (method === 'previewScheduleImport') {
    const terms = scheduleTerms()
    const weekScope = typeof params.weekScope === 'string' ? params.weekScope.trim() : ''
    const docs: ScheduleImportDoc[] = []
    const paths = Array.isArray(params.paths)
      ? params.paths.filter((item): item is string => typeof item === 'string')
      : []
    for (const rawPath of paths) {
      const fileName = rawPath.split(/[\\/]/).pop() || '排期文件'
      const ext = fileName.split('.').pop()?.toLowerCase() || ''
      const sourceKind = ext === 'xlsx' || ext === 'xlsm'
        ? 'excel'
        : ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'].includes(ext)
          ? 'image'
          : ext === 'pdf'
            ? 'pdf'
            : ext === 'csv' || ext === 'tsv'
              ? 'csv'
              : 'text'
      const title = fileName.replace(/\.[^.]+$/, '')
      const rawText = sourceKind === 'image'
        ? '念前 负责 完成下周接口联调与回归\n陈亮衡 负责 补充周报页面交互'
        : `负责人\t任务\t周次\n念前\t完成下周接口联调与回归\t${weekScope}\n陈亮衡\t补充周报页面交互\t${weekScope}`
      docs.push(buildPreviewDoc(sourceKind, fileName, title, rawText, rawPath, weekScope, terms))
    }
    const text = typeof params.text === 'string' ? params.text.trim() : ''
    if (text) {
      const title = typeof params.title === 'string' && params.title.trim() ? params.title.trim() : '粘贴的排期'
      docs.push(buildPreviewDoc('text', '', title, text, '', weekScope, terms))
    }
    return delay({
      docs,
      errors: docs.length ? [] : ['请选择排期文件，或粘贴排期文本'],
      authorTerms: terms,
    })
  }
  if (method === 'saveScheduleSource') {
    const terms = scheduleTerms()
    const rawText = typeof params.rawText === 'string' ? params.rawText : ''
    const drafts = Array.isArray(params.items) ? params.items as ScheduleDraftItem[] : []
    if (!drafts.length && !rawText.trim()) return Promise.reject(new Error('排期内容为空，没有可保存的文档或任务'))
    const id = `sd-fixture-${++fixtureDocSeq}`
    const now = Math.floor(Date.now() / 1000)
    const doc: ScheduleDoc = {
      id,
      createdAt: now,
      updatedAt: now,
      title: (typeof params.title === 'string' && params.title.trim()) || '未命名排期',
      sourceKind: typeof params.sourceKind === 'string' && params.sourceKind ? params.sourceKind : 'text',
      fileName: typeof params.fileName === 'string' ? params.fileName : '',
      contentHash: typeof params.contentHash === 'string' ? params.contentHash : `fixture-${id}`,
      weekScope: typeof params.weekScope === 'string' ? params.weekScope : '',
      status: 'active',
      rawText,
    }
    scheduleDocs.push(doc)
    drafts.forEach((draft, index) => {
      const task = typeof draft.task === 'string' ? draft.task.trim() : ''
      if (!task) return
      const owner = typeof draft.owner === 'string' ? draft.owner.trim() : ''
      const raw = typeof draft.rawText === 'string' && draft.rawText ? draft.rawText : task
      const override = draft.mineOverride === 1 || draft.mineOverride === -1 ? draft.mineOverride : 0
      scheduleItems.push({
        id: `si-fixture-${++fixtureItemSeq}`,
        docId: id,
        docTitle: doc.title,
        createdAt: now,
        updatedAt: now,
        sortOrder: index,
        task,
        project: typeof draft.project === 'string' ? draft.project : '',
        module: typeof draft.module === 'string' ? draft.module : '',
        owner,
        weekStart: typeof draft.weekStart === 'string' ? draft.weekStart : '',
        weekEnd: typeof draft.weekEnd === 'string' ? draft.weekEnd : '',
        weekLabel: typeof draft.weekLabel === 'string' ? draft.weekLabel : '',
        status: draft.status === 'confirmed' || draft.status === 'excluded' ? draft.status : 'candidate',
        mine: effectiveMine(override, owner, raw, terms),
        mineOverride: override,
        sourceRef: typeof draft.sourceRef === 'string' ? draft.sourceRef : '',
        rawText: raw,
        note: typeof draft.note === 'string' ? draft.note : '',
        stage: typeof draft.stage === 'string' ? draft.stage : '',
        platform: typeof draft.platform === 'string' ? draft.platform : '',
        nature: typeof draft.nature === 'string' ? draft.nature : '',
        prerequisite: typeof draft.prerequisite === 'string' ? draft.prerequisite : '',
        wave: typeof draft.wave === 'string' ? draft.wave : '',
        complexity: typeof draft.complexity === 'string' ? draft.complexity : '',
        deadline: typeof draft.deadline === 'string' ? draft.deadline : '',
        estimatedDays: typeof draft.estimatedDays === 'string' ? draft.estimatedDays : '',
        linkedItems: typeof draft.linkedItems === 'string' ? draft.linkedItems : '',
        deliveryNote: typeof draft.deliveryNote === 'string' ? draft.deliveryNote : '',
        checklist: Array.isArray(draft.checklist) ? draft.checklist.filter((entry) => typeof entry === 'string') : [],
      })
    })
    return delay(scheduleDetail(id))
  }
  if (method === 'updateScheduleSource') {
    const id = typeof params.id === 'string' ? params.id : ''
    const doc = scheduleDocs.find((item) => item.id === id)
    if (!doc) return Promise.reject(new Error('这条排期文档不存在或已被删除'))
    if (typeof params.title === 'string' && params.title.trim()) doc.title = params.title.trim()
    if (typeof params.weekScope === 'string') doc.weekScope = params.weekScope.trim()
    if (typeof params.status === 'string') doc.status = params.status === 'archived' ? 'archived' : 'active'
    doc.updatedAt = Math.floor(Date.now() / 1000)
    for (const item of scheduleItems) {
      if (item.docId === id) item.docTitle = doc.title
    }
    return delay(scheduleSummary(doc))
  }
  if (method === 'deleteScheduleSource') {
    const id = typeof params.id === 'string' ? params.id : ''
    const exists = scheduleDocs.some((item) => item.id === id)
    scheduleDocs = scheduleDocs.filter((item) => item.id !== id)
    scheduleItems = scheduleItems.filter((item) => item.docId !== id)
    return delay(exists)
  }
  if (method === 'createScheduleItem') {
    const docId = typeof params.docId === 'string' ? params.docId : ''
    const doc = scheduleDocs.find((item) => item.id === docId)
    if (!doc) return Promise.reject(new Error('这条排期文档不存在或已被删除'))
    const task = typeof params.task === 'string' ? params.task.trim() : ''
    if (!task) return Promise.reject(new Error('任务内容不能为空'))
    const terms = scheduleTerms()
    const now = Math.floor(Date.now() / 1000)
    const owner = typeof params.owner === 'string' ? params.owner.trim() : ''
    const override = params.mineOverride === 1 || params.mineOverride === -1 ? params.mineOverride as number : 0
    const item: ScheduleItem = {
      id: `si-fixture-${++fixtureItemSeq}`,
      docId,
      docTitle: doc.title,
      createdAt: now,
      updatedAt: now,
      sortOrder: scheduleItems.filter((entry) => entry.docId === docId).length,
      task,
      project: typeof params.project === 'string' ? params.project.trim() : '',
      module: typeof params.module === 'string' ? params.module.trim() : '',
      owner,
      weekStart: typeof params.weekStart === 'string' ? params.weekStart.trim() : '',
      weekEnd: typeof params.weekEnd === 'string' ? params.weekEnd.trim() : '',
      weekLabel: typeof params.weekLabel === 'string' ? params.weekLabel.trim() : '',
      status: params.status === 'confirmed' || params.status === 'excluded' ? params.status as string : 'candidate',
      mine: effectiveMine(override, owner, task, terms),
      mineOverride: override,
      sourceRef: '手动添加',
      rawText: task,
      note: typeof params.note === 'string' ? params.note.trim() : '',
      stage: typeof params.stage === 'string' ? params.stage.trim() : '',
      platform: typeof params.platform === 'string' ? params.platform.trim() : '',
      nature: typeof params.nature === 'string' ? params.nature.trim() : '',
      prerequisite: typeof params.prerequisite === 'string' ? params.prerequisite.trim() : '',
      wave: typeof params.wave === 'string' ? params.wave.trim() : '',
      complexity: typeof params.complexity === 'string' ? params.complexity.trim() : '',
      deadline: typeof params.deadline === 'string' ? params.deadline.trim() : '',
      estimatedDays: typeof params.estimatedDays === 'string' ? params.estimatedDays.trim() : '',
      linkedItems: typeof params.linkedItems === 'string' ? params.linkedItems.trim() : '',
      deliveryNote: typeof params.deliveryNote === 'string' ? params.deliveryNote.trim() : '',
      checklist: Array.isArray(params.checklist) ? params.checklist.filter((entry): entry is string => typeof entry === 'string') : [],
    }
    scheduleItems.push(item)
    doc.updatedAt = now
    return delay(clone(item))
  }
  if (method === 'updateScheduleItem') {
    const id = typeof params.id === 'string' ? params.id : ''
    const item = scheduleItems.find((entry) => entry.id === id)
    if (!item) return Promise.reject(new Error('这条排期条目不存在或已被删除'))
    const terms = scheduleTerms()
    if (typeof params.task === 'string') {
      const task = params.task.trim()
      if (!task) return Promise.reject(new Error('任务内容不能为空'))
      item.task = task
    }
    if (typeof params.project === 'string') item.project = params.project.trim()
    if (typeof params.module === 'string') item.module = params.module.trim()
    if (typeof params.owner === 'string') item.owner = params.owner.trim()
    if (typeof params.weekStart === 'string') item.weekStart = params.weekStart.trim()
    if (typeof params.weekEnd === 'string') item.weekEnd = params.weekEnd.trim()
    if (typeof params.weekLabel === 'string') item.weekLabel = params.weekLabel.trim()
    if (typeof params.status === 'string') item.status = params.status === 'confirmed' || params.status === 'excluded' ? params.status : 'candidate'
    if (typeof params.mineOverride === 'number') item.mineOverride = params.mineOverride === 1 || params.mineOverride === -1 ? params.mineOverride : 0
    if (typeof params.note === 'string') item.note = params.note.trim()
    if (typeof params.stage === 'string') item.stage = params.stage.trim()
    if (typeof params.platform === 'string') item.platform = params.platform.trim()
    if (typeof params.nature === 'string') item.nature = params.nature.trim()
    if (typeof params.prerequisite === 'string') item.prerequisite = params.prerequisite.trim()
    if (typeof params.wave === 'string') item.wave = params.wave.trim()
    if (typeof params.complexity === 'string') item.complexity = params.complexity.trim()
    if (typeof params.deadline === 'string') item.deadline = params.deadline.trim()
    if (typeof params.estimatedDays === 'string') item.estimatedDays = params.estimatedDays.trim()
    if (typeof params.linkedItems === 'string') item.linkedItems = params.linkedItems.trim()
    if (typeof params.deliveryNote === 'string') item.deliveryNote = params.deliveryNote.trim()
    if (Array.isArray(params.checklist)) item.checklist = params.checklist.filter((entry): entry is string => typeof entry === 'string')
    item.mine = effectiveMine(item.mineOverride, item.owner, item.rawText, terms)
    item.updatedAt = Math.floor(Date.now() / 1000)
    return delay(clone(item))
  }
  if (method === 'deleteScheduleItem') {
    const id = typeof params.id === 'string' ? params.id : ''
    const exists = scheduleItems.some((item) => item.id === id)
    scheduleItems = scheduleItems.filter((item) => item.id !== id)
    return delay(exists)
  }
  if (method === 'listNextWeekPlanCandidates') {
    const since = typeof params.since === 'string' ? params.since : ''
    const until = typeof params.until === 'string' ? params.until : ''
    const target = nextWeekRange(since, until)
    const terms = scheduleTerms()
    const activeDocs = new Map(scheduleDocs.filter((doc) => doc.status === 'active').map((doc) => [doc.id, doc]))
    const matched: ScheduleItem[] = []
    const pending: ScheduleItem[] = []
    for (const raw of scheduleItems) {
      const doc = activeDocs.get(raw.docId)
      if (!doc || raw.status === 'excluded') continue
      const item = clone(raw)
      item.docTitle = doc.title
      item.mine = effectiveMine(item.mineOverride, item.owner, item.rawText, terms)
      if (!item.mine) continue
      if (!item.weekStart || !item.weekEnd) pending.push(item)
      else if (item.weekStart <= target.end && item.weekEnd >= target.start) matched.push(item)
    }
    const result: PlanCandidates = {
      targetStart: target.start,
      targetEnd: target.end,
      matched,
      pending,
      authorTerms: terms,
    }
    return delay(result)
  }
  return Promise.reject(new Error(`fixture 不支持 ${method}`))
}

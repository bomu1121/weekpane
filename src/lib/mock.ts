import type {
  CommitEvidence,
  GenerateResult,
  ReportKind,
  ReportRecord,
  ReportSummary,
  RepoInfo,
  ScanResult,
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

export function call(method: string, params: Record<string, unknown>): Promise<unknown> {
  if (method === 'listRecent') return delay(repo.recent)
  if (method === 'listFolders') return delay(['待整理', '开发测试', '周报'])
  if (method === 'pickRepo') return delay(repo.path)
  if (method === 'pickRepos') return delay([repo.path])
  if (method === 'inspect') return delay(repo)
  if (method === 'scan') {
    const author = typeof params.author === 'string' ? params.author.trim().toLowerCase() : ''
    const filtered = author
      ? commits.filter((commit) => commit.author.toLowerCase().includes(author) || commit.email.toLowerCase().includes(author))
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
    const base = clone(kind === 'daily' ? dailyGenerated : generated)
    const id = kind === 'daily' ? 'wr-daily-fixture' : 'wr-fixture'
    const savedAt = Math.floor(Date.now() / 1000)
    base.historyId = id
    base.savedAt = savedAt
    if (kind === 'daily') base.report.title = `${reportDate} 工作日报`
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
      : scanResult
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
  return Promise.reject(new Error(`fixture 不支持 ${method}`))
}

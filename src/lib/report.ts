import type { EvidenceRef, GenerateResult, ReportItem, ReportKind, ReportSection, ScanResult, WeeklyReport } from '../types'
import { localDate, shortRange } from './dates'

function evidenceIndex(ids: string[], evidence: EvidenceRef[]): string {
  const map = new Map(evidence.map((item) => [item.id, item]))
  return ids
    .map((id) => map.get(id))
    .filter((item): item is EvidenceRef => Boolean(item))
    .map((item) => `[${item.id}] ${item.source || 'HEAD'}@${item.shortHash} — ${item.subject}`)
    .join('\n')
}

function collectIds(report: WeeklyReport): string[] {
  const ids = new Set<string>()
  for (const group of report.briefGroups || []) for (const item of group.items) item.evidenceIds.forEach((id) => ids.add(id))
  for (const section of report.sections) for (const item of section.items) item.evidenceIds.forEach((id) => ids.add(id))
  for (const item of report.risks) item.evidenceIds.forEach((id) => ids.add(id))
  return [...ids]
}

function isDailyPlanHeading(heading: string): boolean {
  return /明日计划|次日计划|下一步计划|后续计划|待办计划/.test(heading)
}

function visibleSections(report: WeeklyReport, kind: ReportKind = 'weekly'): ReportSection[] {
  return report.sections.filter((section) =>
    !(kind === 'daily' && isDailyPlanHeading(section.heading))
    && !(report.risks.length > 0 && /风险|阻塞/.test(section.heading))
    && !(kind !== 'daily' && report.nextSteps.length > 0 && /下周|计划/.test(section.heading)))
}

export function stripDailyPlanMarkdown(markdown: string): string {
  if (!markdown) return markdown
  const kept: string[] = []
  let skipping = false
  for (const line of markdown.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed.startsWith('## ')) {
      skipping = isDailyPlanHeading(trimmed.slice(3))
      if (skipping) continue
    } else if (trimmed.startsWith('# ')) {
      skipping = false
    }
    if (!skipping) kept.push(line)
  }
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()
}

function sourceLabels(item: ReportItem, includePlan = false): string[] {
  const refs = item.sourceRefs || []
  const labels: string[] = []
  if (refs.some((id) => id.startsWith('D'))) labels.push('日报')
  if (refs.some((id) => id.startsWith('M'))) labels.push('补充')
  if (includePlan && (item.planRefs || []).length) labels.push('排期')
  return labels
}

function markdownSuffix(item: ReportItem): string {
  const refs = [...item.evidenceIds, ...sourceLabels(item)]
  return refs.length ? `（${refs.join('、')}）` : ''
}

export function renderMarkdown(
  result: GenerateResult,
  scan: ScanResult,
  kind: ReportKind = 'weekly',
  reportDate = '',
): string {
  const report = result.report
  const lines: string[] = []
  lines.push(`# ${report.title}`)
  lines.push('')
  if (kind === 'daily') {
    lines.push(`- 日期：${reportDate || scan.since.slice(0, 10)}`)
  } else {
    lines.push(`- 统计周期：${shortRange(scan)}`)
  }
  if (scan.name) lines.push(`- 项目：${scan.name}`)
  if (scan.scannedBranches > 0) lines.push(`- 范围：全部分支 / ${scan.scannedBranches} 个引用`)
  lines.push(`- 提交：${scan.commits.length} 条 · 活跃 ${scan.activeDays.length} 天`)
  lines.push(`- 变更：+${scan.additions} / -${scan.deletions}`)
  lines.push(`- 生成：${result.provider} / ${result.model}`)
  lines.push('')
  if (report.summary) {
    lines.push(`> ${report.summary}`)
    lines.push('')
  }
  for (const section of visibleSections(report, kind)) {
    lines.push(`## ${section.heading}`)
    lines.push('')
    for (const item of section.items) {
      lines.push(`- ${item.summary}${markdownSuffix(item)}`)
    }
    lines.push('')
  }
  if (report.risks.length) {
    lines.push('## 风险与阻塞')
    lines.push('')
    for (const item of report.risks) {
      lines.push(`- ${item.summary}${markdownSuffix(item)}`)
    }
    lines.push('')
  }
  if (kind !== 'daily' && report.nextSteps.length) {
    lines.push('## 下周计划')
    lines.push('')
    for (const item of report.nextSteps) lines.push(`- ${item.summary}${markdownSuffix(item)}`)
    lines.push('')
  }
  const ids = collectIds(report)
  if (ids.length) {
    lines.push('## 证据索引')
    lines.push('')
    lines.push(evidenceIndex(ids, result.evidence))
    lines.push('')
  }
  return lines.join('\n').trim()
}

interface BriefGroup {
  heading: string
  items: string[]
}

function resolveBriefGroups(report: WeeklyReport, limit = 40): BriefGroup[] {
  const groups: BriefGroup[] = []
  let remaining = limit
  for (const group of report.briefGroups || []) {
    if (remaining <= 0) break
    const items = group.items
      .map((item) => item.summary.trim())
      .filter(Boolean)
      .slice(0, remaining)
    if (!items.length) continue
    groups.push({ heading: group.heading.trim(), items })
    remaining -= items.length
  }
  if (groups.length) return groups

  const flat = (report.brief || [])
    .map((item) => (typeof item === 'string' ? item : item.summary).trim())
    .filter(Boolean)
    .slice(0, limit)
  if (flat.length) return [{ heading: '本周完成', items: flat }]

  const fallback: BriefGroup[] = []
  const seen = new Set<string>()
  for (const section of report.sections) {
    if (remaining <= 0) break
    if (/风险|阻塞|计划/.test(section.heading)) continue
    const items: string[] = []
    for (const item of section.items) {
      const summary = item.summary.trim()
      if (!summary || seen.has(summary)) continue
      seen.add(summary)
      items.push(summary)
      remaining -= 1
      if (remaining <= 0) break
    }
    if (items.length) fallback.push({ heading: section.heading.trim(), items })
  }
  return fallback
}

export function renderBriefBody(report: WeeklyReport): string {
  const lines = resolveBriefGroups(report)
    .flatMap((group) => [
      ...(group.heading ? [group.heading] : []),
      ...group.items.map((item, index) => `${index + 1}、${item}`),
    ])
  const nextSteps = report.nextSteps
    .map((item) => item.summary.trim())
    .filter(Boolean)
  if (nextSteps.length) {
    lines.push('下周计划')
    lines.push(...nextSteps.map((item, index) => `${index + 1}、${item}`))
  }
  return lines.join('\n')
}

const REPORT_META_LINE = /^[-*+]\s*(?:日期|统计周期|项目|范围|提交|变更|生成)[：:]/
const REPORT_REF_SUFFIX = /\s*（(?:(?:E\d+)|补充|日报)(?:、(?:(?:E\d+)|补充|日报))*）\s*$/

function plainItemText(text: string): string {
  return text
    .replace(REPORT_REF_SUFFIX, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim()
}

/**
 * Turn the editable Markdown draft into paste-ready plain text for company
 * daily/weekly systems: keep title, summary, sections/risks/plans and numbered
 * items, while dropping metadata bullets, evidence markers and the evidence index.
 */
export function renderReportText(markdown: string, kind: ReportKind = 'weekly'): string {
  if (!markdown.trim()) return ''
  const blocks: string[] = []
  let list: string[] = []
  let listNumber = 0
  let attachList = false
  let header = true
  let skipping = false
  let quoteOpen = false
  let paragraphOpen = false

  const flushList = () => {
    if (!list.length) return
    if (attachList && blocks.length) blocks[blocks.length - 1] += `\n${list.join('\n')}`
    else blocks.push(list.join('\n'))
    list = []
    listNumber = 0
    attachList = false
  }

  for (const raw of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    if (!line) {
      quoteOpen = false
      paragraphOpen = false
      continue
    }
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*$/)
    if (heading) {
      flushList()
      quoteOpen = false
      paragraphOpen = false
      const level = heading[1].length
      const text = plainItemText(heading[2])
      if (!text) continue
      if (level > 1) {
        header = false
        if (text === '证据索引' || (kind === 'daily' && isDailyPlanHeading(text))) {
          skipping = true
          continue
        }
      }
      skipping = false
      blocks.push(text)
      attachList = level > 1
      continue
    }
    if (skipping) continue
    if (header) {
      if (REPORT_META_LINE.test(line) && !line.startsWith('>')) continue
      if (!line.startsWith('>')) header = false
    }
    if (line.startsWith('>')) {
      header = false
      flushList()
      paragraphOpen = false
      const text = plainItemText(line.replace(/^>\s?/, ''))
      if (!text) continue
      if (quoteOpen && blocks.length) blocks[blocks.length - 1] += `\n${text}`
      else blocks.push(text)
      quoteOpen = true
      continue
    }
    const listItem = line.match(/^(?:[-*+]\s+|\d+[.、]\s*)(.+)$/)
    if (listItem) {
      quoteOpen = false
      paragraphOpen = false
      const text = plainItemText(listItem[1])
      if (!text) continue
      listNumber += 1
      list.push(`${listNumber}、${text}`)
      continue
    }
    quoteOpen = false
    flushList()
    attachList = false
    if (paragraphOpen && blocks.length) blocks[blocks.length - 1] += `\n${line}`
    else {
      const text = plainItemText(line)
      if (!text) continue
      blocks.push(text)
    }
    paragraphOpen = true
  }
  flushList()
  return blocks.join('\n\n').trim()
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escapeYaml(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

function htmlItems(items: ReportItem[]): string {
  return items
    .map((item) => {
      const ids = item.evidenceIds.length
        ? `<span class="eid">${item.evidenceIds.map(escapeHtml).join(' ')}</span>`
        : ''
      const sources = sourceLabels(item)
        .map((label) => `<span class="src">${escapeHtml(label)}</span>`)
        .join('')
      return `<li><span>${escapeHtml(item.summary)}</span>${ids}${sources}</li>`
    })
    .join('\n')
}

export function renderHtmlNote(
  result: GenerateResult,
  scan: ScanResult,
  kind: ReportKind = 'weekly',
  reportDate = '',
): string {
  const report = result.report
  const isDaily = kind === 'daily'
  const sections = visibleSections(report, kind)
    .map(
      (section) =>
        `<section><h2>${escapeHtml(section.heading)}</h2><ul>${htmlItems(section.items)}</ul></section>`,
    )
    .join('\n')
  const risks = report.risks.length
    ? `<section class="risk"><h2>风险与阻塞</h2><ul>${htmlItems(report.risks)}</ul></section>`
    : ''
  const nextSteps = !isDaily && report.nextSteps.length
    ? `<section class="next"><h2>下周计划</h2><ul>${htmlItems(report.nextSteps)}</ul></section>`
    : ''
  const evidence = result.evidence.length
    ? `<section class="evidence"><h2>证据索引</h2><ol>${result.evidence
        .map(
          (item) =>
            `<li><code>${escapeHtml(item.id)}</code> ${escapeHtml(item.source || 'HEAD')}@${escapeHtml(item.shortHash)} — ${escapeHtml(item.subject)}</li>`,
        )
        .join('')}</ol></section>`
    : ''
  const title = escapeHtml(report.title)
  const frontmatter = [
    '---',
    `标题: "${escapeYaml(report.title)}"`,
    `创建日期: ${localDate(new Date())}`,
    'tags:',
    '  - 格式/HTML',
    `  - ${isDaily ? '日报' : '周报'}`,
    '---',
    '',
  ].join('\n')
  return `${frontmatter}<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<style>
:root{color-scheme:light;--ink:#1f2328;--muted:#656d76;--line:#d8dee4;--soft:#f6f8fa;--gold:#9a6700;--red:#cf222e;--blue:#0969da}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:var(--ink);font:15px/1.8 -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans CJK SC","Microsoft YaHei",sans-serif}
main{max-width:760px;margin:0 auto;padding:52px 36px 64px}
header{border-bottom:2px solid var(--ink);padding-bottom:22px;margin-bottom:28px}
.kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
h1{margin:10px 0 12px;font-family:Newsreader,"Noto Serif CJK SC","Songti SC",serif;font-size:38px;line-height:1.22;font-weight:600;letter-spacing:-.02em}
.meta{display:flex;flex-wrap:wrap;gap:6px 16px;color:var(--muted);font-size:12.5px}
.summary{margin:24px 0 30px;padding-left:14px;border-left:3px solid var(--gold);font-size:15.5px;color:#343a40}
section{margin:0 0 26px}
h2{margin:0 0 10px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
ul,ol{margin:0;padding-left:20px}
li{margin:0 0 8px;padding-left:2px}
.eid{display:inline-block;margin-left:6px;padding:0 5px;border:1px solid var(--line);border-radius:4px;color:var(--blue);font:10px/18px ui-monospace,Consolas,monospace;vertical-align:1px}
.src{display:inline-block;margin-left:5px;padding:0 5px;border-radius:4px;background:var(--soft);color:var(--muted);font:10px/18px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;vertical-align:1px}
.risk h2{color:var(--red)}
.next h2{color:var(--blue)}
.evidence{margin-top:36px;padding-top:18px;border-top:1px solid var(--line);color:var(--muted);font-size:11.5px}
.evidence code{color:var(--blue);font-family:ui-monospace,Consolas,monospace}
footer{margin-top:34px;padding-top:14px;border-top:1px solid var(--line);color:var(--muted);font-size:11px}
@media print{body{background:#fff}main{max-width:none;padding:0}header{break-after:avoid}section{break-inside:avoid}}
</style>
</head>
<body>
<main>
<header>
  <div class="kicker">${isDaily ? 'Daily archive' : 'Weekly archive'} · ${escapeHtml(scan.name || '手动记录')}</div>
  <h1>${title}</h1>
  <div class="meta">
    <span>${escapeHtml(isDaily ? (reportDate || scan.since.slice(0, 10)) : shortRange(scan))}</span>
    ${scan.scannedBranches > 0 ? `<span>${scan.scannedBranches} 个分支引用</span>` : ''}
    <span>${scan.commits.length} 条提交</span>
    <span>+${scan.additions} / -${scan.deletions}</span>
  </div>
</header>
${report.summary ? `<p class="summary">${escapeHtml(report.summary)}</p>` : ''}
${sections}
${risks}
${nextSteps}
${evidence}
<footer>由 WeekPane 生成 · ${escapeHtml(result.provider)} / ${escapeHtml(result.model)} · 证据只说明提交存在，业务结果仍需人工核对。</footer>
</main>
</body>
</html>
`
}

export function resultFromEditedMarkdown(markdown: string, previous: GenerateResult): GenerateResult {
  const title = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() || previous.report.title
  return { ...previous, report: { ...previous.report, title } }
}

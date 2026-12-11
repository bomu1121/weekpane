import type { EvidenceRef, GenerateResult, ReportItem, ReportSection, ScanResult, WeeklyReport } from '../types'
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

function visibleSections(report: WeeklyReport): ReportSection[] {
  return report.sections.filter((section) =>
    !(report.risks.length > 0 && /风险|阻塞/.test(section.heading))
    && !(report.nextSteps.length > 0 && /下周|计划/.test(section.heading)))
}

export function renderMarkdown(result: GenerateResult, scan: ScanResult): string {
  const report = result.report
  const lines: string[] = []
  lines.push(`# ${report.title}`)
  lines.push('')
  lines.push(`- 统计周期：${shortRange(scan)}`)
  lines.push(`- 项目：${scan.name}`)
  lines.push(`- 范围：全部分支 / ${scan.scannedBranches} 个引用`)
  lines.push(`- 提交：${scan.commits.length} 条 · 活跃 ${scan.activeDays.length} 天`)
  lines.push(`- 变更：+${scan.additions} / -${scan.deletions}`)
  lines.push(`- 生成：${result.provider} / ${result.model}`)
  lines.push('')
  if (report.summary) {
    lines.push(`> ${report.summary}`)
    lines.push('')
  }
  for (const section of visibleSections(report)) {
    lines.push(`## ${section.heading}`)
    lines.push('')
    for (const item of section.items) {
      const refs = item.evidenceIds.length ? `（${item.evidenceIds.join('、')}）` : ''
      lines.push(`- ${item.summary}${refs}`)
    }
    lines.push('')
  }
  if (report.risks.length) {
    lines.push('## 风险与阻塞')
    lines.push('')
    for (const item of report.risks) {
      const refs = item.evidenceIds.length ? `（${item.evidenceIds.join('、')}）` : ''
      lines.push(`- ${item.summary}${refs}`)
    }
    lines.push('')
  }
  if (report.nextSteps.length) {
    lines.push('## 下周计划')
    lines.push('')
    for (const item of report.nextSteps) lines.push(`- ${item.summary}`)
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

function resolveBriefGroups(report: WeeklyReport, limit = 12): BriefGroup[] {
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
  return resolveBriefGroups(report)
    .flatMap((group) => [
      ...(group.heading ? [group.heading] : []),
      ...group.items.map((item, index) => `${index + 1}、${item}`),
    ])
    .join('\n')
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
      return `<li><span>${escapeHtml(item.summary)}</span>${ids}</li>`
    })
    .join('\n')
}

export function renderHtmlNote(result: GenerateResult, scan: ScanResult): string {
  const report = result.report
  const sections = visibleSections(report)
    .map(
      (section) =>
        `<section><h2>${escapeHtml(section.heading)}</h2><ul>${htmlItems(section.items)}</ul></section>`,
    )
    .join('\n')
  const risks = report.risks.length
    ? `<section class="risk"><h2>风险与阻塞</h2><ul>${htmlItems(report.risks)}</ul></section>`
    : ''
  const nextSteps = report.nextSteps.length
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
    '  - 周报',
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
  <div class="kicker">Weekly archive · ${escapeHtml(scan.name)}</div>
  <h1>${title}</h1>
  <div class="meta">
    <span>${escapeHtml(shortRange(scan))}</span>
    <span>${scan.scannedBranches} 个分支引用</span>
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

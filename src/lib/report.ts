import type { EvidenceRef, GenerateResult, ScanResult, WeeklyReport } from '../types'
import { shortRange } from './dates'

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
  for (const section of report.sections) for (const item of section.items) item.evidenceIds.forEach((id) => ids.add(id))
  for (const item of report.risks) item.evidenceIds.forEach((id) => ids.add(id))
  return [...ids]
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
  for (const section of report.sections) {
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

export function resultFromEditedMarkdown(markdown: string, previous: GenerateResult): GenerateResult {
  const title = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() || previous.report.title
  return { ...previous, report: { ...previous.report, title } }
}

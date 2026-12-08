import type { GenerateResult, ScanResult } from '../types'
import { dayKey, isoWeek, rangeDates, rangeLabel } from '../lib/dates'
import { AlertIcon, CopyIcon, DownloadIcon, EditIcon, FileIcon, PanelIcon } from './Icons'

type Props = {
  scan: ScanResult | null
  result: GenerateResult | null
  excluded: Set<string>
  markdown: string
  editing: boolean
  generating: boolean
  onToggleEdit: () => void
  onMarkdown: (value: string) => void
  onCopy: () => void
  onDownload: () => void
  onOpenEvidence: () => void
  onHighlight: (id: string) => void
}

function weekday(date: Date): string {
  return ['日', '一', '二', '三', '四', '五', '六'][date.getDay()]
}

export function ReportPane(props: Props) {
  if (!props.scan) {
    return (
      <main class="report-pane is-empty">
        <div class="empty-shell">
          <div class="empty-mark"><FileIcon size={22} /></div>
          <div class="empty-kicker">GIT EVIDENCE → WEEKLY REPORT</div>
          <h1>把上一周的提交，整理成一份能核对的周报</h1>
          <p>选择本地项目后，WeekPane 会扫描所有分支在时间窗内的提交。生成前可以先剔除不相关的记录，生成后每条结论都带证据编号。</p>
          <ol class="empty-steps">
            <li><b>01</b><span>选择本地 Git 项目</span></li>
            <li><b>02</b><span>确认时间范围与作者</span></li>
            <li><b>03</b><span>审查提交证据，生成周报</span></li>
          </ol>
          <div class="empty-foot">左侧开始 · 不把仓库路径或 API Key 交给插件页面</div>
        </div>
      </main>
    )
  }

  const report = props.result?.report
  const dates = rangeDates({ since: props.scan.since, until: props.scan.until }).slice(-14)
  const reviewed = props.scan.commits.filter((commit) => !props.excluded.has(commit.hash))
  const counts = new Map<string, number>()
  for (const commit of reviewed) {
    const key = dayKey(commit.iso)
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  const maxCount = Math.max(1, ...dates.map((date) => counts.get(dayKey(date.toISOString())) || 0))
  const title = report?.title || `${props.scan.name} 工作周报`
  const summary = report?.summary || '扫描已经完成。生成后会在这里看到按证据分组的周报正文。'
  const week = isoWeek(props.scan.since)

  return (
    <main class="report-pane">
      <div class="report-toolbar">
        <div class="toolbar-state">
          <span class={`state-dot ${props.result ? 'is-ready' : ''}`} />
          <span>{props.result ? (props.result.engine === 'ai' ? '模型成稿' : '证据草稿') : '已扫描，尚未生成'}</span>
          {props.scan.truncated && <span class="toolbar-warn">已截断到 6000 条</span>}
          {props.excluded.size > 0 && <span class="toolbar-warn">{props.excluded.size} 条已排除</span>}
        </div>
        <div class="toolbar-actions">
          <button type="button" class="icon-btn is-mobile" title="打开证据栏" onClick={props.onOpenEvidence}>
            <PanelIcon size={15} />
          </button>
          <button type="button" class="icon-btn" title={props.editing ? '预览' : '编辑 Markdown'} onClick={props.onToggleEdit} disabled={!props.result}>
            <EditIcon size={15} />
          </button>
          <button type="button" class="icon-btn" title="复制 Markdown" onClick={props.onCopy} disabled={!props.result}>
            <CopyIcon size={15} />
          </button>
          <button type="button" class="icon-btn" title="下载 .md" onClick={props.onDownload} disabled={!props.result}>
            <DownloadIcon size={15} />
          </button>
        </div>
      </div>

      <div class="report-scroll">
        <article class="paper">
          <header class="paper-head">
            <div class="week-stamp" aria-label={`第 ${week} 周`}>
              <span class="week-stamp-kicker">WEEK</span>
              <b>{String(week).padStart(2, '0')}</b>
              <span>{new Date(props.scan.since).getFullYear()}</span>
            </div>
            <div class="paper-title">
              <div class="paper-kicker">{props.scan.name} · 全分支提交摘要</div>
              <h1>{title}</h1>
              <div class="paper-meta">
                <span>{rangeLabel({ since: props.scan.since, until: props.scan.until })}</span>
                <span class="meta-sep">/</span>
                <span>{props.scan.scannedBranches} 个分支引用</span>
                <span class="meta-sep">/</span>
                <span>{props.scan.authors.length} 位作者</span>
              </div>
            </div>
          </header>

          <div class="stat-strip">
            <div class="stat-cell">
              <b>{reviewed.length}</b>
              <span>提交</span>
            </div>
            <div class="stat-cell">
              <b>{new Set(reviewed.map((commit) => dayKey(commit.iso))).size}</b>
              <span>活跃天</span>
            </div>
            <div class="stat-cell">
              <b class="is-add">+{reviewed.reduce((sum, commit) => sum + commit.additions, 0)}</b>
              <span>新增行</span>
            </div>
            <div class="stat-cell">
              <b class="is-del">−{reviewed.reduce((sum, commit) => sum + commit.deletions, 0)}</b>
              <span>删除行</span>
            </div>
            <div class="heatmap" aria-label="按天提交分布">
              {dates.map((date) => {
                const count = counts.get(dayKey(date.toISOString())) || 0
                const height = count ? 5 + Math.round((count / maxCount) * 24) : 3
                return (
                  <div class={`heat-day ${count ? 'has-count' : ''}`} key={date.toISOString()} title={`${date.getMonth() + 1}/${date.getDate()} · ${count} 条`}>
                    <span class="heat-bar" style={{ height: `${height}px` }} />
                    <span class="heat-label">{weekday(date)}</span>
                  </div>
                )
              })}
            </div>
          </div>

          {props.result?.warning && (
            <div class="warning-banner"><AlertIcon size={14} /> {props.result.warning}</div>
          )}

          {props.generating && (
            <div class="generating-block">
              <div class="generating-line"><span class="pulse-dot" /> 正在让模型阅读提交证据并核对引用…</div>
              <div class="skeleton-line is-long" />
              <div class="skeleton-line is-mid" />
              <div class="skeleton-line is-short" />
            </div>
          )}

          {!props.generating && props.editing && props.result && (
            <div class="markdown-editor">
              <div class="editor-label">Markdown 源文 · 可直接修改后复制</div>
              <textarea
                value={props.markdown}
                spellcheck={false}
                onInput={(event) => props.onMarkdown((event.currentTarget as HTMLTextAreaElement).value)}
              />
            </div>
          )}

          {!props.generating && !props.editing && (
            <div class="report-body">
              <p class="report-lede">{summary}</p>
              {report ? (
                <>
                  {report.sections.map((section) => (
                    <section class="report-section" key={section.heading}>
                      <h2>{section.heading}</h2>
                      <ul>
                        {section.items.map((item, index) => (
                          <li key={`${section.heading}-${index}`}>
                            <span>{item.summary}</span>
                            {item.evidenceIds.length > 0 && (
                              <span class="evidence-chips">
                                {item.evidenceIds.map((id) => (
                                  <button type="button" class="evidence-chip" key={id} onClick={() => props.onHighlight(id)}>{id}</button>
                                ))}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                  {report.risks.length > 0 && (
                    <section class="report-section is-risk">
                      <h2><AlertIcon size={15} /> 风险与阻塞</h2>
                      <ul>
                        {report.risks.map((item, index) => (
                          <li key={`risk-${index}`}>
                            <span>{item.summary}</span>
                            {item.evidenceIds.length > 0 && (
                              <span class="evidence-chips">
                                {item.evidenceIds.map((id) => (
                                  <button type="button" class="evidence-chip" key={id} onClick={() => props.onHighlight(id)}>{id}</button>
                                ))}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {report.nextSteps.length > 0 && (
                    <section class="report-section is-next">
                      <h2>下周计划</h2>
                      <ul>
                        {report.nextSteps.map((item, index) => (
                          <li key={`next-${index}`}><span>{item.summary}</span></li>
                        ))}
                      </ul>
                    </section>
                  )}
                  <footer class="paper-foot">
                    <span>证据索引见右栏；周报只描述提交能支持的内容。</span>
                    <span>
                      {props.result?.provider} / {props.result?.model}
                      {props.result?.usage.priced
                        ? ` · ¥${props.result.usage.estimatedCost.toFixed(4)}`
                        : ' · 未收录价格'}
                    </span>
                  </footer>
                </>
              ) : (
                <div class="report-placeholder">
                  <div class="placeholder-top">
                    <span>本周提交已经整理成证据。</span>
                    <span>{reviewed.length} 条可审查</span>
                  </div>
                  <p>点击「生成周报」后，模型只会根据右侧证据写结论；没有证据的事项会被丢弃或回退为本地草稿。生成结果会自动进入左侧「最近生成」。</p>
                  <div class="placeholder-grid">
                    <div><b>{props.scan.branches.length}</b><span>分支/远端引用</span></div>
                    <div><b>{new Set(reviewed.map((commit) => commit.email.toLowerCase())).size}</b><span>参与者</span></div>
                    <div><b>{new Set(reviewed.map((commit) => dayKey(commit.iso))).size}</b><span>有提交的天</span></div>
                  </div>
                </div>
              )}
            </div>
          )}
        </article>
      </div>
    </main>
  )
}

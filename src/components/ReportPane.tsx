import type { ArchiveFormat, GenerateResult, SavedArchive, ScanResult } from '../types'
import { rangeLabel } from '../lib/dates'
import { AlertIcon, CheckIcon, CopyIcon, DownloadIcon, EditIcon, FileIcon, FolderIcon } from './Icons'
import { QuietLoad } from '../lib/quiet-load'
import { commitKey } from '../lib/commits'

type Props = {
  scan: ScanResult | null
  result: GenerateResult | null
  excluded: Set<string>
  markdown: string
  editing: boolean
  generating: boolean
  outputMode: 'brief' | 'archive'
  briefBody: string
  folders: string[]
  archiveFolder: string
  archiveFormat: ArchiveFormat
  archiveSaving: boolean
  archiveSaved: SavedArchive | null
  archiveError: string
  onToggleEdit: () => void
  onMarkdown: (value: string) => void
  onOutputMode: (mode: 'brief' | 'archive') => void
  onBriefBody: (value: string) => void
  onCopy: () => void
  onCopyBrief: () => void
  onDownload: () => void
  onDownloadHtml: () => void
  onArchiveFolder: (value: string) => void
  onArchiveFormat: (value: ArchiveFormat) => void
  onSaveArchive: () => void
  onOpenEvidence: () => void
  onHighlight: (id: string) => void
}

export function ReportPane(props: Props) {
  if (!props.scan) {
    return (
      <main class="report-pane is-empty">
        <div class="empty-shell">
          <div class="empty-mark"><FileIcon size={22} /></div>
          <div class="empty-kicker">WEEKLY OUTPUT</div>
          <h1>一份完整归档，一份公司周报</h1>
          <p>选择本地 Git 项目和统计周期后生成。完整版留在笔记库备查，短版按栏目整理成编号条目，直接粘贴到公司周报网站。</p>
          <div class="empty-routes">
            <div>
              <b>01</b>
              <strong>完整归档</strong>
              <span>Markdown 或 HTML 笔记，保留风险、下周计划和证据索引。</span>
            </div>
            <div>
              <b>02</b>
              <strong>公司周报</strong>
              <span>只摘已完成事项，按“栏目 + 1、2、3”分组输出，不含证据编号。</span>
            </div>
          </div>
        </div>
      </main>
    )
  }

  const scan = props.scan
  const report = props.result?.report
  const sections = report
    ? report.sections.filter((section) =>
      !(report.risks.length > 0 && /风险|阻塞/.test(section.heading))
      && !(report.nextSteps.length > 0 && /下周|计划/.test(section.heading)))
    : []
  const reviewed = scan.commits.filter((commit) => !props.excluded.has(commitKey(commit, scan.path)))
  const repoCount = scan.repos?.length || 1
  const briefLines = props.briefBody.split('\n').filter((line) => /^\d+[、.]/.test(line.trim()))
  const briefChars = props.briefBody.replace(/\s/g, '').length

  return (
    <main class="report-pane">
      <div class="output-toolbar">
        <div class="output-summary">
          <span class={`state-dot ${props.result ? 'is-ready' : ''}`} />
          <b>{reviewed.length}</b>
          <span>条提交纳入</span>
          <span class="summary-sep">/</span>
          <span>{props.scan.authors.length} 位作者</span>
          <span class="summary-sep">/</span>
          <span>{props.scan.activeDays.length} 个活跃日</span>
          <span class="summary-sep">/</span>
          <span>{repoCount} 个项目</span>
          <span class="summary-delta">+{props.scan.additions} / -{props.scan.deletions}</span>
          {props.excluded.size > 0 && <span class="toolbar-warn">{props.excluded.size} 条已排除</span>}
          {props.scan.truncated && <span class="toolbar-warn">已截断到 6000 条</span>}
          <button type="button" class="summary-link" onClick={props.onOpenEvidence}>
            查看证据
          </button>
        </div>
      </div>

      <div class="output-tabs" role="tablist" aria-label="周报产物">
        <button
          type="button"
          role="tab"
          aria-selected={props.outputMode === 'brief'}
          class={props.outputMode === 'brief' ? 'is-active' : ''}
          onClick={() => props.onOutputMode('brief')}
        >
          公司周报
          <span class="tab-hint">直接粘贴</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={props.outputMode === 'archive'}
          class={props.outputMode === 'archive' ? 'is-active' : ''}
          onClick={() => props.onOutputMode('archive')}
        >
          完整归档
          <span class="tab-hint">本地笔记</span>
        </button>
      </div>

      <div class="output-scroll">
        {props.generating && (
          <div class="output-loading">
            <QuietLoad label="正在让模型阅读提交证据并核对引用…" />
          </div>
        )}

        {!props.generating && props.outputMode === 'brief' && (
          <section class="output-card brief-card">
            <header class="card-head">
              <div>
                <div class="card-kicker">粘贴到公司周报网站</div>
                <h2>公司周报短版</h2>
              </div>
            </header>

            {props.result && props.briefBody.trim() ? (
              <>
                <div class="brief-preview">
                  <textarea
                    class="brief-editor"
                    value={props.briefBody}
                    spellcheck={false}
                    aria-label="公司周报正文"
                    onInput={(event) => props.onBriefBody((event.currentTarget as HTMLTextAreaElement).value)}
                  />
                </div>
                <footer class="card-foot">
                  <span>{briefLines.length} 条 · {briefChars} 字 · 不含证据编号</span>
                  <button type="button" class="btn btn-primary btn-sm" onClick={props.onCopyBrief}>
                    <CopyIcon size={13} /> 复制整段
                  </button>
                </footer>
              </>
            ) : (
              <div class="output-placeholder">
                <p>扫描已经完成。生成后这里只保留可上报的完成事项，按业务栏目分组并编号；栏目名和正文都能直接改，风险、下周计划和证据引用不会混进短版。</p>
                <div class="placeholder-facts">
                  <span><b>{reviewed.length}</b> 条提交</span>
                  <span><b>{props.scan.scannedBranches}</b> 个分支引用</span>
                  <span><b>{repoCount}</b> 个项目</span>
                  <span><b>2</b> 种产物</span>
                </div>
              </div>
            )}
          </section>
        )}

        {!props.generating && props.outputMode === 'archive' && (
          <section class="output-card archive-card">
            <header class="card-head archive-head">
              <div>
                <div class="card-kicker">留在本地笔记库备查</div>
                <h2>完整版归档</h2>
              </div>
              <div class="archive-actions">
                <button type="button" class="btn btn-sm" onClick={props.onToggleEdit} disabled={!props.result}>
                  <EditIcon size={13} /> {props.editing ? '预览' : '编辑'}
                </button>
                <button type="button" class="btn btn-sm" onClick={props.onCopy} disabled={!props.result}>
                  <CopyIcon size={13} /> 复制 MD
                </button>
                <button type="button" class="btn btn-sm" onClick={props.onDownload} disabled={!props.result}>
                  <DownloadIcon size={13} /> 下载 .md
                </button>
                <button type="button" class="btn btn-sm" onClick={props.onDownloadHtml} disabled={!props.result}>
                  <FileIcon size={13} /> 下载 HTML 笔记
                </button>
              </div>
            </header>

            <div class="archive-savebar">
              <div class="archive-save-fields">
                <span class="archive-save-label"><FolderIcon size={13} /> 保存到笔记库</span>
                <select
                  class="archive-select"
                  value={props.archiveFolder}
                  aria-label="选择笔记文件夹"
                  onChange={(event) => props.onArchiveFolder((event.currentTarget as HTMLSelectElement).value)}
                >
                  <option value="">笔记库根目录</option>
                  {props.folders.map((folder) => <option value={folder} key={folder}>{folder}</option>)}
                </select>
                <select
                  class="archive-select"
                  value={props.archiveFormat}
                  aria-label="归档格式"
                  onChange={(event) => props.onArchiveFormat((event.currentTarget as HTMLSelectElement).value as ArchiveFormat)}
                >
                  <option value="html">HTML 笔记</option>
                  <option value="markdown">Markdown</option>
                </select>
                <button
                  type="button"
                  class="btn btn-primary btn-sm"
                  onClick={props.onSaveArchive}
                  disabled={!props.result || props.archiveSaving}
                >
                  {props.archiveSaving ? '保存中…' : <><CheckIcon size={13} /> 保存</>}
                </button>
              </div>
              <div class={`archive-save-note ${props.archiveError ? 'is-error' : props.archiveSaved ? 'is-saved' : ''}`}>
                {props.archiveError
                  || (props.archiveSaved ? `已保存：${props.archiveSaved.relPath}` : '同名文件自动加序号，不覆盖已有笔记')}
              </div>
            </div>

            {props.result && report ? (
              props.editing ? (
                <div class="markdown-editor">
                  <div class="editor-label">Markdown 源文 · 修改后会自动保存草稿</div>
                  <textarea
                    value={props.markdown}
                    spellcheck={false}
                    onInput={(event) => props.onMarkdown((event.currentTarget as HTMLTextAreaElement).value)}
                  />
                </div>
              ) : (
                <article class="archive-doc">
                  <header class="archive-doc-head">
                    <div class="card-kicker">{props.scan.name} · {rangeLabel({ since: props.scan.since, until: props.scan.until })}</div>
                    <h1>{report.title}</h1>
                    <div class="archive-meta">
                      <span>{props.scan.scannedBranches} 个分支引用</span>
                      <span>{repoCount} 个项目</span>
                      <span>{reviewed.length} 条提交</span>
                      <span>+{props.scan.additions} / -{props.scan.deletions}</span>
                      <span>{props.result.engine === 'ai' ? '模型成稿' : '证据草稿'}</span>
                    </div>
                  </header>

                  {props.result.warning && (
                    <div class="warning-banner"><AlertIcon size={14} /> {props.result.warning}</div>
                  )}

                  {report.summary && <p class="archive-lede">{report.summary}</p>}

                  {sections.map((section) => (
                    <section class="archive-section" key={section.heading}>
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
                    <section class="archive-section is-risk">
                      <h2><AlertIcon size={14} /> 风险与阻塞</h2>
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
                    <section class="archive-section is-next">
                      <h2>下周计划</h2>
                      <ul>
                        {report.nextSteps.map((item, index) => (
                          <li key={`next-${index}`}><span>{item.summary}</span></li>
                        ))}
                      </ul>
                    </section>
                  )}

                  <footer class="archive-foot">
                    <span>证据索引可在“查看证据”中核对；归档不替代业务验收。</span>
                    <span>
                      {props.result.provider} / {props.result.model}
                      {props.result.usage.priced
                        ? ` · ¥${props.result.usage.estimatedCost.toFixed(4)}`
                        : ' · 未收录价格'}
                    </span>
                  </footer>
                </article>
              )
            ) : (
              <div class="output-placeholder">
                <p>生成后会在这里得到完整版：摘要、完成事项、风险、下周计划和证据索引。可下载 Markdown，也可以下载带 `格式/HTML` 标签的 HTML 笔记，直接放进笔记库。</p>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  )
}

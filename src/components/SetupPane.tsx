import type { RangePreset, RecentRepo, ReportSummary, RepoInfo, ScanResult } from '../types'
import { CalendarIcon, FolderIcon, GitBranchIcon, XIcon } from './Icons'

type Props = {
  repo: RepoInfo | null
  repos: RepoInfo[]
  recent: RecentRepo[]
  reports: ReportSummary[]
  activeReportId: string
  preset: RangePreset
  customSince: string
  customUntil: string
  author: string
  excludeMerges: boolean
  excludeBots: boolean
  tone: 'standard' | 'concise' | 'detailed'
  extra: string
  scan: ScanResult | null
  onPick: () => void
  onRecent: (path: string) => void
  onRemoveRepo: (path: string) => void
  onOpenReport: (id: string) => void
  onDeleteReport: (id: string) => void
  onPreset: (preset: RangePreset) => void
  onCustomSince: (value: string) => void
  onCustomUntil: (value: string) => void
  onAuthor: (value: string) => void
  onExcludeMerges: (value: boolean) => void
  onExcludeBots: (value: boolean) => void
  onTone: (value: 'standard' | 'concise' | 'detailed') => void
  onExtra: (value: string) => void
}

const presets: Array<{ id: RangePreset; label: string }> = [
  { id: 'last-week', label: '上周' },
  { id: 'this-week', label: '本周' },
  { id: 'last-7-days', label: '近 7 天' },
  { id: 'custom', label: '自定义' },
]

function historyDate(unix: number): string {
  const date = new Date(unix * 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getMonth() + 1}/${date.getDate()} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function SetupPane(props: Props) {
  return (
    <aside class="setup-pane">
      <div class="setup-scroll">
        <section class="setup-section">
          <div class="section-label">项目</div>
          <div class="repo-card">
            {props.repos.length > 0 ? (
              <div class="repo-list">
                {props.repos.map((item, index) => (
                  <div class="repo-item" key={item.path}>
                    <div class="repo-item-main">
                      <span class="repo-mark"><FolderIcon size={14} /></span>
                      <span class="repo-item-name">{item.name}</span>
                      {index === 0 && <span class="repo-primary">主</span>}
                      <button
                        type="button"
                        class="repo-remove"
                        title={`移除 ${item.name}`}
                        onClick={() => props.onRemoveRepo(item.path)}
                      >
                        <XIcon size={12} />
                      </button>
                    </div>
                    <div class="repo-item-path" title={item.path}>{item.path}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div class="repo-empty">
                <span class="repo-mark"><FolderIcon size={15} /></span>
                <span>尚未选择项目</span>
              </div>
            )}
            <div class="repo-card-actions">
              <button type="button" class="btn btn-sm" onClick={props.onPick} title="一次可选择多个 Git 项目目录">
                <FolderIcon size={13} /> 添加项目
              </button>
              <select
                class="repo-recent"
                aria-label="最近项目"
                value=""
                onChange={(event) => {
                  const path = (event.currentTarget as HTMLSelectElement).value
                  if (path) props.onRecent(path)
                  ;(event.currentTarget as HTMLSelectElement).value = ''
                }}
              >
                <option value="">添加最近项目</option>
                {props.recent.map((item) => (
                  <option value={item.path} key={item.path}>{item.name}</option>
                ))}
              </select>
            </div>
            <p class="repo-multi-hint">支持一次多选多个目录；扫描、证据和生成会自动合并成一份周报。</p>
          </div>
          {props.repo && (
            <div class="branch-summary">
              <GitBranchIcon size={13} />
              <span class="branch-current">{props.repo.branch || 'detached HEAD'}</span>
              <span class="branch-count">{props.repo.branches.length} 个引用</span>
            </div>
          )}
        </section>

        <section class="setup-section">
          <div class="section-label"><CalendarIcon size={12} />周期</div>
          <div class="segmented">
            {presets.map((preset) => (
              <button
                type="button"
                key={preset.id}
                class={props.preset === preset.id ? 'is-active' : ''}
                onClick={() => props.onPreset(preset.id)}
              >
                {preset.label}
              </button>
            ))}
          </div>
          {props.preset === 'custom' && (
            <div class="date-fields">
              <label>
                <span>开始</span>
                <input type="date" value={props.customSince} onInput={(event) => props.onCustomSince((event.currentTarget as HTMLInputElement).value)} />
              </label>
              <label>
                <span>结束</span>
                <input type="date" value={props.customUntil} onInput={(event) => props.onCustomUntil((event.currentTarget as HTMLInputElement).value)} />
              </label>
            </div>
          )}
          {props.scan && (
            <div class="range-note">
              {props.scan.since.slice(0, 10)} → {props.scan.until.slice(0, 10)}
            </div>
          )}
        </section>

        <details class="setup-details">
          <summary>
            <span>筛选与写作</span>
            <span class="details-note">作者 · 排除 · 语气</span>
          </summary>
          <div class="details-body">
            <label class="field">
              <span>作者</span>
              <input
                value={props.author}
                placeholder="留空 = 全部作者"
                spellcheck={false}
                onInput={(event) => props.onAuthor((event.currentTarget as HTMLInputElement).value)}
              />
            </label>
            {props.repo?.author && (
              <button type="button" class="link-button" onClick={() => props.onAuthor(props.repo?.author || '')}>
                使用当前 Git 作者：{props.repo.author}
              </button>
            )}
            <label class="check-row">
              <input type="checkbox" checked={props.excludeMerges} onChange={(event) => props.onExcludeMerges((event.currentTarget as HTMLInputElement).checked)} />
              <span>排除合并提交</span>
            </label>
            <label class="check-row">
              <input type="checkbox" checked={props.excludeBots} onChange={(event) => props.onExcludeBots((event.currentTarget as HTMLInputElement).checked)} />
              <span>排除机器人提交</span>
            </label>
            <div class="tone-row" role="group" aria-label="写作语气">
              {([
                ['concise', '精简'],
                ['standard', '标准'],
                ['detailed', '详细'],
              ] as const).map(([id, label]) => (
                <button
                  type="button"
                  key={id}
                  class={props.tone === id ? 'is-active' : ''}
                  onClick={() => props.onTone(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label class="field">
              <span>补充说明（可选）</span>
              <textarea
                rows={3}
                value={props.extra}
                placeholder="例如：本周三上线了搜索结果页；只作为补充，不会被当成 Git 证据。"
                onInput={(event) => props.onExtra((event.currentTarget as HTMLTextAreaElement).value)}
              />
            </label>
          </div>
        </details>

        <details class="setup-details">
          <summary>
            <span>最近生成</span>
            <span class="details-count">{props.reports.length}</span>
          </summary>
          <div class="details-body">
            {props.reports.length > 0 ? (
              <div class="history-list">
                {props.reports.map((item) => (
                  <div class={`history-item ${props.activeReportId === item.id ? 'is-active' : ''}`} key={item.id}>
                    <button
                      type="button"
                      class="history-open"
                      title={`${item.repoName} · ${item.since.slice(0, 10)} → ${item.until.slice(0, 10)}`}
                      onClick={() => props.onOpenReport(item.id)}
                    >
                      <span class="history-title">{item.title}</span>
                      <span class="history-meta"><span>{historyDate(item.createdAt)}</span><span>{item.commits} 条</span></span>
                      <span class="history-repo">{item.repoName} · {item.engine === 'ai' ? '模型成稿' : '证据草稿'}</span>
                    </button>
                    <button
                      type="button"
                      class="history-delete"
                      title="删除这条生成记录"
                      onClick={() => props.onDeleteReport(item.id)}
                    >
                      <XIcon size={12} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p class="history-empty">生成后自动保存在这里，最多保留 20 条。</p>
            )}
          </div>
        </details>
      </div>
    </aside>
  )
}

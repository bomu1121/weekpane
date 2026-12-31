import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { CommitEvidence, GenerateResult, ScanResult } from '../types'
import { dayKey, dayLabel, timeLabel } from '../lib/dates'
import { commitKey, evidenceKey } from '../lib/commits'
import { CheckIcon, ChevronIcon, FileIcon, SearchIcon, XIcon } from './Icons'

type Props = {
  scan: ScanResult
  result: GenerateResult | null
  excluded: Set<string>
  highlight: string
  onToggle: (hash: string) => void
  onAll: (selected: boolean) => void
  onClose: () => void
}

type Group = { key: string; label: string; commits: CommitEvidence[] }

function groupCommits(commits: CommitEvidence[], mode: 'day' | 'branch'): Group[] {
  const groups = new Map<string, Group>()
  for (const commit of commits) {
    const branch = commit.source || 'HEAD'
    const key = mode === 'day' ? dayKey(commit.iso) : `${commit.repo || ''}::${branch}`
    const label = mode === 'day'
      ? dayLabel(key)
      : commit.repo && commit.repo !== 'HEAD' ? `${commit.repo} · ${branch}` : branch
    const existing = groups.get(key)
    if (existing) existing.commits.push(commit)
    else groups.set(key, { key, label, commits: [commit] })
  }
  const result = [...groups.values()]
  if (mode === 'day') result.sort((left, right) => right.key.localeCompare(left.key))
  else result.sort((left, right) => left.label.localeCompare(right.label))
  return result
}

export function EvidencePane(props: Props) {
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<'day' | 'branch'>('day')
  const [expanded, setExpanded] = useState<string>('')
  const rows = useRef(new Map<string, HTMLElement>())

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase()
    if (!text) return props.scan.commits
    return props.scan.commits.filter((commit) =>
      [commit.subject, commit.body, commit.author, commit.repo || '', commit.source, ...commit.files]
        .join(' ')
        .toLowerCase()
        .includes(text),
    )
  }, [props.scan.commits, query])
  const groups = useMemo(() => groupCommits(filtered, mode), [filtered, mode])
  const selected = props.scan.commits.length - props.excluded.size
  const cited = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of props.result?.evidence || []) map.set(evidenceKey(item), item.id)
    return map
  }, [props.result])

  useEffect(() => {
    if (!props.highlight) return
    const item = props.result?.evidence.find((evidence) => evidence.id === props.highlight)
    if (!item) return
    const element = rows.current.get(evidenceKey(item))
    if (element) {
      element.scrollIntoView({ block: 'center', behavior: 'smooth' })
      element.classList.add('is-flash')
      window.setTimeout(() => element.classList.remove('is-flash'), 1200)
    }
  }, [props.highlight, props.result])

  return (
    <aside class="wf-inspector evidence-pane">
      <header class="wf-sidebar-head evidence-head">
        <div class="evidence-head-copy">
          <div class="evidence-kicker">提交证据</div>
          <div class="evidence-count">
            <b>{selected}</b> / {props.scan.commits.length} 条纳入
          </div>
        </div>
        <button type="button" class="wf-icon-btn" title="收起证据栏" aria-label="收起证据栏" onClick={props.onClose}>
          <XIcon size={15} />
        </button>
      </header>

      <div class="evidence-tools">
        <label class="wf-search">
          <SearchIcon size={13} />
          <input
            value={query}
            placeholder="搜索提交、文件、分支"
            spellcheck={false}
            onInput={(event) => setQuery((event.currentTarget as HTMLInputElement).value)}
          />
          {query && (
            <button type="button" class="wf-search-clear" onClick={() => setQuery('')} title="清空">
              <XIcon size={12} />
            </button>
          )}
        </label>
        <div class="evidence-tabs">
          <div class="wf-seg evidence-mode-seg" role="group" aria-label="证据分组方式">
            <button type="button" class={mode === 'day' ? 'is-active' : ''} onClick={() => setMode('day')}>按天</button>
            <button type="button" class={mode === 'branch' ? 'is-active' : ''} onClick={() => setMode('branch')}>按分支</button>
          </div>
          <span class="evidence-spacer" />
          <button type="button" class="mini-link" onClick={() => props.onAll(true)}>全选</button>
          <button type="button" class="mini-link" onClick={() => props.onAll(false)}>清空</button>
        </div>
      </div>

      <div class="evidence-list">
        {groups.map((group) => (
          <section class="evidence-group" key={group.key}>
            <div class="evidence-group-head">
              <span>{group.label}</span>
              <span>{group.commits.length}</span>
            </div>
            {group.commits.map((commit) => {
              const key = commitKey(commit, props.scan.path)
              const rowKey = commit.key || commit.hash
              const excluded = props.excluded.has(key)
              const evidenceId = cited.get(key) || cited.get(commit.hash)
              const isExpanded = expanded === key
              return (
                <div
                  class={`commit-row ${excluded ? 'is-excluded' : ''} ${evidenceId ? 'is-cited' : ''}`}
                  key={rowKey}
                  ref={(element) => {
                    if (element) rows.current.set(rowKey, element)
                    else rows.current.delete(rowKey)
                  }}
                >
                  <label class="commit-check" title={excluded ? '纳入周报' : '从周报排除'}>
                    <input type="checkbox" checked={!excluded} onChange={() => props.onToggle(key)} />
                    <span class="commit-checkmark"><CheckIcon size={11} /></span>
                  </label>
                  <button type="button" class="commit-main" onClick={() => setExpanded(isExpanded ? '' : key)}>
                    <span class="commit-subject">{commit.subject}</span>
                    <span class="commit-meta">
                      <span>{timeLabel(commit.iso)}</span>
                      {props.scan.repos && props.scan.repos.length > 1 && <span class="commit-repo">{commit.repo}</span>}
                      <span class="commit-branch">{commit.source || 'HEAD'}</span>
                      <span class="commit-stat"><i>+{commit.additions}</i><b>−{commit.deletions}</b></span>
                      {evidenceId && <span class="commit-eid">{evidenceId}</span>}
                      {commit.merge && <span class="commit-tag">merge</span>}
                    </span>
                  </button>
                  <span class={`commit-chevron ${isExpanded ? 'is-open' : ''}`}><ChevronIcon size={13} /></span>
                  {isExpanded && (
                    <div class="commit-detail">
                      <div class="commit-hash">{commit.shortHash} · {commit.author}</div>
                      {commit.body && <p>{commit.body}</p>}
                      <div class="commit-files">
                        {commit.files.slice(0, 8).map((file) => (
                          <span class="commit-file" key={file}><FileIcon size={11} />{file}</span>
                        ))}
                        {commit.files.length > 8 && <span class="commit-file">+{commit.files.length - 8}</span>}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </section>
        ))}
        {groups.length === 0 && <div class="evidence-empty">没有匹配的提交。</div>}
      </div>

      <footer class="evidence-foot">
        <span><i>+{props.scan.additions}</i> <b>−{props.scan.deletions}</b></span>
        <span>{props.scan.activeDays.length} 个活跃日</span>
        <span class="evidence-foot-ref">{props.scan.scannedBranches} refs</span>
      </footer>
    </aside>
  )
}

import { BookIcon, CalendarIcon, ClockIcon, FileIcon } from './Icons'

export type WorkspaceDestination = 'weekly' | 'daily' | 'library' | 'schedule'

type Props = {
  workspace: WorkspaceDestination
  reportsCount: number
  scheduleCount: number
  onSelect: (workspace: WorkspaceDestination) => void
}

export function WorkspaceNav(props: Props) {
  const rowClass = (id: WorkspaceDestination) =>
    `wf-sidebar-row workspace-nav-row${props.workspace === id ? ' is-active' : ''}`
  const current = (id: WorkspaceDestination) => props.workspace === id ? 'page' : undefined

  return (
    <div class="workspace-switch">
      <div class="wf-sidebar-label workspace-nav-label">工作区</div>
      <nav class="wf-sidebar-nav workspace-nav" aria-label="工作区">
        <button
          type="button"
          class={rowClass('weekly')}
          aria-current={current('weekly')}
          onClick={() => props.onSelect('weekly')}
        >
          <FileIcon size={15} /><span class="workspace-nav-text">周报</span>
        </button>
        <button
          type="button"
          class={rowClass('daily')}
          aria-current={current('daily')}
          onClick={() => props.onSelect('daily')}
        >
          <CalendarIcon size={15} /><span class="workspace-nav-text">日报</span>
        </button>
        <button
          type="button"
          class={rowClass('library')}
          aria-current={current('library')}
          onClick={() => props.onSelect('library')}
        >
          <BookIcon size={15} /><span class="workspace-nav-text">报告库</span>
          <span class="wf-sidebar-count">{props.reportsCount}</span>
        </button>
        <button
          type="button"
          class={rowClass('schedule')}
          aria-current={current('schedule')}
          onClick={() => props.onSelect('schedule')}
        >
          <ClockIcon size={15} /><span class="workspace-nav-text">排期池</span>
          <span class="wf-sidebar-count">{props.scheduleCount}</span>
        </button>
      </nav>
    </div>
  )
}

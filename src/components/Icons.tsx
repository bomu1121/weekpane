import type { JSX } from 'preact'

type Props = { size?: number; class?: string }

function Svg({ size = 16, class: className, children }: Props & { children: JSX.Element | JSX.Element[] }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export const FolderIcon = (props: Props) => (
  <Svg {...props}><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z" /></Svg>
)
export const RefreshIcon = (props: Props) => (
  <Svg {...props}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></Svg>
)
export const SparkIcon = (props: Props) => (
  <Svg {...props}><path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7z" /><path d="M19 16v4M17 18h4" /></Svg>
)
export const CopyIcon = (props: Props) => (
  <Svg {...props}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" /></Svg>
)
export const DownloadIcon = (props: Props) => (
  <Svg {...props}><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 21h16" /></Svg>
)
export const EditIcon = (props: Props) => (
  <Svg {...props}><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z" /><path d="m14 6 4 4" /></Svg>
)
export const GitBranchIcon = (props: Props) => (
  <Svg {...props}><circle cx="6" cy="5" r="2" /><circle cx="6" cy="19" r="2" /><circle cx="18" cy="7" r="2" /><path d="M6 7v10M18 9c0 4-4 4-8 5" /></Svg>
)
export const CalendarIcon = (props: Props) => (
  <Svg {...props}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></Svg>
)
export const CheckIcon = (props: Props) => (
  <Svg {...props}><path d="m5 12 4 4L19 6" /></Svg>
)
export const XIcon = (props: Props) => (
  <Svg {...props}><path d="m6 6 12 12M18 6 6 18" /></Svg>
)
export const PlusIcon = (props: Props) => (
  <Svg {...props}><path d="M12 5v14M5 12h14" /></Svg>
)
export const SearchIcon = (props: Props) => (
  <Svg {...props}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></Svg>
)
export const FileIcon = (props: Props) => (
  <Svg {...props}><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></Svg>
)
export const AlertIcon = (props: Props) => (
  <Svg {...props}><path d="M12 4 3 20h18z" /><path d="M12 9v5M12 17.5v.2" /></Svg>
)
export const ChevronIcon = (props: Props) => (
  <Svg {...props}><path d="m8 10 4 4 4-4" /></Svg>
)
export const PanelIcon = (props: Props) => (
  <Svg {...props}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /></Svg>
)
export const ClockIcon = (props: Props) => (
  <Svg {...props}><circle cx="12" cy="12" r="8" /><path d="M12 8v5l3 2" /></Svg>
)
export const BookIcon = (props: Props) => (
  <Svg {...props}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 19.5V5.5M8 7h8M8 11h6" /></Svg>
)
export const PinIcon = (props: Props) => (
  <Svg {...props}><path d="m9 3 6 6-2 2 3 3-2 2-3-3-3 5-1-1 5-3-3-3 2-2-6-6z" /></Svg>
)
export const TrashIcon = (props: Props) => (
  <Svg {...props}><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" /></Svg>
)
export const TagIcon = (props: Props) => (
  <Svg {...props}><path d="M3 12V4h8l9 9-8 8z" /><circle cx="7.5" cy="8.5" r="1.2" /></Svg>
)
export const ArrowLeftIcon = (props: Props) => (
  <Svg {...props}><path d="M19 12H5M11 6l-6 6 6 6" /></Svg>
)

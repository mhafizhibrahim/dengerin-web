import type { ReactNode } from 'react'

type IconProps = {
  className?: string
}

type HeartProps = IconProps & { filled?: boolean }

function Stroke({ className = 'h-5 w-5', children, strokeWidth = 1.85 }: IconProps & { children: ReactNode; strokeWidth?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export function HomeIcon({ className, filled = false }: IconProps & { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} className={className} aria-hidden="true">
      <path
        d="M3.6 10.2 12 3.5l8.4 6.7v9.1a1.2 1.2 0 0 1-1.2 1.2h-4.4v-6.1H9.2v6.1H4.8a1.2 1.2 0 0 1-1.2-1.2v-9.1Z"
        stroke="currentColor"
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function SearchIcon({ className }: IconProps) {
  return (
    <Stroke className={className} strokeWidth={1.85}>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="m15.6 15.6 4.2 4.2" />
    </Stroke>
  )
}

export function BrowseIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <rect x="3.6" y="3.6" width="7" height="7" rx="1.6" />
      <rect x="13.4" y="3.6" width="7" height="7" rx="1.6" />
      <rect x="3.6" y="13.4" width="7" height="7" rx="1.6" />
      <rect x="13.4" y="13.4" width="7" height="7" rx="1.6" />
    </Stroke>
  )
}

export function LibraryIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <path d="M5 5.5v13M9.5 5.5v13M14 6.2l4.8 12.1" />
      <path d="M15.3 4.6l4.6 1.8" />
    </Stroke>
  )
}

export function MusicNoteIcon({ className }: IconProps) {
  return (
    <Stroke className={className} strokeWidth={1.85}>
      <path d="M9 17.5V6.6l10-2.3v10.9" />
      <circle cx="6.4" cy="17.7" r="2.6" />
      <circle cx="16.4" cy="15.2" r="2.6" />
    </Stroke>
  )
}

export function DownloadIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <path d="M12 4v10m0 0 4-4m-4 4-4-4M5 19h14" />
    </Stroke>
  )
}

export function DownloadCircleIcon({ className }: IconProps) {
  return (
    <Stroke className={className} strokeWidth={1.85}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.4v8.4m0 0 3.3-3.3M12 15.8l-3.3-3.3" />
    </Stroke>
  )
}

export function SettingsIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M19.4 13a7.9 7.9 0 0 0 .05-.95 8 8 0 0 0-.05-.95l2.05-1.6a.5.5 0 0 0 .12-.64l-1.94-3.36a.5.5 0 0 0-.6-.22l-2.42.97a7.6 7.6 0 0 0-1.65-.96l-.36-2.57a.5.5 0 0 0-.5-.42h-3.88a.5.5 0 0 0-.5.42l-.36 2.57c-.6.25-1.15.57-1.65.96l-2.42-.97a.5.5 0 0 0-.6.22L2.38 8.86a.5.5 0 0 0 .12.64l2.05 1.6a8 8 0 0 0 0 1.9l-2.05 1.6a.5.5 0 0 0-.12.64l1.94 3.36a.5.5 0 0 0 .6.22l2.42-.97c.5.39 1.05.71 1.65.96l.36 2.57a.5.5 0 0 0 .5.42h3.88a.5.5 0 0 0 .5-.42l.36-2.57c.6-.25 1.15-.57 1.65-.96l2.42.97a.5.5 0 0 0 .6-.22l1.94-3.36a.5.5 0 0 0-.12-.64L19.4 13Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3.1" fill="none" stroke="currentColor" strokeWidth="1.85" />
    </svg>
  )
}

export function ChevronLeftIcon({ className }: IconProps) {
  return <Stroke className={className}><path d="m14.5 6-6 6 6 6" /></Stroke>
}

export function ChevronRightIcon({ className }: IconProps) {
  return <Stroke className={className}><path d="m9.5 6 6 6-6 6" /></Stroke>
}

export function PlusIcon({ className }: IconProps) {
  return <Stroke className={className}><path d="M12 5v14M5 12h14" /></Stroke>
}

export function HeartIcon({ className, filled = false }: HeartProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 20.2s-7.3-4.4-7.3-9.4a4.1 4.1 0 0 1 7.3-2.6 4.1 4.1 0 0 1 7.3 2.6c0 5-7.3 9.4-7.3 9.4Z" />
    </svg>
  )
}

export function PlayIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M8 5.4v13.2L19 12 8 5.4Z" />
    </svg>
  )
}

export function PauseIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <rect x="6.5" y="5" width="4" height="14" rx="1" />
      <rect x="13.5" y="5" width="4" height="14" rx="1" />
    </svg>
  )
}

export function PrevIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M6.5 5.5v13" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" />
      <path d="M18 5.5 8.5 12 18 18.5v-13Z" fill="currentColor" />
    </svg>
  )
}

export function NextIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M17.5 5.5v13" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" />
      <path d="M6 5.5 15.5 12 6 18.5v-13Z" fill="currentColor" />
    </svg>
  )
}

export function ShuffleIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M16.1 3.7 20 6.4l-3.9 2.7V7.5h-1.4c-1.5 0-2.4.6-3.5 2.1l-1 1.4-2.1-3-1.3-1.9C5.6 4.5 4.4 4 2.7 4H2v1.8h.7c1 0 1.6.3 2.4 1.4l6.1 8.9c1 1.5 1.9 2.2 3.6 2.2h1.3v-1.6L20 20.1l-3.9 2.7v-2.4h-1.3c-2.2 0-3.5-.9-4.8-2.9l-1-1.4-6-8.7C2.2 5.7 1.5 5.3.6 5.3H0V3.5h2.7c1.9 0 3 .7 4.2 2.4l1.3 1.9 1 1.4c1-1.4 2-2.4 3.6-2.4h2.3V3.7Z" />
    </svg>
  )
}

export function RepeatIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="m17.5 2.8 3.5 3.5-3.5 3.5v-2.1H8.1c-1.7 0-2.8.9-2.8 2.5v1.1H3.5V9.9c0-2.8 1.9-4.6 4.6-4.6h9.4V2.8ZM6.5 21.2 3 17.7l3.5-3.5v2.1h9.4c1.7 0 2.8-.9 2.8-2.5v-1.1h1.8v1.6c0 2.8-1.9 4.6-4.6 4.6H6.5v2.3Z" />
    </svg>
  )
}

export function RepeatOneIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="m17.5 2.8 3.5 3.5-3.5 3.5v-2.1H8.1c-1.7 0-2.8.9-2.8 2.5v1.1H3.5V9.9c0-2.8 1.9-4.6 4.6-4.6h9.4V2.8ZM6.5 21.2 3 17.7l3.5-3.5v2.1h9.4c1.7 0 2.8-.9 2.8-2.5v-1.1h1.8v1.6c0 2.8-1.9 4.6-4.6 4.6H6.5v2.3Z" />
      <path d="M11.4 9.3h1.5v5.9h-1.2l-2.9-2 .6-1 2 1.3V9.3Z" />
    </svg>
  )
}

export function VolumeOffIcon({ className }: IconProps) {
  return (
    <Stroke className={className} strokeWidth={1.85}>
      <path d="M4.5 9.5h3L12 6v12l-4.5-3.5h-3v-5Z" fill="currentColor" stroke="none" />
      <path d="m16 9.5 4.5 5m0-5-4.5 5" />
    </Stroke>
  )
}

export function VolumeLevelIcon({ className, level = 2 }: IconProps & { level?: 0 | 1 | 2 | 3 }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M4.5 9.5h3L12 6v12l-4.5-3.5h-3v-5Z" fill="currentColor" />
      {level > 0 && <path d="M15 10.2a2.7 2.7 0 0 1 0 3.6" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" />}
      {level > 1 && <path d="M17.6 8.2a5.8 5.8 0 0 1 0 7.6" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" />}
      {level > 2 && <path d="M20.1 6.2a9 9 0 0 1 0 11.6" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" />}
    </svg>
  )
}

/** Ikon lirik miring ala pemutar desktop. */
export function LyricsIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4.2 5.4 19.6 3.2" />
      <path d="M5.2 10.1 18.8 8.4" />
      <path d="M4.6 14.9 19.4 12.9" />
      <path d="M6.6 19.6 17.4 18.1" />
    </svg>
  )
}

export function QueueIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 6h16M4 11h16M4 16h10" />
      <path d="m17.2 15.1 4.2 2.5-4.2 2.5v-5Z" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function InfoIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 11v5M12 8h.01" />
    </Stroke>
  )
}

export function CloseIcon({ className }: IconProps) {
  return <Stroke className={className} strokeWidth={1.85}><path d="m6 6 12 12M18 6 6 18" /></Stroke>
}

export function TrashIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <path d="M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13M10 11v5M14 11v5" />
    </Stroke>
  )
}

export function GripIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <circle cx="9" cy="6" r="1.4" />
      <circle cx="15" cy="6" r="1.4" />
      <circle cx="9" cy="12" r="1.4" />
      <circle cx="15" cy="12" r="1.4" />
      <circle cx="9" cy="18" r="1.4" />
      <circle cx="15" cy="18" r="1.4" />
    </svg>
  )
}

export function UserIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5.5 20a6.5 6.5 0 0 1 13 0" />
    </Stroke>
  )
}

export function MoreIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  )
}

export function CheckIcon({ className }: IconProps) {
  return <Stroke className={className} strokeWidth={1.85}><path d="m5 12.5 4.5 4.5L19 7" /></Stroke>
}

export function SpinnerIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.6" fill="none" />
      <path d="M20 12a8 8 0 0 0-8-8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none" />
    </svg>
  )
}

export function ArrowLeftIcon({ className }: IconProps) {
  return <Stroke className={className}><path d="M19 12H5m6-6-6 6 6 6" /></Stroke>
}

export function MaximizeIcon({ className }: IconProps) {
  return (
    <Stroke className={className} strokeWidth={1.85}>
      <path d="M9 4H4v5M15 4h5v5M20 15v5h-5M4 15v5h5" />
    </Stroke>
  )
}

export function MinimizeIcon({ className }: IconProps) {
  return <Stroke className={className} strokeWidth={1.85}><path d="M5 12h14" /></Stroke>
}

export function RestoreIcon({ className }: IconProps) {
  return (
    <Stroke className={className} strokeWidth={1.85}>
      <path d="M9 9h10v10H9z" />
      <path d="M15 9V5H5v10h4" />
    </Stroke>
  )
}

export function DeviceIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <rect x="3" y="5" width="14" height="10" rx="2" />
      <path d="M6 19h12M17 9h4v6h-4" />
    </Stroke>
  )
}

export function ConnectDeviceIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="2.8" y="4.5" width="13.4" height="9.6" rx="1.8" />
      <path d="M6.2 18.2h7M14.5 9.3h3.8c.8 0 1.4.6 1.4 1.4v4.9c0 .8-.6 1.4-1.4 1.4H15" />
      <circle cx="9.5" cy="9.3" r="1.6" />
    </svg>
  )
}

export function MiniplayerIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="4.5" width="13" height="10" rx="1.8" />
      <rect x="8" y="9.5" width="13" height="10" rx="1.8" />
    </svg>
  )
}

export function VerifiedIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2.6 14.6 4l2.9-.2 1 2.7 2.4 1.6-.9 2.8.9 2.8-2.4 1.6-1 2.7-2.9-.2L12 21.4 9.4 20l-2.9.2-1-2.7-2.4-1.6.9-2.8-.9-2.8L6 8.7l1-2.7 2.9.2L12 2.6Z" />
      <path d="m8.4 12.2 2.3 2.3 4.9-5" fill="none" stroke="#121212" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function ShareIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <circle cx="18" cy="5.5" r="2.3" />
      <circle cx="6" cy="12" r="2.3" />
      <circle cx="18" cy="18.5" r="2.3" />
      <path d="m8 10.8 8-4M8 13.2l8 4" />
    </Stroke>
  )
}

export function MicIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" />
    </Stroke>
  )
}

export function PanelIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M15 4v16" />
    </Stroke>
  )
}

export function PinIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <path d="M9 4h6l-1 5 3.5 3.5H6.5L10 9 9 4Z" />
      <path d="M12 12.5V20" />
    </Stroke>
  )
}

export function PencilIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <path d="m4 20 4.5-1 10.3-10.3a2.1 2.1 0 0 0-3-3L5.5 16 4 20Z" />
      <path d="m14.5 6.5 3 3" />
    </Stroke>
  )
}

export function CopyIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </Stroke>
  )
}

export function ImportIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <path d="M12 3v11m0 0 4-4m-4 4-4-4" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </Stroke>
  )
}

export function BluetoothIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <path d="M12 3v18" />
      <path d="M12 3 17 7.5 7 16.5" />
      <path d="m12 21 5-4.5L7 7.5" />
    </Stroke>
  )
}

export function PhoneSpeakerIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <rect x="7" y="2.5" width="10" height="19" rx="2.2" />
      <path d="M10 5.3h4M11 18.5h2" />
      <path d="M10 10.2a2.8 2.8 0 0 1 0 3.6M13 9a5.4 5.4 0 0 1 0 6" />
    </Stroke>
  )
}

export function MoonIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2Z" />
    </Stroke>
  )
}

export function SunIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.8v2.2M12 19v2.2M4.5 4.5l1.6 1.6M17.9 17.9l1.6 1.6M2.8 12H5M19 12h2.2M4.5 19.5l1.6-1.6M17.9 6.1l1.6-1.6" />
    </Stroke>
  )
}

export function KeyboardIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <rect x="2.8" y="6" width="18.4" height="12" rx="2.4" />
      <path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M6.5 13.4h.01M10 13.4h.01M13.5 13.4h.01M17 13.4h.01M8.4 16h7.2" />
    </Stroke>
  )
}

export function ClockIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.6V12l3 1.8" />
    </Stroke>
  )
}

export function LockIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <rect x="5.5" y="10.5" width="13" height="9" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </Stroke>
  )
}

export function UnlockIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <rect x="5.5" y="10.5" width="13" height="9" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.6-1.6" />
    </Stroke>
  )
}

export function CheckCircleIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="m8.4 12.2 2.5 2.5 4.8-5" />
    </Stroke>
  )
}

export function PlusCircleIcon({ className }: IconProps) {
  return (
    <Stroke className={className}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 8v8M8 12h8" />
    </Stroke>
  )
}
export function UserCircleIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="9" r="2.8" />
      <path d="M6.4 18.2a6.2 6.2 0 0 1 11.2 0" />
    </svg>
  )
}

export function ChartIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 19h16M7 16V9m5 7V5m5 11v-7" />
    </svg>
  )
}

export function SparklesIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3Zm6 10 .9 2.3L21 16l-2.1.7L18 19l-.9-2.3L15 16l2.1-.7L18 13Zm-12 1 .9 2.3L9 17l-2.1.7L6 20l-.9-2.3L3 17l2.1-.7L6 14Z" />
    </svg>
  )
}

export function SyncIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M20 7v5h-5M4 17v-5h5" />
      <path d="M6.3 9A6.5 6.5 0 0 1 18 7l2 2M17.7 15A6.5 6.5 0 0 1 6 17l-2-2" />
    </svg>
  )
}

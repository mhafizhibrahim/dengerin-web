import type { ComponentType, SVGProps } from 'react'
import {
  ArrowLeft,
  Bluetooth,
  Captions,
  Cast,
  ChartNoAxesColumn,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleArrowDown,
  Clock3,
  Copy,
  Disc3,
  Download,
  Ellipsis,
  Grip,
  Heart,
  History,
  House,
  Info,
  Keyboard,
  Layers2,
  LayoutGrid,
  ListMusic,
  Lock,
  LockKeyholeOpen,
  LogOut,
  Maximize2,
  Mic2,
  Minimize2,
  Moon,
  Music2,
  PanelRight,
  Pause,
  Pencil,
  PictureInPicture2,
  Pin,
  Play,
  Plus,
  PlusCircle,
  Power,
  Repeat,
  RefreshCw,
  Repeat1,
  RotateCcw,
  Search,
  Settings2,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Unlock,
  UserRound,
  UserRoundCog,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'

type IconProps = SVGProps<SVGSVGElement> & {
  className?: string
  filled?: boolean
}

const BASE = { strokeWidth: 1.75, absoluteStrokeWidth: true } as const

function Icon({ as: Component, className, filled = false, ...rest }: IconProps & { as: ComponentType<SVGProps<SVGSVGElement>> }) {
  return <Component {...BASE} className={className} fill={filled ? 'currentColor' : 'none'} aria-hidden="true" {...rest} />
}

export function HomeIcon({ className, filled = false }: IconProps) { return <Icon as={House} className={className} filled={filled} /> }

/**
 * Ikon Beranda duotone: garis rumah tajam dengan detail pintu. Saat aktif,
 * badan rumah diisi warna aksen tipis agar terasa seperti kaca, bukan ikon
 * padat biasa.
 */
export function HomeDuotoneIcon({ className, active = false }: IconProps & { active?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M3.4 10.35 11.2 3.9a1.25 1.25 0 0 1 1.6 0l7.8 6.45"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.2 : 0}
      />
      <path
        d="M5.2 9.1V20a.9.9 0 0 0 .9.9h11.8a.9.9 0 0 0 .9-.9V9.1"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.2 : 0}
      />
      <path d="M9.6 20.9v-5.3a1 1 0 0 1 1-1h2.8a1 1 0 0 1 1 1v5.3" />
    </svg>
  )
}
export function SearchIcon(props: IconProps) { return <Icon as={Search} {...props} /> }
export function BrowseIcon(props: IconProps) { return <Icon as={LayoutGrid} {...props} /> }
export function LibraryIcon(props: IconProps) { return <Icon as={Layers2} {...props} /> }
export function DiscIcon(props: IconProps) { return <Icon as={Disc3} {...props} /> }
export function MusicNoteIcon(props: IconProps) { return <Icon as={Music2} {...props} /> }
export function DownloadIcon(props: IconProps) { return <Icon as={Download} {...props} /> }
export function DownloadCircleIcon(props: IconProps) { return <Icon as={CircleArrowDown} {...props} /> }
export function SettingsIcon(props: IconProps) { return <Icon as={Settings2} {...props} /> }
export function ChevronLeftIcon(props: IconProps) { return <Icon as={ChevronLeft} {...props} /> }
export function ChevronRightIcon(props: IconProps) { return <Icon as={ChevronRight} {...props} /> }
export function PlusIcon(props: IconProps) { return <Icon as={Plus} {...props} /> }
export function HeartIcon({ className, filled = false }: IconProps) { return <Icon as={Heart} className={className} filled={filled} /> }
export function PlayIcon(props: IconProps) { return <Icon as={Play} {...props} filled /> }
export function PauseIcon(props: IconProps) { return <Icon as={Pause} {...props} filled /> }
export function PrevIcon(props: IconProps) { return <Icon as={SkipBack} {...props} filled /> }
export function NextIcon(props: IconProps) { return <Icon as={SkipForward} {...props} filled /> }
export function ShuffleIcon(props: IconProps) { return <Icon as={Shuffle} {...props} /> }
export function RepeatIcon(props: IconProps) { return <Icon as={Repeat} {...props} /> }
export function RepeatOneIcon(props: IconProps) { return <Icon as={Repeat1} {...props} /> }
export function VolumeOffIcon(props: IconProps) { return <Icon as={VolumeX} {...props} /> }
export function VolumeLevelIcon({ level = 2, ...rest }: IconProps & { level?: 0 | 1 | 2 | 3 }) { const C = level === 0 ? VolumeX : level === 1 ? Volume1 : Volume2; return <Icon as={C} {...rest} /> }
export function LyricsIcon(props: IconProps) { return <Icon as={Captions} {...props} /> }
export function QueueIcon(props: IconProps) { return <Icon as={ListMusic} {...props} /> }
export function InfoIcon(props: IconProps) { return <Icon as={Info} {...props} /> }
export function CloseIcon(props: IconProps) { return <Icon as={X} {...props} /> }
export function TrashIcon(props: IconProps) { return <Icon as={Trash2} {...props} /> }
export function GripIcon(props: IconProps) { return <Icon as={Grip} {...props} /> }
export function UserIcon(props: IconProps) { return <Icon as={UserRound} {...props} /> }
export function HistoryIcon(props: IconProps) { return <Icon as={History} {...props} /> }
export function MoreIcon(props: IconProps) { return <Icon as={Ellipsis} {...props} /> }
export function CheckIcon(props: IconProps) { return <Icon as={Check} {...props} /> }
export function SpinnerIcon(props: IconProps) { return <Icon as={RotateCcw} {...props} /> }
export function ArrowLeftIcon(props: IconProps) { return <Icon as={ArrowLeft} {...props} /> }
export function MaximizeIcon(props: IconProps) { return <Icon as={Maximize2} {...props} /> }
export function MinimizeIcon(props: IconProps) { return <Icon as={Minimize2} {...props} /> }
export function RestoreIcon(props: IconProps) { return <Icon as={Copy} {...props} /> }
export function DeviceIcon(props: IconProps) { return <Icon as={Smartphone} {...props} /> }
export function ConnectDeviceIcon(props: IconProps) { return <Icon as={Cast} {...props} /> }
export function MiniplayerIcon(props: IconProps) { return <Icon as={PictureInPicture2} {...props} /> }
export function VerifiedIcon(props: IconProps) { return <Icon as={CheckCircle2} {...props} filled /> }
export function ShareIcon(props: IconProps) { return <Icon as={Share2} {...props} /> }
export function MicIcon(props: IconProps) { return <Icon as={Mic2} {...props} /> }
export function PanelIcon(props: IconProps) { return <Icon as={PanelRight} {...props} /> }
export function PinIcon(props: IconProps) { return <Icon as={Pin} {...props} /> }
export function PencilIcon(props: IconProps) { return <Icon as={Pencil} {...props} /> }
export function CopyIcon(props: IconProps) { return <Icon as={Copy} {...props} /> }
export function ImportIcon(props: IconProps) { return <Icon as={Download} {...props} /> }
export function BluetoothIcon(props: IconProps) { return <Icon as={Bluetooth} {...props} /> }
export function PhoneSpeakerIcon(props: IconProps) { return <Icon as={Smartphone} {...props} /> }
export function MoonIcon(props: IconProps) { return <Icon as={Moon} {...props} /> }
export function SunIcon(props: IconProps) { return <Icon as={Sun} {...props} /> }
export function KeyboardIcon(props: IconProps) { return <Icon as={Keyboard} {...props} /> }
export function ClockIcon(props: IconProps) { return <Icon as={Clock3} {...props} /> }
export function LockIcon(props: IconProps) { return <Icon as={Lock} {...props} /> }
export function UnlockIcon(props: IconProps) { return <Icon as={Unlock} {...props} /> }
export function LockOpenIcon(props: IconProps) { return <Icon as={LockKeyholeOpen} {...props} /> }
export function CheckCircleIcon(props: IconProps) { return <Icon as={CheckCircle2} {...props} /> }
export function PlusCircleIcon(props: IconProps) { return <Icon as={PlusCircle} {...props} /> }
export function UserCircleIcon(props: IconProps) { return <Icon as={UserRound} {...props} /> }
export function UserGearIcon(props: IconProps) { return <Icon as={UserRoundCog} {...props} /> }
export function ChartIcon(props: IconProps) { return <Icon as={ChartNoAxesColumn} {...props} /> }
export function SparklesIcon(props: IconProps) { return <Icon as={Sparkles} {...props} /> }
export function SyncIcon(props: IconProps) { return <Icon as={RefreshCw} {...props} /> }
export function LogOutIcon(props: IconProps) { return <Icon as={LogOut} {...props} /> }
export function PowerIcon(props: IconProps) { return <Icon as={Power} {...props} /> }

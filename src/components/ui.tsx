import type { ReactNode } from 'react'
import { BedDouble, ChevronLeft, Droplets, Mic, Milk, type LucideIcon } from 'lucide-react'
import type { EventType } from '../types'

/** One colour + icon per event type. Full class names so Tailwind keeps them. */
export const TYPE: Record<EventType, { label: string; Icon: LucideIcon; text: string; bg: string; soft: string; ring: string }> = {
  sleep: { label: 'Sleep', Icon: BedDouble, text: 'text-sleep', bg: 'bg-sleep', soft: 'bg-sleep-soft', ring: 'border-sleep' },
  nursing: { label: 'Nursing', Icon: Milk, text: 'text-nursing', bg: 'bg-nursing', soft: 'bg-nursing-soft', ring: 'border-nursing' },
  diaper: { label: 'Diaper', Icon: Droplets, text: 'text-diaper', bg: 'bg-diaper', soft: 'bg-diaper-soft', ring: 'border-diaper' },
}

/** Phone-width page shell. */
export function Page({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto flex min-h-screen max-w-[420px] flex-col ${className}`}>{children}</div>
}

/** White header with round back button and centred title. */
export function TopBar({ title, onBack, icon }: { title: string; onBack: () => void; icon?: ReactNode }) {
  return (
    <header className="relative flex h-16 items-center justify-center border-b border-black/5 bg-white">
      <button onClick={onBack} aria-label="Back"
        className="absolute left-4 grid h-10 w-10 place-items-center rounded-full bg-white text-muted shadow-card">
        <ChevronLeft size={22} />
      </button>
      <h1 className="flex items-center gap-2 text-lg font-extrabold">{icon}{title}</h1>
    </header>
  )
}

/** Big full-width Save-style pill. */
export function PrimaryButton({ children, className = 'bg-accent', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest}
      className={`w-full rounded-full py-4 text-lg font-extrabold text-white shadow-card transition active:scale-[.98] disabled:opacity-40 ${className}`}>
      {children}
    </button>
  )
}

/** Grey label + rounded field wrapper. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold text-muted">{label}</span>
      {children}
    </label>
  )
}

export const inputClass =
  'w-full rounded-full border border-black/5 bg-field px-5 py-3.5 text-lg font-bold text-ink outline-none focus:border-accent'

/** Small mic on an event icon: the event was added by voice. Put inside a `relative` element. */
export function VoiceBadge({ small }: { small?: boolean }) {
  return (
    <span aria-label="Added by voice"
      className={`absolute -bottom-0.5 -right-0.5 grid place-items-center rounded-full bg-voice text-white ring-2 ring-white ${small ? 'h-4 w-4' : 'h-5 w-5'}`}>
      <Mic size={small ? 9 : 11} strokeWidth={3} />
    </span>
  )
}

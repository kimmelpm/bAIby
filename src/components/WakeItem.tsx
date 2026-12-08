import { Sun } from 'lucide-react'
import type { MorningWake } from '../report/report'
import { fmtDuration, fmtTime } from '../lib/time'

/** "Woke up" row for the event lists. Tapping it opens the night sleep it ends. */
export function WakeItem({ wake, onClick, small }: { wake: MorningWake; onClick: () => void; small?: boolean }) {
  const sub = `${fmtTime(wake.at)}, after ${fmtDuration(wake.nightMs)} night sleep`
  return small ? (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-full bg-white p-2 pr-5 text-left shadow-card">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sleep-soft text-sleep"><Sun size={20} strokeWidth={1.8} /></span>
      <span className="min-w-0 flex-1 truncate font-extrabold">Woke up</span>
      <span className="shrink-0 text-sm font-bold text-muted">{sub}</span>
    </button>
  ) : (
    <button onClick={onClick} className="flex w-full items-center gap-4 rounded-full bg-white p-3 pr-6 text-left shadow-card">
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-sleep-soft text-sleep"><Sun size={26} strokeWidth={1.8} /></span>
      <span className="min-w-0">
        <span className="block text-lg font-extrabold leading-tight">Woke up</span>
        <span className="block truncate font-bold text-muted">{sub}</span>
      </span>
    </button>
  )
}

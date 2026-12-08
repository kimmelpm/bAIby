import { Baby as BabyIcon, CalendarDays, ChartColumn, FileText, Plus, Settings } from 'lucide-react'
import type { Baby, BabyEvent, EventType } from '../types'
import type { Go } from '../route'
import { useNow } from '../lib/useData'
import { babyAge, currentDayKey, fmtAgo, fmtClock } from '../lib/time'
import { describe, eventsOfDay, lastOfType, nursingSeconds, runningNursing, runningSleep } from '../lib/events'
import { Page, TYPE } from '../components/ui'

const SIDE = { left: 'L', right: 'R', both: 'L+R' } as const

export default function Home({ baby, events, go }: { baby: Baby; events: BabyEvent[]; go: Go }) {
  const now = useNow()
  const sleeping = runningSleep(events)
  const nursing = runningNursing(events)
  const today = eventsOfDay(events, currentDayKey(now))

  /** Card status line: live timer, time since last event, or "Not yet". */
  function status(type: EventType): { text: string; live?: boolean; open?: string } {
    if (type === 'sleep' && sleeping)
      return { text: `Sleeping ${fmtClock(now.getTime() - Date.parse(sleeping.start))}`, live: true, open: sleeping.id }
    if (type === 'nursing' && nursing) {
      const s = nursingSeconds(nursing, now)
      const side = nursing.details.running ? ` (${SIDE[nursing.details.running]})` : ''
      return { text: `Nursing ${fmtClock((s.left + s.right) * 1000)}${side}`, live: true, open: nursing.id }
    }
    const last = lastOfType(events, type)
    if (!last) return { text: 'Not yet' }
    const side = last.type === 'nursing' ? ` (${SIDE[last.details.side]})` : ''
    return { text: fmtAgo(last.end ?? last.start, now) + side }
  }

  return (
    <Page>
      {/* Header */}
      <div className="bg-white px-6 pb-16 pt-8">
        <div className="flex items-start justify-between">
          <RoundIcon label="Daily summary" onClick={() => go({ name: 'summary' })}><ChartColumn size={22} /></RoundIcon>
          <div className="flex flex-col items-center">
            <span className="grid h-24 w-24 place-items-center rounded-full bg-sand text-accent">
              <BabyIcon size={48} strokeWidth={1.6} />
            </span>
            <h1 className="mt-3 text-2xl font-extrabold">{baby.name}</h1>
            <p className="text-sm font-bold text-muted">{babyAge(baby.birthday, now)}</p>
          </div>
          <RoundIcon label="Settings" onClick={() => go({ name: 'settings' })}><Settings size={22} /></RoundIcon>
        </div>
      </div>

      {/* Type cards */}
      <div className="-mt-10 grid grid-cols-3 gap-3 px-4">
        {(['sleep', 'nursing', 'diaper'] as const).map((type) => {
          const { label, Icon, text } = TYPE[type]
          const st = status(type)
          return (
            <div key={type} className="relative">
              <button onClick={() => go({ name: 'form', type, id: st.open })}
                className="flex h-40 w-full flex-col items-center rounded-[28px] bg-white px-2 pt-5 shadow-card">
                <Icon size={34} strokeWidth={1.8} className={text} />
                <span className="mt-2 font-extrabold">{label}</span>
                <span className={`mt-1 text-center text-sm font-bold leading-tight ${st.live ? `${text} tabular-nums` : 'text-muted'}`}>
                  {st.text}
                </span>
              </button>
              <button aria-label={`Add ${label.toLowerCase()}`} onClick={() => go({ name: 'form', type, id: st.open })}
                className={`absolute -bottom-5 left-1/2 grid h-12 w-12 -translate-x-1/2 place-items-center rounded-full bg-white shadow-card ${text}`}>
                <Plus size={26} strokeWidth={3} />
              </button>
            </div>
          )
        })}
      </div>

      {/* Report buttons */}
      <div className="mt-10 grid grid-cols-2 gap-3 px-4">
        <ReportButton onClick={() => go({ name: 'summary' })} icon={<CalendarDays size={18} />}>Daily summary</ReportButton>
        <ReportButton onClick={() => go({ name: 'weekly' })} icon={<FileText size={18} />}>Weekly report</ReportButton>
      </div>

      {/* Today */}
      <h2 className="mt-6 text-center text-lg font-extrabold">Today</h2>
      <ul className="mt-3 space-y-3 px-4 pb-10">
        {today.length === 0 && <li className="py-8 text-center font-bold text-muted">Add an event by pressing +</li>}
        {today.map((e) => {
          const { Icon, text, soft } = TYPE[e.type]
          const d = describe(e, events)
          return (
            <li key={e.id}>
              <button onClick={() => go({ name: 'form', type: e.type, id: e.id })}
                className="flex w-full items-center gap-4 rounded-full bg-white p-3 pr-6 text-left shadow-card">
                <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${soft} ${text}`}>
                  <Icon size={26} strokeWidth={1.8} />
                </span>
                <span className="min-w-0">
                  <span className="block text-lg font-extrabold leading-tight">{d.title}</span>
                  <span className="block truncate font-bold text-muted">{d.sub}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Page>
  )
}

function RoundIcon({ children, label, onClick }: { children: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button aria-label={label} onClick={onClick}
      className="grid h-14 w-14 place-items-center rounded-full border border-accent/20 bg-white text-accent shadow-card">
      {children}
    </button>
  )
}

function ReportButton({ children, icon, onClick }: { children: React.ReactNode; icon: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className="flex items-center justify-center gap-2 rounded-full bg-white py-3 font-extrabold text-accent shadow-card">
      {icon}{children}
    </button>
  )
}

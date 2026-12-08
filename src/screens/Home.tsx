import { useEffect, useState } from 'react'
import { Baby as BabyIcon, ChartColumn, Check, Mic, Plus, Settings } from 'lucide-react'
import type { Baby, BabyEvent, EventType } from '../types'
import type { Go } from '../route'
import { useNow } from '../lib/useData'
import { babyAge, currentDayKey, fmtAgo, fmtClock } from '../lib/time'
import { describe, eventsOfDay, lastOfType, nursingSeconds, runningNursing, runningSleep } from '../lib/events'
import { Page, TYPE, VoiceBadge } from '../components/ui'
import { VoiceSheet, type VoiceUndo } from '../components/VoiceSheet'
import { getListener } from '../voice/speech'
import { deleteEvent, getEvent, saveEvent } from '../storage/storage'
import { WakeItem } from '../components/WakeItem'
import { morningWake } from '../report/report'

const SIDE = { left: 'L', right: 'R', both: 'L+R' } as const

export default function Home({ baby, events, go }: { baby: Baby; events: BabyEvent[]; go: Go }) {
  const now = useNow()
  const sleeping = runningSleep(events)
  const nursing = runningNursing(events)
  const today = eventsOfDay(events, currentDayKey(now))
  const wake = morningWake(events, currentDayKey(now)) // shown last: the list is newest first
  const [voice, setVoice] = useState<{ starting: Promise<void> | null } | null>(null)
  const [toast, setToast] = useState<{ count: number; undo: VoiceUndo } | null>(null)

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(t)
  }, [toast])

  /** Start listening inside the click itself (the browser and the platform require it), then open the sheet. */
  function openVoice() {
    const l = getListener()
    setVoice({ starting: l ? l.start() : null })
  }

  function undo(u: VoiceUndo) {
    u.added.forEach(deleteEvent)
    for (const id of u.stopped) { const e = getEvent(id); if (e) saveEvent({ ...e, end: null }) }
    setToast(null)
  }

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
          <RoundIcon label="Statistics" onClick={() => go({ name: 'stats', view: 'day' })}><ChartColumn size={22} /></RoundIcon>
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

      {/* Voice */}
      <button onClick={openVoice}
        className="mx-4 mt-10 flex items-center gap-4 rounded-full bg-white p-2.5 pr-6 text-left shadow-card">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-voice text-white"><Mic size={22} /></span>
        <span>
          <span className="block font-extrabold leading-tight">Log by voice</span>
          <span className="block text-sm font-bold text-muted">Tell me what happened</span>
        </span>
      </button>

      {/* Today */}
      <h2 className="mt-6 text-center text-lg font-extrabold">Today</h2>
      <ul className="mt-3 space-y-3 px-4 pb-10">
        {today.length === 0 && !wake && <li className="py-8 text-center font-bold text-muted">Add an event by pressing +</li>}
        {today.map((e) => {
          const { Icon, text, soft } = TYPE[e.type]
          const d = describe(e, events)
          return (
            <li key={e.id}>
              <button onClick={() => go({ name: 'form', type: e.type, id: e.id })}
                className="flex w-full items-center gap-4 rounded-full bg-white p-3 pr-6 text-left shadow-card">
                <span className={`relative grid h-14 w-14 shrink-0 place-items-center rounded-full ${soft} ${text}`}>
                  <Icon size={26} strokeWidth={1.8} />
                  {e.source === 'voice' && <VoiceBadge />}
                </span>
                <span className="min-w-0">
                  <span className="block text-lg font-extrabold leading-tight">{d.title}</span>
                  <span className="block truncate font-bold text-muted">{d.sub}</span>
                </span>
              </button>
            </li>
          )
        })}
        {wake && <li><WakeItem wake={wake} onClick={() => go({ name: 'form', type: 'sleep', id: wake.sleepId })} /></li>}
      </ul>

      {voice && (
        <VoiceSheet baby={baby} events={events} starting={voice.starting} onClose={() => setVoice(null)}
          onAdded={(count, u) => { setVoice(null); setToast({ count, undo: u }) }} />
      )}
      {toast && (
        <div role="status" className="fixed inset-x-0 bottom-4 z-30 mx-auto flex w-[calc(100%-2rem)] max-w-[388px] items-center gap-3 rounded-2xl bg-ink px-5 py-4 text-white shadow-card">
          <Check size={20} className="text-voice" />
          <span className="flex-1 font-extrabold">{toast.count} {toast.count === 1 ? 'event' : 'events'} added by voice</span>
          <button onClick={() => undo(toast.undo)} className="font-extrabold text-voice">Undo</button>
        </div>
      )}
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

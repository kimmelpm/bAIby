import { useState } from 'react'
import { Pause, Timer } from 'lucide-react'
import type { Baby, BabyEvent, NursingDetails, NursingEvent, Side } from '../types'
import type { Go, Route } from '../route'
import { useNow } from '../lib/useData'
import { fmtHMS } from '../lib/time'
import { makeEvent, nursingSeconds } from '../lib/events'
import { deleteEvent, saveEvent } from '../storage/storage'
import { BigTimer, FormShell, TimerButton } from '../components/FormShell'
import { TimeField } from '../components/TimeField'
import { TYPE } from '../components/ui'

const T = TYPE.nursing
const SIDES: Side[] = ['left', 'right', 'both']

/** Fold the running side's elapsed time into its counter and stop it. */
function settle(d: NursingDetails, at: Date): NursingDetails {
  const s = nursingSeconds({ details: d } as NursingEvent, at)
  return { ...d, leftSeconds: Math.round(s.left), rightSeconds: Math.round(s.right), running: undefined, runningSince: undefined }
}

const sideFrom = (left: number, right: number, fallback: Side): Side =>
  left > 0 && right > 0 ? 'both' : left > 0 ? 'left' : right > 0 ? 'right' : fallback

export default function NursingForm({ baby, events, id, back, go }: { baby: Baby; events: BabyEvent[]; id?: string; back?: Route; go: Go }) {
  const now = useNow()
  const existing = events.find((e): e is NursingEvent => e.id === id && e.type === 'nursing')
  const open = !!existing && existing.end === null // timer session in progress (running or paused)
  const [start, setStart] = useState(() => existing?.start ?? new Date().toISOString())
  const [end, setEnd] = useState<string | null>(() => (existing ? existing.end : new Date().toISOString()))
  const [side, setSide] = useState<Side>(existing?.details.side ?? 'left')
  const [error, setError] = useState('')
  const home = () => go(back ?? { name: 'home' })
  const secs = existing ? nursingSeconds(existing, now) : { left: 0, right: 0 }
  const running = existing?.details.running

  /** Left/Right buttons: start, pause, or switch sides. Saved at once so a reload keeps it. */
  function press(s: 'left' | 'right') {
    const t = new Date()
    if (!existing) {
      const e = saveEvent(makeEvent<NursingEvent>({
        babyId: baby.id, type: 'nursing', start: t.toISOString(), end: null,
        details: { side: s, leftSeconds: 0, rightSeconds: 0, running: s, runningSince: t.toISOString() },
      }))
      return go({ name: 'form', type: 'nursing', id: e.id })
    }
    const d = settle(existing.details, t)
    const next: NursingDetails = running === s ? d : { ...d, running: s, runningSince: t.toISOString() }
    const newSide = sideFrom(next.leftSeconds + (next.running === 'left' ? 1 : 0), next.rightSeconds + (next.running === 'right' ? 1 : 0), side)
    setSide(newSide)
    saveEvent({ ...existing, start, details: { ...next, side: newSide } })
  }

  function save() {
    const t = new Date()
    if (start > new Date(t.getTime() + 60_000).toISOString()) return setError('Start is in the future.')
    if (open) {
      // Finish the timer session: duration = sum of the timers.
      saveEvent({ ...existing, start, end: t.toISOString(), details: { ...settle(existing.details, t), side } })
      return home()
    }
    if (!end || end <= start) return setError('End must be after start.')
    if (existing) {
      // Times changed by hand → duration becomes end − start (timer split no longer applies).
      const edited = start !== existing.start || end !== existing.end
      const details = edited ? { side, leftSeconds: 0, rightSeconds: 0 } : { ...existing.details, side }
      saveEvent({ ...existing, start, end, details })
    } else {
      saveEvent(makeEvent<NursingEvent>({ babyId: baby.id, type: 'nursing', start, end, details: { side, leftSeconds: 0, rightSeconds: 0 } }))
    }
    home()
  }

  const finished = !!existing && !open
  return (
    <FormShell type="nursing" error={error} onBack={home} onSave={save}
      onDelete={existing ? () => (deleteEvent(existing.id), home()) : undefined}>
      <TimeField label="Start" value={start} onChange={(v) => (setStart(v), setError(''))} />
      <TimeField label="End" value={open ? null : end} disabled={open} fallback={start} emptyText="In progress…"
        onChange={(v) => (setEnd(v), setError(''))} />

      <div>
        <span className="mb-1.5 block text-sm font-bold text-muted">Breast</span>
        <div className="grid grid-cols-3 rounded-full bg-field p-1">
          {SIDES.map((s) => (
            <button key={s} type="button" onClick={() => setSide(s)}
              className={`rounded-full py-3 text-lg font-extrabold capitalize transition
                ${side === s ? `bg-white shadow-card ${T.text}` : 'text-muted'}`}>
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4 border-t border-black/5 pt-6">
        <p className="text-center text-sm font-extrabold tracking-wide text-muted">TIMER</p>
        <div className="grid grid-cols-2 gap-4">
          {(['left', 'right'] as const).map((s) => (
            <div key={s} className="space-y-4">
              <BigTimer small live={running === s} color={T.text} text={fmtHMS(secs[s] * 1000)} />
              <TimerButton onClick={() => press(s)} active={running === s} disabled={finished}
                ring={T.ring} color={T.text} fill={T.bg}>
                {running === s ? <Pause size={22} /> : <Timer size={22} />}
                <span className="capitalize">{s}</span>
              </TimerButton>
            </div>
          ))}
        </div>
        {finished && (existing.details.leftSeconds + existing.details.rightSeconds > 0) && (
          <p className="text-center text-sm font-bold text-muted">Timed session. Changing start or end switches to end − start.</p>
        )}
      </div>
    </FormShell>
  )
}

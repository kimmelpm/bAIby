import { useState } from 'react'
import { Timer } from 'lucide-react'
import type { Baby, BabyEvent, SleepEvent } from '../types'
import type { Go, Route } from '../route'
import { useNow } from '../lib/useData'
import { fmtHMS } from '../lib/time'
import { makeEvent, runningSleep } from '../lib/events'
import { deleteEvent, saveEvent } from '../storage/storage'
import { BigTimer, FormShell, TimerButton } from '../components/FormShell'
import { TimeField } from '../components/TimeField'
import { TYPE } from '../components/ui'

const T = TYPE.sleep

export default function SleepForm({ baby, events, id, back, go }: { baby: Baby; events: BabyEvent[]; id?: string; back?: Route; go: Go }) {
  const now = useNow()
  const existing = events.find((e): e is SleepEvent => e.id === id && e.type === 'sleep')
  const running = runningSleep(events)
  const isRunning = !!existing && running?.id === existing.id
  const [start, setStart] = useState(() => existing?.start ?? new Date().toISOString())
  const [end, setEnd] = useState<string | null>(() => (existing ? existing.end : new Date().toISOString()))
  const [error, setError] = useState('')
  const home = () => go(back ?? { name: 'home' })

  function fellAsleep() {
    const t = new Date().toISOString()
    const e = saveEvent(makeEvent<SleepEvent>({ babyId: baby.id, type: 'sleep', start: t, end: null, details: {} }))
    go({ name: 'form', type: 'sleep', id: e.id })
  }

  function wokeUp() {
    const t = new Date().toISOString()
    if (start > t) return setError('Start is in the future.')
    saveEvent({ ...existing!, start, end: t })
    home()
  }

  function save() {
    if (start > new Date(Date.now() + 60_000).toISOString()) return setError('Start is in the future.')
    if (!isRunning && end && end <= start) return setError('End must be after start.')
    if (!isRunning && !existing && !end) return setError('Set an end time, or start a timer.')
    const base = existing ?? makeEvent<SleepEvent>({ babyId: baby.id, type: 'sleep', start, end, details: {} })
    saveEvent({ ...base, start, end: isRunning ? null : end })
    home()
  }

  return (
    <FormShell type="sleep" error={error} onBack={home} onSave={save}
      onDelete={existing ? () => (deleteEvent(existing.id), home()) : undefined}>
      <TimeField label="Start" value={start} onChange={(v) => (setStart(v), setError(''))} />
      <TimeField label="End" value={isRunning ? null : end} emptyText={isRunning ? 'Still asleep…' : 'No end time'}
        disabled={isRunning} fallback={start} onChange={(v) => (setEnd(v), setError(''))} />

      {/* Timer: for a new sleep, or the one that is running. Never a second one. */}
      {(!existing || isRunning) && (
        <div className="space-y-4 border-t border-black/5 pt-6">
          <p className="text-center text-sm font-extrabold tracking-wide text-muted">
            {isRunning ? 'SLEEPING' : 'OR START A TIMER'}
          </p>
          <BigTimer live={isRunning} color={T.text}
            text={fmtHMS(isRunning ? now.getTime() - Date.parse(start) : 0)} />
          {isRunning ? (
            <TimerButton onClick={wokeUp} active ring={T.ring} color={T.text} fill={T.bg}>
              <Timer size={22} /> Woke up
            </TimerButton>
          ) : running ? (
            <button type="button" onClick={() => go({ name: 'form', type: 'sleep', id: running.id })}
              className={`mx-auto block font-bold ${T.text} underline`}>
              A sleep timer is already running. Open it
            </button>
          ) : (
            <TimerButton onClick={fellAsleep} ring={T.ring} color={T.text} fill={T.bg}>
              <Timer size={22} /> Fell asleep
            </TimerButton>
          )}
        </div>
      )}
    </FormShell>
  )
}

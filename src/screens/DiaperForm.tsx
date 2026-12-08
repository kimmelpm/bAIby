import { useState } from 'react'
import type { Baby, BabyEvent, DiaperEvent, DiaperKind } from '../types'
import type { Go, Route } from '../route'
import { makeEvent } from '../lib/events'
import { deleteEvent, saveEvent } from '../storage/storage'
import { FormShell } from '../components/FormShell'
import { TimeField } from '../components/TimeField'
import { TYPE } from '../components/ui'

const KINDS: DiaperKind[] = ['wet', 'dirty', 'mixed', 'clean']

export default function DiaperForm({ baby, events, id, back, go }: { baby: Baby; events: BabyEvent[]; id?: string; back?: Route; go: Go }) {
  const existing = events.find((e): e is DiaperEvent => e.id === id && e.type === 'diaper')
  const [kind, setKind] = useState<DiaperKind>(existing?.details.kind ?? 'wet')
  const [time, setTime] = useState(() => existing?.start ?? new Date().toISOString())
  const [error, setError] = useState('')
  const home = () => go(back ?? { name: 'home' })

  function save() {
    if (time > new Date(Date.now() + 60_000).toISOString()) return setError('Time is in the future.')
    const base = existing ?? makeEvent<DiaperEvent>({ babyId: baby.id, type: 'diaper', start: time, end: null, details: { kind } })
    saveEvent({ ...base, start: time, details: { kind } })
    home()
  }

  return (
    <FormShell type="diaper" error={error} onBack={home} onSave={save}
      onDelete={existing ? () => (deleteEvent(existing.id), home()) : undefined}>
      <div className="grid grid-cols-2 gap-3">
        {KINDS.map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)}
            className={`rounded-full py-3.5 text-lg font-extrabold capitalize transition
              ${kind === k ? `bg-white shadow-card ${TYPE.diaper.text}` : 'bg-field text-muted'}`}>
            {k}
          </button>
        ))}
      </div>
      <TimeField label="Date and time" value={time} onChange={(v) => (setTime(v), setError(''))} />
    </FormShell>
  )
}

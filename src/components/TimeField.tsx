import { useState } from 'react'
import { addDays, at, dateKey, fmtDay, fmtWhen, parts } from '../lib/time'
import { Field } from './ui'

const pad = (n: number) => String(n).padStart(2, '0')
const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINUTES = Array.from({ length: 60 }, (_, i) => i)
const sel = 'rounded-full bg-white px-3 py-2.5 text-lg font-bold text-ink shadow-sm outline-none focus:ring-2 focus:ring-accent'

/**
 * Pill showing "Today, 14:31". Tap to edit with day / hour / minute selects:
 * always 24-hour and Jerusalem time, whatever the phone's locale.
 */
export function TimeField({ label, value, onChange, emptyText = 'Not set', disabled, fallback }: {
  label: string
  value: string | null
  onChange: (iso: string) => void
  emptyText?: string
  disabled?: boolean
  /** Where the pickers start when value is empty (e.g. the start time). */
  fallback?: string
}) {
  const [open, setOpen] = useState(false)
  const now = new Date()
  const ref = value ?? fallback ?? now.toISOString()
  const p = parts(ref)
  const day = dateKey(ref)
  const today = dateKey(now)
  const days = Array.from({ length: 8 }, (_, i) => addDays(today, -i))
  if (!days.includes(day)) days.push(day)
  const set = (d: string, h: number, m: number) => onChange(at(d, h, m).toISOString())

  return (
    <Field label={label}>
      <button type="button" disabled={disabled} onClick={() => setOpen(!open)}
        className={`w-full rounded-full border border-black/5 bg-field px-5 py-3.5 text-left text-lg font-bold
          ${value ? 'text-ink' : 'text-muted'} disabled:opacity-60`}>
        {value ? fmtWhen(value, now) : emptyText}
      </button>
      {open && !disabled && (
        <div className="mt-2 flex gap-2 rounded-3xl bg-field p-2">
          <select aria-label={`${label} day`} className={`${sel} flex-1`} value={day}
            onChange={(e) => set(e.target.value, p.h, p.min)}>
            {days.map((d, i) => (
              <option key={d} value={d}>{i === 0 ? 'Today' : i === 1 ? 'Yesterday' : fmtDay(d)}</option>
            ))}
          </select>
          <select aria-label={`${label} hour`} className={sel} value={p.h} onChange={(e) => set(day, +e.target.value, p.min)}>
            {HOURS.map((h) => <option key={h} value={h}>{pad(h)}</option>)}
          </select>
          <select aria-label={`${label} minute`} className={sel} value={p.min} onChange={(e) => set(day, p.h, +e.target.value)}>
            {MINUTES.map((m) => <option key={m} value={m}>{pad(m)}</option>)}
          </select>
        </div>
      )}
    </Field>
  )
}

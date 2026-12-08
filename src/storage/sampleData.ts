// Demo data, modelled on the "Sample weekly sleep report" (Mon 30 Nov – Sun 6 Dec 2026).
// Each weekday gets that weekday's pattern, over the last 14 days and today up to "now".
// The nap with no end is the Tuesday among the 7 finished days ending yesterday. Times are 'HH:MM' of the 07:00 → 07:00
// day: an hour before 07 means the next calendar morning.
import type { BabyEvent, Side } from '../types'
import { addDays, at, currentDayKey } from '../lib/time'
import { replaceEvents, uid } from './storage'

interface DayPlan {
  naps: [string, string | null][] // null end = forgotten to stop (only in the most recent week)
  night: [string, string][] // night sleep blocks; gaps between them are night wakings
  feeds: string[]
  wet: number
  dirty: number
}

const WEEK: DayPlan[] = [
  { // Mon 30 Nov
    naps: [['09:10', '09:50'], ['12:20', '13:50'], ['16:15', '16:45']],
    night: [['19:35', '03:10'], ['03:25', '04:40'], ['04:55', '06:55']],
    feeds: ['07:15', '10:00', '12:05', '15:15', '17:40', '18:50', '04:45'], wet: 6, dirty: 2,
  },
  { // Tue 1 Dec (nap with no end)
    naps: [['09:30', '10:30'], ['12:50', null]],
    night: [['19:35', '02:20'], ['02:50', '06:55']],
    feeds: ['07:05', '10:40', '12:15', '15:20', '17:50', '18:50', '02:25'], wet: 6, dirty: 2,
  },
  { // Wed 2 Dec
    naps: [['09:10', '10:00'], ['12:20', '13:35'], ['16:15', '16:55']],
    night: [['19:05', '06:10']],
    feeds: ['07:15', '10:05', '12:05', '15:20', '17:45', '18:50'], wet: 5, dirty: 1,
  },
  { // Thu 3 Dec
    naps: [['09:00', '10:10'], ['12:50', '13:50']],
    night: [['19:15', '06:10']],
    feeds: ['07:10', '10:15', '12:10', '15:20', '17:40', '18:55'], wet: 5, dirty: 2,
  },
  { // Fri 4 Dec
    naps: [['09:10', '10:00'], ['12:50', '14:20'], ['16:30', '17:10']],
    night: [['19:45', '06:35']],
    feeds: ['07:05', '10:05', '12:05', '15:25', '17:40', '18:55'], wet: 5, dirty: 1,
  },
  { // Sat 5 Dec
    naps: [['09:20', '10:20'], ['12:50', '13:50']],
    night: [['19:45', '06:25']],
    feeds: ['07:15', '10:25', '12:10', '15:25', '17:40', '18:55'], wet: 7, dirty: 1,
  },
  { // Sun 6 Dec
    naps: [['09:00', '09:40'], ['12:40', '13:40'], ['16:30', '17:10']],
    night: [['19:15', '04:40'], ['04:50', '06:55']],
    feeds: ['07:15', '09:55', '12:05', '15:25', '17:40', '18:50', '04:45'], wet: 6, dirty: 1,
  },
]

// Diaper change times; dirty ones take the slots listed in DIRTY first.
const DIAPER_SLOTS = ['07:25', '08:55', '10:45', '12:00', '14:30', '15:45', '17:30', '18:45']
const DIRTY = [2, 5]

export function sampleEvents(babyId: string, now: Date = new Date()): BabyEvent[] {
  const out: BabyEvent[] = []
  const stamp = now.toISOString()
  const base = { babyId, createdAt: stamp, updatedAt: stamp }
  let feedNo = 0

  for (let offset = -14; offset <= 0; offset++) {
    const day = addDays(currentDayKey(now), offset)
    const [y, m, d] = day.split('-').map(Number)
    const plan = WEEK[(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7] // Monday's pattern on Mondays, etc.
    const t = (hhmm: string) => {
      const [h, m] = hhmm.split(':').map(Number)
      return at(h < 7 ? addDays(day, 1) : day, h, m).toISOString()
    }
    const sleep = (start: string, end: string | null) =>
      out.push({ ...base, id: uid(), type: 'sleep', start: t(start), end: end && t(end), details: {} })

    for (const [s, e] of plan.naps) sleep(s, e ?? (offset >= -7 && offset < 0 ? null : '13:50'))
    for (const [s, e] of plan.night) sleep(s, e)

    for (const f of plan.feeds) {
      const night = Number(f.slice(0, 2)) < 7
      const mins = night ? 10 : 12 + ((feedNo * 5) % 9) // 12–20 min by day, 10 at night
      const side: Side = night ? 'left' : (['left', 'right', 'both'] as const)[feedNo % 3]
      const left = side === 'left' ? mins * 60 : side === 'right' ? 0 : (mins * 60) / 2
      const start = t(f)
      out.push({
        ...base, id: uid(), type: 'nursing', start,
        end: new Date(Date.parse(start) + mins * 60_000).toISOString(),
        details: { side, leftSeconds: left, rightSeconds: mins * 60 - left },
      })
      feedNo++
    }

    const slots = DIAPER_SLOTS.slice(0, plan.wet + plan.dirty)
    const dirtyAt = new Set([...DIRTY, ...slots.keys()].filter((i) => i < slots.length).slice(0, plan.dirty))
    slots.forEach((s, i) =>
      out.push({ ...base, id: uid(), type: 'diaper', start: t(s), end: null, details: { kind: dirtyAt.has(i) ? 'dirty' : 'wet' } }))
  }

  // Keep only what has already happened.
  return out.filter((e) => e.start <= stamp && (e.end === null || e.end <= stamp))
}

/** Settings → "Load sample week": replaces all events. */
export function loadSampleWeek(babyId: string) {
  replaceEvents(sampleEvents(babyId))
}

// Invented but realistic week for a ~8-month-old: 7 full days plus today up to "now".
import type { BabyEvent, DiaperKind, Side } from '../types'
import { addDays, at, currentDayKey } from '../lib/time'
import { replaceEvents, uid } from './storage'

const MIN = 60_000

/** Small seeded RNG so the sample week is the same every time. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function sampleEvents(babyId: string, now: Date = new Date()): BabyEvent[] {
  const rand = rng(42)
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1))
  const out: BabyEvent[] = []
  const stamp = now.toISOString()
  const base = { babyId, createdAt: stamp, updatedAt: stamp }

  const sleep = (start: Date, end: Date | null) =>
    out.push({ ...base, id: uid(), type: 'sleep', start: start.toISOString(), end: end?.toISOString() ?? null, details: {} })
  const nurse = (start: Date, side: Side, mins: number) => {
    const total = mins * 60
    const left = side === 'left' ? total : side === 'right' ? 0 : Math.round(total / 2)
    out.push({
      ...base, id: uid(), type: 'nursing', start: start.toISOString(),
      end: new Date(start.getTime() + total * 1000).toISOString(),
      details: { side, leftSeconds: left, rightSeconds: total - left },
    })
  }
  const diaper = (time: Date, kind: DiaperKind) =>
    out.push({ ...base, id: uid(), type: 'diaper', start: time.toISOString(), end: null, details: { kind } })
  const plus = (d: Date, mins: number) => new Date(d.getTime() + mins * MIN)

  const today = currentDayKey(now)
  const days = Array.from({ length: 8 }, (_, i) => addDays(today, i - 7)) // 7 full days + today
  const wakes = [...days, addDays(today, 1)].map((k) => at(k, 6, int(5, 50)))
  const missingEndDay = days[3]
  let sideToggle = false
  const nextSide = (): Side => ((sideToggle = !sideToggle) ? 'left' : 'right')

  days.forEach((k, i) => {
    const wake = wakes[i]
    // Morning
    nurse(plus(wake, 5), 'both', int(12, 18))
    diaper(plus(wake, 25), 'wet')
    // Nap 1
    const nap1 = at(k, 9, int(10, 50))
    sleep(nap1, plus(nap1, int(50, 95)))
    nurse(at(k, 11, int(0, 30)), nextSide(), int(8, 16))
    diaper(at(k, 11, int(35, 55)), i % 3 === 0 ? 'mixed' : 'wet')
    // Nap 2 (one has no end time, as if someone forgot to stop it)
    const nap2 = at(k, 13, int(5, 45))
    sleep(nap2, k === missingEndDay ? null : plus(nap2, int(40, 90)))
    nurse(at(k, 15, int(20, 50)), nextSide(), int(8, 15))
    diaper(at(k, 16, int(0, 20)), i % 2 ? 'dirty' : 'wet')
    // Short catnap on some days
    if (i % 3 === 1) {
      const cat = at(k, 17, int(0, 20))
      sleep(cat, plus(cat, int(20, 35)))
    }
    // Bedtime routine
    const bed = at(k, 19, int(5, 50))
    diaper(plus(bed, -30), 'wet')
    nurse(plus(bed, -20), 'both', int(14, 20))
    // Night: 0–2 wakings
    const nextWake = wakes[i + 1]
    const wakings = i % 4 === 2 ? 0 : i % 2 ? 2 : 1
    let blockStart = bed
    for (let w = 0; w < wakings; w++) {
      const wakeAt = at(addDays(k, 1), w === 0 ? 0 : 3, int(0, 50)) // ~00:xx, ~03:xx
      const gap = int(10, 35)
      sleep(blockStart, wakeAt)
      if (w === 0) nurse(plus(wakeAt, 3), nextSide(), int(6, 12))
      blockStart = plus(wakeAt, gap)
    }
    sleep(blockStart, nextWake)
  })

  // Keep only what has already happened.
  const t = now.toISOString()
  return out.filter((e) => e.start <= t && (e.end === null || e.end <= t))
}

/** Settings → "Load sample week": replaces all events. */
export function loadSampleWeek(babyId: string) {
  replaceEvents(sampleEvents(babyId))
}

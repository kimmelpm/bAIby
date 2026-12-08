// Runs with TZ=UTC (vite.config) to prove the maths uses Asia/Jerusalem, not the machine clock.
import { describe, expect, it } from 'vitest'
import type { BabyEvent, DiaperKind, Side } from '../types'
import { addDays, at, fmtDuration } from '../lib/time'
import { dailySummary, weeklyReport } from './report'

const D = '2026-12-02' // a Wednesday; day runs Wed 07:00 → Thu 07:00
const N = addDays(D, 1)
const NOW = at('2026-12-10', 12) // well after the test week
let n = 0
const base = () => ({ id: `e${++n}`, babyId: 'b', createdAt: '', updatedAt: '' })
const iso = (day: string, h: number, m = 0) => at(day, h, m).toISOString()

function sleep(sd: string, sh: number, sm: number, ed?: string, eh?: number, em = 0): BabyEvent {
  return { ...base(), type: 'sleep', start: iso(sd, sh, sm), end: ed ? iso(ed, eh!, em) : null, details: {} }
}
function nurse(h: number, m: number, mins: number, side: Side = 'left', timed = true): BabyEvent {
  const start = iso(D, h, m)
  const end = new Date(Date.parse(start) + mins * 60_000).toISOString()
  const secs = timed ? mins * 60 : 0
  return { ...base(), type: 'nursing', start, end, details: { side, leftSeconds: secs, rightSeconds: 0 } }
}
function diaper(h: number, kind: DiaperKind): BabyEvent {
  return { ...base(), type: 'diaper', start: iso(D, h), end: null, details: { kind } }
}
const dur = fmtDuration

describe('night / nap split', () => {
  const events = [
    sleep(D, 9, 30, D, 10, 30), // nap 1h
    sleep(D, 13, 0, D, 14, 30), // nap 1h 30m
    sleep(D, 19, 30, N, 2, 0), // night 6h 30m
    sleep(N, 2, 30, N, 6, 30), // night 4h
  ]
  const s = dailySummary(events, D, NOW)

  it('classifies naps and night sleep and sums them', () => {
    expect(s.naps).toHaveLength(2)
    expect(dur(s.daySleepMs)).toBe('2h 30m')
    expect(dur(s.nightSleepMs)).toBe('10h 30m')
    expect(dur(s.totalSleepMs)).toBe('13h 0m')
  })
  it('finds bedtime, wake time and one night waking', () => {
    expect(s.bedtime).toBe(iso(D, 19, 30))
    expect(s.wakeTime).toBe(iso(N, 6, 30))
    expect(s.nightWakings).toBe(1)
    expect(s.flags).toEqual([])
  })
  it('a sleep starting 18:30 is a nap even if it runs past 19:00', () => {
    const t = dailySummary([sleep(D, 18, 30, D, 19, 30)], D, NOW)
    expect(t.naps).toHaveLength(1)
    expect(dur(t.daySleepMs)).toBe('1h 0m')
    expect(t.nightSleepMs).toBe(0)
    expect(t.bedtime).toBeNull()
  })
})

describe('midnight and 07:00 crossing', () => {
  it('a sleep across midnight stays whole in one day', () => {
    const s = dailySummary([sleep(D, 20, 0, N, 5, 0)], D, NOW)
    expect(dur(s.nightSleepMs)).toBe('9h 0m')
    expect(s.nightWakings).toBe(0)
    expect(s.timeline).toEqual([{ from: 13 * 60, to: 22 * 60, night: true }]) // minutes from 07:00
  })
  it('a sleep across 07:00 is split between the two days', () => {
    const events = [sleep(D, 19, 0, N, 7, 45)]
    const wed = dailySummary(events, D, NOW)
    const thu = dailySummary(events, N, NOW)
    expect(dur(wed.nightSleepMs)).toBe('12h 0m')
    expect(wed.wakeTime).toBe(iso(N, 7, 45)) // real wake time, not cut at 07:00
    expect(wed.timeline).toEqual([{ from: 12 * 60, to: 24 * 60, night: true }])
    expect(dur(thu.nightSleepMs)).toBe('45m') // the overflow lands in Thursday
    expect(thu.naps).toHaveLength(0)
    expect(thu.bedtime).toBeNull()
    expect(thu.timeline).toEqual([{ from: 0, to: 45, night: true }])
  })
  it('an early-morning sleep (05:00–08:00) belongs to the previous night, split at 07:00', () => {
    const events = [sleep(N, 5, 0, N, 8, 0)]
    expect(dur(dailySummary(events, D, NOW).nightSleepMs)).toBe('2h 0m')
    expect(dur(dailySummary(events, N, NOW).nightSleepMs)).toBe('1h 0m')
  })
})

describe('missing end time', () => {
  const events = [sleep(D, 9, 0, D, 10, 0), sleep(D, 21, 10), sleep(N, 1, 0, N, 6, 0)]
  const s = dailySummary(events, D, NOW)
  it('is not counted, and is flagged', () => {
    expect(s.flags).toEqual(['Sleep from 21:10 has no end'])
    expect(dur(s.nightSleepMs)).toBe('5h 0m')
    expect(dur(s.totalSleepMs)).toBe('6h 0m')
    expect(s.bedtime).toBe(iso(N, 1, 0)) // first *saved* night sleep
  })
  it('appears in the weekly flags with its day', () => {
    expect(weeklyReport(events, D, NOW).flags).toContain('Wed 2 Dec: Sleep from 21:10 has no end')
  })
  it('flags nursing with no end and leaves it out of feeds', () => {
    const open: BabyEvent = { ...base(), type: 'nursing', start: iso(D, 14, 10), end: null,
      details: { side: 'left', leftSeconds: 0, rightSeconds: 0, running: 'left', runningSince: iso(D, 14, 10) } }
    const t = dailySummary([open, nurse(10, 0, 15)], D, NOW)
    expect(t.feeds).toBe(1)
    expect(t.flags).toEqual(['Nursing from 14:10 has no end'])
  })
})

describe('night wakings', () => {
  it('counts gaps between night blocks; touching blocks are not a waking', () => {
    const events = [
      sleep(D, 19, 0, D, 23, 0),
      sleep(D, 23, 20, N, 1, 0), // gap 20m → waking
      sleep(N, 1, 0, N, 3, 0), // touching → no waking
      sleep(N, 3, 15, N, 6, 0), // gap 15m → waking
      sleep(D, 13, 0, D, 14, 0), // nap: ignored for wakings
    ]
    const s = dailySummary(events, D, NOW)
    expect(s.nightWakings).toBe(2)
    expect(s.wakeTime).toBe(iso(N, 6, 0))
  })
  it('flags overlapping sleeps', () => {
    const s = dailySummary([sleep(D, 13, 0, D, 14, 0), sleep(D, 13, 30, D, 14, 30)], D, NOW)
    expect(s.flags).toEqual(['Sleeps overlap at 13:30'])
  })
})

describe('feeds and diapers', () => {
  it('uses timer seconds, or end − start when entered by hand', () => {
    const s = dailySummary([nurse(6, 50, 15), nurse(11, 0, 12, 'right', false), nurse(15, 0, 10, 'both')], D, NOW)
    // 06:50 is before 07:00 → belongs to the previous day
    expect(s.feeds).toBe(2)
    expect(dur(s.nursingMs)).toBe('22m')
  })
  it('counts diapers by type', () => {
    const s = dailySummary([diaper(8, 'wet'), diaper(12, 'mixed'), diaper(16, 'wet'), diaper(18, 'dirty')], D, NOW)
    expect(s.diapers).toEqual({ wet: 2, dirty: 1, mixed: 1, clean: 0 })
    expect(s.diaperTotal).toBe(4)
  })
})

describe('weekly averages', () => {
  it('average over finished days with data only', () => {
    const events = [sleep(D, 9, 0, D, 11, 0), sleep(addDays(D, 2), 9, 0, addDays(D, 2), 10, 0)]
    const w = weeklyReport(events, D, NOW)
    expect(w.days).toHaveLength(7)
    expect(w.countedDays).toBe(2)
    expect(dur(w.averages.totalSleepMs)).toBe('1h 30m')
    expect(w.averages.naps).toBe(1)
  })
  it('leaves out the day still in progress and says so', () => {
    const events = [sleep(D, 9, 0, D, 11, 0)]
    const w = weeklyReport(events, D, at(D, 12))
    expect(w.countedDays).toBe(0)
    expect(w.flags).toContain('Wed 2 Dec: day not finished yet, left out of averages')
  })
})

describe('sample week through the report', async () => {
  const { sampleEvents } = await import('../storage/sampleData')
  const now = at('2026-12-07', 16, 0)
  const w = weeklyReport(sampleEvents('b', now), '2026-11-30', now)
  it('flags the one missing end and gives believable averages', () => {
    expect(w.flags.filter((f) => f.includes('has no end'))).toHaveLength(1)
    expect(w.countedDays).toBe(7)
    expect(w.averages.totalSleepMs / 3_600_000).toBeGreaterThan(11)
    expect(w.averages.totalSleepMs / 3_600_000).toBeLessThan(15)
  })
})

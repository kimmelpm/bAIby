// All report maths. Pure: takes events, returns numbers. No storage, no React, no guesses.
//
// Rules
// - A "day" runs 07:00 → 07:00 next morning (Asia/Jerusalem). Night window is 19:00 → 07:00.
// - A sleep is night sleep if it STARTS in the night window, otherwise a nap.
// - Sleep minutes are clipped to the day window: a sleep crossing 07:00 is split between
//   the two days (keeping its night/nap type). Crossing midnight needs no split: it is inside one day.
// - Bedtime = start of the first night sleep that starts in this day's night window.
//   Wake time = end of the last of those night sleeps (may be after 07:00).
// - Night wakings = gaps (≥ 1 min) between those night sleep blocks.
// - Sleep or nursing with no end is not counted; it is listed as a flag.
import type { BabyEvent, DiaperKind, NursingEvent } from '../types'
import { addDays, dayBounds, fmtDay, fmtTime, parts } from '../lib/time'

const MIN = 60_000
const DAY_MIN = 24 * 60

export interface Nap { start: string; end: string; ms: number }
/** Sleep block on the 07:00 → 07:00 bar, in minutes from 07:00 (0–1440). */
export interface Block { from: number; to: number; night: boolean }

export interface DailySummary {
  day: string // 'YYYY-MM-DD' of the 07:00 start
  totalSleepMs: number
  nightSleepMs: number
  daySleepMs: number
  naps: Nap[]
  bedtime: string | null // ISO
  wakeTime: string | null // ISO
  nightWakings: number
  feeds: number
  nursingMs: number
  diapers: Record<DiaperKind, number>
  diaperTotal: number
  flags: string[]
  timeline: Block[]
  hasData: boolean // any saved event touches this day
  inProgress: boolean // `now` is inside this day
}

export const isNightStart = (iso: string) => {
  const h = parts(iso).h
  return h >= 19 || h < 7
}

const ms = (iso: string) => Date.parse(iso)

/** Nursing length: sum of the timers, or end − start when entered by hand. */
export function nursingMs(e: NursingEvent): number {
  const secs = e.details.leftSeconds + e.details.rightSeconds
  if (secs > 0) return secs * 1000
  return e.end ? ms(e.end) - ms(e.start) : 0
}

export function dailySummary(events: BabyEvent[], day: string, now: Date = new Date()): DailySummary {
  const [d0, d1] = dayBounds(day).map((d) => d.getTime())
  const nightFrom = d0 + 12 * 60 * MIN // 19:00 (Israel changes clocks at 02:00, never between 07 and 19)
  const inDay = (iso: string) => ms(iso) >= d0 && ms(iso) < d1
  const flags: string[] = []

  // --- Sleep ---
  const sleeps = events.filter((e) => e.type === 'sleep').sort((a, b) => a.start.localeCompare(b.start))
  const done = sleeps.filter((e) => e.end && ms(e.end) > ms(e.start))
  for (const e of sleeps) if (!e.end && inDay(e.start)) flags.push(`Sleep from ${fmtTime(e.start)} has no end`)
  for (let i = 1; i < done.length; i++) {
    const prev = done[i - 1], cur = done[i]
    if (inDay(cur.start) && ms(cur.start) < ms(prev.end!)) flags.push(`Sleeps overlap at ${fmtTime(cur.start)}`)
  }

  let nightSleepMs = 0, daySleepMs = 0
  const timeline: Block[] = []
  for (const e of done) {
    const from = Math.max(ms(e.start), d0), to = Math.min(ms(e.end!), d1)
    if (to <= from) continue
    const night = isNightStart(e.start)
    if (night) nightSleepMs += to - from
    else daySleepMs += to - from
    timeline.push({ from: Math.round((from - d0) / MIN), to: Math.min(DAY_MIN, Math.round((to - d0) / MIN)), night })
  }

  const naps: Nap[] = done
    .filter((e) => inDay(e.start) && !isNightStart(e.start))
    .map((e) => ({ start: e.start, end: e.end!, ms: ms(e.end!) - ms(e.start) }))

  // This day's night: sleeps that start between 19:00 and 07:00 next morning.
  const night = done.filter((e) => ms(e.start) >= nightFrom && ms(e.start) < d1 && isNightStart(e.start))
  let nightWakings = 0
  for (let i = 1; i < night.length; i++) if (ms(night[i].start) - ms(night[i - 1].end!) >= MIN) nightWakings++
  const bedtime = night[0]?.start ?? null
  const wakeTime = night.length ? night.reduce((a, e) => (e.end! > a ? e.end! : a), night[0].end!) : null

  // --- Nursing ---
  const nursing = events.filter((e): e is NursingEvent => e.type === 'nursing' && inDay(e.start))
  let feeds = 0, nursingTotal = 0
  for (const e of nursing) {
    if (!e.end) { flags.push(`Nursing from ${fmtTime(e.start)} has no end`); continue }
    feeds++
    nursingTotal += nursingMs(e)
  }

  // --- Diapers ---
  const diapers: Record<DiaperKind, number> = { wet: 0, dirty: 0, mixed: 0, clean: 0 }
  for (const e of events) if (e.type === 'diaper' && inDay(e.start)) diapers[e.details.kind]++
  const diaperTotal = Object.values(diapers).reduce((a, b) => a + b, 0)

  const t = now.getTime()
  return {
    day,
    totalSleepMs: nightSleepMs + daySleepMs,
    nightSleepMs,
    daySleepMs,
    naps,
    bedtime,
    wakeTime,
    nightWakings,
    feeds,
    nursingMs: nursingTotal,
    diapers,
    diaperTotal,
    flags,
    timeline: timeline.sort((a, b) => a.from - b.from),
    hasData: timeline.length > 0 || events.some((e) => inDay(e.start)),
    inProgress: t >= d0 && t < d1,
  }
}

export interface WeeklyReport {
  days: DailySummary[]
  /** Averages over `countedDays`: finished days that have data. */
  averages: {
    totalSleepMs: number
    nightSleepMs: number
    daySleepMs: number
    naps: number
    nightWakings: number
    feeds: number
    diapers: number
  }
  countedDays: number
  flags: string[] // prefixed with the day, e.g. "Wed 3 Dec: Sleep from 13:12 has no end"
}

export function weeklyReport(events: BabyEvent[], firstDay: string, now: Date = new Date()): WeeklyReport {
  const days = Array.from({ length: 7 }, (_, i) => dailySummary(events, addDays(firstDay, i), now))
  const counted = days.filter((d) => d.hasData && !d.inProgress)
  const avg = (f: (d: DailySummary) => number) =>
    counted.length ? counted.reduce((a, d) => a + f(d), 0) / counted.length : 0
  return {
    days,
    averages: {
      totalSleepMs: avg((d) => d.totalSleepMs),
      nightSleepMs: avg((d) => d.nightSleepMs),
      daySleepMs: avg((d) => d.daySleepMs),
      naps: avg((d) => d.naps.length),
      nightWakings: avg((d) => d.nightWakings),
      feeds: avg((d) => d.feeds),
      diapers: avg((d) => d.diaperTotal),
    },
    countedDays: counted.length,
    flags: days.flatMap((d) => [
      ...d.flags.map((f) => `${fmtDay(d.day)}: ${f}`),
      ...(d.inProgress ? [`${fmtDay(d.day)}: day not finished yet, left out of averages`] : []),
    ]),
  }
}

export interface MorningWake { at: string; sleepId: string; nightMs: number }

/**
 * The wake-up that starts a day: end of the night that began the evening before
 * (sleeps starting in the 19:00 → 07:00 window ending at this day's 07:00).
 * Null when that night has no sleep, or a block of it has no end yet (still asleep or forgotten).
 */
export function morningWake(events: BabyEvent[], day: string): MorningWake | null {
  const prev = dayBounds(addDays(day, -1))[0].getTime()
  const from = prev + 12 * 60 * MIN, to = dayBounds(day)[0].getTime()
  const night = events.filter((e) => e.type === 'sleep' && ms(e.start) >= from && ms(e.start) < to && isNightStart(e.start))
  if (!night.length || night.some((e) => !e.end)) return null
  const last = night.reduce((a, e) => (e.end! > a.end! ? e : a))
  return { at: last.end!, sleepId: last.id, nightMs: night.reduce((a, e) => a + ms(e.end!) - ms(e.start), 0) }
}

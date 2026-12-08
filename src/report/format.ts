// Text for the weekly report, shared by the screen preview and the PDF so both always match.
import type { BabyEvent } from '../types'
import { addDays, dayBounds, fmtDay, fmtDuration, fmtTime } from '../lib/time'
import { isNightStart, morningWake, nursingMs, type DailySummary, type WeeklyReport } from './report'

export const WEEK_COLUMNS = ['Date', 'Bedtime', 'Night wakings', 'Wake time', 'Night sleep', 'Naps', 'Day sleep', 'Total sleep', 'Feeds', 'Diapers']

const one = (n: number) => (Math.round(n * 10) / 10).toFixed(1)

/** '30 Nov – 6 Dec 2026' */
export function weekTitle(firstDay: string): string {
  const last = addDays(firstDay, 6)
  return `${fmtDay(firstDay, { day: 'numeric', month: 'short' })} – ${fmtDay(last, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

/** One table row per day. Empty days show dashes, never zeros that look like data. */
export function dayRow(d: DailySummary): string[] {
  const date = fmtDay(d.day)
  if (!d.hasData) return [date, '-', '-', '-', '-', '-', '-', '-', '-', '-']
  const hasNight = d.bedtime !== null
  return [
    date + (d.inProgress ? ' *' : ''),
    hasNight ? fmtTime(d.bedtime!) : '-',
    hasNight ? String(d.nightWakings) : '-',
    d.wakeTime ? fmtTime(d.wakeTime) : '-',
    fmtDuration(d.nightSleepMs),
    String(d.naps.length),
    fmtDuration(d.daySleepMs),
    fmtDuration(d.totalSleepMs),
    String(d.feeds),
    String(d.diaperTotal),
  ]
}

/** "Week at a glance" tiles: [label, value]. */
export function glance(w: WeeklyReport): [string, string][] {
  const a = w.averages
  if (!w.countedDays) return []
  return [
    ['Total sleep', fmtDuration(a.totalSleepMs)],
    ['Night sleep', fmtDuration(a.nightSleepMs)],
    ['Day sleep', fmtDuration(a.daySleepMs)],
    ['Naps', one(a.naps)],
    ['Night wakings', one(a.nightWakings)],
    ['Feeds', one(a.feeds)],
    ['Diapers', one(a.diapers)],
  ]
}

export const glanceNote = (w: WeeklyReport) =>
  w.countedDays
    ? `Average per day over ${w.countedDays} ${w.countedDays === 1 ? 'day' : 'days'} with data. A day runs 07:00 to 07:00; night is 19:00 to 07:00.`
    : 'No finished days with data in this week.'

// ---- Daily report (screen + PDF) ----

/** 'Tue 1 Dec 07:00 to Wed 2 Dec 07:00' (plain text: the PDF font has no arrow) */
export const dayRange = (day: string) => `${fmtDay(day)} 07:00 to ${fmtDay(addDays(day, 1))} 07:00`

/** Summary tiles for one day: [label, value]. */
export function dayGlance(d: DailySummary): [string, string][] {
  const diapers = (['wet', 'dirty', 'mixed', 'clean'] as const).filter((k) => d.diapers[k]).map((k) => `${d.diapers[k]} ${k}`)
  return [
    ['Total sleep', fmtDuration(d.totalSleepMs)],
    ['Night sleep', fmtDuration(d.nightSleepMs)],
    ['Day sleep', fmtDuration(d.daySleepMs)],
    ['Bedtime', d.bedtime ? fmtTime(d.bedtime) : '-'],
    ['Wake time', d.wakeTime ? fmtTime(d.wakeTime) : '-'],
    ['Night wakings', d.bedtime ? String(d.nightWakings) : '-'],
    ['Feeds', `${d.feeds} (${fmtDuration(d.nursingMs)})`],
    ['Diapers', diapers.join(', ') || '0'],
  ]
}

/** The morning wake-up, then every event that starts in the day, oldest first: [time, event, details]. */
export function dayLog(events: BabyEvent[], day: string): string[][] {
  const [from, to] = dayBounds(day).map((d) => d.toISOString())
  const noEnd = 'no end time, not counted'
  const wake = morningWake(events, day)
  const first = wake ? [[fmtTime(wake.at), 'Woke up', `end of night sleep (${fmtDuration(wake.nightMs)})`]] : []
  return first.concat(events
    .filter((e) => e.start >= from && e.start < to)
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((e) => {
      const time = fmtTime(e.start)
      switch (e.type) {
        case 'sleep':
          return [time, isNightStart(e.start) ? 'Night sleep' : 'Nap',
            e.end ? `until ${fmtTime(e.end)}, ${fmtDuration(Date.parse(e.end) - Date.parse(e.start))}` : noEnd]
        case 'nursing':
          return [time, 'Nursing', e.end ? `${fmtDuration(nursingMs(e))}, ${e.details.side}` : noEnd]
        case 'diaper':
          return [time, 'Diaper', e.details.kind[0].toUpperCase() + e.details.kind.slice(1)]
      }
    }))
}

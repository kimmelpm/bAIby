// Text for the weekly report, shared by the screen preview and the PDF so both always match.
import { addDays, fmtDay, fmtDuration, fmtTime } from '../lib/time'
import type { DailySummary, WeeklyReport } from './report'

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

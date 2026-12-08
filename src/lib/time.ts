// All wall-clock maths happens in Asia/Jerusalem, whatever the device timezone is.
export const TZ = 'Asia/Jerusalem'

const MIN = 60_000
const fmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

export interface Parts { y: number; m: number; d: number; h: number; min: number }

/** Wall-clock parts of an instant in Jerusalem. */
export function parts(date: Date | string): Parts {
  const p: Record<string, number> = {}
  for (const { type, value } of fmt.formatToParts(new Date(date))) p[type] = Number(value)
  return { y: p.year, m: p.month, d: p.day, h: p.hour, min: p.minute }
}

/** Jerusalem's UTC offset (ms) at instant t. Offsets are whole minutes. */
function offsetMs(t: number): number {
  const p = parts(new Date(t))
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min) - (t - (t % MIN))
}

/** The instant of a Jerusalem wall-clock time. Day/hour overflow is allowed (d+1, h=31 …). */
export function zoned(y: number, m: number, d: number, h = 0, min = 0): Date {
  const guess = Date.UTC(y, m - 1, d, h, min)
  let t = guess - offsetMs(guess)
  const off2 = offsetMs(t)
  if (guess - off2 !== t) t = guess - off2
  return new Date(t)
}

const pad = (n: number) => String(n).padStart(2, '0')

/** 'YYYY-MM-DD' of the Jerusalem calendar date. */
export function dateKey(date: Date | string): string {
  const p = parts(date)
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}

/** Instant of HH:MM on a given date key (Jerusalem). */
export function at(key: string, h: number, min = 0): Date {
  const [y, m, d] = key.split('-').map(Number)
  return zoned(y, m, d, h, min)
}

/** '14:05' */
export function fmtTime(date: Date | string): string {
  const p = parts(date)
  return `${pad(p.h)}:${pad(p.min)}`
}

/** 'Mon 3 Dec' style label for a date key. */
export function fmtDay(key: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }): string {
  const [y, m, d] = key.split('-').map(Number)
  return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d, 12)))
}

/** '7h 41m', '26m', '0m' */
export function fmtDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / MIN))
  const h = Math.floor(total / 60)
  const m = total % 60
  return h ? `${h}h ${m}m` : `${m}m`
}

/** '7m ago', '1h 48m ago', 'just now' */
export function fmtAgo(date: Date | string, now: Date = new Date()): string {
  const ms = now.getTime() - new Date(date).getTime()
  if (ms < MIN) return 'just now'
  return `${fmtDuration(ms)} ago`
}

/** Live timer text: '0:42' (m:ss) under an hour, '1:05:09' after. */
export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

/** '8 months, 17 days' from a 'YYYY-MM-DD' birthday. */
export function babyAge(birthday: string, now: Date = new Date()): string {
  const [by, bm, bd] = birthday.split('-').map(Number)
  const t = parts(now)
  let months = (t.y - by) * 12 + (t.m - bm)
  let days = t.d - bd
  if (days < 0) {
    months -= 1
    days += new Date(Date.UTC(t.y, t.m - 1, 0)).getUTCDate() // days in previous month
  }
  if (months < 0) return 'not born yet'
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
  if (months >= 24) return plural(Math.floor(months / 12), 'year')
  return months ? `${plural(months, 'month')}, ${plural(days, 'day')}` : plural(days, 'day')
}

/** ISO -> value for <input type="datetime-local"> in Jerusalem time. */
export function toInputValue(date: Date | string): string {
  const p = parts(date)
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.min)}`
}

/** <input type="datetime-local"> value (Jerusalem) -> ISO. */
export function fromInputValue(v: string): string {
  const [date, time] = v.split('T')
  const [h, min] = time.split(':').map(Number)
  return at(date, h, min).toISOString()
}

/** Day key of the 07:00 → 07:00 "day" that an instant falls in. */
export function currentDayKey(now: Date | string = new Date()): string {
  const k = dateKey(now)
  return parts(now).h < 7 ? addDays(k, -1) : k
}

/** [start, end) instants of a 07:00 → 07:00 day. */
export function dayBounds(key: string): [Date, Date] {
  return [at(key, 7), at(addDays(key, 1), 7)]
}

/** Big timer digits: '00:42:05'. */
export function fmtHMS(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map(pad).join(':')
}

/** 'Today, 14:31' / 'Yesterday, 21:10' / 'Mon 3 Dec, 09:15' */
export function fmtWhen(date: Date | string, now: Date = new Date()): string {
  const k = dateKey(date)
  const today = dateKey(now)
  const day = k === today ? 'Today' : k === addDays(today, -1) ? 'Yesterday' : fmtDay(k)
  return `${day}, ${fmtTime(date)}`
}

import type { BabyEvent, EventType, NursingEvent, SleepEvent } from '../types'
import { uid } from '../storage/storage'
import { dayBounds, fmtDuration, fmtTime, parts } from './time'

const latestFirst = (a: BabyEvent, b: BabyEvent) => b.start.localeCompare(a.start)

/**
 * The running sleep timer, if any: the latest sleep (by start) with no end.
 * An older sleep without an end is a data gap (reported as a flag), not a timer.
 */
export function runningSleep(events: BabyEvent[]): SleepEvent | undefined {
  const last = events.filter((e): e is SleepEvent => e.type === 'sleep').sort(latestFirst)[0]
  return last && last.end === null ? last : undefined
}

/** A nursing session that is still open (a side timer running or paused, no end yet). */
export function runningNursing(events: BabyEvent[]): NursingEvent | undefined {
  const last = events.filter((e): e is NursingEvent => e.type === 'nursing').sort(latestFirst)[0]
  return last && last.end === null ? last : undefined
}

/** Latest event of a type. */
export function lastOfType(events: BabyEvent[], type: EventType): BabyEvent | undefined {
  return events.filter((e) => e.type === type).sort(latestFirst)[0]
}

/** Events that start inside a 07:00 → 07:00 day, newest first. */
export function eventsOfDay(events: BabyEvent[], key: string): BabyEvent[] {
  const [from, to] = dayBounds(key).map((d) => d.toISOString())
  return events.filter((e) => e.start >= from && e.start < to).sort(latestFirst)
}

/** Seconds nursed so far, including a side timer that is running now. */
export function nursingSeconds(e: NursingEvent, now: Date = new Date()) {
  const d = e.details
  const live = d.running && d.runningSince ? Math.max(0, (now.getTime() - Date.parse(d.runningSince)) / 1000) : 0
  return {
    left: d.leftSeconds + (d.running === 'left' ? live : 0),
    right: d.rightSeconds + (d.running === 'right' ? live : 0),
  }
}

const isNightStart = (iso: string) => {
  const h = parts(iso).h
  return h >= 19 || h < 7
}
const dur = (a: string, b: string) => fmtDuration(Date.parse(b) - Date.parse(a))
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

/** Title and subtitle for the event lists ("Daytime sleep" / "26m, 14:05–14:31"). */
export function describe(e: BabyEvent, events: BabyEvent[]): { title: string; sub: string } {
  switch (e.type) {
    case 'sleep': {
      const title = isNightStart(e.start) ? 'Night sleep' : 'Daytime sleep'
      if (e.end) return { title, sub: `${dur(e.start, e.end)}, ${fmtTime(e.start)}–${fmtTime(e.end)}` }
      if (runningSleep(events)?.id === e.id) return { title: 'Sleeping now', sub: `since ${fmtTime(e.start)}` }
      return { title, sub: `${fmtTime(e.start)}, no end time` }
    }
    case 'nursing': {
      if (!e.end) return { title: 'Nursing now', sub: `since ${fmtTime(e.start)}` }
      const secs = e.details.leftSeconds + e.details.rightSeconds
      const ms = secs > 0 ? secs * 1000 : Date.parse(e.end) - Date.parse(e.start)
      return { title: 'Nursing', sub: `${fmtTime(e.start)}, ${fmtDuration(ms)}, ${e.details.side}` }
    }
    case 'diaper':
      return { title: `${cap(e.details.kind)} diaper`, sub: fmtTime(e.start) }
  }
}

/** New event with fresh id and timestamps (not saved). */
export function makeEvent<T extends BabyEvent>(fields: Omit<T, 'id' | 'createdAt' | 'updatedAt'>): T {
  const now = new Date().toISOString()
  return { ...fields, id: uid(), createdAt: now, updatedAt: now } as T
}

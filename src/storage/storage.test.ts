import { describe, expect, it } from 'vitest'
import { at, babyAge, fmtAgo, fmtDuration, fmtTime, fromInputValue, toInputValue } from '../lib/time'
import { runningSleep } from '../lib/events'
import { clearAll, deleteEvent, listEvents, saveBaby, getBaby, saveEvent, replaceEvents } from './storage'
import { sampleEvents } from './sampleData'

describe('time helpers (Asia/Jerusalem, test runs in UTC)', () => {
  it('converts wall time both ways, summer and winter', () => {
    expect(at('2026-12-07', 14, 5).toISOString()).toBe('2026-12-07T12:05:00.000Z') // UTC+2
    expect(at('2026-07-07', 14, 5).toISOString()).toBe('2026-07-07T11:05:00.000Z') // UTC+3
    expect(fmtTime('2026-12-07T12:05:00.000Z')).toBe('14:05')
    expect(fromInputValue(toInputValue('2026-12-07T21:30:00.000Z'))).toBe('2026-12-07T21:30:00.000Z')
  })
  it('formats durations, ago and age', () => {
    expect(fmtDuration((7 * 60 + 41) * 60_000)).toBe('7h 41m')
    expect(fmtDuration(26 * 60_000)).toBe('26m')
    expect(fmtAgo(at('2026-12-07', 12, 32), at('2026-12-07', 14, 20))).toBe('1h 48m ago')
    expect(babyAge('2026-03-20', at('2026-12-07', 12))).toBe('8 months, 17 days')
  })
})

describe('storage', () => {
  it('saves baby and events, edits and deletes', () => {
    clearAll()
    saveBaby({ id: 'b1', name: 'Noa', birthday: '2026-03-20', sex: 'girl' })
    expect(getBaby()?.name).toBe('Noa')
    const e = saveEvent({ id: 'e1', babyId: 'b1', type: 'diaper', start: '2026-12-07T10:00:00Z', end: null,
      details: { kind: 'wet' }, createdAt: '', updatedAt: '' })
    saveEvent({ ...e, details: { kind: 'mixed' } } as typeof e)
    expect(listEvents()).toHaveLength(1)
    expect(listEvents()[0].details).toEqual({ kind: 'mixed' })
    deleteEvent('e1')
    expect(listEvents()).toHaveLength(0)
  })
})

describe('sample week', () => {
  const now = at('2026-12-07', 14, 40)
  const events = sampleEvents('b1', now)
  it('fills 7 full days plus today, nothing in the future', () => {
    const t = now.toISOString()
    expect(events.every((e) => e.start <= t && (e.end === null || e.end <= t))).toBe(true)
    expect(events.some((e) => e.start < at('2026-11-30', 12).toISOString())).toBe(true)
    expect(events.filter((e) => e.type === 'nursing').length).toBeGreaterThan(30)
  })
  it('has exactly one sleep with no end, and it is not a running timer', () => {
    expect(events.filter((e) => e.type === 'sleep' && e.end === null)).toHaveLength(1)
    replaceEvents(events)
    expect(runningSleep(listEvents())).toBeUndefined()
  })
})

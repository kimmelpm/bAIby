import { describe, expect, it } from 'vitest'
import type { BabyEvent } from '../types'
import { at, fmtTime } from '../lib/time'
import { parseSpeech, tokenize } from './parse'

const NOW = at('2026-12-08', 16, 48) // Jerusalem
const show = (text: string, events: BabyEvent[] = [], now = NOW) =>
  parseSpeech(text, now, events).map((d) => ({
    type: d.type, action: d.action,
    start: d.start && fmtTime(d.start), end: d.end && fmtTime(d.end),
    ...(d.side && { side: d.side }), ...(d.kind && { kind: d.kind }), ...(d.problem && { problem: d.problem }),
  }))

describe('tokenize', () => {
  it('turns spoken clock times and lengths into tokens', () => {
    expect(tokenize('three thirty')).toBe('#t3_30_#')
    expect(tokenize('ten to four')).toBe('#t3_50_#')
    expect(tokenize('ten to one')).toBe('#t12_50_#')
    expect(tokenize('quarter past seven')).toBe('#t7_15_#')
    expect(tokenize('half past 2')).toBe('#t2_30_#')
    expect(tokenize('at 4pm')).toBe('at #t4_0_pm#')
    expect(tokenize('at four')).toBe('at #t4_0_#')
    expect(tokenize('at 15:05')).toBe('at #t15_5_#')
    expect(tokenize('twelve oh five')).toBe('#t12_5_#')
    expect(tokenize('for twenty five minutes')).toBe('for #d25#')
    expect(tokenize('an hour and a half')).toBe('#d90#')
    expect(tokenize('half an hour ago')).toBe('#a30#')
    expect(tokenize('1 hour 10 minutes')).toBe('#d70#')
  })
})

describe('parseSpeech', () => {
  it('splits the example from the mock into three events', () => {
    expect(show("She nursed about fifteen minutes on the left side at three thirty, had a wet diaper at ten to four, and she's been sleeping since ten past four.")).toEqual([
      { type: 'nursing', action: 'add', start: '15:30', end: '15:45', side: 'left' },
      { type: 'diaper', action: 'add', start: '15:50', end: null, kind: 'wet' },
      { type: 'sleep', action: 'startTimer', start: '16:10', end: null },
    ])
  })

  it('reads a time as the latest one that has already happened', () => {
    expect(show('wet diaper at 5')[0].start).toBe('05:00') // 17:00 has not happened yet at 16:48
    expect(show('wet diaper at 4')[0].start).toBe('16:00')
    expect(show('wet diaper at 9 pm')[0].start).toBe('21:00') // yesterday
  })

  it('reads ranges, ends and lengths', () => {
    expect(show('she napped from one to two fifteen')).toEqual([{ type: 'sleep', action: 'add', start: '13:00', end: '14:15' }])
    expect(show('nap between 12:20 and 1:50')).toEqual([{ type: 'sleep', action: 'add', start: '12:20', end: '13:50' }])
    expect(show('she slept for 40 minutes at 1')).toEqual([{ type: 'sleep', action: 'add', start: '13:00', end: '13:40' }])
    expect(show('nursed both sides for 20 minutes until 2')).toEqual([{ type: 'nursing', action: 'add', start: '13:40', end: '14:00', side: 'both' }])
    expect(show('fed on the right 10 minutes ago for 12 minutes')).toEqual([{ type: 'nursing', action: 'add', start: '16:38', end: '16:50', side: 'right' }])
  })

  it('reads diaper kinds', () => {
    expect(show('poopy diaper at 2, then a wet and dirty one at 3:10').map((d) => d.kind)).toEqual(['dirty', 'mixed'])
    expect(show('changed a clean diaper just now')[0]).toEqual({ type: 'diaper', action: 'add', start: '16:48', end: null, kind: 'clean' })
  })

  it('does not guess what was not said', () => {
    expect(show('changed her diaper at 2')[0].problem).toBe('Pick the diaper type')
    expect(show('she nursed at 2 on the left')[0].problem).toBe('Add how long')
    expect(show('she nursed at 2 for 10 minutes')[0].problem).toBe('Pick the side')
    expect(show('she napped at 1')[0].problem).toBe('Add when the sleep ended')
    expect(show('the weather is nice')).toEqual([])
  })

  it('starts and stops the sleep timer', () => {
    const running: BabyEvent = { id: 's', babyId: 'b', type: 'sleep', start: at('2026-12-08', 15, 0).toISOString(), end: null, details: {}, createdAt: '', updatedAt: '' }
    expect(show('she woke up at 4:30', [running])).toEqual([{ type: 'sleep', action: 'stopTimer', start: '15:00', end: '16:30' }])
    expect(show('she woke up at 4:30')[0].problem).toBe('No sleep timer running to stop')
    expect(show('she fell asleep at 4:40', [running])[0].problem).toBe('A sleep timer is already running')
    expect(show('she is sleeping now')).toEqual([{ type: 'sleep', action: 'startTimer', start: '16:48', end: null }])
  })

  it('crosses midnight', () => {
    const morning = at('2026-12-08', 7, 30)
    expect(show('night sleep from 7:15 pm to 6:40', [], morning)).toEqual([{ type: 'sleep', action: 'add', start: '19:15', end: '06:40' }])
  })
})

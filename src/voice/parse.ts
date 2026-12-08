// Turns what the parent said ("she nursed about fifteen minutes on the left side at three thirty,
// had a wet diaper at ten to four, and she's been sleeping since ten past four") into draft events.
// Pure and rule-based: no AI and no guessing. Whatever was not said is left for the parent to fill in
// (the draft gets a `problem` and is not ticked).
import type { BabyEvent, DiaperKind, EventType, Side } from '../types'
import { addDays, at, dateKey } from '../lib/time'

export interface Draft {
  key: number
  type: EventType
  /** add = a finished event; startTimer = a sleep still going (end null); stopTimer = end the running sleep. */
  action: 'add' | 'startTimer' | 'stopTimer'
  start: string | null // ISO
  end: string | null // ISO
  side?: Side // nursing; undefined until said or picked
  kind?: DiaperKind // diaper; undefined until said or picked
  targetId?: string // stopTimer: the running sleep
  problem?: string // what is missing; the draft cannot be added until it is fixed
}

const MIN = 60_000

// ---------- 1. Words → tokens ----------
// Times become #tH_M_ampm#, lengths #dMINUTES#, "N minutes ago" #aMINUTES#.

const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50 }
const PREP = '(?:at|since|from|until|till|til|to|by|around|about|after|before|approximately|roughly)'

function numbersToDigits(s: string): string {
  const unit = UNITS.slice(1, 10).join('|')
  s = s.replace(new RegExp(`\\b(${Object.keys(TENS).join('|')}) (${unit})\\b`, 'g'),
    (_, t, u) => String(TENS[t] + UNITS.indexOf(u)))
  s = s.replace(new RegExp(`\\b(${Object.keys(TENS).join('|')})\\b`, 'g'), (_, t) => String(TENS[t]))
  s = s.replace(new RegExp(`\\b(${UNITS.join('|')})\\b`, 'g'), (_, u) => String(UNITS.indexOf(u)))
  return s.replace(/\b(\d{1,2}) oh (\d)\b/g, '$1:0$2') // "twelve oh five"
}

const T = (h: number, m: number, ampm = '') => ` #t${h}_${m}_${ampm}# `
/** The hour before, on a 12-hour clock face: "ten to one" is 12:50. */
const prev = (h: number) => (h === 1 ? 12 : h === 0 ? 23 : h - 1)

export function tokenize(text: string): string {
  let s = ` ${text.toLowerCase().replace(/[’‘]/g, "'").replace(/(\w)-(\w)/g, '$1 $2')} `
  s = s.replace(/\b(a\.m\.|a m)\b/g, 'am').replace(/\b(p\.m\.|p m)\b/g, 'pm')
  // Phrases that would otherwise be split at "and"
  s = s.replace(/\b(left and right|right and left|both sides|each side|both breasts|both)\b/g, 'bothsides')
  s = s.replace(/\b(wet and (dirty|poopy|poop)|pee and poop|poop and pee|dirty and wet)\b/g, 'mixed')
  s = numbersToDigits(s)

  // Clock words that use "past" / "to" (before lengths, so "ten minutes to four" is a time)
  s = s.replace(/\bnoon\b/g, T(12, 0, 'pm')).replace(/\bmidnight\b/g, T(0, 0, '24'))
  s = s.replace(/\bhalf past (\d{1,2})\b/g, (_, h) => T(+h, 30))
  s = s.replace(/\b(?:a )?quarter past (\d{1,2})\b/g, (_, h) => T(+h, 15))
  s = s.replace(/\b(?:a )?quarter to (\d{1,2})\b/g, (_, h) => T(prev(+h), 45))
  s = s.replace(/\b(\d{1,2}) (?:minutes? )?past (\d{1,2})\b/g, (_, m, h) => T(+h, +m))
  s = s.replace(/(?<!(?:from|between) )\b(5|10|20|25) (?:minutes? )?to (\d{1,2})\b/g, (_, m, h) => T(prev(+h), 60 - m))

  // Lengths
  s = s.replace(/\b(?:an|a|1) (?:hour|hr) and a half\b|\b1 and a half (?:hours|hrs)\b|\b1\.5 (?:hours|hrs)\b/g, ' #d90# ')
  s = s.replace(/\b(\d+) and a half (?:hours|hrs)\b/g, (_, h) => ` #d${h * 60 + 30}# `)
  s = s.replace(/\bhalf (?:an )?hour\b/g, ' #d30# ')
  s = s.replace(/\b(?:a )?quarter (?:of an )?hour\b/g, ' #d15# ')
  s = s.replace(/\b(\d+) (?:hours?|hrs?) (?:and )?(\d+) ?(?:minutes?|mins?)\b/g, (_, h, m) => ` #d${h * 60 + +m}# `)
  s = s.replace(/\b(\d+) ?(?:hours?|hrs?|h)\b/g, (_, h) => ` #d${h * 60}# `)
  s = s.replace(/\b(?:an|a) (?:hour|hr)\b/g, ' #d60# ')
  s = s.replace(/\b(\d+) ?(?:minutes?|mins?|m)\b/g, (_, m) => ` #d${m}# `)
  s = s.replace(/#d(\d+)#\s+ago\b/g, ' #a$1# ').replace(/\b(?:just now|right now)\b/g, ' #a0# ')

  // Clock times: 3:30, 3 30, 15:30, 4pm, 4 o'clock, "at 4"
  s = s.replace(/\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b/g, (_, h, m, ap) => T(+h, +m, ap ?? (h.length === 2 && h[0] === '0' ? '24' : '')))
  s = s.replace(/\b(\d{1,2}) (\d{2})\s*(am|pm)?\b/g, (_, h, m, ap) => (+m < 60 ? T(+h, +m, ap ?? '') : _))
  s = s.replace(/\b(\d{1,2})\s*(am|pm)\b/g, (_, h, ap) => T(+h, 0, ap))
  s = s.replace(/\b(\d{1,2}) o'?clock\b/g, (_, h) => T(+h, 0))
  s = s.replace(new RegExp(`\\b(${PREP}) (\\d{1,2})\\b(?!\\.)`, 'g'), (_, p, h) => `${p}${T(+h, 0)}`)

  s = s.replace(/\bbetween (#t[\w-]*#) and (#t[\w-]*#)/g, 'from $1 to $2')
  return s.replace(/\s+/g, ' ').trim()
}

// ---------- 2. Split into clauses, one event each ----------

const KEYWORDS: [EventType, RegExp][] = [
  ['diaper', /\b(diapers?|nappy|nappies|poo\w*|pee\w*|wet|dirty|soiled|mixed|changed?|change)\b/],
  ['nursing', /\b(nurs\w*|breast\w*|fed|feed\w*|ate|eat\w*|latch\w*|boob\w*)\b/],
  ['sleep', /\b(sleep\w*|slept|asleep|nap\w*|woke|wake|waking|awake|bed|bedtime)\b/],
]

function typeOf(clause: string): EventType | null {
  let best: [EventType, number] | null = null
  for (const [type, re] of KEYWORDS) {
    const m = re.exec(clause)
    if (m && (type === 'diaper' || !best || m.index < best[1])) {
      if (type === 'diaper') return 'diaper'
      best = [type, m.index]
    }
  }
  return best?.[0] ?? null
}

/** Clauses with their event type. A clause without one ("for 15 minutes") joins the previous one. */
export function clauses(tokens: string): { type: EventType; text: string }[] {
  const out: { type: EventType | null; text: string }[] = []
  for (const raw of tokens.split(/[.;!?,]|\band\b|\bthen\b|\balso\b|\bplus\b/)) {
    const text = raw.trim()
    if (!text) continue
    const type = typeOf(text)
    if (!type && out.length) out[out.length - 1].text += ` ${text}`
    else out.push({ type, text })
  }
  // A leading clause without a type joins the next one
  for (let i = 0; i < out.length - 1; i++) {
    if (!out[i].type) { out[i + 1].text = `${out[i].text} ${out[i + 1].text}`; out.splice(i--, 1) }
  }
  return out.filter((c): c is { type: EventType; text: string } => c.type !== null)
}

// ---------- 3. Times → instants ----------

interface Clock { h: number; m: number; ampm: string; prep: string }

/** Hours a spoken time can mean: "3:30" → 03:30 or 15:30; "3pm" → 15:00; "15:30" → 15:30. */
function hoursOf(c: Clock): number[] {
  const h = ((c.h % 24) + 24) % 24
  if (c.ampm === 'am') return [h % 12]
  if (c.ampm === 'pm') return [(h % 12) + 12]
  if (c.ampm === '24' || h === 0 || h > 12) return [h]
  return [h % 12, (h % 12) + 12]
}

function candidates(c: Clock, now: Date): number[] {
  const today = dateKey(now)
  return [-1, 0, 1].flatMap((d) => hoursOf(c).map((h) => at(addDays(today, d), h, c.m).getTime()))
}

/** The latest meaning that is not in the future (2 min grace). */
function latestPast(c: Clock, now: Date): number | null {
  const ok = candidates(c, now).filter((t) => t <= now.getTime() + 2 * MIN)
  return ok.length ? Math.max(...ok) : null
}

/** The first meaning after `after` (an end time). */
function firstAfter(c: Clock, after: number, now: Date): number | null {
  const ok = candidates(c, now).filter((t) => t > after).sort((a, b) => a - b)
  return ok.find((t) => t <= now.getTime() + 2 * MIN) ?? ok[0] ?? null
}

// ---------- 4. One clause → one draft ----------

const START_PREPS = new Set(['at', 'since', 'from', 'around', 'about', 'by', 'after', 'approximately', 'roughly'])
const END_PREPS = new Set(['until', 'till', 'til', 'to', 'before'])
const FILLER = new Set(['about', 'around', 'approximately', 'roughly', 'like'])

function clocksIn(text: string): Clock[] {
  const out: Clock[] = []
  for (const m of text.matchAll(/#t(-?\d+)_(\d+)_([a-z0-9]*)#/g)) {
    const before = text.slice(0, m.index).trim().split(' ')
    let prep = ''
    for (let i = before.length - 1; i >= 0 && i >= before.length - 3; i--) {
      if (START_PREPS.has(before[i]) || END_PREPS.has(before[i])) { prep = before[i]; if (!FILLER.has(prep)) break }
      else if (!FILLER.has(before[i])) break
    }
    out.push({ h: +m[1], m: +m[2], ampm: m[3], prep })
  }
  return out
}

const iso = (t: number) => new Date(t).toISOString()

export function parseSpeech(text: string, now: Date = new Date(), events: BabyEvent[] = []): Draft[] {
  const nowT = now.getTime()
  const drafts: Draft[] = []
  let key = 0
  const last = latestSleep(events)
  let runningSleep: BabyEvent | undefined = last?.end === null ? last : undefined

  for (const { type, text: c } of clauses(tokenize(text))) {
    const clocks = clocksIn(c)
    const len = /#d(\d+)#/.exec(c)?.[1]
    const ago = /#a(\d+)#/.exec(c)?.[1]
    const lenMs = len ? +len * MIN : null

    // Start and end from what was said
    const startClock = clocks.find((k) => !END_PREPS.has(k.prep) || (k.prep === 'to' && clocks.length === 1 && !/\bfrom\b/.test(c)))
    const endClock = clocks.find((k) => k !== startClock && (END_PREPS.has(k.prep) || clocks.indexOf(k) > 0))
    let start = ago !== undefined ? nowT - +ago * MIN : startClock ? latestPast(startClock, now) : null
    let end = endClock ? (start !== null ? firstAfter(endClock, start, now) : latestPast(endClock, now)) : null
    const d: Draft = { key: key++, type, action: 'add', start: null, end: null }

    if (type === 'diaper') {
      d.start = iso(start ?? nowT)
      const kind: DiaperKind | undefined =
        /\bmixed\b/.test(c) ? 'mixed'
          : /\b(dirty|poo\w*|soiled)\b/.test(c) ? 'dirty'
            : /\b(clean|dry)\b/.test(c) ? 'clean'
              : /\b(wet|pee\w*)\b/.test(c) ? 'wet' : undefined
      d.kind = kind
    } else if (type === 'nursing') {
      d.side = /\bbothsides\b/.test(c) ? 'both' : /\bleft\b/.test(c) ? 'left' : /\bright\b/.test(c) ? 'right' : undefined
      if (start !== null && end === null && lenMs) end = start + lenMs
      else if (start === null && end !== null && lenMs) start = end - lenMs
      else if (start === null && end === null && lenMs) { end = nowT; start = nowT - lenMs }
      d.start = iso(start ?? nowT)
      d.end = end !== null ? iso(end) : null
    } else {
      const woke = /\b(woke|wake|waking|awake)\b/.test(c)
      const ongoing = /\b(still|now|been|is sleeping|sleeping|asleep|fell|went down|down for)\b/.test(c)
      if (woke && start !== null && end === null && !lenMs && !/\b(asleep|fell|from|since)\b/.test(c)) {
        // "woke up at 6:40": ends the running sleep
        d.action = 'stopTimer'
        d.end = iso(start)
        if (runningSleep && Date.parse(runningSleep.start) < start) {
          d.start = runningSleep.start
          d.targetId = runningSleep.id
          runningSleep = undefined
        }
      } else {
        if (start !== null && end === null && lenMs) end = start + lenMs
        else if (start === null && end !== null && lenMs) start = end - lenMs
        else if (start === null && end === null && lenMs) { end = nowT; start = nowT - lenMs }
        d.start = iso(start ?? nowT)
        d.end = end !== null ? iso(end) : null
        if (end === null && ongoing && !woke) d.action = 'startTimer'
      }
    }
    d.problem = check(d, events, now)
    drafts.push(d)
  }
  return drafts.sort((a, b) => (a.start ?? a.end ?? '').localeCompare(b.start ?? b.end ?? ''))
}

/** What still stops a draft from being added ('' = ready). Run again after each edit. */
export function check(d: Draft, events: BabyEvent[], now: Date = new Date()): string | undefined {
  const future = (t: string | null) => t !== null && Date.parse(t) > now.getTime() + 2 * MIN
  if (d.action === 'stopTimer') {
    if (!d.targetId) return 'No sleep timer running to stop'
  } else if (!d.start) return 'Add the time'
  if (d.type === 'diaper' && !d.kind) return 'Pick the diaper type'
  if (d.type === 'nursing' && !d.end) return 'Add how long'
  if (d.type === 'nursing' && !d.side) return 'Pick the side'
  if (d.type === 'sleep' && d.action === 'add' && !d.end) return 'Add when the sleep ended'
  if (d.action === 'startTimer' && latestSleep(events)?.end === null) return 'A sleep timer is already running'
  if (d.start && d.end && d.end <= d.start) return 'End is before start'
  if (future(d.start) || future(d.end)) return 'Time is in the future'
  return undefined
}

const latestSleep = (events: BabyEvent[]): BabyEvent | undefined =>
  events.filter((e) => e.type === 'sleep').sort((a, b) => b.start.localeCompare(a.start))[0]

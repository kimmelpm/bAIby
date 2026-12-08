import { useEffect, useRef, useState } from 'react'
import { Check, Mic, Pencil, Square, X } from 'lucide-react'
import type { Baby, BabyEvent, DiaperKind, Side } from '../types'
import { check, parseSpeech, type Draft } from '../voice/parse'
import { getListener, type ListenState } from '../voice/speech'
import { dateKey, fmtDuration, fmtTime, fmtWhen } from '../lib/time'
import { isNightStart } from '../report/report'
import { makeEvent } from '../lib/events'
import { getEvent, saveEvent } from '../storage/storage'
import { TimeField } from './TimeField'
import { TYPE } from './ui'

/** What "Undo" needs: events to delete and sleeps whose end to clear again. */
export interface VoiceUndo { added: string[]; stopped: string[] }

const BARS = [10, 22, 34, 18, 40, 26, 14, 36, 44, 24, 12, 30, 42, 20, 34, 16, 38, 28, 12, 32, 44, 22, 36, 18, 26, 40, 14, 30]

/**
 * Bottom sheet: listen (or type), then review the events found before adding them.
 * `starting` is the promise from listener.start(), called in the click that opened the sheet.
 */
export function VoiceSheet({ baby, events, starting, onClose, onAdded }: {
  baby: Baby
  events: BabyEvent[]
  starting: Promise<void> | null
  onClose: () => void
  onAdded: (count: number, undo: VoiceUndo) => void
}) {
  const listener = getListener()
  const [phase, setPhase] = useState<'record' | 'review'>('record')
  const [state, setState] = useState<ListenState>(starting ? 'starting' : 'idle')
  const [text, setText] = useState('')
  const [partial, setPartial] = useState('')
  const [error, setError] = useState('')
  const [since, setSince] = useState<number | null>(null)
  const [, tick] = useState(0)
  const [drafts, setDrafts] = useState<(Draft & { on: boolean })[]>([])
  const [editing, setEditing] = useState<number | null>(null)
  const finished = useRef(false)
  const words = useRef('') // the settled words, readable right after stop() resolves
  const setWords = (t: string) => { words.current = t; setText(t) }

  // Subscribe to the listener for the life of the sheet
  useEffect(() => {
    if (!listener) return
    const offs = [
      listener.onPartial((t) => setPartial(t)),
      listener.onFinal((t) => setWords(words.current ? words.current + t : t.trimStart())),
      listener.onState((s, reason) => {
        setState(s)
        if (s === 'listening') setSince((v) => v ?? Date.now())
        if (s === 'idle' && reason && !['stopped', 'viewer_stopped', 'hidden'].includes(reason)) setError(listenError(reason))
      }),
    ]
    return () => offs.forEach((off) => off())
  }, [listener])

  useEffect(() => {
    starting?.then(started, failed)
  }, [starting])

  useEffect(() => {
    if (state !== 'listening') return
    const t = setInterval(() => tick((n) => n + 1), 500)
    return () => clearInterval(t)
  }, [state])

  // start() may report "listening" before this sheet subscribed: take it from the resolved promise
  function started() {
    setState((s) => (s === 'starting' ? 'listening' : s))
    setSince((v) => v ?? Date.now())
  }
  function failed(e: Error) { setState('idle'); setError(e.message) }
  function close() { void listener?.stop(); onClose() }

  const listening = state === 'listening' || state === 'starting'
  const shown = (text + (partial ? ` ${partial}` : '')).trim()

  function review(words: string) {
    const found = parseSpeech(words, new Date(), events)
    setDrafts(found.map((d) => ({ ...d, on: !d.problem })))
    setEditing(null)
    setPhase('review')
  }

  async function stop() {
    if (finished.current) return
    finished.current = true
    await listener?.stop()
    finished.current = false
    setPartial('')
    if (words.current.trim()) review(words.current)
    else setError("I didn't catch anything. Try again, or type it.")
  }

  /** Back to listening (from a click). `keep` = words to keep and add to. */
  function listenAgain(keep = '') {
    setError('')
    setWords(keep)
    setPartial('')
    setSince(null)
    setPhase('record')
    if (!listener) return
    setState('starting')
    listener.start().then(started, failed)
  }

  function update(key: number, patch: Partial<Draft>) {
    setDrafts((ds) => ds.map((d) => {
      if (d.key !== key) return d
      const next = { ...d, ...patch }
      if (next.type === 'sleep' && next.action !== 'stopTimer') next.action = next.end ? 'add' : 'startTimer'
      next.problem = check(next, events)
      return { ...next, on: !next.problem }
    }))
  }

  function add() {
    const undo: VoiceUndo = { added: [], stopped: [] }
    const picked = drafts.filter((d) => d.on && !d.problem)
    for (const d of picked) {
      if (d.action === 'stopTimer') {
        const e = getEvent(d.targetId!)
        if (e) { saveEvent({ ...e, end: d.end }); undo.stopped.push(e.id) }
        continue
      }
      const base = { babyId: baby.id, start: d.start!, end: d.end, source: 'voice' as const }
      const e = d.type === 'nursing'
        ? makeEvent({ ...base, type: 'nursing', details: { side: d.side!, leftSeconds: 0, rightSeconds: 0 } })
        : d.type === 'diaper'
          ? makeEvent({ ...base, type: 'diaper', end: null, details: { kind: d.kind! } })
          : makeEvent({ ...base, type: 'sleep', details: {} })
      saveEvent(e)
      undo.added.push(e.id)
    }
    onAdded(picked.length, undo)
  }

  const count = drafts.filter((d) => d.on && !d.problem).length

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/30" onClick={close}>
      <div role="dialog" aria-label="Log by voice" onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-[420px] flex-col rounded-t-[32px] bg-white px-6 pb-6 pt-3 shadow-card">
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-black/10" />

        {phase === 'record' ? (
          <>
            <div className="flex items-center justify-center gap-3">
              {listening && <span className="h-3 w-3 rounded-full bg-red-500" />}
              <h2 className="text-xl font-extrabold">
                {state === 'starting' ? 'Starting…' : listening ? 'Listening…' : state === 'finishing' ? 'One moment…' : listener ? 'Tap the mic to talk' : 'Type what happened'}
              </h2>
              {since && listening && <span className="font-bold tabular-nums text-muted">{clock(Date.now() - since)}</span>}
            </div>

            {listener && (
              <div className="my-6 flex h-12 items-center justify-center gap-1" aria-hidden>
                {BARS.map((h, i) => (
                  <span key={i} className={`w-1 rounded-full bg-voice ${state === 'listening' ? 'animate-wave' : 'opacity-30'}`}
                    style={{ height: state === 'listening' ? h : 6, animationDelay: `${(i * 97) % 900}ms` }} />
                ))}
              </div>
            )}

            <textarea value={shown} readOnly={listening} onChange={(e) => setWords(e.target.value)} rows={5}
              aria-label="What happened"
              placeholder={listener ? 'Your words appear here' : 'e.g. Nursed 15 minutes on the left at 3:30, wet diaper at 3:50, sleeping since 4:10'}
              className={`w-full resize-none rounded-3xl bg-field p-5 text-lg font-bold leading-snug text-ink outline-none placeholder:font-semibold placeholder:text-muted ${!listener ? 'mt-4' : ''}`} />
            <p className="mt-3 text-center text-[13px] font-bold text-muted">Say what, when and how long – I'll split it into events</p>
            {error && <p role="status" className="mt-2 text-center text-sm font-bold text-red-500">{error}</p>}

            <div className="relative mt-6 flex items-center justify-center">
              <button aria-label="Cancel" onClick={close}
                className="absolute left-0 grid h-14 w-14 place-items-center rounded-full bg-field text-ink"><X size={24} /></button>
              {listening || state === 'finishing' ? (
                <button aria-label="Stop" onClick={stop} disabled={state === 'finishing'}
                  className="grid h-20 w-20 place-items-center rounded-full bg-voice ring-8 ring-voice/15">
                  <Square size={30} fill="white" className="rounded-md text-white" />
                </button>
              ) : shown ? (
                <button aria-label="Done" onClick={() => review(shown)}
                  className="grid h-20 w-20 place-items-center rounded-full bg-voice text-white ring-8 ring-voice/15">
                  <Check size={36} strokeWidth={3} />
                </button>
              ) : listener ? (
                <button aria-label="Start listening" onClick={() => listenAgain()}
                  className="grid h-20 w-20 place-items-center rounded-full bg-voice text-white ring-8 ring-voice/15">
                  <Mic size={34} />
                </button>
              ) : <div className="h-20" />}
              {listener && !listening && shown && (
                <button aria-label="Talk again" onClick={() => listenAgain(text)}
                  className="absolute right-0 grid h-14 w-14 place-items-center rounded-full bg-field text-voice"><Mic size={24} /></button>
              )}
            </div>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-extrabold">Here's what I heard</h2>
            <p className="mt-4 flex gap-2 rounded-3xl bg-field p-4 font-semibold italic text-ink/80">
              <Mic size={18} className="mt-0.5 shrink-0 text-voice" />“{text.trim()}”
            </p>
            <h3 className="mb-2 mt-5 text-sm font-extrabold uppercase tracking-wide text-muted">
              {drafts.length ? `${drafts.length} ${drafts.length === 1 ? 'event' : 'events'} found` : 'No events found'}
            </h3>
            {!drafts.length && <p className="font-bold text-muted">Say what happened and when, e.g. “wet diaper at 3:50”.</p>}

            <ul className="-mx-1 space-y-3 overflow-y-auto px-1 pb-2">
              {drafts.map((d) => (
                <li key={d.key} className={`rounded-3xl border-2 ${d.problem ? 'border-red-200 bg-white' : 'border-voice-line bg-voice-soft'}`}>
                  <div className="flex items-center gap-3 p-3">
                    <button role="checkbox" aria-checked={d.on} aria-label={`Include ${title(d)}`} disabled={!!d.problem}
                      onClick={() => setDrafts((ds) => ds.map((x) => (x.key === d.key ? { ...x, on: !x.on } : x)))}
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${d.on ? 'bg-voice text-white' : 'border-2 border-black/15 bg-white'} disabled:opacity-40`}>
                      {d.on && <Check size={16} strokeWidth={3.5} />}
                    </button>
                    <TypeIcon type={d.type} />
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold">{title(d)}</div>
                      <div className="text-sm font-bold text-muted">{sub(d)}</div>
                      {badge(d) && <span className="mt-1 inline-block rounded-full bg-sleep-soft px-2 py-0.5 text-xs font-extrabold text-sleep">{badge(d)}</span>}
                      {d.problem && <div className="text-sm font-extrabold text-red-500">{d.problem}</div>}
                    </div>
                    <button aria-label={`Edit ${title(d)}`} onClick={() => setEditing(editing === d.key ? null : d.key)}
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${editing === d.key ? 'bg-white text-voice' : 'text-ink/60'}`}>
                      <Pencil size={18} />
                    </button>
                  </div>
                  {editing === d.key && <Editor d={d} onChange={(p) => update(d.key, p)} />}
                </li>
              ))}
            </ul>

            <div className="mt-4 grid grid-cols-[auto_1fr] gap-3">
              <button onClick={() => listenAgain()} className="rounded-full bg-field px-6 py-4 font-extrabold">
                {listener ? 'Record again' : 'Type again'}
              </button>
              <button onClick={add} disabled={!count}
                className="rounded-full bg-voice-dark py-4 font-extrabold text-white disabled:opacity-40">
                Add {count} {count === 1 ? 'event' : 'events'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Editor({ d, onChange }: { d: Draft; onChange: (p: Partial<Draft>) => void }) {
  const pills = <T extends string>(options: readonly T[], value: T | undefined, set: (v: T) => void) => (
    <div className="flex gap-2">
      {options.map((o) => (
        <button key={o} onClick={() => set(o)}
          className={`flex-1 rounded-full py-2.5 text-sm font-extrabold capitalize ${value === o ? 'bg-voice text-white' : 'bg-field'}`}>{o}</button>
      ))}
    </div>
  )
  return (
    <div className="space-y-3 border-t border-voice-line px-4 pb-4 pt-3">
      {d.action === 'stopTimer' ? (
        <TimeField label="Woke up" value={d.end} onChange={(end) => onChange({ end })} />
      ) : (
        <>
          <TimeField label={d.type === 'diaper' ? 'Time' : 'Start'} value={d.start} onChange={(start) => onChange({ start })} />
          {d.type !== 'diaper' && (
            <div>
              <TimeField label="End" value={d.end} fallback={d.start ?? undefined}
                emptyText={d.type === 'sleep' ? 'Still asleep' : 'Not set'} onChange={(end) => onChange({ end })} />
              {d.type === 'sleep' && d.end && (
                <button onClick={() => onChange({ end: null })} className="mt-1 px-2 text-sm font-extrabold text-sleep">Still asleep</button>
              )}
            </div>
          )}
          {d.type === 'nursing' && pills(['left', 'right', 'both'] as const satisfies readonly Side[], d.side, (side) => onChange({ side }))}
          {d.type === 'diaper' && pills(['wet', 'dirty', 'mixed', 'clean'] as const satisfies readonly DiaperKind[], d.kind, (kind) => onChange({ kind }))}
        </>
      )}
    </div>
  )
}

function TypeIcon({ type }: { type: Draft['type'] }) {
  const { Icon, text, soft } = TYPE[type]
  return <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${soft} ${text}`}><Icon size={24} strokeWidth={1.8} /></span>
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const when = (iso: string) => (dateKey(iso) === dateKey(new Date()) ? fmtTime(iso) : fmtWhen(iso))
const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

function title(d: Draft): string {
  if (d.type === 'nursing') return 'Nursing'
  if (d.type === 'diaper') return d.kind ? `${cap(d.kind)} diaper` : 'Diaper'
  if (d.action === 'stopTimer') return 'Woke up'
  return d.start && isNightStart(d.start) ? 'Night sleep' : 'Daytime sleep'
}

function sub(d: Draft): string {
  const len = d.start && d.end ? fmtDuration(Date.parse(d.end) - Date.parse(d.start)) : ''
  if (d.type === 'diaper') return d.start ? `At ${when(d.start)}` : ''
  if (d.action === 'stopTimer') return d.end ? `At ${when(d.end)}${len ? ` · slept ${len}` : ''}` : ''
  if (d.type === 'nursing') return [d.start && when(d.start), len, d.side].filter(Boolean).join(' · ')
  if (d.action === 'startTimer') return d.start ? `${when(d.start)} · still asleep` : ''
  return d.start && d.end ? `${when(d.start)}–${when(d.end)} · ${len}` : d.start ? when(d.start) : ''
}

const badge = (d: Draft) => (d.action === 'startTimer' ? 'Starts the sleep timer' : d.action === 'stopTimer' ? 'Ends the sleep timer' : '')

const ERRORS: Record<string, string> = {
  not_granted: 'Microphone is off for this app. You can type instead.',
  unavailable: 'Voice is not available here. You can type instead.',
  rate_limited: 'The microphone is busy. Try again in a moment.',
  time_limit: 'Stopped after an hour of listening.',
  dismissed: 'Tap the mic to allow the microphone.',
}
const listenError = (reason: string) => ERRORS[reason] ?? 'Listening stopped. Tap the mic to try again, or type.'

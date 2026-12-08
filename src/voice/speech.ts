// Speech → text. Inside a claude.ai artifact: the platform's `dictation` capability (it holds the
// microphone and hands the page only words). Elsewhere: the browser's Web Speech API, if any.
// Neither available → null, and the voice sheet offers a text box instead. No audio is kept.

export type ListenState = 'idle' | 'starting' | 'listening' | 'finishing'

export interface Listener {
  /** Call straight from the click (nothing awaited before it). Rejects with a short message for the UI. */
  start(): Promise<void>
  stop(): Promise<void>
  onPartial(fn: (text: string) => void): () => void
  onFinal(fn: (text: string) => void): () => void
  onState(fn: (state: ListenState, reason?: string) => void): () => void
}

interface Dictation {
  start(): Promise<void>
  stop(): Promise<void>
  onPartial(h: (e: { text: string }) => void): () => void
  onFinal(h: (e: { text: string }) => void): () => void
  onState(h: (e: { state: ListenState; reason?: string }) => void): () => void
}
type ClaudeRuntime = { use(name: 'dictation'): Promise<Dictation | null> }
const runtime = (globalThis as { claude?: ClaudeRuntime }).claude

const MESSAGES: Record<string, string> = {
  not_granted: 'Microphone is off for this app. You can type instead.',
  dismissed: 'Tap the button again to allow the microphone.',
  unavailable: 'Voice is not available here. You can type instead.',
  rate_limited: 'The microphone is busy. Try again in a moment.',
}
const message = (code?: string) => MESSAGES[code ?? ''] ?? 'Could not listen. Try again, or type instead.'

function fromDictation(d: Dictation): Listener {
  return {
    start: () => d.start().catch((e: { code?: string }) => {
      if (e?.code === 'stopped') return
      throw new Error(message(e?.code))
    }),
    stop: () => d.stop(),
    onPartial: (fn) => d.onPartial((e) => fn(e.text)),
    onFinal: (fn) => d.onFinal((e) => fn(e.text)),
    onState: (fn) => d.onState((e) => fn(e.state, e.reason)),
  }
}

type Rec = {
  lang: string; continuous: boolean; interimResults: boolean
  start(): void; stop(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}

function fromWebSpeech(Ctor: new () => Rec): Listener {
  const partial = new Set<(t: string) => void>(), final = new Set<(t: string) => void>()
  const states = new Set<(s: ListenState, r?: string) => void>()
  const emit = (s: ListenState, r?: string) => states.forEach((f) => f(s, r))
  let rec: Rec | null = null
  let ended: (() => void) | null = null
  let error = ''
  const add = <T,>(set: Set<T>, fn: T) => (set.add(fn), () => void set.delete(fn))

  return {
    start() {
      if (rec) return Promise.resolve()
      const r = new Ctor()
      rec = r
      r.lang = 'en-US'
      r.continuous = true
      r.interimResults = true
      error = ''
      r.onresult = (e) => {
        let guess = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i]
          if (res.isFinal) final.forEach((f) => f(` ${res[0].transcript.trim()}`))
          else guess += res[0].transcript
        }
        partial.forEach((f) => f(guess))
      }
      r.onerror = (e) => { error = e.error }
      r.onend = () => {
        rec = null
        emit('idle', error === 'not-allowed' ? 'not_granted' : error ? 'upstream_error' : 'stopped')
        ended?.()
        ended = null
      }
      emit('starting')
      try { r.start() } catch { rec = null; emit('idle', 'upstream_error'); return Promise.reject(new Error(message())) }
      emit('listening')
      return Promise.resolve()
    },
    stop() {
      if (!rec) return Promise.resolve()
      emit('finishing')
      return new Promise<void>((done) => { ended = done; rec!.stop() })
    },
    onPartial: (fn) => add(partial, fn),
    onFinal: (fn) => add(final, fn),
    onState: (fn) => add(states, fn),
  }
}

/** Resolved once, early, so `start()` can run straight from the click. */
let listener: Listener | null = null
export const listenerReady: Promise<Listener | null> = (async () => {
  if (typeof runtime?.use === 'function') {
    const d = await runtime.use('dictation').catch(() => null)
    return (listener = d ? fromDictation(d) : null)
  }
  const w = globalThis as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  return (listener = Ctor ? fromWebSpeech(Ctor) : null)
})()

export const getListener = () => listener
export { message as listenMessage }

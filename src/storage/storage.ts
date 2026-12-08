// The only module that knows where data lives. Swap the backend here later (IndexedDB, cloud…).
import type { Baby, BabyEvent } from '../types'

const KEY = 'babytracker:v1'

interface Data {
  baby: Baby | null
  events: BabyEvent[]
}

/** localStorage in the browser, an in-memory map in tests. */
const backend: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> =
  typeof localStorage !== 'undefined'
    ? localStorage
    : (() => {
        const m = new Map<string, string>()
        return {
          getItem: (k: string) => m.get(k) ?? null,
          setItem: (k: string, v: string) => void m.set(k, v),
          removeItem: (k: string) => void m.delete(k),
        }
      })()

const listeners = new Set<() => void>()
let cache: Data | null = null

function read(): Data {
  if (cache) return cache
  try {
    const raw = backend.getItem(KEY)
    cache = raw ? (JSON.parse(raw) as Data) : { baby: null, events: [] }
  } catch {
    cache = { baby: null, events: [] }
  }
  return cache
}

function write(data: Data) {
  cache = data
  backend.setItem(KEY, JSON.stringify(data))
  listeners.forEach((fn) => fn())
}

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36)

/** Re-render hook support: called after every change. Returns an unsubscribe function. */
export function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Changes identity on every write, for useSyncExternalStore. */
export const getSnapshot = (): Data => read()

export const getBaby = () => read().baby

export function saveBaby(baby: Baby) {
  write({ ...read(), baby })
}

/** All events, sorted by start ascending. */
export function listEvents(): BabyEvent[] {
  return [...read().events].sort((a, b) => a.start.localeCompare(b.start))
}

export function getEvent(id: string) {
  return read().events.find((e) => e.id === id)
}

/** Insert or update (by id). Stamps updatedAt. */
export function saveEvent(event: BabyEvent) {
  const now = new Date().toISOString()
  const saved = { ...event, updatedAt: now } as BabyEvent
  const events = read().events.filter((e) => e.id !== event.id)
  write({ ...read(), events: [...events, saved] })
  return saved
}

export function deleteEvent(id: string) {
  write({ ...read(), events: read().events.filter((e) => e.id !== id) })
}

export function replaceEvents(events: BabyEvent[]) {
  write({ ...read(), events })
}

export function clearAll() {
  backend.removeItem(KEY)
  cache = null
  listeners.forEach((fn) => fn())
}

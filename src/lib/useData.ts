import { useEffect, useState, useSyncExternalStore } from 'react'
import { getSnapshot, subscribe } from '../storage/storage'

/** Current baby + events; re-renders on every storage change. */
export function useData() {
  return useSyncExternalStore(subscribe, getSnapshot)
}

/** A Date that updates every `ms` (for live timers and "ago" labels). */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

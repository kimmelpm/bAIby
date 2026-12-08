import type { EventType } from './types'

/** Tiny screen state instead of a router. */
export type Route =
  | { name: 'home' }
  | { name: 'form'; type: EventType; id?: string; back?: Route } // id = edit an existing event; back = where Save/Back go
  | { name: 'summary'; day?: string } // day = 'YYYY-MM-DD' of the 07:00 start
  | { name: 'weekly' }
  | { name: 'settings' }

export type Go = (r: Route) => void

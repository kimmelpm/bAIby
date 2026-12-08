import type { EventType } from './types'

/** Tiny screen state instead of a router. */
export type Route =
  | { name: 'home' }
  | { name: 'form'; type: EventType; id?: string; back?: Route } // id = edit an existing event; back = where Save/Back go
  | Stats
  | { name: 'settings' }

export type Go = (r: Route) => void

/** Statistics tab. day / week = 'YYYY-MM-DD' of the shown day / the week's first day (07:00 starts). */
export interface Stats { name: 'stats'; view: 'day' | 'week'; day?: string; week?: string }

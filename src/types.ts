export type Sex = 'girl' | 'boy'

export interface Baby {
  id: string
  name: string
  birthday: string // YYYY-MM-DD
  sex: Sex
}

export type EventType = 'sleep' | 'nursing' | 'diaper'
export type Side = 'left' | 'right' | 'both'
export type DiaperKind = 'wet' | 'dirty' | 'mixed' | 'clean'

export interface NursingDetails {
  side: Side
  leftSeconds: number
  rightSeconds: number
  /** Set while a side timer is running: which side, and since when (ISO). */
  running?: 'left' | 'right'
  runningSince?: string
}

export interface DiaperDetails {
  kind: DiaperKind
}

interface BaseEvent {
  id: string
  babyId: string
  start: string // ISO
  end: string | null // ISO, or null while a timer runs / end is missing
  createdAt: string
  updatedAt: string
  source?: 'voice' // added from a voice note
}

export interface SleepEvent extends BaseEvent {
  type: 'sleep'
  details: Record<string, never>
}
export interface NursingEvent extends BaseEvent {
  type: 'nursing'
  details: NursingDetails
}
export interface DiaperEvent extends BaseEvent {
  type: 'diaper'
  details: DiaperDetails
}

export type BabyEvent = SleepEvent | NursingEvent | DiaperEvent

import type { ReactNode } from 'react'
import { AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Baby, BabyEvent, DiaperKind } from '../types'
import type { Go, Stats } from '../route'
import { addDays, currentDayKey, fmtDay, fmtDuration, fmtTime } from '../lib/time'
import { dailySummary, morningWake } from '../report/report'
import { describe, eventsOfDay } from '../lib/events'
import { TYPE, VoiceBadge } from '../components/ui'
import { Timeline } from '../components/Timeline'
import { WakeItem } from '../components/WakeItem'
import { PdfButton, fileSafe } from '../components/PdfButton'

const KINDS: DiaperKind[] = ['wet', 'dirty', 'mixed', 'clean']

export default function DailySummary({ baby, events, route, go }: { baby: Baby; events: BabyEvent[]; route: Stats; go: Go }) {
  const today = currentDayKey()
  const day = route.day ?? today
  const setDay = (d: string) => go({ ...route, day: d })
  const s = dailySummary(events, day)
  const nextDay = addDays(day, 1)
  const wake = morningWake(events, day)

  return (
    <>
      {/* Day picker */}
      <div className="flex items-center justify-between bg-white px-4 py-3">
        <NavButton label="Previous day" onClick={() => setDay(addDays(day, -1))}><ChevronLeft /></NavButton>
        <div className="text-center">
          <div className="text-lg font-extrabold">{day === today ? 'Today' : fmtDay(day, { weekday: 'long', day: 'numeric', month: 'short' })}</div>
          <div className="text-sm font-bold text-muted">
            {fmtDay(day, { day: 'numeric', month: 'short' })} 07:00 → {fmtDay(nextDay, { day: 'numeric', month: 'short' })} 07:00
          </div>
        </div>
        <NavButton label="Next day" disabled={day >= today} onClick={() => setDay(nextDay)}><ChevronRight /></NavButton>
      </div>

      <div className="space-y-4 p-4 pb-4">
        {s.inProgress && <p className="text-center text-sm font-bold text-muted">Day in progress, numbers so far</p>}

        {!s.hasData ? (
          <p className="py-16 text-center font-bold text-muted">Nothing logged on this day.</p>
        ) : (
          <>
            {/* Sleep */}
            <Card type="sleep" title="Sleep" big={fmtDuration(s.totalSleepMs)} bigLabel="total">
              <Timeline blocks={s.timeline} />
              <Rows rows={[
                ['Night sleep', fmtDuration(s.nightSleepMs)],
                ['Bedtime', s.bedtime ? fmtTime(s.bedtime) : '—'],
                ['Night wakings', s.bedtime ? String(s.nightWakings) : '—'],
                ['Wake time', s.wakeTime ? fmtTime(s.wakeTime) : '—'],
                ['Day sleep', fmtDuration(s.daySleepMs)],
                [`Naps (${s.naps.length})`, s.naps.length ? '' : '—'],
              ]} />
              {s.naps.length > 0 && (
                <ul className="-mt-1 space-y-1 pl-3">
                  {s.naps.map((n) => (
                    <li key={n.start} className="flex justify-between text-sm font-bold text-muted">
                      <span className="tabular-nums">{fmtTime(n.start)}–{fmtTime(n.end)}</span>
                      <span className="tabular-nums">{fmtDuration(n.ms)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Nursing */}
            <Card type="nursing" title="Nursing" big={String(s.feeds)} bigLabel={s.feeds === 1 ? 'feed' : 'feeds'}>
              <Rows rows={[['Total nursing time', fmtDuration(s.nursingMs)]]} />
            </Card>

            {/* Diapers */}
            <Card type="diaper" title="Diapers" big={String(s.diaperTotal)} bigLabel={s.diaperTotal === 1 ? 'diaper' : 'diapers'}>
              <div className="grid grid-cols-4 gap-2">
                {KINDS.map((k) => (
                  <div key={k} className="rounded-2xl bg-diaper-soft py-2 text-center">
                    <div className="text-xl font-extrabold tabular-nums">{s.diapers[k]}</div>
                    <div className="text-xs font-bold capitalize text-muted">{k}</div>
                  </div>
                ))}
              </div>
            </Card>
          </>
        )}

        {/* Flags */}
        {s.flags.length > 0 && (
          <section className="rounded-[28px] border-2 border-red-200 bg-white p-5 shadow-card">
            <h2 className="mb-2 flex items-center gap-2 font-extrabold text-red-500"><AlertTriangle size={20} /> Check these</h2>
            <ul className="space-y-1 font-bold">
              {s.flags.map((f) => <li key={f}>{f}</li>)}
            </ul>
            <p className="mt-2 text-sm font-bold text-muted">Not counted in the numbers above. Tap the event below to fix it.</p>
          </section>
        )}

        {/* All events of the day: tap to edit, then come back here */}
        {s.hasData && (
          <section>
            <h2 className="mb-2 mt-2 px-1 text-lg font-extrabold">Events</h2>
            <ul className="space-y-2">
              {eventsOfDay(events, day).map((e) => {
                const { Icon, text, soft } = TYPE[e.type]
                const d = describe(e, events)
                return (
                  <li key={e.id}>
                    <button onClick={() => go({ name: 'form', type: e.type, id: e.id, back: { ...route, day } })}
                      className="flex w-full items-center gap-3 rounded-full bg-white p-2 pr-5 text-left shadow-card">
                      <span className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-full ${soft} ${text}`}><Icon size={20} strokeWidth={1.8} />{e.source === 'voice' && <VoiceBadge small />}</span>
                      <span className="min-w-0 flex-1 truncate font-extrabold">{d.title}</span>
                      <span className={`shrink-0 text-sm font-bold ${d.sub.includes('no end') ? 'text-red-500' : 'text-muted'}`}>{d.sub}</span>
                    </button>
                  </li>
                )
              })}
              {wake && (
                <li><WakeItem small wake={wake} onClick={() => go({ name: 'form', type: 'sleep', id: wake.sleepId, back: { ...route, day } })} /></li>
              )}
            </ul>
          </section>
        )}
      </div>
      {s.hasData && (
        <PdfButton filename={`${fileSafe(baby.name)}-daily-report-${day}.pdf`} make={(pdf) => pdf.dailyPdf(baby, s, events)} />
      )}
    </>
  )
}

function Card({ type, title, big, bigLabel, children }: { type: keyof typeof TYPE; title: string; big: string; bigLabel: string; children: ReactNode }) {
  const { Icon, text, soft } = TYPE[type]
  return (
    <section className="space-y-4 rounded-[28px] bg-white p-5 shadow-card">
      <div className="flex items-center gap-3">
        <span className={`grid h-11 w-11 place-items-center rounded-full ${soft} ${text}`}><Icon size={22} strokeWidth={1.8} /></span>
        <h2 className="flex-1 text-lg font-extrabold">{title}</h2>
        <span className="text-right">
          <span className={`text-2xl font-extrabold tabular-nums ${text}`}>{big}</span>
          <span className="ml-1 text-sm font-bold text-muted">{bigLabel}</span>
        </span>
      </div>
      {children}
    </section>
  )
}

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-black/5">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between py-2">
          <dt className="font-bold text-muted">{k}</dt>
          <dd className="font-extrabold tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function NavButton({ children, label, onClick, disabled }: { children: ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button aria-label={label} onClick={onClick} disabled={disabled}
      className="grid h-11 w-11 place-items-center rounded-full bg-white text-accent shadow-card disabled:opacity-30">
      {children}
    </button>
  )
}

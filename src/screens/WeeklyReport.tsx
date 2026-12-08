import { useEffect, useState, type ReactNode } from 'react'
import { AlertTriangle, ChevronLeft, ChevronRight, Download } from 'lucide-react'
import type { Baby, BabyEvent } from '../types'
import type { Go } from '../route'
import { addDays, babyAge, at, currentDayKey, fmtDay } from '../lib/time'
import { weeklyReport } from '../report/report'
import { WEEK_COLUMNS, dayRow, glance, glanceNote, weekTitle } from '../report/format'
import { saveFile } from '../lib/download'
import { Page, PrimaryButton, TopBar } from '../components/ui'
import { Timeline } from '../components/Timeline'

const loadPdf = () => import('../pdf/weeklyPdf')

export default function WeeklyReport({ baby, events, go }: { baby: Baby; events: BabyEvent[]; go: Go }) {
  const today = currentDayKey()
  const latestFirst = addDays(today, -6) // the week ending today
  const [first, setFirst] = useState(() => addDays(today, -7)) // default: the 7 finished days ending yesterday
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const w = weeklyReport(events, first)
  const tiles = glance(w)

  useEffect(() => void loadPdf(), []) // warm up jsPDF so the click is quick

  async function download() {
    setBusy(true)
    setMsg('')
    try {
      const { weeklyPdf } = await loadPdf()
      const blob = weeklyPdf(baby, first, w)
      const safe = baby.name.replace(/[^\p{L}\p{N}]+/gu, '-')
      setMsg(await saveFile(`${safe}-sleep-report-${first}.pdf`, blob))
    } catch {
      setMsg('Could not make the PDF.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page>
      <TopBar title="Weekly report" onBack={() => go({ name: 'home' })} />

      {/* Week picker */}
      <div className="flex items-center justify-between bg-white px-4 py-3">
        <Nav label="Previous week" onClick={() => setFirst(addDays(first, -7))}><ChevronLeft /></Nav>
        <div className="text-center">
          <div className="text-lg font-extrabold">{weekTitle(first)}</div>
          <div className="text-sm font-bold text-muted">{baby.name}, {babyAge(baby.birthday, at(addDays(first, 6), 12))}</div>
        </div>
        <Nav label="Next week" disabled={first >= latestFirst}
          onClick={() => setFirst(addDays(first, 7) > latestFirst ? latestFirst : addDays(first, 7))}><ChevronRight /></Nav>
      </div>

      <div className="space-y-4 p-4 pb-32">
        {/* 2. Week at a glance */}
        <Section title="Week at a glance">
          {tiles.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {tiles.map(([label, value], i) => (
                <div key={label} className={`rounded-2xl bg-field px-2 py-3 text-center ${i === 0 ? 'col-span-3' : ''}`}>
                  <div className={`text-xl font-extrabold tabular-nums ${i < 3 ? 'text-sleep' : ''}`}>{value}</div>
                  <div className="text-xs font-bold text-muted">{label}</div>
                </div>
              ))}
            </div>
          )}
          <p className="text-sm font-bold text-muted">{glanceNote(w)}</p>
        </Section>

        {/* 3. Day by day */}
        <Section title="Day by day">
          <div className="-mx-5 overflow-x-auto px-5">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-xs text-muted">
                  {WEEK_COLUMNS.map((c, i) => (
                    <th key={c} className={`pb-2 font-bold ${i === 0 ? 'sticky left-0 bg-white text-left' : 'text-right'}`}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {w.days.map((d) => (
                  <tr key={d.day} onClick={() => go({ name: 'summary', day: d.day })} className="cursor-pointer border-t border-black/5">
                    {dayRow(d).map((cell, i) => (
                      <td key={i} className={`py-2 tabular-nums ${i === 0 ? 'sticky left-0 bg-white pr-2 text-left font-extrabold' : 'pl-2 text-right font-bold'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs font-bold text-muted">Tap a day for its summary. Scroll sideways for all columns.</p>
        </Section>

        {/* 4. Sleep timeline */}
        <Section title="Sleep timeline">
          <div className="space-y-1.5">
            {w.days.map((d) => (
              <div key={d.day} className="flex items-center gap-2">
                <span className="w-20 shrink-0 text-xs font-extrabold">{fmtDay(d.day)}</span>
                <div className="flex-1"><Timeline blocks={d.timeline} labels={false} height="h-6" /></div>
              </div>
            ))}
            <div className="flex gap-2">
              <span className="w-20 shrink-0" />
              <div className="flex-1"><Timeline blocks={[]} height="h-0" /></div>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold text-muted">
            <Legend cls="bg-sleep">Night sleep</Legend>
            <Legend cls="bg-sleep/45">Nap</Legend>
            <Legend cls="bg-sleep-soft">Night window 19:00 to 07:00</Legend>
          </div>
        </Section>

        {/* 5. Flags */}
        <Section title="Flags" icon={w.flags.length ? <AlertTriangle size={18} className="text-red-500" /> : undefined}>
          {w.flags.length ? (
            <ul className="space-y-1 font-bold">{w.flags.map((f) => <li key={f}>{f}</li>)}</ul>
          ) : (
            <p className="font-bold text-muted">None. Every logged sleep and feed has an end time.</p>
          )}
        </Section>
      </div>

      {/* Download */}
      <div className="sticky bottom-0 mx-auto w-full max-w-[420px] space-y-2 bg-gradient-to-t from-sand via-sand/95 to-transparent p-4 pt-8">
        {msg && <p role="status" className="text-center text-sm font-bold text-red-500">{msg}</p>}
        <PrimaryButton onClick={download} disabled={busy}>
          <span className="flex items-center justify-center gap-2"><Download size={20} />{busy ? 'Making PDF…' : 'Download PDF'}</span>
        </PrimaryButton>
      </div>
    </Page>
  )
}

function Section({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-[28px] bg-white p-5 shadow-card">
      <h2 className="flex items-center gap-2 text-lg font-extrabold">{icon}{title}</h2>
      {children}
    </section>
  )
}

function Legend({ cls, children }: { cls: string; children: ReactNode }) {
  return <span className="flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded-sm ${cls}`} />{children}</span>
}

function Nav({ children, label, onClick, disabled }: { children: ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button aria-label={label} onClick={onClick} disabled={disabled}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-accent shadow-card disabled:opacity-30">
      {children}
    </button>
  )
}

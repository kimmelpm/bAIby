import type { Baby, BabyEvent } from '../types'
import type { Go, Stats } from '../route'
import { Page } from '../components/ui'
import { TabBar } from '../components/TabBar'
import DailySummary from './DailySummary'
import WeeklyReport from './WeeklyReport'

/** Statistics tab: Daily summary and Weekly report behind a Day / Week switch. */
export default function Statistics({ baby, events, route, go }: { baby: Baby; events: BabyEvent[]; route: Stats; go: Go }) {
  const views = [['day', 'Daily summary'], ['week', 'Weekly report']] as const
  return (
    <Page>
      <header className="bg-white px-4 pb-2 pt-5">
        <h1 className="text-center text-lg font-extrabold">Statistics</h1>
        <div role="tablist" className="mt-3 grid grid-cols-2 rounded-full bg-field p-1">
          {views.map(([v, label]) => (
            <button key={v} role="tab" aria-selected={route.view === v} onClick={() => go({ ...route, view: v })}
              className={`rounded-full py-2.5 font-extrabold transition ${route.view === v ? 'bg-white text-accent shadow-card' : 'text-muted'}`}>
              {label}
            </button>
          ))}
        </div>
      </header>
      {route.view === 'day'
        ? <DailySummary events={events} route={route} go={go} />
        : <WeeklyReport baby={baby} events={events} route={route} go={go} />}
      <TabBar tab="stats" go={go} />
    </Page>
  )
}

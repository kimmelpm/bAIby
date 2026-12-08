import { useState } from 'react'
import type { Route } from './route'
import { useData } from './lib/useData'
import AddBaby from './screens/AddBaby'
import Home from './screens/Home'
import Settings from './screens/Settings'
import SleepForm from './screens/SleepForm'
import NursingForm from './screens/NursingForm'
import DiaperForm from './screens/DiaperForm'
import DailySummary from './screens/DailySummary'
import WeeklyReport from './screens/WeeklyReport'

export default function App() {
  const { baby, events } = useData()
  const [route, go] = useState<Route>({ name: 'home' })

  if (!baby) return <AddBaby />

  switch (route.name) {
    case 'home':
      return <Home baby={baby} events={events} go={go} />
    case 'form': {
      const Form = { sleep: SleepForm, nursing: NursingForm, diaper: DiaperForm }[route.type]
      // key: a new id (e.g. a timer just created the event) starts the form fresh
      return <Form key={route.id ?? route.type} baby={baby} events={events} id={route.id} back={route.back} go={go} />
    }
    case 'summary':
      return <DailySummary events={events} day={route.day} go={go} />
    case 'weekly':
      return <WeeklyReport baby={baby} events={events} go={go} />
    case 'settings':
      return <Settings baby={baby} go={go} />
  }
}

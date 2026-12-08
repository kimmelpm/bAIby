import { useState } from 'react'
import type { Baby } from '../types'
import type { Go } from '../route'
import { clearAll } from '../storage/storage'
import { loadSampleWeek } from '../storage/sampleData'
import { Page, TopBar } from '../components/ui'

type Action = 'sample' | 'clear'

/** Destructive buttons ask "tap again to confirm" in-page (no browser confirm(), which sandboxes block). */
export default function Settings({ baby, go }: { baby: Baby; go: Go }) {
  const [armed, setArmed] = useState<Action | null>(null)

  function press(a: Action) {
    if (armed !== a) return setArmed(a)
    setArmed(null)
    if (a === 'sample') {
      loadSampleWeek(baby.id)
      go({ name: 'home' })
    } else clearAll()
  }

  const cls = (a: Action, danger = false) =>
    `w-full rounded-full py-4 font-extrabold transition ${
      armed === a ? 'bg-red-500 text-white' : `bg-field ${danger ? 'text-red-500' : ''}`
    }`

  return (
    <Page className="bg-white">
      <TopBar title="Settings" onBack={() => go({ name: 'home' })} />
      <div className="space-y-3 p-6">
        <button className={cls('sample')} onClick={() => press('sample')}>
          {armed === 'sample' ? 'Tap again: replace all events' : 'Load sample week'}
        </button>
        <button className={cls('clear', true)} onClick={() => press('clear')}>
          {armed === 'clear' ? 'Tap again: delete everything' : 'Clear all data'}
        </button>
        <p className="pt-2 text-center text-sm font-bold text-muted">Data is stored only in this browser.</p>
      </div>
    </Page>
  )
}

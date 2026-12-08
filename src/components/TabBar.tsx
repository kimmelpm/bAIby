import { ChartColumn, House } from 'lucide-react'
import type { Go } from '../route'

/** Bottom tabs: Home and Statistics. */
export function TabBar({ tab, go }: { tab: 'home' | 'stats'; go: Go }) {
  const item = (id: 'home' | 'stats', label: string, Icon: typeof House) => (
    <button onClick={() => tab !== id && go(id === 'home' ? { name: 'home' } : { name: 'stats', view: 'day' })}
      aria-current={tab === id ? 'page' : undefined}
      className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-extrabold ${tab === id ? 'text-accent' : 'text-muted'}`}>
      <Icon size={24} strokeWidth={tab === id ? 2.4 : 1.8} />
      {label}
    </button>
  )
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-black/5 bg-white">
      <div className="mx-auto flex h-[72px] max-w-[420px] items-center px-6">
        {item('home', 'Home', House)}
        {item('stats', 'Statistics', ChartColumn)}
      </div>
    </nav>
  )
}

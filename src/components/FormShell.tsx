import { useState, type ReactNode } from 'react'
import type { EventType } from '../types'
import { Page, PrimaryButton, TopBar, TYPE } from './ui'

/** Header with coloured icon, scrolling body, Delete (when editing) and a Save pill in the type colour. */
export function FormShell({ type, children, error, onBack, onSave, onDelete }: {
  type: EventType
  children: ReactNode
  error?: string
  onBack: () => void
  onSave: () => void
  onDelete?: () => void
}) {
  const { label, Icon, text, bg } = TYPE[type]
  const [armed, setArmed] = useState(false)
  return (
    <Page className="bg-white">
      <TopBar title={label} onBack={onBack} icon={<Icon size={26} strokeWidth={1.8} className={text} />} />
      <div className="flex-1 space-y-5 p-6">{children}</div>
      <div className="sticky bottom-0 space-y-3 bg-white/90 p-6 pt-2 backdrop-blur">
        {error && <p role="alert" className="text-center font-bold text-red-500">{error}</p>}
        {onDelete && (
          <button type="button" onClick={() => (armed ? onDelete() : setArmed(true))}
            className={`w-full rounded-full py-3 font-extrabold ${armed ? 'bg-red-500 text-white' : 'text-red-500'}`}>
            {armed ? 'Tap again to delete' : 'Delete'}
          </button>
        )}
        <PrimaryButton className={bg} onClick={onSave}>Save</PrimaryButton>
      </div>
    </Page>
  )
}

/** Big grey digits; coloured while running. */
export function BigTimer({ text, live, color, small }: { text: string; live: boolean; color: string; small?: boolean }) {
  return (
    <div className={`text-center ${small ? 'text-[clamp(28px,9vw,40px)]' : 'text-6xl'} font-light tabular-nums tracking-tight ${live ? color : 'text-muted'}`}>{text}</div>
  )
}

/** Outlined pill timer button (Fell asleep / Left / Right). */
export function TimerButton({ children, onClick, active, disabled, ring, color, fill }: {
  children: ReactNode; onClick: () => void; active?: boolean; disabled?: boolean; ring: string; color: string; fill: string
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={`mx-auto flex min-w-[140px] items-center justify-center gap-2 rounded-full border-[3px] px-6 py-4 text-lg font-extrabold shadow-card transition active:scale-95 disabled:opacity-40
        ${ring} ${active ? `${fill} text-white` : `bg-white ${color}`}`}>
      {children}
    </button>
  )
}

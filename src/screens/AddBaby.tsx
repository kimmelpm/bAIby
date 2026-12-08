import { useState } from 'react'
import { Baby as BabyIcon, Mars, Venus } from 'lucide-react'
import type { Sex } from '../types'
import { saveBaby, uid } from '../storage/storage'
import { dateKey } from '../lib/time'
import { Field, Page, PrimaryButton, inputClass } from '../components/ui'

/** First run only: name, birthday, girl/boy. */
export default function AddBaby() {
  const [name, setName] = useState('')
  const [birthday, setBirthday] = useState(() => dateKey(new Date()))
  const [sex, setSex] = useState<Sex>('girl')
  const today = dateKey(new Date())
  const valid = name.trim() !== '' && birthday !== '' && birthday <= today

  const SexButton = ({ value, label }: { value: Sex; label: string }) => (
    <button type="button" onClick={() => setSex(value)} className="flex flex-col items-center gap-1.5">
      <span className={`grid h-16 w-16 place-items-center rounded-full transition
        ${sex === value ? 'bg-accent text-white' : 'bg-sand text-accent'}`}>
        {value === 'girl' ? <Venus size={28} strokeWidth={2.4} /> : <Mars size={28} strokeWidth={2.4} />}
      </span>
      <span className="text-sm font-bold text-muted">{label}</span>
    </button>
  )

  return (
    <Page className="bg-white">
      <header className="flex h-16 items-center justify-center border-b border-black/5">
        <h1 className="text-lg font-extrabold">Add baby</h1>
      </header>
      <form className="flex flex-1 flex-col gap-6 p-6"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) saveBaby({ id: uid(), name: name.trim(), birthday, sex })
        }}>
        <div className="flex items-center justify-center gap-8">
          <SexButton value="girl" label="Girl" />
          <span className="grid h-28 w-28 place-items-center rounded-full bg-sand text-accent">
            <BabyIcon size={56} strokeWidth={1.6} />
          </span>
          <SexButton value="boy" label="Boy" />
        </div>
        <Field label="Name">
          <input className={inputClass} placeholder="Baby's name" value={name} autoFocus
            onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Birthday">
          <input type="date" className={inputClass} value={birthday} max={today}
            onChange={(e) => setBirthday(e.target.value)} />
        </Field>
        <div className="mt-auto">
          <PrimaryButton type="submit" disabled={!valid}>Save</PrimaryButton>
        </div>
      </form>
    </Page>
  )
}

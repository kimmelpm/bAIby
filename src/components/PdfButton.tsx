import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { saveFile } from '../lib/download'
import { PrimaryButton } from './ui'

export const loadPdf = () => import('../pdf/reportPdf')
type PdfModule = Awaited<ReturnType<typeof loadPdf>>

/** Sticky "Download PDF" button. `make` builds the PDF once jsPDF has loaded. */
export function PdfButton({ filename, make }: { filename: string; make: (pdf: PdfModule) => Blob }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => void loadPdf(), []) // warm up jsPDF so the click is quick

  async function download() {
    setBusy(true)
    setMsg('')
    try {
      setMsg(await saveFile(filename, make(await loadPdf())))
    } catch {
      setMsg('Could not make the PDF.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sticky bottom-0 mx-auto w-full max-w-[420px] space-y-2 bg-gradient-to-t from-sand via-sand/95 to-transparent p-4 pt-8">
      {msg && <p role="status" className="text-center text-sm font-bold text-red-500">{msg}</p>}
      <PrimaryButton onClick={download} disabled={busy}>
        <span className="flex items-center justify-center gap-2"><Download size={20} />{busy ? 'Making PDF…' : 'Download PDF'}</span>
      </PrimaryButton>
    </div>
  )
}

/** Name safe for a file: 'Noa Levi' → 'Noa-Levi'. */
export const fileSafe = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, '-')

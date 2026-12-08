// One A4 page for the sleep consultant. Loaded on demand (jsPDF is large).
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { Baby } from '../types'
import type { WeeklyReport } from '../report/report'
import { WEEK_COLUMNS, dayRow, glance, glanceNote, weekTitle } from '../report/format'
import { addDays, at, babyAge, dateKey, fmtDay, fmtTime } from '../lib/time'

type RGB = [number, number, number]
const INK: RGB = [58, 58, 58]
const MUTED: RGB = [140, 140, 140]
const SLEEP: RGB = [108, 99, 255]
const NAP: RGB = [185, 181, 255]
const NIGHT_BG: RGB = [238, 236, 255]
const FIELD: RGB = [244, 242, 239]
const ACCENT: RGB = [255, 138, 112]

const W = 210
const M = 14 // margin
const CW = W - 2 * M // content width

export function weeklyPdf(baby: Baby, firstDay: string, w: WeeklyReport, now = new Date()): Blob {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const text = (s: string, x: number, y: number, size: number, color: RGB = INK, style = 'normal', opts = {}) => {
    doc.setFont('helvetica', style).setFontSize(size).setTextColor(...color)
    doc.text(s, x, y, opts)
  }
  const heading = (s: string, y: number) => text(s, M, y, 11, INK, 'bold')

  // 1. Title
  doc.setFillColor(...ACCENT).rect(0, 0, W, 4, 'F')
  text(`${baby.name}: weekly sleep report`, M, 18, 18, INK, 'bold')
  text(`${weekTitle(firstDay)}  ·  age ${babyAge(baby.birthday, at(addDays(firstDay, 6), 12))}`, M, 25, 10, MUTED)

  // 2. Week at a glance
  heading('Week at a glance', 35)
  const tiles = glance(w)
  const gap = 3, tw = (CW - gap * 6) / 7
  tiles.forEach(([label, value], i) => {
    const x = M + i * (tw + gap)
    doc.setFillColor(...FIELD).roundedRect(x, 38, tw, 16, 2, 2, 'F')
    text(value, x + tw / 2, 46, 12, i < 3 ? SLEEP : INK, 'bold', { align: 'center' })
    text(label, x + tw / 2, 51, 7, MUTED, 'normal', { align: 'center' })
  })
  text(glanceNote(w), M, tiles.length ? 59 : 44, 8, MUTED)

  // 3. Day-by-day table
  heading('Day by day', 68)
  autoTable(doc, {
    startY: 71,
    margin: { left: M, right: M },
    head: [WEEK_COLUMNS],
    body: w.days.map(dayRow),
    theme: 'plain',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: { top: 2, bottom: 2, left: 1.5, right: 1.5 }, textColor: INK, halign: 'right' },
    headStyles: { fontStyle: 'bold', textColor: MUTED, fontSize: 7.5, valign: 'bottom', lineColor: [220, 220, 220], lineWidth: { bottom: 0.3 } },
    columnStyles: { 0: { halign: 'left', fontStyle: 'bold', cellWidth: 24 } },
    alternateRowStyles: { fillColor: [250, 249, 247] },
    didParseCell: (c) => { if (c.column.index === 0) c.cell.styles.halign = 'left' },
  })
  const tableEnd = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
  if (w.days.some((d) => d.inProgress)) text('* day still in progress', M, tableEnd + 4, 7, MUTED)

  // 4. Sleep timeline: 07:00 → 07:00, one row per day
  let y = tableEnd + 13
  heading('Sleep timeline', y)
  const lx = M, bx = M + 24, bw = CW - 24, rh = 6.2, rg = 2.4
  y += 4
  w.days.forEach((d, i) => {
    const ry = y + i * (rh + rg)
    text(fmtDay(d.day), lx, ry + rh - 1.6, 8, INK, 'bold')
    doc.setFillColor(...FIELD).rect(bx, ry, bw, rh, 'F')
    doc.setFillColor(...NIGHT_BG).rect(bx + bw / 2, ry, bw / 2, rh, 'F') // 19:00 → 07:00
    doc.setDrawColor(215, 215, 215).setLineWidth(0.15)
    for (let h = 1; h < 8; h++) doc.line(bx + (h / 8) * bw, ry, bx + (h / 8) * bw, ry + rh) // 3-hour gridlines, under the bars
    for (const b of d.timeline) {
      doc.setFillColor(...(b.night ? SLEEP : NAP))
      doc.rect(bx + (b.from / 1440) * bw, ry + 0.6, Math.max(0.4, ((b.to - b.from) / 1440) * bw), rh - 1.2, 'F')
    }
  })
  const axisY = y + 7 * (rh + rg) + 1.5
  ;[7, 10, 13, 16, 19, 22, 1, 4, 7].forEach((h, i) => {
    const x = bx + (i / 8) * bw
    text(String(h).padStart(2, '0'), x, axisY + 1, 7, MUTED, 'normal', { align: i === 0 ? 'left' : i === 8 ? 'right' : 'center' })
  })
  // legend
  const ly = axisY + 6
  doc.setFillColor(...SLEEP).rect(bx, ly - 2.4, 6, 3, 'F'); text('Night sleep', bx + 8, ly, 7.5, MUTED)
  doc.setFillColor(...NAP).rect(bx + 32, ly - 2.4, 6, 3, 'F'); text('Nap', bx + 40, ly, 7.5, MUTED)
  doc.setFillColor(...NIGHT_BG).rect(bx + 52, ly - 2.4, 6, 3, 'F'); text('Night window 19:00 to 07:00', bx + 60, ly, 7.5, MUTED)

  // 5. Flags
  y = ly + 11
  heading('Flags', y)
  y += 5.5
  const flags = w.flags.length ? w.flags : ['None. Every logged sleep and feed has an end time.']
  const maxY = 280
  for (const f of flags) {
    if (y > maxY) { text(`… and ${flags.length - flags.indexOf(f)} more`, M, y, 8.5, MUTED); break }
    const lines = doc.setFontSize(8.5).splitTextToSize(`•  ${f}`, CW) as string[]
    text(lines.join('\n'), M, y, 8.5, w.flags.length ? INK : MUTED)
    y += lines.length * 4.2
  }

  // Footer
  const generated = `${fmtDay(dateKey(now), { day: 'numeric', month: 'short', year: 'numeric' })} ${fmtTime(now)}`
  text(`Generated ${generated} from logged events only. Times are Asia/Jerusalem, 24-hour.`, M, 290, 7, MUTED)

  return doc.output('blob')
}

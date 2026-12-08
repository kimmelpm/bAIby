// One-page A4 reports (weekly and daily). Loaded on demand (jsPDF is large).
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { Baby, BabyEvent } from '../types'
import type { Block, DailySummary, WeeklyReport } from '../report/report'
import { WEEK_COLUMNS, dayGlance, dayLog, dayRange, dayRow, glance, glanceNote, weekTitle } from '../report/format'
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
const HOURS = [7, 10, 13, 16, 19, 22, 1, 4, 7]

/** A blank A4 page plus small drawing helpers shared by both reports. */
function page(title: string, subtitle: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const text = (s: string, x: number, y: number, size: number, color: RGB = INK, style = 'normal', opts = {}) => {
    doc.setFont('helvetica', style).setFontSize(size).setTextColor(...color)
    doc.text(s, x, y, opts)
  }
  const heading = (s: string, y: number) => text(s, M, y, 11, INK, 'bold')

  doc.setFillColor(...ACCENT).rect(0, 0, W, 4, 'F')
  text(title, M, 18, 18, INK, 'bold')
  text(subtitle, M, 25, 10, MUTED)

  /** A row of tiles; the first `blue` values are sleep numbers. */
  function tiles(list: [string, string][], y: number, blue: number) {
    const gap = 3, tw = (CW - gap * (list.length - 1)) / list.length
    list.forEach(([label, value], i) => {
      const x = M + i * (tw + gap)
      doc.setFillColor(...FIELD).roundedRect(x, y, tw, 16, 2, 2, 'F')
      const size = value.length > 10 ? 8.5 : value.length > 7 ? 10.5 : 12
      text(value, x + tw / 2, y + 8, size, i < blue ? SLEEP : INK, 'bold', { align: 'center' })
      text(label, x + tw / 2, y + 13, 7, MUTED, 'normal', { align: 'center' })
    })
  }

  /** One 07:00 → 07:00 bar with the night window shaded and 3-hour gridlines under the sleep blocks. */
  function bar(blocks: Block[], x: number, y: number, w: number, h: number) {
    doc.setFillColor(...FIELD).rect(x, y, w, h, 'F')
    doc.setFillColor(...NIGHT_BG).rect(x + w / 2, y, w / 2, h, 'F')
    doc.setDrawColor(215, 215, 215).setLineWidth(0.15)
    for (let i = 1; i < 8; i++) doc.line(x + (i / 8) * w, y, x + (i / 8) * w, y + h)
    for (const b of blocks) {
      doc.setFillColor(...(b.night ? SLEEP : NAP))
      doc.rect(x + (b.from / 1440) * w, y + 0.6, Math.max(0.4, ((b.to - b.from) / 1440) * w), h - 1.2, 'F')
    }
  }

  /** Hour labels under a bar, then the legend. Returns the y below the legend. */
  function axis(x: number, y: number, w: number) {
    HOURS.forEach((h, i) =>
      text(String(h).padStart(2, '0'), x + (i / 8) * w, y, 7, MUTED, 'normal', { align: i === 0 ? 'left' : i === 8 ? 'right' : 'center' }))
    const ly = y + 5
    doc.setFillColor(...SLEEP).rect(x, ly - 2.4, 6, 3, 'F'); text('Night sleep', x + 8, ly, 7.5, MUTED)
    doc.setFillColor(...NAP).rect(x + 32, ly - 2.4, 6, 3, 'F'); text('Nap', x + 40, ly, 7.5, MUTED)
    doc.setFillColor(...NIGHT_BG).rect(x + 52, ly - 2.4, 6, 3, 'F'); text('Night window 19:00 to 07:00', x + 60, ly, 7.5, MUTED)
    return ly
  }

  function flags(list: string[], y: number) {
    heading('Flags', y)
    y += 5.5
    const all = list.length ? list : ['None. Every logged sleep and feed has an end time.']
    for (const [i, f] of all.entries()) {
      if (y > 280) { text(`… and ${all.length - i} more`, M, y, 8.5, MUTED); break }
      const lines = doc.setFontSize(8.5).splitTextToSize(`•  ${f}`, CW) as string[]
      text(lines.join('\n'), M, y, 8.5, list.length ? INK : MUTED)
      y += lines.length * 4.2
    }
  }

  function finish(now: Date): Blob {
    const generated = `${fmtDay(dateKey(now), { day: 'numeric', month: 'short', year: 'numeric' })} ${fmtTime(now)}`
    doc.setPage(doc.getNumberOfPages())
    text(`Generated ${generated} from logged events only. Times are Asia/Jerusalem, 24-hour.`, M, 290, 7, MUTED)
    return doc.output('blob')
  }

  const tableEnd = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
  const tableStyle = {
    theme: 'plain' as const,
    margin: { left: M, right: M },
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: { top: 1.6, bottom: 1.6, left: 1.5, right: 1.5 }, textColor: INK },
    headStyles: { fontStyle: 'bold' as const, textColor: MUTED, fontSize: 7.5, valign: 'bottom' as const, lineColor: [220, 220, 220] as RGB, lineWidth: { bottom: 0.3 } },
    alternateRowStyles: { fillColor: [250, 249, 247] as RGB },
  }

  return { doc, text, heading, tiles, bar, axis, flags, finish, tableEnd, tableStyle }
}

export function weeklyPdf(baby: Baby, firstDay: string, w: WeeklyReport, now = new Date()): Blob {
  const p = page(`${baby.name}: weekly sleep report`,
    `${weekTitle(firstDay)}  ·  age ${babyAge(baby.birthday, at(addDays(firstDay, 6), 12))}`)

  p.heading('Week at a glance', 35)
  const t = glance(w)
  p.tiles(t, 38, 3)
  p.text(glanceNote(w), M, t.length ? 59 : 44, 8, MUTED)

  p.heading('Day by day', 68)
  autoTable(p.doc, {
    ...p.tableStyle,
    startY: 71,
    head: [WEEK_COLUMNS],
    body: w.days.map(dayRow),
    styles: { ...p.tableStyle.styles, cellPadding: { top: 2, bottom: 2, left: 1.5, right: 1.5 }, halign: 'right' },
    columnStyles: { 0: { halign: 'left', fontStyle: 'bold', cellWidth: 24 } },
    didParseCell: (c) => { if (c.column.index === 0) c.cell.styles.halign = 'left' },
  })
  const end = p.tableEnd()
  if (w.days.some((d) => d.inProgress)) p.text('* day still in progress', M, end + 4, 7, MUTED)

  let y = end + 13
  p.heading('Sleep timeline', y)
  const bx = M + 24, bw = CW - 24, rh = 6.2, rg = 2.4
  y += 4
  w.days.forEach((d, i) => {
    const ry = y + i * (rh + rg)
    p.text(fmtDay(d.day), M, ry + rh - 1.6, 8, INK, 'bold')
    p.bar(d.timeline, bx, ry, bw, rh)
  })
  const ly = p.axis(bx, y + 7 * (rh + rg) + 2.5, bw)

  p.flags(w.flags, ly + 11)
  return p.finish(now)
}

export function dailyPdf(baby: Baby, s: DailySummary, events: BabyEvent[], now = new Date()): Blob {
  const p = page(`${baby.name}: daily report`,
    `${dayRange(s.day)}  ·  age ${babyAge(baby.birthday, at(s.day, 12))}${s.inProgress ? '  ·  day in progress, numbers so far' : ''}`)

  p.heading('Day at a glance', 35)
  p.tiles(dayGlance(s), 38, 3)

  p.heading('Sleep', 64)
  p.bar(s.timeline, M, 67, CW, 9)
  const ly = p.axis(M, 80.5, CW)

  p.heading('All events', ly + 10)
  autoTable(p.doc, {
    ...p.tableStyle,
    startY: ly + 13,
    head: [['Time', 'Event', 'Details']],
    body: dayLog(events, s.day),
    columnStyles: { 0: { cellWidth: 16, fontStyle: 'bold' }, 1: { cellWidth: 30 } },
    didParseCell: (c) => {
      if (c.section === 'body' && String(c.row.raw instanceof Array ? c.row.raw[2] : '').includes('no end')) c.cell.styles.textColor = [220, 50, 50]
    },
  })

  p.flags(s.flags, p.tableEnd() + 9)
  return p.finish(now)
}

import type { Block } from '../report/report'

const HOURS = [7, 10, 13, 16, 19, 22, 1, 4, 7]
const pct = (min: number) => `${(min / 1440) * 100}%`

/** 07:00 → 07:00 bar. Night sleep dark purple, naps light purple, evening window shaded. */
export function Timeline({ blocks, labels = true, height = 'h-10' }: { blocks: Block[]; labels?: boolean; height?: string }) {
  return (
    <div>
      <div className={`relative ${height} overflow-hidden rounded-xl bg-field`}>
        {/* night window 19:00 → 07:00 */}
        <div className="absolute inset-y-0 right-0 bg-sleep-soft/60" style={{ left: pct(12 * 60) }} />
        {blocks.map((b, i) => (
          <div key={i} className={`absolute inset-y-1 rounded-md ${b.night ? 'bg-sleep' : 'bg-sleep/45'}`}
            style={{ left: pct(b.from), width: `max(2px, ${pct(b.to - b.from)})` }} />
        ))}
      </div>
      {labels && (
        <div className="relative mt-1 h-4 text-[11px] font-bold text-muted">
          {HOURS.map((h, i) => (
            <span key={i} className="absolute -translate-x-1/2 tabular-nums first:translate-x-0 last:-translate-x-full"
              style={{ left: pct(i * 180) }}>{String(h).padStart(2, '0')}</span>
          ))}
        </div>
      )}
    </div>
  )
}

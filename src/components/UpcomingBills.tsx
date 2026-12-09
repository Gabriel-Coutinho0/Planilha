import { formatBRL, formatDate } from '../lib/format'
import type { UpcomingItem } from '../lib/informativos'

interface Props {
  items: UpcomingItem[]
  days: number
  onOpenCards: () => void
}

const when = (n: number) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`)

/** Contas e faturas que vencem nos próximos dias, no topo do mês. */
export default function UpcomingBills({ items, days, onOpenCards }: Props) {
  if (items.length === 0) return null
  const total = items.reduce((s, i) => s + i.amount, 0)
  return (
    <section className="rounded-2xl border border-sky-800 bg-sky-950/30 px-3 py-2.5 sm:px-4 sm:py-3" aria-label="Vencimentos próximos">
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-sm font-semibold text-sky-100">🗓️ Vence nos próximos {days} dias</h3>
        <span className="text-xs font-semibold tabular-nums text-sky-200">{formatBRL(total)}</span>
      </div>
      <ul className="space-y-1">
        {items.map((i) => (
          <li key={i.key} className="flex items-center justify-between gap-3 text-xs">
            <span className="flex min-w-0 items-center gap-2 text-slate-200">
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                  i.inDays <= 1 ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-700/60 text-slate-300'
                }`}
              >
                {when(i.inDays)}
              </span>
              {i.kind === 'fatura' ? (
                <button className="truncate text-left underline-offset-2 hover:underline" onClick={onOpenCards}>
                  💳 {i.label}
                </button>
              ) : (
                <span className="truncate">{i.label}</span>
              )}
              <span className="shrink-0 text-slate-500">{formatDate(i.date)}</span>
            </span>
            <span className="shrink-0 tabular-nums text-slate-100">{formatBRL(i.amount)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

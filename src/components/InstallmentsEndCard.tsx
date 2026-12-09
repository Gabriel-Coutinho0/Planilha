import { formatBRL } from '../lib/format'
import type { InstallmentsEnd } from '../lib/informativos'

interface Props {
  data: InstallmentsEnd
}

/** Quando as parcelas terminam e quanto isso libera por mês. */
export default function InstallmentsEndCard({ data }: Props) {
  if (data.lastLabel == null) return null
  return (
    <div className="card p-4">
      <h3 className="text-sm font-semibold text-slate-200">Quando as parcelas terminam</h3>
      <p className="mb-3 text-[11px] text-slate-500">
        Hoje você paga {formatBRL(data.nowMonthly)} por mês em parcelas. A última termina em{' '}
        <strong className="text-slate-300">{data.lastLabel}</strong>.
      </p>
      {data.releases.length > 0 ? (
        <ul className="space-y-1.5">
          {data.releases.slice(0, 8).map((r) => (
            <li
              key={r.label}
              className="flex flex-wrap items-center justify-between gap-x-3 rounded-lg bg-emerald-500/10 px-3 py-1.5 text-xs"
            >
              <span className="font-semibold text-emerald-200">{r.label}</span>
              <span className="text-slate-300">
                libera <strong className="tabular-nums text-emerald-300">{formatBRL(r.freed)}</strong> por mês
                <span className="text-slate-500">
                  {' '}
                  · {r.remaining > 0 ? `ficam ${formatBRL(r.remaining)} de parcelas` : 'sem mais parcelas'}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-slate-400">As parcelas atuais seguem no mesmo valor até o fim.</p>
      )}
    </div>
  )
}

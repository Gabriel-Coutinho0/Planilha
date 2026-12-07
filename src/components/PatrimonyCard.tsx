import { formatBRL } from '../lib/format'
import { useCollapsed } from '../lib/useCollapsed'

interface Props {
  contas: number
  caixinhas: number
  investimentos: number
  /** O que ainda falta receber menos o que ainda falta pagar até o fim do ano (só o que já está lançado/cadastrado). */
  forecastDelta: number
  /** Fim do período da previsão, ex.: "dez/2026". */
  endLabel: string
}

function Item({ label, value }: { label: string; value: number }) {
  return (
    <span className="whitespace-nowrap">
      {label}{' '}
      <span className={`font-semibold ${value >= 0 ? 'text-slate-200' : 'text-rose-400'}`}>
        {formatBRL(value)}
      </span>
    </span>
  )
}

/** Patrimônio de hoje (o que você tem agora) e, ao lado, quanto deve ter no fim do ano com o que já está previsto. */
export default function PatrimonyCard({ contas, caixinhas, investimentos, forecastDelta, endLabel }: Props) {
  const total = contas + caixinhas + investimentos
  const forecast = total + forecastDelta
  // no celular o card começa recolhido (total e previsão); no computador os detalhes ficam sempre à mostra
  const [open, toggle] = useCollapsed('sec-patrimonio', false)

  return (
    <div className="card border-emerald-900/40 bg-gradient-to-br from-emerald-500/[0.06] to-transparent p-3 sm:p-4">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full items-end justify-between gap-3 text-left lg:pointer-events-none"
      >
        <span>
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Patrimônio hoje
          </span>
          <span
            className={`block text-2xl font-bold tabular-nums sm:text-3xl ${total >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
          >
            {formatBRL(total)}
          </span>
        </span>
        <span className="text-right">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Previsto em {endLabel}
          </span>
          <span className={`block text-base font-bold tabular-nums sm:text-lg ${forecast >= 0 ? 'text-slate-200' : 'text-rose-400'}`}>
            {formatBRL(forecast)}
          </span>
          <span className="text-[11px] text-slate-500 lg:hidden">{open ? '▾ menos' : '▸ detalhes'}</span>
        </span>
      </button>
      <div className={`mt-3 flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400 ${open ? 'flex' : 'hidden lg:flex'}`}>
        <Item label="Em conta" value={contas} />
        <Item label="Guardado" value={caixinhas} />
        <Item label="Investido" value={investimentos} />
        <span className="whitespace-nowrap" title="O que falta receber menos o que falta pagar até o fim do ano (faturas, contas, fixos e dívidas já lançados). Não inclui gastos do dia a dia que ainda não aconteceram.">
          A receber − a pagar até {endLabel}{' '}
          <span className={`font-semibold ${forecastDelta >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
            {forecastDelta >= 0 ? '+' : '−'} {formatBRL(Math.abs(forecastDelta))}
          </span>
        </span>
      </div>
    </div>
  )
}

import { formatBRL } from '../lib/format'
import { useCollapsed } from '../lib/useCollapsed'

interface Props {
  year: number
  contas: number
  caixinhas: number
  investimentos: number
  remaining: number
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

export default function PatrimonyCard({ year, contas, caixinhas, investimentos, remaining }: Props) {
  const total = contas + caixinhas + investimentos + remaining
  // no celular o card começa recolhido (só o total); no computador os detalhes ficam sempre à mostra
  const [open, toggle] = useCollapsed('sec-patrimonio', false)

  return (
    <div className="card border-emerald-900/40 bg-gradient-to-br from-emerald-500/[0.06] to-transparent p-3 sm:p-4">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 text-left lg:pointer-events-none"
      >
        <span>
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Patrimônio <span className="hidden sm:inline">— saldo atual + sobra prevista de {year}</span>
          </span>
          <span
            className={`block text-2xl font-bold tabular-nums sm:text-3xl ${total >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
          >
            {formatBRL(total)}
          </span>
        </span>
        <span className="text-[11px] text-slate-500 lg:hidden">{open ? '▾ menos' : '▸ detalhes'}</span>
      </button>
      <div className={`mt-3 flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400 ${open ? 'flex' : 'hidden lg:flex'}`}>
        <Item label="Em conta" value={contas} />
        <Item label="Guardado" value={caixinhas} />
        <Item label="Investido" value={investimentos} />
        <Item label={`Sobra ${year}`} value={remaining} />
      </div>
    </div>
  )
}

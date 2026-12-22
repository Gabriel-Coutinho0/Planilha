import { useState } from 'react'
import { formatBRL, formatDate } from '../lib/format'
import type { UpcomingItem } from '../lib/informativos'

interface Props {
  items: UpcomingItem[]
  days: number
  contas: number
  caixinhas: number
  investimentos: number
  /** A receber menos a pagar até o fim do ano. */
  forecastDelta: number
  endLabel: string
  onOpenCards: () => void
  onOpenAccounts: () => void
}

const when = (n: number) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`)

/** Topo da tela Mês: o que vence e quanto eu tenho. Tocar num quadro mostra a explicação e a lista. */
export default function QuickSummary({
  items,
  days,
  contas,
  caixinhas,
  investimentos,
  forecastDelta,
  endLabel,
  onOpenCards,
  onOpenAccounts,
}: Props) {
  const dueTotal = items.reduce((s, i) => s + i.amount, 0)
  const have = contas + caixinhas + investimentos
  const urgent = items.some((i) => i.inDays <= 1)
  // null = a pessoa ainda não escolheu: a lista abre sozinha quando algo vence hoje ou amanhã
  const [choice, setChoice] = useState<'due' | 'have' | 'none' | null>(null)
  const open = choice ?? (urgent ? 'due' : 'none')
  const toggle = (k: 'due' | 'have') => setChoice(open === k ? 'none' : k)

  const tile = (on: boolean) =>
    `card min-w-0 p-3 text-left transition ${on ? 'border-emerald-700/60 bg-slate-800/60' : 'hover:bg-slate-800/40'}`
  const label = 'block text-[11px] font-semibold uppercase tracking-wide text-slate-400'

  return (
    <section aria-label="Resumo rápido" className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={tile(open === 'due')} onClick={() => toggle('due')} aria-expanded={open === 'due'}>
          <span className={label}>Vence em {days} dias</span>
          <span className={`block truncate text-xl font-bold tabular-nums ${urgent ? 'text-amber-300' : 'text-slate-100'}`}>
            {formatBRL(dueTotal)}
          </span>
          <span className="block text-[11px] text-slate-500">
            {items.length === 0 ? 'nada a vencer' : `${items.length} ${items.length === 1 ? 'conta' : 'contas'}`}{' '}
            {open === 'due' ? '▾' : '▸'}
          </span>
        </button>
        <button type="button" className={tile(open === 'have')} onClick={() => toggle('have')} aria-expanded={open === 'have'}>
          <span className={label}>Tenho hoje</span>
          <span className={`block truncate text-xl font-bold tabular-nums ${have >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {formatBRL(have)}
          </span>
          <span className="block text-[11px] text-slate-500">contas e guardado {open === 'have' ? '▾' : '▸'}</span>
        </button>
      </div>

      {open === 'due' && (
        <div className="card p-3">
          {items.length === 0 ? (
            <p className="text-xs text-slate-400">Nenhuma conta ou fatura vence nos próximos {days} dias. 🎉</p>
          ) : (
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
                      <button type="button" className="truncate text-left underline-offset-2 hover:underline" onClick={onOpenCards}>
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
          )}
        </div>
      )}

      {open === 'have' && (
        <div className="card p-3 text-xs">
          <p className="mb-2 text-slate-400">É o dinheiro que existe agora nas suas contas, caixinhas e investimentos.</p>
          <ul className="space-y-1">
            {(
              [
                ['Em conta', contas],
                ['Guardado', caixinhas],
                ['Investido', investimentos],
              ] as const
            ).map(([name, v]) => (
              <li key={name} className="flex justify-between gap-3 text-slate-400">
                <span>{name}</span>
                <span className="tabular-nums text-slate-200">{formatBRL(v)}</span>
              </li>
            ))}
            <li className="flex justify-between gap-3 border-t border-slate-800 pt-1 text-slate-400">
              <span>Previsto em {endLabel} (somando o que falta receber e pagar)</span>
              <span className={`shrink-0 tabular-nums ${have + forecastDelta >= 0 ? 'text-slate-200' : 'text-rose-400'}`}>
                {formatBRL(have + forecastDelta)}
              </span>
            </li>
          </ul>
          <button type="button" className="mt-2 text-[11px] font-medium text-emerald-300" onClick={onOpenAccounts}>
            Ver contas e caixinhas →
          </button>
        </div>
      )}
    </section>
  )
}

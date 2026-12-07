import { useState } from 'react'
import type { Cashflow } from '../lib/cashflow'
import { MONTHS, formatBRL } from '../lib/format'

interface Props {
  year: number
  month: number
  flow: Cashflow
  hasAccounts: boolean
  /** Tem caixinha cadastrada (mostra a opção de somar ou não). */
  hasCaixinhas: boolean
  withCaixinhas: boolean
  onWithCaixinhas: (v: boolean) => void
}

const tone = (v: number) => (v >= 0 ? 'text-emerald-300' : 'text-rose-300')

/** Saldo das contas no mês: Inicial → Saldo (o que já aconteceu) → Previsto (com o que falta entrar e sair). */
export default function CashflowCard({ year, month, flow, hasAccounts, hasCaixinhas, withCaixinhas, onWithCaixinhas }: Props) {
  if (!hasAccounts) {
    return (
      <div className="mb-4 rounded-xl bg-slate-800/30 p-3 text-xs text-slate-400">
        Cadastre uma <strong className="text-slate-300">conta bancária</strong> em "Contas, caixinhas e
        investimentos" pra ver o saldo mês a mês.
      </div>
    )
  }
  const past = flow.kind === 'past'
  const [details, setDetails] = useState(false)
  const cx = flow.parts.caixinhas
  const split = (k: 'initial' | 'balance' | 'expected') =>
    cx ? (
      <p className="mt-0.5 hidden text-[10px] leading-tight text-slate-500 tabular-nums sm:block">
        contas {formatBRL(flow.parts.contas[k])}
        <br />
        caixinhas {formatBRL(cx[k])}
      </p>
    ) : null
  return (
    <div className="mb-4 rounded-xl bg-slate-800/30 p-3">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-300">
          {cx ? 'Saldo · contas e caixinhas' : 'Saldo das contas'} · {MONTHS[month - 1]} {year}
        </h3>
        <span className="text-[11px] text-slate-500">
          {past ? 'mês encerrado' : flow.kind === 'current' ? 'mês atual' : 'previsão'}
        </span>
      </div>
      {hasCaixinhas && (
        <label className="mb-2 flex items-center gap-1.5 text-[11px] text-slate-400">
          <input
            type="checkbox"
            className="h-3.5 w-3.5 accent-emerald-500"
            checked={withCaixinhas}
            onChange={(e) => onWithCaixinhas(e.target.checked)}
          />
          incluir caixinhas
        </label>
      )}

      <div className={`grid gap-2 text-center ${past ? 'grid-cols-2' : 'grid-cols-3'}`}>
        <div className="rounded-lg bg-slate-800/50 p-2">
          <p className="text-[10px] uppercase text-slate-500">Inicial</p>
          <p className={`text-sm font-bold tabular-nums ${tone(flow.initial)}`}>{formatBRL(flow.initial)}</p>
          {split('initial')}
        </div>
        <div className="rounded-lg bg-slate-800/50 p-2">
          <p className="text-[10px] uppercase text-slate-500">{past ? 'Final' : 'Saldo'}</p>
          <p className={`text-sm font-bold tabular-nums ${tone(flow.balance)}`}>{formatBRL(flow.balance)}</p>
          {split('balance')}
        </div>
        {!past && (
          <div className="rounded-lg bg-slate-800/50 p-2">
            <p className="text-[10px] uppercase text-slate-500">Previsto</p>
            <p className={`text-sm font-bold tabular-nums ${tone(flow.expected)}`}>{formatBRL(flow.expected)}</p>
            {split('expected')}
          </div>
        )}
      </div>

      <button
        type="button"
        className="mt-2 text-[11px] font-medium text-slate-400 hover:text-slate-200"
        onClick={() => setDetails((v) => !v)}
        aria-expanded={details}
      >
        {details ? '▾ esconder detalhes' : '▸ ver detalhes'}
      </button>

      {details && cx && (
        <ul className="mt-2 space-y-1 text-xs sm:hidden">
          {(
            [
              ['Contas', flow.parts.contas],
              ['Caixinhas', cx],
            ] as const
          ).map(([label, p]) => (
            <li key={label} className="flex flex-wrap justify-between gap-x-3 text-slate-400">
              <span className="font-semibold text-slate-300">{label}</span>
              <span className="tabular-nums">
                {past ? 'final' : 'saldo'} {formatBRL(p.balance)}
                {!past && ` · previsto ${formatBRL(p.expected)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {details && !past && (
        <ul className="mt-2 space-y-1 text-xs">
          <li className="flex justify-between text-slate-400">
            <span>🕓 Receitas a receber</span>
            <span className="tabular-nums text-emerald-300">+ {formatBRL(flow.incomesPending)}</span>
          </li>
          <li className="flex justify-between text-slate-400">
            <span>Despesas a pagar</span>
            <span className="tabular-nums text-rose-300">− {formatBRL(flow.expensesPending)}</span>
          </li>
          <li className="flex justify-between text-slate-400">
            <span>💳 Faturas de cartão a pagar</span>
            <span className="tabular-nums text-rose-300">− {formatBRL(flow.invoicesPending)}</span>
          </li>
        </ul>
      )}
      {details && (
      <p className="mt-2 text-[11px] text-slate-500">
        {cx
          ? 'Contas bancárias + caixinhas (com o rendimento estimado até a data; investimentos ficam de fora). '
          : 'Só contas bancárias. '}
        O saldo muda quando você recebe uma receita ou desconta um gasto da conta; o previsto soma o que
        falta entrar e sair (nas contas: as caixinhas ficam como estão). Atrasados caem no mês atual. O
        previsto de um mês é o inicial do seguinte.
      </p>
      )}
    </div>
  )
}

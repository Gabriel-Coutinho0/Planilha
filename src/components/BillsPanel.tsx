import { useMemo, useState } from 'react'
import type { FixedExpense, Transaction } from '../types'
import { MONTHS_SHORT, formatBRL, formatDate, todayISO } from '../lib/format'
import MethodBadge from './MethodBadge'
import CategoryTag from './CategoryTag'
import BankTag from './BankTag'
import NoteText from './NoteText'
import { fixedAppliesToMonth, fixedAt, fixedDueDate, isFixedLate } from '../lib/fixedExpense'

const NO_BANK = 'Sem banco'
const NO_CATEGORY = 'Sem categoria'

type GroupBy = 'bank' | 'category' | 'none'

const GROUP_OPTIONS: { value: GroupBy; label: string }[] = [
  { value: 'bank', label: 'Banco' },
  { value: 'category', label: 'Categoria' },
  { value: 'none', label: 'Sem agrupar' },
]

function groupKeyFor(row: Row, groupBy: GroupBy): string | null {
  if (groupBy === 'none') return null
  if (groupBy === 'bank') return (row.kind === 'tx' ? row.tx.bank : row.f.bank) || NO_BANK
  return (row.kind === 'tx' ? row.tx.category : row.f.category) || NO_CATEGORY
}

interface Props {
  year: number
  /** Mostra contas até esse mês (ex: 9 = só até setembro; 0 = nenhuma; 12 = ano todo). */
  throughMonth: number
  /** Meses cujos gastos fixos não pagos devem aparecer aqui (ex: [9] = só setembro). */
  fixedMonths: number[]
  transactions: Transaction[]
  fixedExpenses: FixedExpense[]
  isFixedPaid: (fixedExpenseId: string, month: number) => boolean
  onSetPaid: (id: string, paid: boolean) => Promise<void>
  onSetFixedPaid: (fixedExpenseId: string, month: number, paid: boolean) => Promise<void>
  onPostpone: (id: string) => Promise<void>
  onDeleteTransaction: (tx: Transaction) => void
  /** Abre o pagamento de um boleto (marca pago e desconta de uma conta). */
  onPayBoleto: (tx: Transaction) => void
  onPayFixedBoleto: (f: FixedExpense, month: number) => void
}

type Row =
  | { kind: 'tx'; key: string; sort: string; tx: Transaction }
  | { kind: 'fixed'; key: string; sort: string; f: FixedExpense; month: number }

const pad = (n: number) => String(n).padStart(2, '0')

export default function BillsPanel({
  year,
  throughMonth,
  fixedMonths,
  transactions,
  fixedExpenses,
  isFixedPaid,
  onSetPaid,
  onSetFixedPaid,
  onPostpone,
  onDeleteTransaction,
  onPayBoleto,
  onPayFixedBoleto,
}: Props) {
  const today = todayISO()
  const [groupBy, setGroupBy] = useState<GroupBy>('bank')

  const rows = useMemo<Row[]>(() => {
    const txRows: Row[] = transactions
      .filter((t) => !t.paid && t.month <= throughMonth)
      .map((t) => ({
        kind: 'tx',
        key: t.id,
        sort: t.due_date ?? t.occurred_on,
        tx: t,
      }))

    const fixedRows: Row[] = []
    for (const m of fixedMonths) {
      for (const f of fixedExpenses) {
        // antes do mês em que o fixo foi cadastrado não cobra "atrasado"
        const now = new Date()
        const past = year * 12 + m < now.getFullYear() * 12 + now.getMonth() + 1
        if (fixedAppliesToMonth(f, year, m) && !isFixedPaid(f.id, m) && (!past || isFixedLate(f, year, m))) {
          fixedRows.push({
            kind: 'fixed',
            key: `${f.id}-${m}`,
            sort: fixedDueDate(fixedAt(f, year, m), year, m) ?? `${year}-${pad(m)}-10`,
            f: fixedAt(f, year, m),
            month: m,
          })
        }
      }
    }
    return [...txRows, ...fixedRows].sort((a, b) => a.sort.localeCompare(b.sort))
  }, [transactions, fixedExpenses, isFixedPaid, fixedMonths, throughMonth, year])

  const total = rows.reduce(
    (s, r) => s + Number(r.kind === 'tx' ? r.tx.amount : r.f.amount),
    0,
  )
  const overdue = rows.filter((r) => r.kind === 'tx' && r.tx.due_date != null && r.tx.due_date < today)
  const overdueTotal = overdue.reduce(
    (s, r) => s + Number(r.kind === 'tx' ? r.tx.amount : 0),
    0,
  )

  const groups = useMemo(() => {
    if (groupBy === 'none') return null
    const map = new Map<string, Row[]>()
    for (const r of rows) {
      const key = groupKeyFor(r, groupBy)!
      const arr = map.get(key)
      if (arr) arr.push(r)
      else map.set(key, [r])
    }
    return [...map.entries()]
      .map(([name, groupRows]) => ({
        name,
        rows: groupRows,
        total: groupRows.reduce((s, r) => s + Number(r.kind === 'tx' ? r.tx.amount : r.f.amount), 0),
      }))
      .sort((a, b) => b.total - a.total)
  }, [rows, groupBy])

  function renderRow(r: Row) {
    return r.kind === 'fixed' ? (
      <li
        key={r.key}
        className="flex flex-col gap-1.5 py-2.5 text-sm sm:flex-row sm:items-center sm:gap-2"
      >
        <div className="flex min-w-0 items-start gap-2 sm:flex-1">
          <input
            type="checkbox"
            checked={false}
            onChange={() => void onSetFixedPaid(r.f.id, r.month, true)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
            title="Marcar como pago"
          />
          <span className="w-8 shrink-0 text-[11px] font-semibold text-slate-500">
            {MONTHS_SHORT[r.month - 1]}
          </span>
          <div className="min-w-0 flex-1">
            <p className="break-words">{r.f.name}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
              <span className="rounded bg-slate-700/60 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                fixo
              </span>
              {fixedDueDate(r.f, year, r.month) && (
                <span>vence {formatDate(fixedDueDate(r.f, year, r.month))}</span>
              )}
              {isFixedLate(r.f, year, r.month) && (
                <span className="font-semibold text-rose-400">atrasado</span>
              )}
              <MethodBadge method={r.f.method} />
              <BankTag bank={r.f.bank} />
              <CategoryTag category={r.f.category} />
            </p>
            <NoteText note={r.f.note} />
          </div>
        </div>
        <div className="flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2 self-end sm:self-auto">
          <span className="tabular-nums text-rose-300">{formatBRL(Number(r.f.amount))}</span>
          {r.f.method === 'boleto' && (
            <button
              className="btn-primary px-2.5 py-0.5 text-[11px]"
              onClick={() => onPayFixedBoleto(r.f, r.month)}
              title="Pagar este boleto e descontar de uma conta"
            >
              pagar boleto
            </button>
          )}
        </div>
      </li>
    ) : (
      <BillTxRow
        key={r.key}
        tx={r.tx}
        today={today}
        onPaid={() => void onSetPaid(r.tx.id, true)}
        onPayBoleto={r.tx.method === 'boleto' ? () => onPayBoleto(r.tx) : undefined}
        onPostpone={() => void onPostpone(r.tx.id)}
        onDelete={() => onDeleteTransaction(r.tx)}
      />
    )
  }

  return (
    <div id="contas-a-pagar" className="card scroll-mt-20 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-300">Contas a pagar</h3>
          <p className="text-[11px] text-slate-500">
            {year} · mês corrente e atrasadas (parcelas futuras aparecem no mês delas)
          </p>
        </div>
        <div className="text-sm">
          <span className="font-bold text-amber-300 tabular-nums">{formatBRL(total)}</span>
          {overdue.length > 0 && (
            <span className="ml-2 text-xs font-semibold text-rose-400">
              {formatBRL(overdueTotal)} atrasado
            </span>
          )}
        </div>
      </div>

      {rows.length > 0 && (
        <div className="mb-3 flex items-center gap-1.5">
          <span className="text-[11px] text-slate-500">Agrupar por</span>
          <div className="flex rounded-lg bg-slate-800/60 p-0.5 text-xs font-semibold">
            {GROUP_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setGroupBy(opt.value)}
                className={`rounded-md px-2.5 py-1 transition ${
                  groupBy === opt.value ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="py-3 text-xs text-slate-500">Nenhuma conta pendente. Tudo pago 🎉</p>
      ) : groups ? (
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.name}>
              <div className="mb-1 flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-slate-300">{g.name}</h4>
                <span className="text-xs font-semibold text-slate-400 tabular-nums">
                  {formatBRL(g.total)}
                </span>
              </div>
              <ul className="divide-y divide-slate-800">{g.rows.map(renderRow)}</ul>
            </div>
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-slate-800">{rows.map(renderRow)}</ul>
      )}
    </div>
  )
}

function BillTxRow({
  tx,
  today,
  onPaid,
  onPayBoleto,
  onPostpone,
  onDelete,
}: {
  tx: Transaction
  today: string
  onPaid: () => void
  onPayBoleto?: () => void
  onPostpone: () => void
  onDelete: () => void
}) {
  const isOverdue = tx.due_date != null && tx.due_date < today
  return (
    <li className="flex flex-col gap-1.5 py-2.5 text-sm sm:flex-row sm:items-center sm:gap-2">
      <div className="flex min-w-0 items-start gap-2 sm:flex-1">
        <input
          type="checkbox"
          checked={false}
          onChange={onPaid}
          className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
          title="Marcar como pago"
        />
        <span className="w-8 shrink-0 text-[11px] font-semibold text-slate-500">
          {MONTHS_SHORT[tx.month - 1]}
        </span>
        <div className="min-w-0 flex-1">
          <p className="break-words">{tx.description}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
            <MethodBadge method={tx.method} />
            <BankTag bank={tx.bank} />
            <CategoryTag category={tx.category} />
            <span className={isOverdue ? 'font-semibold text-rose-400' : ''}>
              {tx.due_date ? `vence ${formatDate(tx.due_date, true)}` : 'sem vencimento'}
              {isOverdue ? ' · atrasada' : ''}
            </span>
          </p>
          <NoteText note={tx.note} />
        </div>
      </div>
      <div className="flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2 self-end sm:self-auto">
        <span className="tabular-nums text-rose-300">{formatBRL(Number(tx.amount))}</span>
        {onPayBoleto && (
          <button
            className="btn-primary px-2.5 py-0.5 text-[11px]"
            onClick={onPayBoleto}
            title="Pagar este boleto e descontar de uma conta"
          >
            pagar boleto
          </button>
        )}
        {isOverdue && (
          <button
            className="btn-ghost px-2 py-0.5 text-[11px]"
            onClick={onPostpone}
            title="Mover esta conta para o próximo mês"
          >
            adiar →
          </button>
        )}
        <button
          className="btn-danger px-2 py-0.5 text-xs"
          onClick={onDelete}
          title={tx.group_id ? 'Apagar parcelamento inteiro' : 'Remover'}
        >
          ✕
        </button>
      </div>
    </li>
  )
}

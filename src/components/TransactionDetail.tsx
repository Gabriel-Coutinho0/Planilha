import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Transaction, TxItem, TxShare } from '../types'
import { METHOD_LABEL } from '../types'
import { MONTHS_SHORT, formatBRL, formatDate } from '../lib/format'
import { spent } from '../lib/split'
import CategoryTag from './CategoryTag'
import ItemsEditor, { itemsToRows, rowsToItems, type ItemRow } from './ItemsEditor'
import type { ItemInput } from '../lib/items'

interface Props {
  tx: Transaction
  cardName?: string
  accountName?: string
  shares?: TxShare[]
  items: TxItem[]
  /** Parcelas do mesmo parcelamento que estão carregadas (do ano em tela). */
  siblings: Transaction[]
  today: string
  onClose: () => void
  onTogglePaid: (v: boolean) => void
  onEdit: () => void
  onSplit: () => void
  onSaveItems: (items: ItemInput[]) => Promise<void>
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="break-words text-sm text-slate-200">{children}</dd>
    </div>
  )
}

/** Detalhes de um lançamento numa aba lateral (celular: sobe de baixo): dados, parcelamento, divisão e itens. */
export default function TransactionDetail({
  tx,
  cardName,
  accountName,
  shares,
  items,
  siblings,
  today,
  onClose,
  onTogglePaid,
  onEdit,
  onSplit,
  onSaveItems,
}: Props) {
  const [rows, setRows] = useState<ItemRow[]>(() => itemsToRows(items))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setRows(itemsToRows(items))
  }, [items])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const overdue = !tx.paid && tx.due_date != null && tx.due_date < today
  const dirty = JSON.stringify(rowsToItems(rows)) !== JSON.stringify(items.map((i) => ({ name: i.name, amount: Number(i.amount) })))
  const inputItems = rowsToItems(rows)
  const sum = inputItems.reduce((s, i) => s + i.amount, 0)

  const group = useMemo(
    () => [...siblings].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on)),
    [siblings],
  )

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await onSaveItems(inputItems)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não consegui salvar os itens.')
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-end bg-black/50 backdrop-blur-[2px] sm:items-stretch" onClick={onClose}>
      <aside
        className="card flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-b-none sm:max-h-none sm:w-[26rem] sm:rounded-none sm:rounded-l-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Detalhes de ${tx.description}`}
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-800 p-4">
          <div className="min-w-0">
            <h2 className="break-words text-base font-bold text-slate-100">{tx.description}</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
              <span
                className={`font-semibold ${tx.paid ? 'text-emerald-300' : overdue ? 'text-rose-400' : 'text-amber-300'}`}
              >
                {tx.paid ? 'pago' : overdue ? 'atrasado' : 'a pagar'}
              </span>
              <CategoryTag category={tx.category} />
            </p>
          </div>
          <button className="btn-ghost shrink-0 px-2.5 py-1 text-xs" onClick={onClose} aria-label="Fechar detalhes">
            ✕
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          <div>
            <p className={`text-3xl font-bold tabular-nums ${tx.paid ? 'text-slate-300' : 'text-rose-300'}`}>
              {formatBRL(Number(tx.amount))}
            </p>
            {tx.my_amount != null && (
              <p className="text-xs text-emerald-300">minha parte {formatBRL(spent(tx))}</p>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Fact label="Data">{formatDate(tx.occurred_on, true)}</Fact>
            {tx.due_date && <Fact label="Vencimento">{formatDate(tx.due_date, true)}</Fact>}
            <Fact label="Forma">{tx.method ? METHOD_LABEL[tx.method] : '—'}</Fact>
            <Fact label="Cartão">{cardName ?? '—'}</Fact>
            <Fact label="Banco">{tx.bank ?? '—'}</Fact>
            <Fact label="Mês da lista">
              {MONTHS_SHORT[tx.month - 1]}/{tx.year}
            </Fact>
            {accountName && <Fact label="Saiu de">{accountName}</Fact>}
            {tx.note && (
              <div className="col-span-2">
                <Fact label="Observação">{tx.note}</Fact>
              </div>
            )}
          </dl>

          {shares && shares.length > 0 && (
            <section>
              <h3 className="mb-1 text-xs font-semibold text-slate-400">Dividido com</h3>
              <ul className="space-y-1 text-sm">
                {shares.map((s) => (
                  <li key={s.id} className="flex justify-between gap-2">
                    <span className="text-slate-200">{s.person_name}</span>
                    <span className="tabular-nums text-slate-300">
                      {formatBRL(Number(s.amount))} <span className="text-[11px] text-slate-500">{s.paid ? 'pagou' : 'deve'}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {tx.group_id && group.length > 1 && (
            <section>
              <h3 className="mb-1 text-xs font-semibold text-slate-400">Parcelamento (neste ano)</h3>
              <ul className="max-h-40 space-y-0.5 overflow-y-auto text-xs">
                {group.map((g) => (
                  <li
                    key={g.id}
                    className={`flex justify-between gap-2 rounded px-1.5 py-0.5 ${g.id === tx.id ? 'bg-slate-800 text-slate-100' : 'text-slate-400'}`}
                  >
                    <span className="truncate">
                      {g.description} · {MONTHS_SHORT[g.month - 1]}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatBRL(Number(g.amount))} {g.paid ? '✓' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="mb-1 text-xs font-semibold text-slate-400">
              Itens {inputItems.length > 0 && <span className="font-normal text-slate-500">({inputItems.length})</span>}
            </h3>
            {rows.length === 0 && (
              <p className="mb-2 text-xs text-slate-500">
                Detalhe o que tem nesta compra (ex.: carne, cebola, refrigerante…).
              </p>
            )}
            <ItemsEditor rows={rows} onChange={setRows} total={Number(tx.amount)} />
            {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
            {dirty && (
              <button className="btn-primary mt-2 w-full py-1.5 text-sm" disabled={busy} onClick={() => void save()}>
                {busy ? 'Salvando…' : `Salvar itens${sum > 0 ? ` (${formatBRL(sum)})` : ''}`}
              </button>
            )}
          </section>
        </div>

        <footer className="flex flex-wrap gap-2 border-t border-slate-800 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <button className="btn-ghost flex-1 px-3 py-1.5 text-sm" onClick={() => onTogglePaid(!tx.paid)}>
            {tx.paid ? 'Voltar a pagar' : 'Marcar como pago'}
          </button>
          <button className="btn-ghost px-3 py-1.5 text-sm" onClick={onSplit}>
            Dividir
          </button>
          <button className="btn-primary px-3 py-1.5 text-sm" onClick={onEdit}>
            Editar
          </button>
        </footer>
      </aside>
    </div>,
    document.body,
  )
}

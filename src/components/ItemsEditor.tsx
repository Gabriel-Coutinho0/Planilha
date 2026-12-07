import { formatBRL, parseAmount } from '../lib/format'
import type { ItemInput } from '../lib/items'

export interface ItemRow {
  name: string
  amount: string
}

export const emptyItem = (): ItemRow => ({ name: '', amount: '' })

/** Linhas preenchidas viram itens (as sem nome são ignoradas). */
export function rowsToItems(rows: ItemRow[]): ItemInput[] {
  return rows.filter((r) => r.name.trim()).map((r) => ({ name: r.name.trim(), amount: parseAmount(r.amount) }))
}

const fmt = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const itemsToRows = (items: Array<{ name: string; amount: number }>): ItemRow[] =>
  items.map((i) => ({ name: i.name, amount: fmt(Number(i.amount)) }))

interface Props {
  rows: ItemRow[]
  onChange: (rows: ItemRow[]) => void
  /** Valor do lançamento: mostra quanto os itens somam e quanto falta. */
  total: number
}

/** Lista de itens de um lançamento (ex.: carne 50, cebola 10…), com a soma contra o total. */
export default function ItemsEditor({ rows, onChange, total }: Props) {
  const sum = rows.reduce((s, r) => s + (r.name.trim() ? parseAmount(r.amount) : 0), 0)
  const diff = Math.round((total - sum) * 100) / 100

  function set(i: number, patch: Partial<ItemRow>) {
    onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)))
  }

  return (
    <div className="space-y-1.5">
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <input
            className="input min-w-0 flex-1"
            placeholder="Item (ex.: carne)"
            value={r.name}
            onChange={(e) => set(i, { name: e.target.value })}
          />
          <input
            className="input w-24 shrink-0 text-right"
            inputMode="decimal"
            placeholder="0,00"
            value={r.amount}
            onChange={(e) => set(i, { amount: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && i === rows.length - 1) {
                e.preventDefault()
                onChange([...rows, emptyItem()])
              }
            }}
          />
          <button
            type="button"
            className="btn-danger shrink-0 px-2 py-1 text-xs"
            onClick={() => onChange(rows.filter((_, k) => k !== i))}
            aria-label="Remover item"
            title="Remover item"
          >
            ✕
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          className="btn-ghost px-2.5 py-1 text-xs"
          onClick={() => onChange([...rows, emptyItem()])}
        >
          + item
        </button>
        {total > 0 && rows.some((r) => r.name.trim()) && (
          <p
            className={`text-[11px] tabular-nums ${
              diff === 0 ? 'text-emerald-300' : diff > 0 ? 'text-slate-400' : 'text-rose-300'
            }`}
          >
            itens somam {formatBRL(sum)} de {formatBRL(total)}
            {diff === 0 ? ' · fecha certinho' : diff > 0 ? ` · faltam ${formatBRL(diff)}` : ` · passou ${formatBRL(-diff)}`}
          </p>
        )}
      </div>
    </div>
  )
}

import type { Card, FixedExpense, Transaction } from '../types'
import { cardDueDate, cardStatementMonth } from './cards'

/** Gasto fixo de cartão de um mês da lista (fy/fm): entra na fatura desse mês. */
export type CardFixed = FixedExpense & { fy: number; fm: number }

export interface Invoice {
  key: string
  card: Card
  /** Vencimento da fatura (YYYY-MM-DD). */
  dueDate: string
  txs: Transaction[]
  /** Gastos fixos cobrados no cartão (cada um na fatura do mês da lista em que ele aparece). */
  fixed: CardFixed[]
  total: number
}

/** Agrupa as compras não pagas de cada cartão por vencimento (uma fatura por cartão e data). */
export function buildInvoices(
  cards: Card[],
  pendingTx: Transaction[],
  pendingFixed: CardFixed[],
  now: Date,
): Invoice[] {
  const map = new Map<string, Invoice>()
  const cardById = new Map(cards.map((c) => [c.id, c]))

  for (const t of pendingTx) {
    const card = t.card_id ? cardById.get(t.card_id) : undefined
    if (!card) continue
    const dueDate = (t.due_date ?? cardDueDate(card, t.occurred_on)).slice(0, 10)
    const key = `${card.id}|${dueDate}`
    const inv = map.get(key) ?? { key, card, dueDate, txs: [], fixed: [], total: 0 }
    inv.txs.push(t)
    inv.total += Number(t.amount)
    map.set(key, inv)
  }

  // Gasto fixo no cartão não tem data própria: entra na fatura do mês em que ele aparece na lista
  // (o mesmo critério das compras: mês de fechamento ou de vencimento, conforme "Mês da fatura")
  for (const f of pendingFixed) {
    const card = f.card_id ? cardById.get(f.card_id) : undefined
    if (!card) continue
    const dueDate = dueForListMonth(card, f.fy, f.fm) ?? nextDueDate(card, now)
    const key = `${card.id}|${dueDate}`
    const inv = map.get(key) ?? { key, card, dueDate, txs: [], fixed: [], total: 0 }
    inv.fixed.push(f)
    inv.total += Number(f.amount)
    map.set(key, inv)
  }

  return [...map.values()].sort((a, b) => a.dueDate.localeCompare(b.dueDate))
}

/**
 * Mês da fatura, no mesmo critério da lista do mês: o mês em que as compras dela aparecem
 * (o mês em que a fatura fecha). Fatura só de gastos fixos conta como a do mês atual.
 */
export function invoiceMonthKey(inv: Invoice, now: Date): number {
  const t = inv.txs[0]
  if (t) return t.year * 12 + (t.month - 1)
  const f = inv.fixed[0]
  return f ? f.fy * 12 + (f.fm - 1) : now.getFullYear() * 12 + now.getMonth()
}

/** Vencimento da fatura que aparece na lista do mês (ano/mês), pelo ciclo do cartão. */
export function dueForListMonth(card: Card, year: number, month: number): string | null {
  const pad = (n: number) => String(n).padStart(2, '0')
  const last = new Date(year, month, 0).getDate()
  for (let d = 1; d <= last; d++) {
    const iso = `${year}-${pad(month)}-${pad(d)}`
    const st = cardStatementMonth(card, iso)
    if (st.year === year && st.month === month) return cardDueDate(card, iso)
  }
  return null
}

/** Próximo vencimento do cartão em ou depois de hoje (YYYY-MM-DD). */
function nextDueDate(card: Card, now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const dueIn = (y: number, m: number) => Math.min(card.due_day, new Date(y, m, 0).getDate())
  let y = now.getFullYear()
  let m = now.getMonth() + 1
  if (dueIn(y, m) < now.getDate()) {
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
  }
  return `${y}-${pad(m)}-${pad(dueIn(y, m))}`
}

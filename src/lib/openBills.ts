import type { FixedExpense } from '../types'
import { fixedCreatedKey, fixedDueDate, fixedForMonth, isFixedLate } from './fixedExpense'

export const paidKey = (id: string, year: number, month: number) => `${id}:${year}-${month}`

export interface OpenFixed {
  id: string
  name: string
  amount: number
  year: number
  month: number
  /** Vencimento (YYYY-MM-DD); null = sem dia definido ou cobrado no cartão. */
  date: string | null
  late: boolean
}

/**
 * Gastos fixos em aberto, olhando pela data de hoje e não pelo ano em tela: os atrasados (desde janeiro
 * do ano passado) e os do mês atual e do próximo. Assim dezembro não some em janeiro, nem o contrário.
 */
export function openFixedBills(fixed: FixedExpense[], paid: Set<string>, now = new Date()): OpenFixed[] {
  const nowKey = now.getFullYear() * 12 + now.getMonth() + 1
  const out: OpenFixed[] = []
  // k = ano*12 + mês (1 a 12)
  for (let k = (now.getFullYear() - 1) * 12 + 1; k <= nowKey + 1; k++) {
    const year = Math.floor((k - 1) / 12)
    const month = k - year * 12
    for (const f of fixedForMonth(fixed, year, month)) {
      if (paid.has(paidKey(f.id, year, month))) continue
      const late = k >= fixedCreatedKey(f) && isFixedLate(f, year, month, now)
      if (k < nowKey && !late) continue
      out.push({ id: f.id, name: f.name, amount: Number(f.amount), year, month, date: fixedDueDate(f, year, month), late })
    }
  }
  return out
}

import type { FixedChange, FixedExpense } from '../types'
import { fixedSpent } from './split'

/** Se um gasto fixo está ativo e já começou a valer (a partir do start) num mês/ano. */
export function fixedAppliesToMonth(f: FixedExpense, year: number, month: number): boolean {
  if (!f.active) return false
  if (f.start_year != null && f.start_month != null) {
    if (year < f.start_year || (year === f.start_year && month < f.start_month)) return false
  }
  if (f.end_year != null && f.end_month != null) {
    if (year > f.end_year || (year === f.end_year && month > f.end_month)) return false
  }
  return true
}

/** Quantos meses de um ano (1 a 12) esse gasto fixo se aplica. */
export function fixedMonthsInYear(f: FixedExpense, year: number): number {
  let count = 0
  for (let m = 1; m <= 12; m++) if (fixedAppliesToMonth(f, year, m)) count++
  return count
}

/** Mês (ano*12 + mês) em que o gasto fixo foi cadastrado: antes disso ele não aparece como "atrasado". */
export function fixedCreatedKey(f: FixedExpense): number {
  return Number(f.created_at.slice(0, 4)) * 12 + Number(f.created_at.slice(5, 7))
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Dia digitado no formulário: 1 a 31, ou null. */
export function parseDueDay(input: string): number | null {
  const n = Number(input.trim())
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null
}

/**
 * Data em que o gasto fixo vence num mês (YYYY-MM-DD), ou null se ele não tem dia de vencimento ou é
 * cobrado no cartão (aí quem vence é a fatura). Dia 31 em mês curto vira o último dia.
 */
export function fixedDueDate(f: FixedExpense, year: number, month: number): string | null {
  if (!f.due_day || f.card_id || f.method === 'cartao') return null
  const day = Math.min(f.due_day, new Date(year, month, 0).getDate())
  return `${year}-${pad(month)}-${pad(day)}`
}

/**
 * Sem pagamento e já vencido: mês passado desde que o gasto fixo existe, ou o mês atual depois do dia do
 * vencimento (só se o vencimento veio depois do cadastro).
 */
export function isFixedLate(f: FixedExpense, year: number, month: number, now = new Date()): boolean {
  const k = year * 12 + month
  const nowKey = now.getFullYear() * 12 + now.getMonth() + 1
  if (k < fixedCreatedKey(f) || k > nowKey) return false
  if (k < nowKey) return true
  const due = fixedDueDate(f, year, month)
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return due != null && due < today && due >= f.created_at.slice(0, 10)
}

/** O gasto fixo com o valor (e a minha parte) que valem num mês, considerando os reajustes. */
export function fixedAt(f: FixedExpense, year: number, month: number): FixedExpense {
  const key = year * 12 + month
  let best: FixedChange | null = null
  for (const c of f.changes ?? []) {
    const k = c.from_year * 12 + c.from_month
    if (k <= key && (!best || k > best.from_year * 12 + best.from_month)) best = c
  }
  if (!best) return f
  return { ...f, amount: Number(best.amount), my_amount: best.my_amount }
}

/** Os gastos fixos que valem num mês, já com o valor daquele mês. */
export function fixedForMonth(list: FixedExpense[], year: number, month: number): FixedExpense[] {
  return list.filter((f) => fixedAppliesToMonth(f, year, month)).map((f) => fixedAt(f, year, month))
}

/** Valor total do gasto fixo num período: um mês específico, ou o ano inteiro (soma só os meses em que ele vale). */
export function fixedAmountForPeriod(f: FixedExpense, year: number, period: 'year' | number): number {
  if (period === 'year') {
    let sum = 0
    for (let m = 1; m <= 12; m++) if (fixedAppliesToMonth(f, year, m)) sum += fixedSpent(fixedAt(f, year, m))
    return sum
  }
  return fixedAppliesToMonth(f, year, period) ? fixedSpent(fixedAt(f, year, period)) : 0
}

import type { ExtraIncome, FixedExpense, IncomeTemplate, MonthlySalary, MonthSummary, Transaction } from '../types'
import { fixedForMonth } from './fixedExpense'
import { templateAppliesToMonth } from './incomes'
import { fixedSpent, spent as spentOf } from './split'

interface Input {
  year: number
  fixedExpenses: FixedExpense[]
  salaries: MonthlySalary[]
  transactions: Transaction[]
  extraIncomes: ExtraIncome[]
  incomeTemplates: IncomeTemplate[]
  usingTemplates: boolean
  defaultSalary: number
  isFixedPaid: (fixedExpenseId: string, month: number) => boolean
  now?: Date
}

/** Renda, gasto, sobra e o que falta pagar em cada um dos 12 meses do ano. */
export function buildSummaries({
  year,
  fixedExpenses,
  salaries,
  transactions,
  extraIncomes,
  incomeTemplates,
  usingTemplates,
  defaultSalary,
  isFixedPaid,
  now = new Date(),
}: Input): MonthSummary[] {
  // Gasto fixo só conta como "a pagar" no mês corrente e nos anteriores.
  const fixedThrough =
    year < now.getFullYear() ? 12 : year > now.getFullYear() ? 0 : now.getMonth() + 1
  return Array.from({ length: 12 }, (_, i) => {
    const month = i + 1
    const monthFixed = fixedForMonth(fixedExpenses, year, month)
    const fixedMonthly = monthFixed.reduce((s, f) => s + fixedSpent(f), 0)
    const override = salaries.find((s) => s.month === month)
    // com receitas fixas cadastradas, o salário padrão deixa de contar sozinho
    const baseSalary = usingTemplates ? 0 : override ? Number(override.salary) : defaultSalary
    const monthIncomes = extraIncomes.filter((i) => i.month === month)
    const extra = monthIncomes.reduce((s, i) => s + Number(i.amount), 0)
    const virtualPending = incomeTemplates
      .filter(
        (t) =>
          templateAppliesToMonth(t, year, month) && !monthIncomes.some((i) => i.template_id === t.id),
      )
      .reduce((s, t) => s + Number(t.amount), 0)
    const incomeReceived =
      baseSalary +
      monthIncomes.filter((i) => i.received).reduce((s, i) => s + Number(i.amount), 0)
    const salary = baseSalary + extra + virtualPending
    const monthTx = transactions.filter((t) => t.month === month)
    const variableTotal = monthTx.reduce((s, t) => s + spentOf(t), 0)
    const pendingTx = monthTx.filter((t) => !t.paid)
    const pendingFixed =
      month <= fixedThrough ? monthFixed.filter((f) => !isFixedPaid(f.id, month)) : []
    const spent = fixedMonthly + variableTotal
    return {
      month,
      salary,
      baseSalary,
      extra,
      incomeReceived,
      incomePending: salary - incomeReceived,
      fixedTotal: fixedMonthly,
      variableTotal,
      spent,
      remaining: salary - spent,
      pendingTotal:
        pendingTx.reduce((s, t) => s + Number(t.amount), 0) +
        pendingFixed.reduce((s, f) => s + Number(f.amount), 0),
      pendingCount: pendingTx.length + pendingFixed.length,
    }
  })
}

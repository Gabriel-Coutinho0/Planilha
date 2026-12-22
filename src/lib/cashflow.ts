import type { ExtraIncome, FixedExpense, IncomeTemplate, SavingsAccount, SavingsMovement } from '../types'
import { fixedForMonth } from './fixedExpense'
import { templateAppliesToMonth } from './incomes'

/** Lançamento ainda não pago (de qualquer ano), só o que importa pro fluxo de caixa. */
export interface UnpaidTx {
  year: number
  month: number
  amount: number
  due_date: string | null
  card_id: string | null
}

export type IncomeRow = Pick<ExtraIncome, 'year' | 'month' | 'amount' | 'received' | 'template_id' | 'account_id'>

export interface Cashflow {
  /** past = mês já fechado; current = mês corrente; future = ainda não chegou. */
  kind: 'past' | 'current' | 'future'
  /** Saldo das contas no começo do mês. */
  initial: number
  /** Saldo das contas (já considerando só o que realmente entrou/saiu). */
  balance: number
  /** Saldo previsto no fim do mês: saldo + a receber − a pagar. */
  expected: number
  incomesPending: number
  /** Despesas a pagar no mês (contas, parcelas, gastos fixos) sem contar faturas de cartão. */
  expensesPending: number
  /** Compras de cartão da fatura do mês (a que aparece na lista do mês). */
  invoicesPending: number
  /** Quanto de inicial/saldo/previsto é das contas e quanto é das caixinhas (só quando elas entram). */
  parts: {
    contas: { initial: number; balance: number; expected: number }
    caixinhas: { initial: number; balance: number; expected: number } | null
  }
}

const pad = (n: number) => String(n).padStart(2, '0')
const keyOf = (y: number, m: number) => y * 12 + (m - 1)

interface Input {
  year: number
  month: number
  now: Date
  accounts: SavingsAccount[]
  movements: SavingsMovement[]
  unpaidTx: UnpaidTx[]
  incomeRows: IncomeRow[]
  templates: IncomeTemplate[]
  fixedExpenses: FixedExpense[]
  /** Gastos fixos já pagos no mês corrente. */
  paidFixedNow: Set<string>
  /** Total dos gastos fixos de meses anteriores que ficaram sem pagar: saem no mês corrente. */
  overdueFixed?: number
  /** Dívidas minhas com pessoas ainda não pagas. */
  unpaidDebts?: Array<{ year: number; month: number; amount: number }>
  /**
   * Valor das caixinhas com os movimentos até `dateISO` e o rendimento estimado até `yieldUntil`
   * (padrão: a mesma data). Com isso, o saldo soma as caixinhas; sem, mostra só as contas bancárias.
   */
  caixinhasAt?: (dateISO: string, yieldUntil?: string) => number
}

/**
 * Saldo das contas bancárias mês a mês. Meses passados usam as movimentações reais; do mês
 * corrente em diante, cada mês começa com o previsto do anterior (+ receitas a receber − despesas a pagar).
 * Receitas a receber sem conta de destino não entram (elas não mexem no saldo das contas).
 */
export function computeCashflow(inp: Input): Cashflow {
  const base = contasFlow(inp)
  if (!inp.caixinhasAt) return base
  // caixinhas: o que tinha no começo do mês, no fim (ou hoje) e, pra frente, fica como está hoje
  const today = `${inp.now.getFullYear()}-${pad(inp.now.getMonth() + 1)}-${pad(inp.now.getDate())}`
  const lastDay = (y: number, m: number) => `${y}-${pad(m)}-${pad(new Date(y, m, 0).getDate())}`
  const prev = inp.month === 1 ? { y: inp.year - 1, m: 12 } : { y: inp.year, m: inp.month - 1 }
  let cx: { initial: number; balance: number; expected: number }
  if (base.kind === 'past') {
    const end = inp.caixinhasAt(lastDay(inp.year, inp.month))
    cx = { initial: inp.caixinhasAt(lastDay(prev.y, prev.m)), balance: end, expected: end }
  } else {
    // como nas contas, o mês atual conta todos os movimentos dele; o rendimento vai só até hoje
    const cur = inp.caixinhasAt(lastDay(inp.now.getFullYear(), inp.now.getMonth() + 1), today)
    cx =
      base.kind === 'current'
        ? { initial: inp.caixinhasAt(lastDay(prev.y, prev.m)), balance: cur, expected: cur }
        : { initial: cur, balance: cur, expected: cur }
  }
  return {
    ...base,
    initial: base.initial + cx.initial,
    balance: base.balance + cx.balance,
    expected: base.expected + cx.expected,
    parts: { contas: base.parts.contas, caixinhas: cx },
  }
}

/** Saldo só das contas bancárias (o dinheiro do dia a dia). */
function contasFlow(inp: Input): Cashflow {
  const contaIds = new Set(inp.accounts.filter((a) => a.kind === 'conta').map((a) => a.id))
  const moves = inp.movements.filter((m) => contaIds.has(m.account_id))
  const sum = (pred: (date: string) => boolean) =>
    moves.reduce((s, m) => {
      const d = m.occurred_on.slice(0, 10)
      if (!pred(d)) return s
      return s + (m.kind === 'deposito' ? Number(m.amount) : -Number(m.amount))
    }, 0)
  const startOf = (y: number, m: number) => `${y}-${pad(m)}-01`
  const endOf = (y: number, m: number) => `${y}-${pad(m)}-31`

  const curY = inp.now.getFullYear()
  const curM = inp.now.getMonth() + 1
  const curKey = keyOf(curY, curM)
  const tKey = keyOf(inp.year, inp.month)

  if (tKey < curKey) {
    const balance = sum((d) => d <= endOf(inp.year, inp.month))
    return {
      kind: 'past',
      initial: sum((d) => d < startOf(inp.year, inp.month)),
      balance,
      expected: balance,
      incomesPending: 0,
      expensesPending: 0,
      invoicesPending: 0,
      parts: { contas: { initial: sum((d) => d < startOf(inp.year, inp.month)), balance, expected: balance }, caixinhas: null },
    }
  }

  // despesas e receitas pendentes de um mês k (atrasadas caem no mês corrente)
  const bucket = (y: number, m: number) => Math.max(keyOf(y, m), curKey)
  // compra de cartão fica no mês da fatura dela (o mês em que ela aparece na lista); o resto, no mês do vencimento
  const txKey = (t: UnpaidTx) =>
    t.due_date && !t.card_id
      ? bucket(+t.due_date.slice(0, 4), +t.due_date.slice(5, 7))
      : bucket(t.year, t.month)

  const monthParts = (k: number) => {
    const y = Math.floor(k / 12)
    const m = (k % 12) + 1
    const other = inp.unpaidTx.filter((t) => !t.card_id && txKey(t) === k).reduce((s, t) => s + Number(t.amount), 0)
    const cards = inp.unpaidTx.filter((t) => t.card_id && txKey(t) === k).reduce((s, t) => s + Number(t.amount), 0)
    const debts = (inp.unpaidDebts ?? [])
      .filter((d) => bucket(d.year, d.month) === k)
      .reduce((s, d) => s + Number(d.amount), 0)
    const fixed = fixedForMonth(inp.fixedExpenses, y, m)
      .filter((f) => (k === curKey ? !inp.paidFixedNow.has(f.id) : true))
      .reduce((s, f) => s + Number(f.amount), 0)
    // receitas pendentes (linhas a receber, e previstas de receitas fixas sem linha), só com conta
    const rowsHere = inp.incomeRows.filter((r) => r.year === y && r.month === m)
    const pendingRows = inp.incomeRows
      .filter((r) => !r.received && r.account_id && bucket(r.year, r.month) === k)
      .reduce((s, r) => s + Number(r.amount), 0)
    const virtual = inp.templates
      .filter(
        (t) =>
          t.account_id &&
          templateAppliesToMonth(t, y, m) &&
          !rowsHere.some((r) => r.template_id === t.id),
      )
      .reduce((s, t) => s + Number(t.amount), 0)
    const late = k === curKey ? (inp.overdueFixed ?? 0) : 0
    return { incomes: pendingRows + virtual, expenses: other + fixed + late + debts, invoices: cards }
  }

  let prevExpected = 0
  let result: Cashflow | null = null
  for (let k = curKey; k <= tKey; k++) {
    const p = monthParts(k)
    let initial: number
    let balance: number
    if (k === curKey) {
      initial = sum((d) => d < startOf(curY, curM))
      balance = sum((d) => d <= endOf(curY, curM))
    } else {
      initial = prevExpected
      balance = prevExpected
    }
    const expected = balance + p.incomes - p.expenses - p.invoices
    prevExpected = expected
    result = {
      kind: k === curKey ? 'current' : 'future',
      initial,
      balance,
      expected,
      incomesPending: p.incomes,
      expensesPending: p.expenses,
      invoicesPending: p.invoices,
      parts: { contas: { initial, balance, expected }, caixinhas: null },
    }
  }
  return result as Cashflow
}

/** De onde veio a variação do saldo das contas bancárias no mês (Inicial → Saldo), por tipo de movimentação. */
export interface ContasBridge {
  initial: number
  received: number
  fromPeople: number
  paid: number
  /** Faturas de cartão pagas pela conta (compras de meses anteriores, não são gasto do mês). */
  invoices: number
  transfers: number
  other: number
  balance: number
}

/** Só vale para mês passado ou corrente (nos futuros o saldo é previsão, não movimentação). */
export function contasBridge(
  accounts: SavingsAccount[],
  movements: SavingsMovement[],
  year: number,
  month: number,
): ContasBridge {
  const ids = new Set(accounts.filter((a) => a.kind === 'conta').map((a) => a.id))
  const start = `${year}-${pad(month)}-01`
  const end = `${year}-${pad(month)}-31`
  const b: ContasBridge = { initial: 0, received: 0, fromPeople: 0, paid: 0, invoices: 0, transfers: 0, other: 0, balance: 0 }
  for (const m of movements) {
    if (!ids.has(m.account_id)) continue
    const d = m.occurred_on.slice(0, 10)
    const v = m.kind === 'deposito' ? Number(m.amount) : -Number(m.amount)
    if (d < start) b.initial += v
    if (d > end) continue
    b.balance += v
    if (d < start) continue
    const key = m.source_key ?? ''
    if (m.transfer_id) b.transfers += v
    else if (m.income_id) b.received += v
    else if (key.startsWith('share:') || key.startsWith('fshare:')) b.fromPeople += v
    // o pagamento de fatura só se identifica pela nota ("Fatura <cartão> (vence ...)", criada em Dashboard.tsx)
    else if (!m.transaction_id && m.kind === 'retirada' && (m.note ?? '').startsWith('Fatura ')) b.invoices += v
    else if (m.transaction_id || key.startsWith('fixed:') || key.startsWith('debt:')) b.paid += v
    else b.other += v
  }
  return b
}

import test from 'node:test'
import assert from 'node:assert/strict'
import { computeCashflow, contasBridge } from '../src/lib/cashflow'
import type { SavingsAccount, SavingsMovement } from '../src/types'
import { fixed } from './helpers'

const accounts = [{ id: 'a', kind: 'conta', name: 'Nubank' }] as SavingsAccount[]
const move = (occurred_on: string, kind: 'deposito' | 'retirada', amount: number, extra = {}) =>
  ({ account_id: 'a', occurred_on, kind, amount, ...extra }) as SavingsMovement
const movements = [
  move('2026-11-05', 'deposito', 1000),
  move('2026-12-02', 'retirada', 150, { note: 'Fatura Nubank (vence 28/12)' }),
  move('2026-12-03', 'retirada', 50, { transaction_id: 't' }),
]
const base = {
  year: 2026,
  month: 12,
  now: new Date(2026, 11, 22),
  accounts,
  movements,
  unpaidTx: [
    { year: 2026, month: 12, amount: 100, due_date: '2026-12-27', card_id: null },
    { year: 2026, month: 12, amount: 50, due_date: '2026-12-28', card_id: 'c' },
  ],
  incomeRows: [{ year: 2026, month: 12, amount: 500, received: false, template_id: null, account_id: 'a' }],
  templates: [],
  fixedExpenses: [fixed()],
  paidFixedNow: new Set<string>(),
}

test('previsto = saldo + a receber − contas, fixos e faturas', () => {
  const c = computeCashflow(base)
  assert.equal(c.initial, 1000)
  assert.equal(c.balance, 800)
  assert.equal(c.expensesPending, 400)
  assert.equal(c.invoicesPending, 50)
  assert.equal(c.expected, 850)
})

test('o mês seguinte começa com o previsto do anterior', () => {
  const c = computeCashflow({ ...base, year: 2027, month: 1 })
  assert.equal(c.initial, 850)
  assert.equal(c.expected, 550)
})

test('o detalhamento das contas fecha com o saldo', () => {
  const b = contasBridge(accounts, movements, 2026, 12)
  assert.equal(b.invoices, -150)
  assert.equal(b.paid, -50)
  assert.equal(b.initial + b.received + b.fromPeople + b.paid + b.invoices + b.transfers + b.other, b.balance)
})

test('fixo atrasado de mês anterior sai do previsto do mês atual e segue nos seguintes', () => {
  assert.equal(computeCashflow({ ...base, overdueFixed: 300 }).expected, 550)
  assert.equal(computeCashflow({ ...base, year: 2027, month: 1, overdueFixed: 300 }).expected, 250)
})

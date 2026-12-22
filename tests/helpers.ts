import type { FixedExpense, Transaction } from '../src/types'

export const fixed = (extra: Partial<FixedExpense> = {}): FixedExpense => ({
  id: 'f1',
  user_id: 'u',
  name: 'Aluguel',
  amount: 300,
  active: true,
  category: null,
  method: 'boleto',
  bank: null,
  note: null,
  start_year: null,
  start_month: null,
  card_id: null,
  account_id: null,
  created_at: '2026-01-01T00:00:00Z',
  ...extra,
})

export const tx = (extra: Partial<Transaction> = {}): Transaction =>
  ({
    id: 't1',
    user_id: 'u',
    year: 2026,
    month: 12,
    description: 'Conta',
    amount: 100,
    occurred_on: '2026-12-01',
    paid: false,
    paid_on: null,
    due_date: null,
    method: null,
    category: null,
    bank: null,
    note: null,
    group_id: null,
    card_id: null,
    debit_account_id: null,
    recurring_id: null,
    created_at: '2026-12-01T00:00:00Z',
    ...extra,
  }) as Transaction

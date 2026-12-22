import test from 'node:test'
import assert from 'node:assert/strict'
import { buildInstallmentRows } from '../src/lib/installments'

const base = { description: 'Notebook', count: 4, amount: 250, startYear: 2026, startMonth: 11, day: 31 }

test('uma linha por mês, atravessando o ano e respeitando mês curto', () => {
  const rows = buildInstallmentRows('u', base)
  assert.deepEqual(
    rows.map((r) => r.occurred_on),
    ['2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28'],
  )
  assert.equal(rows[0].description, 'Notebook (1/4)')
  assert.equal(rows.reduce((s, r) => s + r.amount, 0), 1000)
  assert.ok(rows.every((r) => !r.paid && r.group_id === rows[0].group_id))
})

test('no cartão, cada parcela vence no dia do vencimento da fatura', () => {
  const rows = buildInstallmentRows('u', { ...base, due: { offset: 1, day: 10 }, cardId: 'c' })
  assert.deepEqual(
    rows.map((r) => r.due_date),
    ['2026-12-10', '2027-01-10', '2027-02-10', '2027-03-10'],
  )
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSummaries } from '../src/lib/summary'
import { equalShares, resolveSplit } from '../src/lib/split'
import { parseAmount } from '../src/lib/format'
import { fixed, tx } from './helpers'

const input = {
  year: 2026,
  fixedExpenses: [fixed({ amount: 500 })],
  salaries: [],
  transactions: [tx({ paid: true }), tx({ id: 't2', amount: 200, my_amount: 80 })],
  extraIncomes: [],
  incomeTemplates: [],
  usingTemplates: false,
  defaultSalary: 3000,
  isFixedPaid: () => false,
  now: new Date(2026, 11, 22),
}

test('sobra = renda − fixos − lançamentos, contando só a minha parte do que é dividido', () => {
  const dez = buildSummaries(input)[11]
  assert.equal(dez.spent, 680)
  assert.equal(dez.remaining, 2320)
  // a pagar é o valor cheio do boleto, mesmo dividido
  assert.equal(dez.pendingTotal, 700)
})

test('fixo pago sai do "a pagar" e continua no gasto', () => {
  const dez = buildSummaries({ ...input, isFixedPaid: () => true })[11]
  assert.equal(dez.pendingTotal, 200)
  assert.equal(dez.spent, 680)
})

test('divisão por igual deixa os centavos que sobram comigo', () => {
  assert.deepEqual(equalShares(100, 2), { each: 33.33, mine: 33.34 })
  const r = resolveSplit(90, [{ name: 'Ana', amount: '30,00' }], parseAmount)
  assert.equal(r.mine, 60)
})

test('lê valores no formato brasileiro', () => {
  assert.equal(parseAmount('R$ 1.234,56'), 1234.56)
  assert.equal(parseAmount('1234.56'), 1234.56)
  assert.equal(parseAmount(''), 0)
})

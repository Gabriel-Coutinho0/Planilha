import test from 'node:test'
import assert from 'node:assert/strict'
import { fixedAt, fixedDueDate, isFixedLate, parseDueDay } from '../src/lib/fixedExpense'
import { upcomingDue } from '../src/lib/informativos'
import { buildReminders } from '../src/lib/reminders'
import { openFixedBills, paidKey } from '../src/lib/openBills'
import { fixed, tx } from './helpers'

const now = new Date(2026, 11, 22)

test('dia 31 em mês curto vira o último dia; no cartão quem vence é a fatura', () => {
  assert.equal(fixedDueDate(fixed({ due_day: 31 }), 2027, 2), '2027-02-28')
  assert.equal(fixedDueDate(fixed({ due_day: 10, method: 'cartao' }), 2026, 12), null)
  assert.equal(parseDueDay('32'), null)
})

test('atrasado: depois do dia, e só se o vencimento veio depois do cadastro', () => {
  assert.equal(isFixedLate(fixed({ due_day: 5 }), 2026, 12, now), true)
  assert.equal(isFixedLate(fixed({ due_day: 28 }), 2026, 12, now), false)
  assert.equal(isFixedLate(fixed(), 2026, 12, now), false)
  assert.equal(isFixedLate(fixed({ due_day: 5, created_at: '2026-12-10T00:00:00Z' }), 2026, 12, now), false)
})

test('"vence em 7 dias" junta contas e fixos, até na virada do ano', () => {
  const items = upcomingDue([tx({ due_date: '2026-12-31' })], [], '2026-12-28', 7, [fixed({ due_day: 2 })])
  assert.deepEqual(
    items.map((i) => i.date),
    ['2026-12-31', '2027-01-02'],
  )
})

test('lembretes incluem o gasto fixo que vence amanhã', () => {
  const lines = buildReminders([], [], '2026-12-22', [{ name: 'Internet', amount: 100, date: '2026-12-23' }])
  assert.equal(lines.length, 1)
  assert.match(lines[0], /Vence amanhã.*Internet/s)
})

test('reajuste vale do mês escolhido em diante', () => {
  const f = fixed({ changes: [{ fixed_expense_id: 'f1', from_year: 2026, from_month: 10, amount: 350, my_amount: null }] })
  assert.equal(Number(fixedAt(f, 2026, 9).amount), 300)
  assert.equal(Number(fixedAt(f, 2026, 11).amount), 350)
})

test('em janeiro, o que ficou de dezembro continua atrasado', () => {
  const lista = openFixedBills([fixed({ due_day: 20 })], new Set(), new Date(2027, 0, 3))
  const atrasados = lista.filter((f) => f.late && f.year === 2026).map((f) => f.month)
  assert.ok(atrasados.includes(12))
  const pago = openFixedBills([fixed({ due_day: 20 })], new Set([paidKey('f1', 2026, 12)]), new Date(2027, 0, 3))
  assert.ok(!pago.some((f) => f.year === 2026 && f.month === 12))
})

test('no fim de dezembro, o fixo de janeiro aparece, a não ser que já esteja pago', () => {
  const hoje = new Date(2026, 11, 31)
  const jan = (paid: Set<string>) =>
    openFixedBills([fixed({ due_day: 1 })], paid, hoje).find((f) => f.year === 2027)
  assert.equal(jan(new Set())?.date, '2027-01-01')
  assert.equal(jan(new Set([paidKey('f1', 2027, 1)])), undefined)
})

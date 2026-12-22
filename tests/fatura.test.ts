import test from 'node:test'
import assert from 'node:assert/strict'
import { cardCycle, cardStatementMonth, setInvoiceBasis } from '../src/lib/cards'

const fixo = { closing_day: 25, due_day: 5 }
const nubank = { closing_day: 21, due_day: 28, closing_offset: 7 }

test('compra antes do fechamento vence no mês seguinte', () => {
  assert.deepEqual(cardCycle(fixo, '2026-09-24'), { closingDate: '2026-09-25', dueDate: '2026-10-05' })
})

test('compra no dia do fechamento vai para a fatura seguinte', () => {
  assert.deepEqual(cardCycle(fixo, '2026-09-25'), { closingDate: '2026-10-25', dueDate: '2026-11-05' })
})

test('virada de ano', () => {
  assert.deepEqual(cardCycle(fixo, '2026-12-26'), { closingDate: '2027-01-25', dueDate: '2027-02-05' })
})

test('fechamento contado antes do vencimento (Nubank)', () => {
  assert.equal(cardCycle(nubank, '2026-12-20').dueDate, '2026-12-28')
  assert.equal(cardCycle(nubank, '2026-12-21').dueDate, '2027-01-28')
})

test('mês da fatura pelo fechamento ou pelo vencimento', () => {
  assert.deepEqual(cardStatementMonth(fixo, '2026-09-24'), { year: 2026, month: 9 })
  setInvoiceBasis('due')
  assert.deepEqual(cardStatementMonth(fixo, '2026-09-24'), { year: 2026, month: 10 })
  setInvoiceBasis('closing')
})

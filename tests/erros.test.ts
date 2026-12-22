import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchAll } from '../src/lib/fetchAll'
import { errorMessage } from '../src/lib/errorMessage'

const rows = Array.from({ length: 2500 }, (_, i) => i)

test('busca passa do limite de 1.000 linhas', async () => {
  const r = await fetchAll(async (from, to) => ({ data: rows.slice(from, to + 1), error: null }))
  assert.deepEqual(r.data, rows)
})

test('falha numa página não devolve dados pela metade', async () => {
  const r = await fetchAll(async (from) =>
    from === 0 ? { data: rows.slice(0, 1000), error: null } : { data: null, error: 'caiu' },
  )
  assert.deepEqual(r, { data: null, error: 'caiu' })
})

test('mensagem de erro em português', () => {
  assert.match(errorMessage({ code: 'PGRST204', message: "Could not find the 'due_day' column" }), /schema\.sql/)
  assert.match(errorMessage(new TypeError('Failed to fetch')), /Sem conexão/)
  assert.equal(errorMessage({ message: 'permissão negada' }), 'permissão negada')
})

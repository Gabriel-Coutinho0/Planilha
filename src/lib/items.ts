import { supabase } from './supabase'
import { fetchAll } from './fetchAll'
import { DEMO } from './demo'
import { demoId, demoStore } from './demoStore'
import type { TxItem } from '../types'

export interface ItemInput {
  name: string
  amount: number
}

/** Itens de todos os lançamentos (poucos e leves). Sem a tabela (schema não rodado), segue sem itens. */
export async function loadItems(userId: string): Promise<TxItem[]> {
  if (DEMO) return [...demoStore.items]
  const { data, error } = await fetchAll((from, to) =>
    supabase
      .from('transaction_items')
      .select('*')
      .eq('user_id', userId)
      .order('position')
      .order('id')
      .range(from, to),
  )
  if (error) return []
  return (data ?? []) as TxItem[]
}

/** Troca os itens de um lançamento pelos informados (lista vazia apaga todos). */
export async function saveItems(userId: string, transactionId: string, items: ItemInput[]): Promise<void> {
  const clean = items
    .map((i) => ({ name: i.name.trim(), amount: Math.round(i.amount * 100) / 100 }))
    .filter((i) => i.name)
  if (DEMO) {
    demoStore.items = demoStore.items.filter((i) => i.transaction_id !== transactionId)
    clean.forEach((i, position) =>
      demoStore.items.push({
        id: demoId(),
        user_id: 'demo',
        transaction_id: transactionId,
        ...i,
        position,
        created_at: new Date().toISOString(),
      }),
    )
    return
  }
  const del = await supabase.from('transaction_items').delete().eq('transaction_id', transactionId)
  if (del.error) throw del.error
  if (clean.length === 0) return
  const { error } = await supabase
    .from('transaction_items')
    .insert(clean.map((i, position) => ({ user_id: userId, transaction_id: transactionId, ...i, position })))
  if (error) throw error
}

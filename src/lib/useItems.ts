import { useCallback, useEffect, useMemo, useState } from 'react'
import { loadItems } from './items'
import type { TxItem } from '../types'

/** Itens dos lançamentos, agrupados por lançamento. `refreshKeys` mudam quando os lançamentos mudam. */
export function useItems(userId: string, refreshKeys: unknown[]) {
  const [items, setItems] = useState<TxItem[]>([])

  const reload = useCallback(async () => {
    setItems(await loadItems(userId))
  }, [userId])

  useEffect(() => {
    void reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload, ...refreshKeys])

  const byTx = useMemo(() => {
    const m = new Map<string, TxItem[]>()
    for (const i of items) m.set(i.transaction_id, [...(m.get(i.transaction_id) ?? []), i])
    for (const list of m.values()) list.sort((a, b) => a.position - b.position)
    return m
  }, [items])

  return { items, byTx, reload }
}

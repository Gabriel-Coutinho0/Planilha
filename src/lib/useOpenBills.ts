import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { fetchAll } from './fetchAll'
import { DEMO } from './demo'
import { demoStore } from './demoStore'
import { paidKey } from './openBills'
import type { Transaction } from '../types'

interface OpenBills {
  /** Lançamentos com vencimento ainda não pagos, de qualquer ano. */
  bills: Transaction[]
  /** Gastos fixos pagos (chaves de paidKey), do ano passado em diante. */
  paidFixed: Set<string>
  /** false até a primeira carga: antes disso não dá pra saber o que está em aberto. */
  ready: boolean
}

export function useOpenBills(userId: string, refreshKeys: unknown[]): OpenBills {
  const [state, setState] = useState<OpenBills>({ bills: [], paidFixed: new Set(), ready: false })

  useEffect(() => {
    let cancelled = false
    async function load() {
      const fromYear = new Date().getFullYear() - 1
      let bills: Transaction[]
      let status: Array<{ fixed_expense_id: string; year: number; month: number }>
      if (DEMO) {
        bills = demoStore.transactions.filter((t) => !t.paid && t.due_date)
        status = demoStore.fixedStatus.filter((s) => s.paid && s.year >= fromYear)
      } else {
        const [tx, st] = await Promise.all([
          fetchAll((from, to) =>
            supabase
              .from('transactions')
              .select('*')
              .eq('user_id', userId)
              .eq('paid', false)
              .not('due_date', 'is', null)
              .order('due_date')
              .order('id')
              .range(from, to),
          ),
          supabase
            .from('fixed_expense_status')
            .select('fixed_expense_id, year, month')
            .eq('user_id', userId)
            .gte('year', fromYear)
            .eq('paid', true),
        ])
        if (tx.error || st.error) return
        bills = (tx.data ?? []) as Transaction[]
        status = st.data ?? []
      }
      if (cancelled) return
      setState({
        bills,
        paidFixed: new Set(status.map((s) => paidKey(s.fixed_expense_id, s.year, s.month))),
        ready: true,
      })
    }
    void load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, ...refreshKeys])

  return state
}

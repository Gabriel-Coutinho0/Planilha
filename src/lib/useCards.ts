import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { fetchAll } from './fetchAll'
import { DEMO } from './demo'
import { demoId, demoStore } from './demoStore'
import { fixedForMonth } from './fixedExpense'
import { setInvoiceBasis, type InvoiceBasis } from './cards'
import type { Card, FixedExpense, Transaction } from '../types'
import type { CardFixed } from './invoices'

export interface CardInput {
  name: string
  bank: string | null
  credit_limit: number
  closing_day: number
  closing_offset: number | null
  due_day: number
}

export interface CardsData {
  loading: boolean
  error: string | null
  cards: Card[]
  /** Compras no cartão ainda não pagas, de qualquer mês/ano (parcelas futuras incluídas). */
  pendingTx: Transaction[]
  /** Gastos fixos de cartão ainda não pagos, do mês passado e deste (cada um com o mês da lista). */
  pendingFixed: CardFixed[]
  /** Gastos fixos de cartão já pagos, do mês passado e deste (entram nas faturas pagas). */
  paidFixedList: CardFixed[]
  /** Quanto do limite está comprometido: compras e fixos do mês ainda não pagos. */
  usedOf: (cardId: string) => number
  /** Limite disponível = limite − usado. */
  availableOf: (card: Card) => number
  /** Avisar quando o uso do limite passar desse percentual. */
  alertPct: number
  setAlertPct: (value: number) => Promise<void>
  /** Mês da fatura: pelo fechamento ou pelo vencimento do cartão. */
  invoiceBasis: InvoiceBasis
  setBasis: (value: InvoiceBasis) => Promise<void>
  /** Marca gastos fixos de cartão como pagos no mês da lista de cada um. */
  payFixed: (items: Array<{ id: string; fy: number; fm: number }>, paid?: boolean) => Promise<void>
  reload: () => Promise<void>
  addCard: (c: CardInput) => Promise<Card>
  updateCard: (id: string, patch: Partial<CardInput>) => Promise<void>
  removeCard: (id: string) => Promise<void>
}

/** `refreshKeys` mudam quando lançamentos/status mudam, pra recalcular o limite usado. */
const statusKey = (id: string, y: number, m: number) => `${id}:${y}-${m}`

export function useCards(
  userId: string,
  fixedExpenses: FixedExpense[],
  refreshKeys: unknown[],
): CardsData {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [cards, setCards] = useState<Card[]>([])
  const [pendingTx, setPendingTx] = useState<Transaction[]>([])
  const [paidFixed, setPaidFixed] = useState<Set<string>>(new Set())
  const [alertPct, setAlertPctState] = useState(80)
  const [basis, setBasisState] = useState<InvoiceBasis>('closing')

  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth() + 1
  // fixos de cartão: o mês passado (a fatura que vence agora costuma ser a dele), o atual e os 12 seguintes
  // (as faturas futuras também levam os fixos, como previsão)
  const fixedMonths = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const k = year * 12 + (month - 1) + (i - 1)
        return { y: Math.floor(k / 12), m: (k % 12) + 1 }
      }),
    [year, month],
  )
  const nowKey = year * 12 + month

  // cartões e configurações mudam pouco: carregam uma vez (e quando você edita)
  const loadStatic = useCallback(async () => {
    if (DEMO) {
      setCards([...demoStore.cards])
      setAlertPctState(demoStore.cardAlertPct)
      setBasisState(demoStore.invoiceBasis)
      setInvoiceBasis(demoStore.invoiceBasis)
      setLoading(false)
      return
    }
    try {
      const [c, settings, b] = await Promise.all([
        supabase.from('cards').select('*').eq('user_id', userId).order('created_at'),
        supabase.from('user_settings').select('card_alert_pct').eq('user_id', userId).maybeSingle(),
        // coluna nova: se o schema ainda não foi rodado, dá erro e segue com o padrão (fechamento)
        supabase.from('user_settings').select('invoice_month_basis').eq('user_id', userId).maybeSingle(),
      ])
      if (c.error) throw c.error
      if (settings.error) throw settings.error
      setCards((c.data ?? []) as Card[])
      setAlertPctState(Number(settings.data?.card_alert_pct ?? 80))
      const loaded: InvoiceBasis = !b.error && b.data?.invoice_month_basis === 'due' ? 'due' : 'closing'
      setBasisState(loaded)
      setInvoiceBasis(loaded)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao carregar cartões.')
    } finally {
      setLoading(false)
    }
  }, [userId])

  // o que muda a cada lançamento: compras de cartão em aberto e fixos pagos do mês
  const loadPending = useCallback(async () => {
    if (DEMO) {
      setPendingTx(demoStore.transactions.filter((t) => t.card_id && !t.paid))
      setPaidFixed(
        new Set(
          demoStore.fixedStatus
            .filter((s) => s.paid && fixedMonths.some((x) => x.y === s.year && x.m === s.month))
            .map((s) => statusKey(s.fixed_expense_id, s.year, s.month)),
        ),
      )
      return
    }
    try {
      const [tx, st] = await Promise.all([
        fetchAll((from, to) =>
          supabase
            .from('transactions')
            .select('*')
            .eq('user_id', userId)
            .eq('paid', false)
            .not('card_id', 'is', null)
            .order('id')
            .range(from, to),
        ),
        supabase
          .from('fixed_expense_status')
          .select('fixed_expense_id, year, month')
          .eq('user_id', userId)
          .in('year', [...new Set(fixedMonths.map((x) => x.y))])
          .eq('paid', true),
      ])
      if (tx.error) throw tx.error
      if (st.error) throw st.error
      setPendingTx((tx.data ?? []) as Transaction[])
      setPaidFixed(
        new Set(
          (st.data ?? [])
            .filter((r) => fixedMonths.some((x) => x.y === r.year && x.m === r.month))
            .map((r) => statusKey(r.fixed_expense_id as string, r.year as number, r.month as number)),
        ),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao carregar cartões.')
    }
  }, [userId, fixedMonths])

  const reload = useCallback(async () => {
    setError(null)
    await Promise.all([loadStatic(), loadPending()])
  }, [loadStatic, loadPending])

  useEffect(() => {
    void loadStatic()
  }, [loadStatic])

  useEffect(() => {
    void loadPending()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadPending, ...refreshKeys])

  const cardFixed = useMemo(
    () =>
      fixedMonths.flatMap(({ y, m }) =>
        fixedForMonth(fixedExpenses, y, m)
          .filter((f) => f.card_id)
          .map((f) => ({ ...f, fy: y, fm: m }) as CardFixed),
      ),
    [fixedExpenses, fixedMonths],
  )
  const pendingFixed = useMemo(
    () => cardFixed.filter((f) => !paidFixed.has(statusKey(f.id, f.fy, f.fm)) && Number(f.amount) > 0),
    [cardFixed, paidFixed],
  )
  const paidFixedList = useMemo(
    () => cardFixed.filter((f) => paidFixed.has(statusKey(f.id, f.fy, f.fm))),
    [cardFixed, paidFixed],
  )

  const used = useMemo(() => {
    const u: Record<string, number> = {}
    for (const t of pendingTx) if (t.card_id) u[t.card_id] = (u[t.card_id] ?? 0) + Number(t.amount)
    // fixos dos meses seguintes ainda não consomem limite: só o mês passado e o atual
    for (const f of pendingFixed) {
      if (f.card_id && f.fy * 12 + f.fm <= nowKey) u[f.card_id] = (u[f.card_id] ?? 0) + Number(f.amount)
    }
    return u
  }, [pendingTx, pendingFixed, nowKey])

  return {
    loading,
    error,
    cards,
    pendingTx,
    pendingFixed,
    paidFixedList,
    usedOf: (id) => used[id] ?? 0,
    availableOf: (card) => Number(card.credit_limit) - (used[card.id] ?? 0),
    alertPct,
    invoiceBasis: basis,
    async setBasis(value) {
      if (!DEMO) {
        const { error } = await supabase
          .from('user_settings')
          .upsert({ user_id: userId, invoice_month_basis: value, updated_at: new Date().toISOString() })
        if (error) throw error
      } else {
        demoStore.invoiceBasis = value
      }
      setBasisState(value)
      setInvoiceBasis(value)
    },
    async setAlertPct(value) {
      if (DEMO) {
        demoStore.cardAlertPct = value
        setAlertPctState(value)
        return
      }
      const { error } = await supabase
        .from('user_settings')
        .upsert({ user_id: userId, card_alert_pct: value, updated_at: new Date().toISOString() })
      if (error) throw error
      setAlertPctState(value)
    },
    async payFixed(items, paid = true) {
      if (items.length === 0) return
      if (DEMO) {
        for (const it of items) {
          const found = demoStore.fixedStatus.find(
            (s) => s.fixed_expense_id === it.id && s.year === it.fy && s.month === it.fm,
          )
          if (found) found.paid = paid
          else
            demoStore.fixedStatus.push({
              user_id: 'demo',
              fixed_expense_id: it.id,
              year: it.fy,
              month: it.fm,
              paid,
            })
        }
        await reload()
        return
      }
      const { error } = await supabase.from('fixed_expense_status').upsert(
        items.map((it) => ({ user_id: userId, fixed_expense_id: it.id, year: it.fy, month: it.fm, paid })),
        { onConflict: 'user_id,fixed_expense_id,year,month' },
      )
      if (error) throw error
      await reload()
    },
    reload,
    async addCard(c) {
      if (DEMO) {
        const card: Card = {
          ...c,
          id: demoId(),
          user_id: 'demo',
          created_at: new Date().toISOString(),
        }
        demoStore.cards.push(card)
        await reload()
        return card
      }
      const { data, error } = await supabase
        .from('cards')
        .insert({ user_id: userId, ...c })
        .select('*')
        .single()
      if (error) throw error
      await reload()
      return data as Card
    },
    async updateCard(id, patch) {
      if (DEMO) {
        const it = demoStore.cards.find((c) => c.id === id)
        if (it) Object.assign(it, patch)
        await reload()
        return
      }
      const { error } = await supabase.from('cards').update(patch).eq('id', id)
      if (error) throw error
      await reload()
    },
    async removeCard(id) {
      if (DEMO) {
        demoStore.cards = demoStore.cards.filter((c) => c.id !== id)
        for (const t of demoStore.transactions) if (t.card_id === id) t.card_id = null
        for (const f of demoStore.fixedExpenses) if (f.card_id === id) f.card_id = null
        await reload()
        return
      }
      const { error } = await supabase.from('cards').delete().eq('id', id)
      if (error) throw error
      await reload()
    },
  }
}

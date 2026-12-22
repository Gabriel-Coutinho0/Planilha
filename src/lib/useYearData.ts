import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase'
import { DEMO } from './demo'
import { demoId, demoStore } from './demoStore'
import { MONTHS_SHORT } from './format'
import { fixedAt, fixedForMonth } from './fixedExpense'
import { changeFixedAmount, clearFixedChanges, loadFixedChanges, withChanges, type AmountScope } from './fixedChanges'
import { syncTxMovement } from './txMovement'
import { syncIncomeMovement } from './incomeMovement'
import { resyncFixedMovementAmount, syncFixedMovement } from './fixedMovement'
import { templateAppliesToMonth } from './incomes'
import { applySplit, clearSharesForTx, groupTransactions, rescaleShares } from './shares'
import { clearFixedShares } from './fixedShares'
import { saveItems } from './items'
import { fixedSpent, spent as spentOf } from './split'
import type {
  ExtraIncome,
  FixedExpense,
  FixedExpenseStatus,
  IncomeTemplate,
  MonthSummary,
  MonthlySalary,
  PaymentMethod,
  Transaction,
} from '../types'

interface YearData {
  loading: boolean
  error: string | null
  defaultSalary: number
  lowBalanceAlert: number
  fixedExpenses: FixedExpense[]
  fixedStatus: FixedExpenseStatus[]
  salaries: MonthlySalary[]
  transactions: Transaction[]
  summaries: MonthSummary[]
  extraIncomes: ExtraIncome[]
  incomeTemplates: IncomeTemplate[]
  /** true quando há receitas fixas ativas: o salário padrão deixa de contar sozinho. */
  usingIncomeTemplates: boolean
  addIncome: (
    month: number,
    description: string,
    amount: number,
    opts?: {
      received?: boolean
      accountId?: string | null
      day?: number | null
      templateId?: string | null
    },
  ) => Promise<void>
  /** Atualiza uma receita lançada (marcar recebida, mudar valor/conta…). */
  updateIncome: (
    id: string,
    patch: Partial<Pick<ExtraIncome, 'description' | 'amount' | 'received' | 'received_on' | 'account_id' | 'day'>>,
  ) => Promise<void>
  removeIncome: (id: string) => Promise<void>
  addTemplate: (t: Omit<IncomeTemplate, 'id' | 'user_id' | 'created_at'>) => Promise<IncomeTemplate>
  updateTemplate: (
    id: string,
    patch: Partial<Omit<IncomeTemplate, 'id' | 'user_id' | 'created_at'>>,
  ) => Promise<void>
  removeTemplate: (id: string) => Promise<void>
  annual: {
    salary: number
    extra: number
    spent: number
    remaining: number
    fixedMonthly: number
  }
  reload: () => Promise<void>
  setDefaultSalary: (value: number) => Promise<void>
  setLowBalanceAlert: (value: number) => Promise<void>
  setMonthSalary: (month: number, value: number) => Promise<void>
  addFixed: (
    name: string,
    amount: number,
    extra?: {
      category?: string | null
      method?: PaymentMethod | null
      bank?: string | null
      note?: string | null
      startYear?: number | null
      startMonth?: number | null
      cardId?: string | null
      accountId?: string | null
      dueDay?: number | null
    },
  ) => Promise<void>
  /** Muda o valor do gasto fixo: só num mês, deste mês em diante, ou em todos (sem mexer nos anteriores nos dois primeiros). */
  changeFixedAmount: (id: string, amount: number, year: number, month: number, scope: AmountScope) => Promise<void>
  updateFixed: (
    id: string,
    patch: Partial<
      Pick<
        FixedExpense,
        | 'name'
        | 'amount'
        | 'active'
        | 'category'
        | 'method'
        | 'bank'
        | 'note'
        | 'start_year'
        | 'start_month'
        | 'end_year'
        | 'end_month'
        | 'card_id'
        | 'account_id'
        | 'due_day'
        | 'my_amount'
      >
    >,
  ) => Promise<void>
  removeFixed: (id: string) => Promise<void>
  isFixedPaid: (fixedExpenseId: string, month: number) => boolean
  setFixedPaid: (
    fixedExpenseId: string,
    month: number,
    paid: boolean,
    /** Pagando com uma conta (ex.: boleto), a retirada entra no saldo dela. */
    opts?: { accountId?: string | null; paidOn?: string | null },
  ) => Promise<void>
  addTransaction: (t: {
    /** Ano do lançamento; sem isso usa o ano da tela. */
    year?: number
    month: number
    description: string
    amount: number
    occurred_on: string
    paid?: boolean
    due_date?: string | null
    method?: PaymentMethod | null
    category?: string | null
    bank?: string | null
    note?: string | null
    card_id?: string | null
    debit_account_id?: string | null
    recurring_id?: string | null
    /** Nomes das pessoas com quem dividir (parte igual pra cada uma, e uma pra mim). */
    split?: Array<{ name: string; amount: number }>
    /** Itens que compõem o lançamento (ex.: carne, cebola…). */
    items?: Array<{ name: string; amount: number }>
  }) => Promise<void>
  addInstallments: (p: {
    description: string
    count: number
    amount: number
    startYear: number
    startMonth: number
    day: number
    /** Cartão: o vencimento não cai no mês da parcela (ex.: fatura que fecha em out e vence em nov). */
    due?: { offset: number; day: number }
    method?: PaymentMethod | null
    category?: string | null
    bank?: string | null
    note?: string | null
    cardId?: string | null
    split?: Array<{ name: string; amount: number }>
  }) => Promise<{ addedThisYear: number; addedNextYears: number }>
  setPaid: (id: string, paid: boolean) => Promise<void>
  /** Move o lançamento para o mês seguinte (uso manual em conta atrasada). */
  postponeTransaction: (id: string) => Promise<void>
  updateTransaction: (
    id: string,
    patch: Partial<
      Pick<
        Transaction,
        | 'description'
        | 'amount'
        | 'occurred_on'
        | 'due_date'
        | 'method'
        | 'paid'
        | 'category'
        | 'bank'
        | 'note'
        | 'card_id'
        | 'debit_account_id'
        | 'paid_on'
        | 'my_amount'
        | 'year'
        | 'month'
      >
    >,
  ) => Promise<void>
  /**
   * Aplica a mesma mudança às parcelas seguintes do parcelamento de `base` (data, vencimento e mês andam
   * o mesmo número de meses; valor e categoria/banco/forma/cartão viram os mesmos). Devolve como desfazer.
   */
  updateFollowing: (
    base: Transaction,
    patch: Partial<Transaction>,
  ) => Promise<{ count: number; undo: Array<{ id: string; patch: Partial<Transaction> }> }>
  /** Grava campos em vários lançamentos de uma vez (usado pra desfazer). */
  applyPatches: (list: Array<{ id: string; patch: Partial<Transaction> }>) => Promise<void>
  /** Reinsere um lançamento removido (undo), mantendo o mesmo id. */
  restoreTransaction: (tx: Transaction) => Promise<void>
  /** Marca vários lançamentos (de qualquer ano) como pagos/não pagos de uma vez. */
  setPaidMany: (ids: string[], paid: boolean) => Promise<void>
  /** Lançamentos de um mês qualquer (inclusive de outro ano). */
  loadMonthTransactions: (year: number, month: number) => Promise<Transaction[]>
  /** Copia lançamentos para outro mês; devolve quantos foram criados. */
  copyTransactions: (rows: Transaction[], toYear: number, toMonth: number) => Promise<number>
  /** Insere vários lançamentos de uma vez (importação de fatura); devolve quantos. */
  importTransactions: (
    rows: Array<Omit<Transaction, 'id' | 'user_id' | 'created_at'>>,
  ) => Promise<number>
  /** Muda o ano/mês de vários lançamentos (cada um pro seu destino). */
  /** Muda o ano/mês (e, se vier, o vencimento) de vários lançamentos. */
  moveTransactions: (
    moves: Array<{ id: string; year: number; month: number; due_date?: string | null }>,
  ) => Promise<void>
  /** Remove a transacao; se `groupId` vier, remove todas as parcelas do grupo. */
  removeTransaction: (id: string, groupId?: string | null) => Promise<number>
}

const pad = (n: number) => String(n).padStart(2, '0')

function nextMonth(y: number, m: number) {
  return m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 }
}

/** Mesmo dia do mes, mas no ano/mes destino (limitado ao ultimo dia do mes). */
function shiftDate(iso: string, toY: number, toM: number) {
  const day = Number(iso.slice(8, 10)) || 1
  const last = new Date(toY, toM, 0).getDate()
  return `${toY}-${pad(toM)}-${pad(Math.min(day, last))}`
}

/** Gera uma linha de transacao para cada parcela, avancando o mes (e o ano). */
function buildInstallmentRows(
  userId: string,
  p: {
    description: string
    count: number
    amount: number
    startYear: number
    startMonth: number
    day: number
    due?: { offset: number; day: number }
    method?: PaymentMethod | null
    category?: string | null
    bank?: string | null
    note?: string | null
    cardId?: string | null
  },
) {
  const groupId = crypto.randomUUID()
  const rows: Array<Omit<Transaction, 'id' | 'created_at'>> = []
  for (let i = 0; i < p.count; i++) {
    const offset = p.startMonth - 1 + i
    const y = p.startYear + Math.floor(offset / 12)
    const m = (offset % 12) + 1
    const lastDay = new Date(y, m, 0).getDate()
    const d = Math.min(Math.max(1, p.day), lastDay)
    const date = `${y}-${pad(m)}-${pad(d)}`
    let dueDate = date
    if (p.due) {
      const dOff = m - 1 + p.due.offset
      const dy = y + Math.floor(dOff / 12)
      const dm = (dOff % 12) + 1
      dueDate = `${dy}-${pad(dm)}-${pad(Math.min(p.due.day, new Date(dy, dm, 0).getDate()))}`
    }
    rows.push({
      user_id: userId,
      year: y,
      month: m,
      description: `${p.description} (${i + 1}/${p.count})`,
      amount: p.amount,
      occurred_on: date,
      paid: false,
      paid_on: null,
      due_date: dueDate,
      method: p.method ?? null,
      category: p.category ?? null,
      bank: p.bank ?? null,
      note: p.note ?? null,
      group_id: groupId,
      card_id: p.cardId ?? null,
      debit_account_id: null,
      recurring_id: null,
    })
  }
  return rows
}

export function useYearData(userId: string, year: number): YearData {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [defaultSalary, setDefault] = useState(0)
  const [lowBalanceAlert, setLowBalance] = useState(300)
  const [fixedExpenses, setFixed] = useState<FixedExpense[]>([])
  const [fixedStatus, setFixedStatus] = useState<FixedExpenseStatus[]>([])
  const [salaries, setSalaries] = useState<MonthlySalary[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [extraIncomes, setExtraIncomes] = useState<ExtraIncome[]>([])
  const [incomeTemplates, setIncomeTemplates] = useState<IncomeTemplate[]>([])

  // só mostra "carregando" na primeira carga (ou ao trocar de ano): recargas depois disso são silenciosas
  const loadedFor = useRef('')

  /** Troca linhas de lançamentos na tela na hora (e tira as que saíram do ano em tela). */
  const patchTx = useCallback(
    (ids: string[], patch: Partial<Transaction>) =>
      setTransactions((prev) =>
        prev
          .map((t) => (ids.includes(t.id) ? { ...t, ...patch } : t))
          .filter((t) => t.year === year),
      ),
    [year],
  )
  /** Muda só a identidade da lista pra quem depende dela (saldos, cartões…) recarregar. */
  const touchTx = useCallback(() => setTransactions((prev) => [...prev]), [])

  const reload = useCallback(async () => {
    if (loadedFor.current !== `${userId}:${year}`) setLoading(true)
    setError(null)
    if (DEMO) {
      setDefault(demoStore.defaultSalary)
      setLowBalance(demoStore.lowBalanceAlert)
      setFixed(withChanges([...demoStore.fixedExpenses], demoStore.fixedChanges))
      setFixedStatus(demoStore.fixedStatus.filter((s) => s.year === year))
      setSalaries(demoStore.salaries.filter((s) => s.year === year))
      setTransactions(demoStore.transactions.filter((t) => t.year === year))
      setExtraIncomes(demoStore.extraIncomes.filter((i) => i.year === year))
      setIncomeTemplates([...demoStore.incomeTemplates])
      loadedFor.current = `${userId}:${year}`
      setLoading(false)
      return
    }
    try {
      const [settings, fixed, fixedSt, sal, tx, inc, tpl, changes] = await Promise.all([
        supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
        supabase.from('fixed_expenses').select('*').eq('user_id', userId).order('created_at'),
        supabase.from('fixed_expense_status').select('*').eq('user_id', userId).eq('year', year),
        supabase.from('monthly_salary').select('*').eq('user_id', userId).eq('year', year),
        supabase.from('transactions').select('*').eq('user_id', userId).eq('year', year).order('occurred_on'),
        supabase.from('extra_incomes').select('*').eq('user_id', userId).eq('year', year).order('created_at'),
        supabase.from('income_templates').select('*').eq('user_id', userId).order('created_at'),
        loadFixedChanges(userId),
      ])
      const first = settings.error || fixed.error || fixedSt.error || sal.error || tx.error || inc.error || tpl.error
      if (first) throw first
      setDefault(Number(settings.data?.default_salary ?? 0))
      setLowBalance(Number(settings.data?.low_balance_alert ?? 300))
      setFixed(withChanges((fixed.data ?? []) as FixedExpense[], changes))
      setFixedStatus((fixedSt.data ?? []) as FixedExpenseStatus[])
      setSalaries((sal.data ?? []) as MonthlySalary[])
      setTransactions((tx.data ?? []) as Transaction[])
      setExtraIncomes((inc.data ?? []) as ExtraIncome[])
      setIncomeTemplates((tpl.data ?? []) as IncomeTemplate[])
      loadedFor.current = `${userId}:${year}`
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao carregar dados.')
    } finally {
      setLoading(false)
    }
  }, [userId, year])

  const isFixedPaid = useCallback(
    (fixedExpenseId: string, month: number) =>
      fixedStatus.find((s) => s.fixed_expense_id === fixedExpenseId && s.month === month)?.paid ??
      false,
    [fixedStatus],
  )

  useEffect(() => {
    void reload()
  }, [reload])

  const usingTemplates = incomeTemplates.some((t) => t.active)

  const summaries = useMemo<MonthSummary[]>(() => {
    const now = new Date()
    // Gasto fixo só conta como "a pagar" no mês corrente e nos anteriores.
    const fixedThrough =
      year < now.getFullYear() ? 12 : year > now.getFullYear() ? 0 : now.getMonth() + 1
    return Array.from({ length: 12 }, (_, i) => {
      const month = i + 1
      const monthFixed = fixedForMonth(fixedExpenses, year, month)
      const fixedMonthly = monthFixed.reduce((s, f) => s + fixedSpent(f), 0)
      const override = salaries.find((s) => s.month === month)
      // com receitas fixas cadastradas, o salário padrão deixa de contar sozinho
      const baseSalary = usingTemplates ? 0 : override ? Number(override.salary) : defaultSalary
      const monthIncomes = extraIncomes.filter((i) => i.month === month)
      const extra = monthIncomes.reduce((s, i) => s + Number(i.amount), 0)
      const virtualPending = incomeTemplates
        .filter(
          (t) =>
            templateAppliesToMonth(t, year, month) && !monthIncomes.some((i) => i.template_id === t.id),
        )
        .reduce((s, t) => s + Number(t.amount), 0)
      const incomeReceived =
        baseSalary +
        monthIncomes.filter((i) => i.received).reduce((s, i) => s + Number(i.amount), 0)
      const salary = baseSalary + extra + virtualPending
      const monthTx = transactions.filter((t) => t.month === month)
      const variableTotal = monthTx.reduce((s, t) => s + spentOf(t), 0)
      const pendingTx = monthTx.filter((t) => !t.paid)
      const pendingFixed =
        month <= fixedThrough ? monthFixed.filter((f) => !isFixedPaid(f.id, month)) : []
      const spent = fixedMonthly + variableTotal
      return {
        month,
        salary,
        baseSalary,
        extra,
        incomeReceived,
        incomePending: salary - incomeReceived,
        fixedTotal: fixedMonthly,
        variableTotal,
        spent,
        remaining: salary - spent,
        pendingTotal:
          pendingTx.reduce((s, t) => s + Number(t.amount), 0) +
          pendingFixed.reduce((s, f) => s + Number(f.amount), 0),
        pendingCount: pendingTx.length + pendingFixed.length,
      }
    })
  }, [
    fixedExpenses,
    salaries,
    transactions,
    extraIncomes,
    incomeTemplates,
    usingTemplates,
    defaultSalary,
    isFixedPaid,
    year,
  ])

  const annual = useMemo(() => {
    const salary = summaries.reduce((s, m) => s + m.salary, 0)
    const spent = summaries.reduce((s, m) => s + m.spent, 0)
    const extra = summaries.reduce((s, m) => s + m.extra, 0)
    return {
      salary,
      extra,
      spent,
      remaining: salary - spent,
      fixedMonthly: summaries[0]?.fixedTotal ?? 0,
    }
  }, [summaries])

  return {
    loading,
    error,
    defaultSalary,
    lowBalanceAlert,
    fixedExpenses,
    fixedStatus,
    salaries,
    transactions,
    summaries,
    annual,
    extraIncomes,
    incomeTemplates,
    usingIncomeTemplates: usingTemplates,
    async addIncome(month, description, amount, opts) {
      const received = opts?.received ?? true
      const row = {
        user_id: DEMO ? 'demo' : userId,
        year,
        month,
        description,
        amount,
        received,
        received_on: received ? new Date().toISOString().slice(0, 10) : null,
        account_id: opts?.accountId ?? null,
        day: opts?.day ?? null,
        template_id: opts?.templateId ?? null,
      }
      if (DEMO) {
        const created = { ...row, id: demoId(), created_at: new Date().toISOString() }
        demoStore.extraIncomes.push(created)
        await syncIncomeMovement('demo', created)
        await reload()
        return
      }
      const { data, error } = await supabase.from('extra_incomes').insert(row).select('*').single()
      if (error) throw error
      await syncIncomeMovement(userId, data as ExtraIncome)
      await reload()
    },
    async updateIncome(id, patch) {
      if (DEMO) {
        const it = demoStore.extraIncomes.find((i) => i.id === id)
        if (it) {
          Object.assign(it, patch)
          await syncIncomeMovement('demo', it)
        }
        await reload()
        return
      }
      const { error } = await supabase.from('extra_incomes').update(patch).eq('id', id)
      if (error) throw error
      const cur = extraIncomes.find((i) => i.id === id)
      if (cur) await syncIncomeMovement(userId, { ...cur, ...patch })
      await reload()
    },
    async addTemplate(t) {
      if (DEMO) {
        const created: IncomeTemplate = {
          ...t,
          id: demoId(),
          user_id: 'demo',
          created_at: new Date().toISOString(),
        }
        demoStore.incomeTemplates.push(created)
        await reload()
        return created
      }
      const { data, error } = await supabase
        .from('income_templates')
        .insert({ user_id: userId, ...t })
        .select('*')
        .single()
      if (error) throw error
      await reload()
      return data as IncomeTemplate
    },
    async updateTemplate(id, patch) {
      if (DEMO) {
        const it = demoStore.incomeTemplates.find((x) => x.id === id)
        if (it) Object.assign(it, patch)
        await reload()
        return
      }
      const { error } = await supabase.from('income_templates').update(patch).eq('id', id)
      if (error) throw error
      await reload()
    },
    async removeTemplate(id) {
      if (DEMO) {
        demoStore.incomeTemplates = demoStore.incomeTemplates.filter((x) => x.id !== id)
        for (const i of demoStore.extraIncomes) if (i.template_id === id) i.template_id = null
        await reload()
        return
      }
      const { error } = await supabase.from('income_templates').delete().eq('id', id)
      if (error) throw error
      await reload()
    },
    async removeIncome(id) {
      if (DEMO) {
        demoStore.extraIncomes = demoStore.extraIncomes.filter((i) => i.id !== id)
        demoStore.savingsMovements = demoStore.savingsMovements.filter((m) => m.income_id !== id)
        await reload()
        return
      }
      const { error } = await supabase.from('extra_incomes').delete().eq('id', id)
      if (error) throw error
      await reload()
    },
    reload,
    isFixedPaid,
    async setDefaultSalary(value) {
      if (DEMO) {
        demoStore.defaultSalary = value
        setDefault(value)
        return
      }
      const { error } = await supabase
        .from('user_settings')
        .upsert({ user_id: userId, default_salary: value, updated_at: new Date().toISOString() })
      if (error) throw error
      setDefault(value)
    },
    async setLowBalanceAlert(value) {
      if (DEMO) {
        demoStore.lowBalanceAlert = value
        setLowBalance(value)
        return
      }
      const { error } = await supabase
        .from('user_settings')
        .upsert({ user_id: userId, low_balance_alert: value, updated_at: new Date().toISOString() })
      if (error) throw error
      setLowBalance(value)
    },
    async setMonthSalary(month, value) {
      if (DEMO) {
        const found = demoStore.salaries.find((s) => s.year === year && s.month === month)
        if (found) found.salary = value
        else demoStore.salaries.push({ id: demoId(), user_id: 'demo', year, month, salary: value })
        await reload()
        return
      }
      const { error } = await supabase
        .from('monthly_salary')
        .upsert({ user_id: userId, year, month, salary: value }, { onConflict: 'user_id,year,month' })
      if (error) throw error
      await reload()
    },
    async addFixed(name, amount, extra) {
      const row = {
        name,
        amount,
        active: true,
        category: extra?.category ?? null,
        method: extra?.method ?? null,
        bank: extra?.bank ?? null,
        note: extra?.note ?? null,
        start_year: extra?.startYear ?? null,
        start_month: extra?.startMonth ?? null,
        card_id: extra?.cardId ?? null,
        account_id: extra?.cardId ? null : (extra?.accountId ?? null),
        // só vai quando preenchido: cadastrar sem dia continua funcionando antes de rodar o schema.sql
        ...(extra?.dueDay ? { due_day: extra.dueDay } : {}),
      }
      if (DEMO) {
        demoStore.fixedExpenses.push({
          ...row,
          id: demoId(),
          user_id: 'demo',
          created_at: new Date().toISOString(),
        })
        await reload()
        return
      }
      const { error } = await supabase.from('fixed_expenses').insert({ user_id: userId, ...row })
      if (error) throw error
      await reload()
    },
    async updateFixed(id, patch) {
      if (DEMO) {
        const it = demoStore.fixedExpenses.find((f) => f.id === id)
        if (it) Object.assign(it, patch)
        await reload()
        return
      }
      const { error } = await supabase.from('fixed_expenses').update(patch).eq('id', id)
      if (error) throw error
      await reload()
    },
    async changeFixedAmount(id, amount, targetYear, month, scope) {
      const fx = fixedExpenses.find((f) => f.id === id)
      if (!fx) return
      const uid = DEMO ? 'demo' : userId
      const { fromKey, toKey } = await changeFixedAmount(uid, fx, amount, targetYear, month, scope)
      // meses já pagos neste ano: o lançamento na conta acompanha o valor novo
      const fresh = (await loadFixedChanges(uid)).filter((c) => c.fixed_expense_id === id)
      const after: FixedExpense = { ...fx, amount: scope === 'all' ? amount : fx.amount, changes: fresh }
      for (const s of fixedStatus) {
        const k = year * 12 + s.month
        if (s.fixed_expense_id !== id || !s.paid || !s.account_id) continue
        if (k < fromKey || (toKey !== null && k > toKey)) continue
        await resyncFixedMovementAmount(fixedAt(after, year, s.month), year, s.month)
      }
      await reload()
    },
    async removeFixed(id) {
      await clearFixedChanges(id)
      await clearFixedShares(DEMO ? 'demo' : userId, id)
      if (DEMO) {
        demoStore.fixedExpenses = demoStore.fixedExpenses.filter((f) => f.id !== id)
        demoStore.fixedStatus = demoStore.fixedStatus.filter((s) => s.fixed_expense_id !== id)
        await reload()
        return
      }
      const { error } = await supabase.from('fixed_expenses').delete().eq('id', id)
      if (error) throw error
      await reload()
    },
    async setFixedPaid(fixedExpenseId, month, paid, opts) {
      // sem conta informada, usa a conta de pagamento do gasto fixo (cartão não desconta aqui:
      // ele sai junto com a fatura)
      const fxDefault = (DEMO ? demoStore.fixedExpenses : fixedExpenses).find((f) => f.id === fixedExpenseId)
      const accountId = paid
        ? opts?.accountId !== undefined
          ? opts.accountId
          : fxDefault && fxDefault.method !== 'cartao'
            ? fxDefault.account_id
            : null
        : null
      if (DEMO) {
        const found = demoStore.fixedStatus.find(
          (s) => s.fixed_expense_id === fixedExpenseId && s.year === year && s.month === month,
        )
        if (found) {
          found.paid = paid
          found.account_id = accountId
        } else
          demoStore.fixedStatus.push({
            user_id: 'demo',
            fixed_expense_id: fixedExpenseId,
            year,
            month,
            paid,
            account_id: accountId,
          })
        const fx = demoStore.fixedExpenses.find((f) => f.id === fixedExpenseId)
        if (fx) await syncFixedMovement('demo', fixedAt(withChanges([fx], demoStore.fixedChanges)[0], year, month), year, month, paid, accountId, opts?.paidOn ?? null)
        await reload()
        return
      }
      // já mostra marcado na tela e confirma no banco em seguida (desfaz se der erro)
      const prevStatus = fixedStatus
      setFixedStatus((cur) => {
        const has = cur.some((x) => x.fixed_expense_id === fixedExpenseId && x.month === month)
        return has
          ? cur.map((x) =>
              x.fixed_expense_id === fixedExpenseId && x.month === month ? { ...x, paid, account_id: accountId } : x,
            )
          : [...cur, { user_id: userId, fixed_expense_id: fixedExpenseId, year, month, paid, account_id: accountId }]
      })
      try {
        const { error } = await supabase.from('fixed_expense_status').upsert(
          { user_id: userId, fixed_expense_id: fixedExpenseId, year, month, paid, account_id: accountId },
          { onConflict: 'user_id,fixed_expense_id,year,month' },
        )
        if (error) throw error
        const fx = fixedExpenses.find((f) => f.id === fixedExpenseId)
        if (fx) await syncFixedMovement(userId, fixedAt(fx, year, month), year, month, paid, accountId, opts?.paidOn ?? null)
      } catch (e) {
        setFixedStatus(prevStatus)
        throw e
      }
      // avisa saldos e cartões (eles recarregam quando a lista de status muda)
      setFixedStatus((cur) => [...cur])
    },
    async addTransaction(t) {
      const row = {
        user_id: DEMO ? 'demo' : userId,
        year: t.year ?? year,
        month: t.month,
        description: t.description,
        amount: t.amount,
        occurred_on: t.occurred_on,
        paid: t.paid ?? true,
        paid_on: null,
        due_date: t.due_date ?? null,
        method: t.method ?? null,
        category: t.category ?? null,
        bank: t.bank ?? null,
        note: t.note ?? null,
        group_id: null,
        card_id: t.card_id ?? null,
        debit_account_id: t.debit_account_id ?? null,
        recurring_id: t.recurring_id ?? null,
      }
      if (DEMO) {
        const created = { ...row, id: demoId(), created_at: new Date().toISOString() }
        demoStore.transactions.push(created)
        await syncTxMovement('demo', created)
        if (t.split?.length) await applySplit('demo', [created], created, t.split)
        if (t.items?.length) await saveItems('demo', created.id, t.items)
        await reload()
        return
      }
      const { data, error } = await supabase.from('transactions').insert(row).select('*').single()
      if (error) throw error
      await syncTxMovement(userId, data as Transaction)
      if (t.items?.length) await saveItems(userId, (data as Transaction).id, t.items)
      if (t.split?.length) {
        const made = data as Transaction
        await applySplit(userId, [made], made, t.split)
        await reload()
        return
      }
      const made = data as Transaction
      if (made.year === year) setTransactions((prev) => [...prev, made].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on)))
      else touchTx()
    },
    async addInstallments(p) {
      const rows = buildInstallmentRows(DEMO ? 'demo' : userId, p)
      const addedThisYear = rows.filter((r) => r.year === year).length
      const addedNextYears = rows.length - addedThisYear
      if (DEMO) {
        const made = rows.map((r) => ({ ...r, id: demoId(), created_at: new Date().toISOString() }))
        demoStore.transactions.push(...made)
        if (p.split?.length) await applySplit('demo', made, made[0], p.split)
        await reload()
        return { addedThisYear, addedNextYears }
      }
      const { data: inserted, error } = await supabase.from('transactions').insert(rows).select('*')
      if (error) throw error
      if (p.split?.length && inserted?.length) {
        const made = inserted as Transaction[]
        await applySplit(userId, made, made[0], p.split)
      }
      await reload()
      return { addedThisYear, addedNextYears }
    },
    async setPaidMany(ids, paid) {
      if (ids.length === 0) return
      if (DEMO) {
        for (const t of demoStore.transactions) {
          if (ids.includes(t.id)) {
            t.paid = paid
            await syncTxMovement('demo', t)
          }
        }
        await reload()
        return
      }
      const prev = transactions
      patchTx(ids, { paid })
      try {
        const { error } = await supabase.from('transactions').update({ paid }).in('id', ids)
        if (error) throw error
        await Promise.all(
          prev
            .filter((x) => ids.includes(x.id) && x.debit_account_id)
            .map((t) => syncTxMovement(userId, { ...t, paid })),
        )
      } catch (e) {
        setTransactions(prev)
        throw e
      }
      touchTx()
    },
    async loadMonthTransactions(y, m) {
      if (DEMO) return demoStore.transactions.filter((t) => t.year === y && t.month === m)
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('user_id', userId)
        .eq('year', y)
        .eq('month', m)
        .order('occurred_on')
      if (error) throw error
      return (data ?? []) as Transaction[]
    },
    async moveTransactions(moves) {
      if (moves.length === 0) return
      if (DEMO) {
        for (const mv of moves) {
          const t = demoStore.transactions.find((x) => x.id === mv.id)
          if (t) Object.assign(t, { year: mv.year, month: mv.month }, mv.due_date !== undefined ? { due_date: mv.due_date } : {})
        }
        await reload()
        return
      }
      const results = await Promise.all(
        moves.map((mv) =>
          supabase
            .from('transactions')
            .update({ year: mv.year, month: mv.month, ...(mv.due_date !== undefined ? { due_date: mv.due_date } : {}) })
            .eq('id', mv.id),
        ),
      )
      const failed = results.find((r) => r.error)
      if (failed?.error) throw failed.error
      await reload()
    },
    async importTransactions(rows) {
      if (rows.length === 0) return 0
      if (DEMO) {
        for (const r of rows) {
          demoStore.transactions.push({
            ...r,
            id: demoId(),
            user_id: 'demo',
            created_at: new Date().toISOString(),
          })
        }
        await reload()
        return rows.length
      }
      const payload = rows.map((r) => ({ ...r, user_id: userId }))
      for (let i = 0; i < payload.length; i += 200) {
        const { error } = await supabase.from('transactions').insert(payload.slice(i, i + 200))
        if (error) throw error
      }
      await reload()
      return rows.length
    },
    async copyTransactions(rows, toYear, toMonth) {
      if (rows.length === 0) return 0
      const label = (d: string) => d.replace(/^\(adiada de [^)]*\)\s*/, '')
      const fresh = rows.map((src) => ({
        user_id: DEMO ? 'demo' : userId,
        year: toYear,
        month: toMonth,
        description: label(src.description),
        amount: src.amount,
        occurred_on: shiftDate(src.occurred_on, toYear, toMonth),
        // contas com vencimento voltam como "a pagar"; gasto do dia a dia mantém o status
        paid: src.due_date ? false : src.paid,
        paid_on: null,
        due_date: src.due_date ? shiftDate(src.due_date, toYear, toMonth) : null,
        method: src.method,
        category: src.category,
        bank: src.bank,
        note: src.note,
        group_id: null,
        card_id: src.card_id,
        debit_account_id: src.debit_account_id,
        recurring_id: src.recurring_id,
      }))
      if (DEMO) {
        for (const r of fresh) {
          const created = { ...r, id: demoId(), created_at: new Date().toISOString() }
          demoStore.transactions.push(created)
          await syncTxMovement('demo', created)
        }
        await reload()
        return fresh.length
      }
      const { data, error } = await supabase.from('transactions').insert(fresh).select('*')
      if (error) throw error
      for (const t of (data ?? []) as Transaction[]) {
        if (t.debit_account_id) await syncTxMovement(userId, t)
      }
      await reload()
      return fresh.length
    },
    async setPaid(id, paid) {
      if (DEMO) {
        const it = demoStore.transactions.find((t) => t.id === id)
        if (it) {
          it.paid = paid
          await syncTxMovement('demo', it)
        }
        await reload()
        return
      }
      const prev = transactions
      const cur = transactions.find((t) => t.id === id)
      patchTx([id], { paid })
      try {
        const { error } = await supabase.from('transactions').update({ paid }).eq('id', id)
        if (error) throw error
        if (cur) await syncTxMovement(userId, { ...cur, paid })
      } catch (e) {
        setTransactions(prev)
        throw e
      }
      touchTx()
    },
    async updateTransaction(id, patch) {
      // valor mudou num lançamento dividido: as partes das pessoas acompanham
      const before = (DEMO ? demoStore.transactions : transactions).find((t) => t.id === id)
      if (before && patch.amount !== undefined && before.my_amount != null && patch.amount !== Number(before.amount)) {
        patch = { ...patch, my_amount: await rescaleShares(DEMO ? 'demo' : userId, before, patch.amount) }
      }
      if (DEMO) {
        const it = demoStore.transactions.find((t) => t.id === id)
        if (it) {
          Object.assign(it, patch)
          await syncTxMovement('demo', it)
        }
        await reload()
        return
      }
      const prev = transactions
      const cur = transactions.find((t) => t.id === id)
      patchTx([id], patch)
      try {
        const { error } = await supabase.from('transactions').update(patch).eq('id', id)
        if (error) throw error
        if (cur) await syncTxMovement(userId, { ...cur, ...patch })
      } catch (e) {
        setTransactions(prev)
        throw e
      }
      touchTx()
    },
    async updateFollowing(base, patch) {
      if (!base.group_id) return { count: 0, undo: [] }
      const uid = DEMO ? 'demo' : userId
      const all = await groupTransactions(uid, base.group_id)
      const n = (t: Transaction) => Number(/\((\d+)\/\d+\)\s*$/.exec(t.description)?.[1] ?? NaN)
      const following = all.filter((t) => {
        if (t.id === base.id) return false
        const a = n(t)
        const b = n(base)
        return Number.isNaN(a) || Number.isNaN(b) ? t.occurred_on > base.occurred_on : a > b
      })
      const mo = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7))
      const same = (a?: string | null, b?: string | null) => (a ?? '').slice(0, 10) === (b ?? '').slice(0, 10)
      const dDate = patch.occurred_on && !same(patch.occurred_on, base.occurred_on) ? mo(patch.occurred_on) - mo(base.occurred_on) : 0
      const dDue =
        patch.due_date && base.due_date && !same(patch.due_date, base.due_date) ? mo(patch.due_date) - mo(base.due_date) : 0
      const dMonth =
        patch.year != null && patch.month != null ? patch.year * 12 + patch.month - (base.year * 12 + base.month) : 0
      const shiftISO = (iso: string, d: number) => {
        const k = mo(iso) - 1 + d
        return shiftDate(iso, Math.floor(k / 12), (k % 12) + 1)
      }
      // campos que viram iguais em todas as parcelas
      const common: Partial<Transaction> = {}
      for (const f of ['amount', 'category', 'bank', 'method', 'card_id', 'note'] as const) {
        if (f in patch && patch[f] !== base[f]) (common as Record<string, unknown>)[f] = patch[f]
      }
      const undo: Array<{ id: string; patch: Partial<Transaction> }> = []
      for (const t of following) {
        const p: Partial<Transaction> = { ...common }
        if (dDate) p.occurred_on = shiftISO(t.occurred_on, dDate)
        if (dDue && t.due_date) p.due_date = shiftISO(t.due_date, dDue)
        if (dMonth) {
          const k = t.year * 12 + t.month - 1 + dMonth
          p.year = Math.floor(k / 12)
          p.month = (k % 12) + 1
        }
        if (p.amount !== undefined && t.my_amount != null && p.amount !== Number(t.amount)) {
          p.my_amount = await rescaleShares(uid, t, p.amount)
        }
        if (Object.keys(p).length === 0) continue
        const old: Record<string, unknown> = {}
        for (const k of Object.keys(p)) old[k] = (t as unknown as Record<string, unknown>)[k]
        undo.push({ id: t.id, patch: old as Partial<Transaction> })
        if (DEMO) {
          const it = demoStore.transactions.find((x) => x.id === t.id)
          if (it) {
            Object.assign(it, p)
            await syncTxMovement('demo', it)
          }
        } else {
          const { error } = await supabase.from('transactions').update(p).eq('id', t.id)
          if (error) throw error
          await syncTxMovement(userId, { ...t, ...p })
        }
      }
      await reload()
      return { count: undo.length, undo }
    },
    async applyPatches(list) {
      for (const { id, patch } of list) {
        if (DEMO) {
          const it = demoStore.transactions.find((x) => x.id === id)
          if (it) {
            Object.assign(it, patch)
            await syncTxMovement('demo', it)
          }
        } else {
          const { error } = await supabase.from('transactions').update(patch).eq('id', id)
          if (error) throw error
        }
      }
      await reload()
    },
    async postponeTransaction(id) {
      const tx = (DEMO ? demoStore.transactions : transactions).find((t) => t.id === id)
      if (!tx) return
      const { y, m } = nextMonth(tx.year, tx.month)
      const label = MONTHS_SHORT[tx.month - 1].toLowerCase()
      const patch = {
        year: y,
        month: m,
        occurred_on: shiftDate(tx.occurred_on, y, m),
        due_date: tx.due_date ? shiftDate(tx.due_date, y, m) : null,
        description: /^\(adiada de /.test(tx.description)
          ? tx.description
          : `(adiada de ${label}) ${tx.description}`,
      }
      if (DEMO) {
        Object.assign(tx, patch)
        await syncTxMovement('demo', tx)
        await reload()
        return
      }
      const { error } = await supabase.from('transactions').update(patch).eq('id', id)
      if (error) throw error
      await syncTxMovement(userId, { ...tx, ...patch })
      await reload()
    },
    async restoreTransaction(txIn) {
      // as partes das pessoas se perdem ao apagar: volta como gasto todo meu
      const tx = { ...txIn, my_amount: null }
      if (DEMO) {
        demoStore.transactions.push({ ...tx })
        await syncTxMovement('demo', tx)
        await reload()
        return
      }
      const { error } = await supabase.from('transactions').insert({ ...tx })
      if (error) throw error
      await syncTxMovement(userId, tx)
      await reload()
    },
    async removeTransaction(id, groupId) {
      const uid = DEMO ? 'demo' : userId
      const doomed = groupId ? await groupTransactions(uid, groupId) : [{ id }]
      await clearSharesForTx(uid, doomed.map((t) => t.id))
      if (DEMO) {
        const before = demoStore.transactions.length
        const removed = demoStore.transactions.filter((t) =>
          groupId ? t.group_id === groupId : t.id === id,
        )
        demoStore.transactions = demoStore.transactions.filter((t) => !removed.includes(t))
        // no Supabase a retirada some em cascata; aqui na demo tira na mão
        const ids = new Set(removed.map((t) => t.id))
        demoStore.savingsMovements = demoStore.savingsMovements.filter(
          (m) => !m.transaction_id || !ids.has(m.transaction_id),
        )
        await reload()
        return before - demoStore.transactions.length
      }
      const q = supabase.from('transactions').delete()
      const { data, error } = groupId
        ? await q.eq('group_id', groupId).select('id')
        : await q.eq('id', id).select('id')
      if (error) throw error
      const gone = new Set((data ?? []).map((r) => r.id as string))
      setTransactions((prev) => prev.filter((t) => !gone.has(t.id)))
      return data?.length ?? 1
    },
  }
}

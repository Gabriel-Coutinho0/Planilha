import type { FixedExpense, SavingsAccount, SavingsMovement, Transaction } from '../types'
import type { Invoice } from './invoices'
import type { CommittedRow } from './useCommitments'
import { fixedDueDate, fixedForMonth } from './fixedExpense'
import { fixedSpent, spent } from './split'
import { MONTHS, MONTHS_SHORT } from './format'
import { estimatedBalance } from './yield'

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dayDiff = (fromISO: string, toISO: string) =>
  Math.round(
    (Date.UTC(+toISO.slice(0, 4), +toISO.slice(5, 7) - 1, +toISO.slice(8, 10)) -
      Date.UTC(+fromISO.slice(0, 4), +fromISO.slice(5, 7) - 1, +fromISO.slice(8, 10))) /
      86400000,
  )

// ---------- 1. Próximos vencimentos ----------

export interface UpcomingItem {
  key: string
  kind: 'conta' | 'fatura'
  label: string
  amount: number
  date: string
  /** 0 = hoje, 1 = amanhã... */
  inDays: number
}

/** Contas e faturas que vencem de hoje até `days` dias (compras de cartão entram só pela fatura). */
export function upcomingDue(
  transactions: Transaction[],
  invoices: Invoice[],
  today: string,
  days = 7,
  fixed: FixedExpense[] = [],
  isFixedPaid: (id: string, year: number, month: number) => boolean = () => false,
): UpcomingItem[] {
  const limit = iso(new Date(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10) + days))
  const out: UpcomingItem[] = []
  for (const t of transactions) {
    if (t.paid || t.card_id || !t.due_date) continue
    const d = t.due_date.slice(0, 10)
    if (d < today || d > limit) continue
    out.push({ key: t.id, kind: 'conta', label: t.description, amount: Number(t.amount), date: d, inDays: dayDiff(today, d) })
  }
  for (const inv of invoices) {
    const d = inv.dueDate.slice(0, 10)
    if (d < today || d > limit) continue
    out.push({ key: inv.key, kind: 'fatura', label: `Fatura ${inv.card.name}`, amount: inv.total, date: d, inDays: dayDiff(today, d) })
  }
  // gastos fixos com dia de vencimento: este mês e o próximo (a janela pode virar o mês)
  for (let i = 0; i < 2; i++) {
    const m = new Date(+today.slice(0, 4), +today.slice(5, 7) - 1 + i, 1)
    const y = m.getFullYear()
    const month = m.getMonth() + 1
    for (const f of fixedForMonth(fixed, y, month)) {
      const d = fixedDueDate(f, y, month)
      if (!d || d < today || d > limit || isFixedPaid(f.id, y, month)) continue
      out.push({ key: `fixed:${f.id}:${y}-${month}`, kind: 'conta', label: f.name, amount: Number(f.amount), date: d, inDays: dayDiff(today, d) })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount)
}

// ---------- 2. Evolução do patrimônio ----------

export interface PatrimonyPoint {
  label: string
  contas: number
  caixinhas: number
  investimentos: number
  total: number
}

/** Patrimônio no fim de cada um dos últimos meses (o mês atual vai até hoje), com o rendimento estimado. */
export function patrimonyHistory(
  accounts: SavingsAccount[],
  movements: SavingsMovement[],
  cdiRate: number,
  now: Date,
  months = 12,
): PatrimonyPoint[] {
  const today = iso(now)
  const counted = accounts.filter((a) => a.include_in_patrimony)
  const points: PatrimonyPoint[] = []
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0)
    const end = i === 0 ? today : iso(last)
    const p: PatrimonyPoint = {
      label: `${MONTHS_SHORT[d.getMonth()]}${d.getMonth() === 0 || i === months - 1 ? `/${String(d.getFullYear()).slice(2)}` : ''}`,
      contas: 0,
      caixinhas: 0,
      investimentos: 0,
      total: 0,
    }
    for (const a of counted) {
      const bal = estimatedBalance(
        movements.filter((m) => m.account_id === a.id && m.occurred_on.slice(0, 10) <= end),
        cdiRate,
        a.cdi_percent ?? null,
        end,
      ).balance
      if (a.kind === 'conta') p.contas += bal
      else if (a.kind === 'caixinha') p.caixinhas += bal
      else p.investimentos += bal
    }
    p.total = p.contas + p.caixinhas + p.investimentos
    points.push(p)
  }
  // não mostra os meses de antes de existir qualquer saldo
  const first = points.findIndex((p) => Math.abs(p.total) >= 0.005)
  return first <= 0 ? points : points.slice(first)
}

// ---------- 3. Parcelas que terminam ----------

export interface InstallmentRelease {
  label: string
  /** Quanto por mês deixa de ser parcela a partir desse mês. */
  freed: number
  /** Quanto ainda sobra de parcelas por mês depois disso. */
  remaining: number
}

export interface InstallmentsEnd {
  /** Parcelas por mês agora. */
  nowMonthly: number
  releases: InstallmentRelease[]
  /** Último mês com parcela (null = sem parcelas futuras). */
  lastLabel: string | null
}

/** Quando as parcelas já lançadas vão terminando e quanto isso libera por mês. */
export function installmentsEnd(rows: CommittedRow[], now: Date, horizon = 36): InstallmentsEnd {
  const totals: number[] = []
  for (let i = 0; i < horizon; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1)
    totals.push(
      rows
        .filter((r) => r.group_id && r.year === d.getFullYear() && r.month === d.getMonth() + 1)
        .reduce((s, r) => s + r.amount, 0),
    )
  }
  const labelOf = (i: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1)
    return `${MONTHS[d.getMonth()]}/${d.getFullYear()}`
  }
  const releases: InstallmentRelease[] = []
  for (let i = 1; i < horizon; i++) {
    const freed = totals[i - 1] - totals[i]
    if (freed >= 1) releases.push({ label: labelOf(i), freed, remaining: totals[i] })
  }
  let last = -1
  totals.forEach((t, i) => {
    if (t > 0) last = i
  })
  return { nowMonthly: totals[0], releases, lastLabel: last >= 0 ? labelOf(last) : null }
}

// ---------- 4. Assinaturas ----------

export interface Subscriptions {
  items: Array<{ name: string; monthly: number }>
  monthly: number
  yearly: number
}

/** Gastos fixos da categoria "Assinaturas", o que custam por mês e por ano. */
export function subscriptions(fixed: FixedExpense[], year: number, month: number): Subscriptions {
  const items = fixedForMonth(fixed, year, month)
    .filter((f) => /assinatura/i.test(f.category ?? ''))
    .map((f) => ({ name: f.name, monthly: fixedSpent(f) }))
    .sort((a, b) => b.monthly - a.monthly)
  const monthly = items.reduce((s, i) => s + i.monthly, 0)
  return { items, monthly, yearly: monthly * 12 }
}

// ---------- 5. Taxa de poupança ----------

/** Quanto foi guardado (depósitos menos retiradas) em caixinhas e investimentos, mês a mês de um ano. */
export function savedByMonth(
  accounts: SavingsAccount[],
  movements: SavingsMovement[],
  year: number,
): number[] {
  const ids = new Set(accounts.filter((a) => a.kind !== 'conta').map((a) => a.id))
  const out = Array.from({ length: 12 }, () => 0)
  for (const m of movements) {
    if (!ids.has(m.account_id)) continue
    const d = m.occurred_on.slice(0, 10)
    if (+d.slice(0, 4) !== year) continue
    out[+d.slice(5, 7) - 1] += m.kind === 'deposito' ? Number(m.amount) : -Number(m.amount)
  }
  return out
}

// ---------- 6. Maiores gastos e tendência por categoria ----------

export interface TopExpense {
  key: string
  label: string
  category: string | null
  amount: number
}

/** Os maiores gastos do mês (só a minha parte), lançamentos e gastos fixos. */
export function topExpenses(
  transactions: Transaction[],
  fixed: FixedExpense[],
  year: number,
  month: number,
  n = 5,
): TopExpense[] {
  const list: TopExpense[] = [
    ...transactions
      .filter((t) => t.month === month)
      .map((t) => ({ key: t.id, label: t.description, category: t.category, amount: spent(t) })),
    ...fixedForMonth(fixed, year, month).map((f) => ({
      key: `fixed:${f.id}`,
      label: f.name,
      category: f.category,
      amount: fixedSpent(f),
    })),
  ]
  return list.filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, n)
}

export interface CategoryTrend {
  name: string
  /** Valores dos meses (do mais antigo ao mês em tela). */
  values: number[]
  current: number
  /** Média dos meses anteriores da lista (null = só um mês). */
  avg: number | null
}

/** Gasto por categoria principal nos últimos meses do ano (até `span`), das que mais pesam no mês em tela. */
export function categoryTrends(
  transactions: Transaction[],
  fixed: FixedExpense[],
  year: number,
  month: number,
  parentOf: (name: string | null | undefined) => string | null,
  topN = 5,
  span = 6,
): { months: string[]; trends: CategoryTrend[] } {
  const roll = (c: string | null | undefined) => (c ? (parentOf(c) ?? c) : 'Sem categoria')
  const from = Math.max(1, month - span + 1)
  const ms = Array.from({ length: month - from + 1 }, (_, i) => from + i)
  const perMonth = ms.map((m) => {
    const map = new Map<string, number>()
    for (const t of transactions) if (t.month === m) map.set(roll(t.category), (map.get(roll(t.category)) ?? 0) + spent(t))
    for (const f of fixedForMonth(fixed, year, m)) map.set(roll(f.category), (map.get(roll(f.category)) ?? 0) + fixedSpent(f))
    return map
  })
  const cur = perMonth[perMonth.length - 1]
  const names = [...cur.entries()]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([name]) => name)
  const trends = names.map((name) => {
    const values = perMonth.map((mp) => mp.get(name) ?? 0)
    const prev = values.slice(0, -1)
    return {
      name,
      values,
      current: values[values.length - 1],
      avg: prev.length > 0 ? prev.reduce((s, v) => s + v, 0) / prev.length : null,
    }
  })
  return { months: ms.map((m) => MONTHS_SHORT[m - 1]), trends }
}

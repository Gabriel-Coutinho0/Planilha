import type { CategoryBudget, FixedExpense, MonthSummary, Transaction } from '../types'
import { fixedForMonth } from './fixedExpense'
import { fixedSpent, spent } from './split'
import { MONTHS, formatBRL } from './format'
import type { CommittedRow } from './useCommitments'
import type { View } from '../components/AppNav'

export type Level = 'alert' | 'warn' | 'info' | 'good'

export interface Insight {
  id: string
  level: Level
  title: string
  detail: string
  /** Quanto dá pra economizar por mês seguindo a dica. */
  saving?: number
  go?: { view: View; label: string }
}

export interface CategorySlice {
  name: string
  value: number
  /** Fatia do gasto do mês (0 a 1). */
  pct: number
  /** Média dos meses anteriores (null = pouco histórico). */
  avg: number | null
  /** Variação contra a média (ex.: 0.35 = 35% acima). */
  vsAvg: number | null
}

export interface Analysis {
  income: number
  spent: number
  remaining: number
  /** Parte da renda já comprometida com fixos e parcelas (0 a 1+); null sem renda. */
  committedPct: number | null
  slices: CategorySlice[]
  alerts: Insight[]
  goods: Insight[]
  tips: Insight[]
  totalSaving: number
  /** Mês que ainda não chegou: só dá pra olhar o que já está lançado. */
  future: boolean
  /** Quantos meses anteriores com gasto serviram de base para comparar. */
  baseMonths: number
}

export interface CardUse {
  name: string
  used: number
  limit: number
  alertPct: number
}

interface Input {
  year: number
  month: number
  summaries: MonthSummary[]
  transactions: Transaction[]
  fixedExpenses: FixedExpense[]
  budgets: CategoryBudget[]
  lowBalance: number
  cards: CardUse[]
  overdueCount: number
  overdueTotal: number
  commitments: CommittedRow[]
  /** Categoria-mãe de uma subcategoria (null se for principal). */
  parentOf: (name: string | null | undefined) => string | null
  now?: Date
}

const NO_CATEGORY = 'Sem categoria'
const ABOVE = 1.3
const MIN_DIFF = 50
const LEVEL_ORDER: Record<Level, number> = { alert: 0, warn: 1, info: 2, good: 3 }

/** Regras simples sobre os seus próprios números: onde foi o dinheiro, o que merece cuidado e o que dá pra melhorar. */
export function analyze(inp: Input): Analysis {
  const now = inp.now ?? new Date()
  const nowKey = now.getFullYear() * 12 + now.getMonth() + 1
  const viewKey = inp.year * 12 + inp.month
  const future = viewKey > nowKey
  const summary = inp.summaries.find((s) => s.month === inp.month)
  const income = summary?.salary ?? 0
  const spentMonth = summary?.spent ?? 0
  const remaining = summary?.remaining ?? 0
  const roll = (c: string | null | undefined) => (c ? (inp.parentOf(c) ?? c) : NO_CATEGORY)

  // gasto por categoria (subcategorias somadas na principal) em um mês do ano
  const byCategory = (m: number) => {
    const map = new Map<string, number>()
    for (const t of inp.transactions) {
      if (t.month !== m) continue
      map.set(roll(t.category), (map.get(roll(t.category)) ?? 0) + spent(t))
    }
    for (const f of fixedForMonth(inp.fixedExpenses, inp.year, m)) {
      map.set(roll(f.category), (map.get(roll(f.category)) ?? 0) + fixedSpent(f))
    }
    return map
  }
  const current = byCategory(inp.month)
  const totalCat = [...current.values()].reduce((s, v) => s + v, 0)

  // média dos até 3 meses anteriores (do mesmo ano) que tiveram gasto
  const prevMaps: Array<Map<string, number>> = []
  for (let m = inp.month - 1; m >= 1 && prevMaps.length < 3; m--) {
    const mp = byCategory(m)
    if ([...mp.values()].reduce((s, v) => s + v, 0) > 0) prevMaps.push(mp)
  }
  const baseMonths = prevMaps.length
  const avgOf = (name: string) =>
    baseMonths >= 2 ? prevMaps.reduce((s, mp) => s + (mp.get(name) ?? 0), 0) / baseMonths : null

  const slices: CategorySlice[] = [...current.entries()]
    .filter(([, v]) => v > 0)
    .map(([name, value]) => {
      const avg = avgOf(name)
      return { name, value, pct: totalCat > 0 ? value / totalCat : 0, avg, vsAvg: avg && avg > 0 ? value / avg - 1 : null }
    })
    .sort((a, b) => b.value - a.value)

  const alerts: Insight[] = []
  const goods: Insight[] = []
  const tips: Insight[] = []
  const monthLabel = `${MONTHS[inp.month - 1]}/${inp.year}`

  // ---- renda x gasto
  if (!future && income > 0) {
    if (spentMonth > income) {
      alerts.push({
        id: 'over-income',
        level: 'alert',
        title: 'Você gastou mais do que ganhou neste mês',
        detail: `Renda ${formatBRL(income)}, gasto ${formatBRL(spentMonth)}: faltam ${formatBRL(spentMonth - income)}.`,
        go: { view: 'month', label: 'Ver lançamentos' },
      })
    } else if (remaining < inp.lowBalance) {
      alerts.push({
        id: 'low-balance',
        level: 'warn',
        title: 'Sobra do mês baixa',
        detail: `Sobram ${formatBRL(remaining)}, abaixo do seu alerta de ${formatBRL(inp.lowBalance)}.`,
        go: { view: 'month', label: 'Ver lançamentos' },
      })
    } else {
      goods.push({
        id: 'in-the-blue',
        level: 'good',
        title: 'Mês no azul',
        detail: `Sobram ${formatBRL(remaining)} de ${formatBRL(income)} de renda.`,
      })
    }
  }

  // ---- atrasados
  if (inp.overdueCount > 0) {
    alerts.push({
      id: 'overdue',
      level: 'alert',
      title: `${inp.overdueCount} ${inp.overdueCount === 1 ? 'conta atrasada' : 'contas atrasadas'}`,
      detail: `${formatBRL(inp.overdueTotal)} em aberto. Pagar ou adiar evita juros e esquecimento.`,
      go: { view: 'year', label: 'Ver contas' },
    })
  }

  // ---- fixos + parcelas contra a renda
  const installmentsMonth = inp.transactions
    .filter((t) => t.month === inp.month && t.group_id)
    .reduce((s, t) => s + spent(t), 0)
  const fixedMonth = summary?.fixedTotal ?? 0
  const committedPct = income > 0 ? (fixedMonth + installmentsMonth) / income : null
  if (committedPct != null && committedPct >= 0.5) {
    alerts.push({
      id: 'committed',
      level: committedPct >= 0.6 ? 'alert' : 'warn',
      title: `Fixos e parcelas já comem ${Math.round(committedPct * 100)}% da renda`,
      detail: `${formatBRL(fixedMonth)} de fixos + ${formatBRL(installmentsMonth)} de parcelas. Pouco espaço pra imprevistos.`,
    })
  }

  // ---- categorias acima / abaixo da média
  // só compara com a média quando a categoria já existia nos meses anteriores (média 0 = categoria nova)
  const above = slices.filter((s) => s.avg != null && s.avg > 0 && s.value >= s.avg * ABOVE && s.value - s.avg >= MIN_DIFF)
  for (const s of above.slice(0, 3)) {
    const diff = s.value - (s.avg as number)
    alerts.push({
      id: `above-${s.name}`,
      level: 'warn',
      title: `${s.name} está ${Math.round((s.vsAvg as number) * 100)}% acima da sua média`,
      detail: `${formatBRL(s.value)} neste mês contra ${formatBRL(s.avg as number)} de média dos últimos ${baseMonths} meses.`,
      go: { view: 'month', label: 'Ver lançamentos' },
    })
    tips.push({
      id: `tip-above-${s.name}`,
      level: 'info',
      title: `Volte ${s.name} para a média`,
      detail: `Economiza ${formatBRL(diff)} neste mês, ${formatBRL(diff * 12)} se virar hábito no ano.`,
      saving: diff,
    })
  }
  const below = slices
    .filter((s) => s.avg != null && s.value <= (s.avg as number) * 0.7 && (s.avg as number) - s.value >= MIN_DIFF)
    .slice(0, 2)
  for (const s of below) {
    goods.push({
      id: `below-${s.name}`,
      level: 'good',
      title: `${s.name} abaixo da média`,
      detail: `${formatBRL(s.value)} contra ${formatBRL(s.avg as number)} de média: ${formatBRL((s.avg as number) - s.value)} a menos.`,
    })
  }

  // ---- orçamentos
  const spentExact = new Map<string, number>()
  for (const t of inp.transactions) {
    if (t.month === inp.month) spentExact.set(t.category || NO_CATEGORY, (spentExact.get(t.category || NO_CATEGORY) ?? 0) + spent(t))
  }
  for (const f of fixedForMonth(inp.fixedExpenses, inp.year, inp.month)) {
    spentExact.set(f.category || NO_CATEGORY, (spentExact.get(f.category || NO_CATEGORY) ?? 0) + fixedSpent(f))
  }
  for (const b of inp.budgets) {
    const limit = Number(b.amount)
    if (limit <= 0) continue
    let used = spentExact.get(b.category) ?? 0
    for (const [name, v] of spentExact) if (inp.parentOf(name) === b.category) used += v
    const pct = used / limit
    if (pct >= 1) {
      alerts.push({
        id: `budget-${b.category}`,
        level: 'alert',
        title: `Orçamento de ${b.category} estourou`,
        detail: `${formatBRL(used)} de ${formatBRL(limit)}: ${formatBRL(used - limit)} acima do limite.`,
        go: { view: 'month', label: 'Ver orçamento' },
      })
    } else if (pct >= 0.8) {
      alerts.push({
        id: `budget-${b.category}`,
        level: 'warn',
        title: `Orçamento de ${b.category} quase no limite`,
        detail: `${formatBRL(used)} de ${formatBRL(limit)} (${Math.round(pct * 100)}%). Restam ${formatBRL(limit - used)}.`,
        go: { view: 'month', label: 'Ver orçamento' },
      })
    }
  }
  if (inp.budgets.every((b) => Number(b.amount) <= 0) && slices.length > 0) {
    tips.push({
      id: 'tip-budget',
      level: 'info',
      title: 'Defina um orçamento',
      detail: `Comece pelas maiores: ${slices
        .slice(0, 3)
        .map((s) => s.name)
        .join(', ')}. O app avisa quando chegar perto do limite.`,
      go: { view: 'month', label: 'Definir orçamento' },
    })
  }

  // ---- cartões
  for (const c of inp.cards) {
    if (c.limit <= 0) continue
    const pct = (c.used / c.limit) * 100
    if (pct >= c.alertPct) {
      alerts.push({
        id: `card-${c.name}`,
        level: pct >= 95 ? 'alert' : 'warn',
        title: `${c.name}: ${Math.round(pct)}% do limite usado`,
        detail: `${formatBRL(c.used)} de ${formatBRL(c.limit)}. Sobram ${formatBRL(c.limit - c.used)}.`,
        go: { view: 'cards', label: 'Ver faturas' },
      })
    }
  }

  // ---- parcelas dos próximos meses
  const futureInstallments = new Map<number, number>()
  for (const r of inp.commitments) {
    const k = r.year * 12 + r.month
    if (!r.group_id || k <= viewKey || k > viewKey + 6) continue
    futureInstallments.set(k, (futureInstallments.get(k) ?? 0) + Number(r.amount))
  }
  if (income > 0 && futureInstallments.size > 0) {
    const [k, v] = [...futureInstallments.entries()].sort((a, b) => b[1] - a[1])[0]
    if (v / income >= 0.3) {
      const y = Math.floor((k - 1) / 12)
      const m = ((k - 1) % 12) + 1
      alerts.push({
        id: 'future-installments',
        level: 'info',
        title: `Parcelas pesadas em ${MONTHS[m - 1]}/${y}`,
        detail: `${formatBRL(v)} em parcelas já assumidas, ${Math.round((v / income) * 100)}% da renda deste mês. Evite novas parcelas até lá.`,
        go: { view: 'cards', label: 'Ver parcelamentos' },
      })
    }
  }

  // ---- assinaturas
  const subs = [
    ...fixedForMonth(inp.fixedExpenses, inp.year, inp.month)
      .filter((f) => roll(f.category) === 'Assinaturas')
      .map((f) => ({ name: f.name, value: fixedSpent(f) })),
    ...inp.transactions
      .filter((t) => t.month === inp.month && roll(t.category) === 'Assinaturas')
      .map((t) => ({ name: t.description, value: spent(t) })),
  ].sort((a, b) => b.value - a.value)
  const subsTotal = subs.reduce((s, x) => s + x.value, 0)
  if (subsTotal >= 50) {
    tips.push({
      id: 'tip-subs',
      level: 'info',
      title: 'Revise as assinaturas',
      detail: `${subs.length} ${subs.length === 1 ? 'assinatura soma' : 'assinaturas somam'} ${formatBRL(subsTotal)} por mês (${formatBRL(subsTotal * 12)} por ano): ${subs
        .slice(0, 4)
        .map((s) => s.name)
        .join(', ')}. Alguma pode sair?`,
      saving: subsTotal,
    })
  }

  // ---- lançamentos repetidos e compra grande
  const seen = new Map<string, Transaction[]>()
  for (const t of inp.transactions) {
    if (t.month !== inp.month || t.group_id) continue
    const k = `${t.description.trim().toLowerCase()}|${Number(t.amount).toFixed(2)}`
    seen.set(k, [...(seen.get(k) ?? []), t])
  }
  for (const list of [...seen.values()].filter((l) => l.length >= 2).slice(0, 2)) {
    alerts.push({
      id: `dup-${list[0].id}`,
      level: 'warn',
      title: `Possível lançamento repetido: ${list[0].description}`,
      detail: `${list.length}× de ${formatBRL(Number(list[0].amount))} neste mês. Se for engano, apague um.`,
      go: { view: 'month', label: 'Ver lançamentos' },
    })
  }
  const monthTx = inp.transactions.filter((t) => t.month === inp.month && !t.group_id)
  const biggest = monthTx.sort((a, b) => spent(b) - spent(a))[0]
  if (biggest && spentMonth >= 200 && spent(biggest) / spentMonth >= 0.35) {
    alerts.push({
      id: 'big-purchase',
      level: 'info',
      title: `Uma compra pesa ${Math.round((spent(biggest) / spentMonth) * 100)}% do mês`,
      detail: `${biggest.description}: ${formatBRL(spent(biggest))} de ${formatBRL(spentMonth)} gastos em ${monthLabel}.`,
    })
  }

  // ---- guardar
  if (!future && income > 0 && remaining - inp.lowBalance >= 50) {
    const free = Math.floor((remaining - inp.lowBalance) / 10) * 10
    tips.push({
      id: 'tip-save',
      level: 'info',
      title: `Dá para guardar até ${formatBRL(free)} este mês`,
      detail: `Sobra ${formatBRL(remaining)}, e você deixa ${formatBRL(inp.lowBalance)} de reserva. Guardar logo evita gastar sem perceber.`,
      go: { view: 'accounts', label: 'Transferir' },
    })
  }
  if (inp.overdueCount > 0) {
    tips.push({
      id: 'tip-overdue',
      level: 'info',
      title: 'Resolva os atrasados primeiro',
      detail: `${formatBRL(inp.overdueTotal)} atrasados. Pague ou use "adiar" para o mês seguinte.`,
      go: { view: 'year', label: 'Ver contas' },
    })
  }

  const byLevel = (a: Insight, b: Insight) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]
  alerts.sort(byLevel)
  tips.sort((a, b) => (b.saving ?? 0) - (a.saving ?? 0))

  return {
    income,
    spent: spentMonth,
    remaining,
    committedPct,
    slices,
    alerts,
    goods,
    tips,
    totalSaving: above.reduce((s, x) => s + (x.value - (x.avg as number)), 0),
    future,
    baseMonths,
  }
}

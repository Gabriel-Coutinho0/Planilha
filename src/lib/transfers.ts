import { supabase } from './supabase'
import { DEMO } from './demo'
import { demoId, demoStore } from './demoStore'
import type { SavingsAccount, SavingsMovement, TransferPreset } from '../types'
import { goalInfo } from './goal'

// ---------------------------------------------------------------- atalhos

export async function loadPresets(userId: string): Promise<TransferPreset[]> {
  if (DEMO) return [...demoStore.transferPresets]
  const { data, error } = await supabase
    .from('transfer_presets')
    .select('*')
    .eq('user_id', userId)
    .order('created_at')
  // tabela ainda não existe (schema não rodado): segue sem atalhos
  if (error) return []
  return (data ?? []) as TransferPreset[]
}

export async function savePreset(
  userId: string,
  p: { name: string; from_account_id: string; to_account_id: string; amount: number },
): Promise<void> {
  if (DEMO) {
    demoStore.transferPresets.push({ ...p, id: demoId(), user_id: 'demo', created_at: new Date().toISOString() })
    return
  }
  const { error } = await supabase.from('transfer_presets').insert({ user_id: userId, ...p })
  if (error) throw error
}

export async function deletePreset(id: string): Promise<void> {
  if (DEMO) {
    demoStore.transferPresets = demoStore.transferPresets.filter((p) => p.id !== id)
    return
  }
  const { error } = await supabase.from('transfer_presets').delete().eq('id', id)
  if (error) throw error
}

// ---------------------------------------------------------------- par mais usado

/** Origem e destino mais usados nas transferências já feitas (o desempate vai pra mais recente). */
export function mostUsedPair(movements: SavingsMovement[]): { from: string; to: string } | null {
  const byTransfer = new Map<string, { from?: string; to?: string; date: string }>()
  for (const m of movements) {
    if (!m.transfer_id) continue
    const cur = byTransfer.get(m.transfer_id) ?? { date: m.occurred_on }
    if (m.kind === 'retirada') cur.from = m.account_id
    else cur.to = m.account_id
    byTransfer.set(m.transfer_id, cur)
  }
  const count = new Map<string, { from: string; to: string; n: number; last: string }>()
  for (const t of byTransfer.values()) {
    if (!t.from || !t.to) continue
    const k = `${t.from}>${t.to}`
    const c = count.get(k) ?? { from: t.from, to: t.to, n: 0, last: '' }
    c.n += 1
    if (t.date > c.last) c.last = t.date
    count.set(k, c)
  }
  const best = [...count.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last))[0]
  return best ? { from: best.from, to: best.to } : null
}

// ---------------------------------------------------------------- valor sugerido

export interface TransferSuggestion {
  /** Valor sugerido (já arredondado pra baixo, múltiplo de R$ 10). */
  amount: number
  /** Previsto das contas no fim do mês. */
  forecast: number
  /** Reserva que fica na conta. */
  reserve: number
  /** Gasto do dia a dia ainda esperado até o fim do mês (média dos últimos meses). */
  daily: number
  /** Meta mensal da caixinha de destino, quando limitou o valor. */
  goalCap: number | null
  /** Saldo da conta de origem, quando limitou o valor. */
  balanceCap: boolean
}

/**
 * Quanto dá pra guardar sem apertar o mês: previsto das contas no fim do mês, menos a reserva e menos o
 * gasto do dia a dia que ainda deve acontecer. Nunca passa do saldo da origem nem da meta mensal da caixinha.
 */
export function suggestTransfer(args: {
  from: SavingsAccount | undefined
  to: SavingsAccount | undefined
  fromBalance: number
  toBalance: number
  /** Previsto das contas bancárias no fim do mês atual (sem caixinhas). */
  monthEndForecast: number
  reserve: number
  /** Média do gasto variável dos meses fechados (R$ por mês). */
  avgDailySpend: number
  now?: Date
}): TransferSuggestion | null {
  const { from, to } = args
  if (!from || !to || from.id === to.id) return null
  // só faz sentido guardar: de uma conta para uma caixinha ou investimento
  if (from.kind !== 'conta' || to.kind === 'conta') return null
  const now = args.now ?? new Date()
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const left = Math.max(0, (daysInMonth - now.getDate()) / daysInMonth)
  const daily = Math.round(args.avgDailySpend * left * 100) / 100
  let free = args.monthEndForecast - args.reserve - daily
  let balanceCap = false
  if (free > args.fromBalance) {
    free = args.fromBalance
    balanceCap = true
  }
  const goal = goalInfo(to, args.toBalance, now)
  const goalCap = goal && !goal.reached && goal.perMonth != null ? goal.perMonth : null
  if (goalCap != null && free > goalCap) free = goalCap
  const amount = Math.max(0, Math.floor(free / 10) * 10)
  return {
    amount,
    forecast: args.monthEndForecast,
    reserve: args.reserve,
    daily,
    goalCap: goalCap != null && free === goalCap ? goalCap : null,
    balanceCap,
  }
}

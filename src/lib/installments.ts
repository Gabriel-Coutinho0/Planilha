import type { PaymentMethod, Transaction } from '../types'

const pad = (n: number) => String(n).padStart(2, '0')

/** Gera uma linha de transacao para cada parcela, avancando o mes (e o ano). */
export function buildInstallmentRows(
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

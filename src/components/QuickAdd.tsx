import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import type { Card, CategoryRule, SavingsAccount, Transaction } from '../types'
import { cardDueDate, cardStatementMonth, findDebitAccount } from '../lib/cards'
import { matchRule } from '../lib/rules'
import { formatBRL, parseAmount, todayISO } from '../lib/format'
import CategoryOptions from './CategoryOptions'

interface Props {
  cards: Card[]
  accounts: SavingsAccount[]
  rules: CategoryRule[]
  onAdd: (t: {
    year: number
    month: number
    description: string
    amount: number
    occurred_on: string
    paid: boolean
    due_date: string | null
    method: Transaction['method']
    category: string | null
    bank: string | null
    note: string | null
    card_id: string | null
    debit_account_id: string | null
    recurring_id: string | null
  }) => Promise<void>
  onClose: () => void
}

const LAST_PAY = 'planilha:quick-pay'

function readLastPay(): string {
  try {
    return localStorage.getItem(LAST_PAY) ?? ''
  } catch {
    return ''
  }
}

/**
 * Lançamento rápido (atalho de segurar o ícone no celular): só valor, descrição e como pagou.
 * `pay` é "card:<id>", "pix:<contaId>", "pix" ou "dinheiro"; vazio deixa a regra automática decidir.
 */
export default function QuickAdd({ cards, accounts, rules, onAdd, onClose }: Props) {
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [chosenPay, setChosenPay] = useState<string | null>(null)
  const [chosenCategory, setChosenCategory] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const contas = accounts.filter((a) => a.kind === 'conta')
  const options = [
    ...cards.map((c) => ({ id: `card:${c.id}`, label: `💳 ${c.name}` })),
    ...contas.map((a) => ({ id: `pix:${a.id}`, label: `Pix · ${a.name}` })),
    ...(contas.length === 0 ? [{ id: 'pix', label: 'Pix' }] : []),
    { id: 'dinheiro', label: 'Dinheiro' },
  ]

  // regra automática pela descrição (ex.: "uber" → Transporte, Nubank), se você não escolher outra coisa
  const rule = matchRule(rules, desc)
  const fromRule = (() => {
    if (!rule) return ''
    const bank = (rule.bank ?? '').toLowerCase()
    if (rule.method === 'cartao') {
      const c = cards.find((x) => (x.bank || x.name).toLowerCase() === bank)
      return c ? `card:${c.id}` : ''
    }
    if (rule.method === 'dinheiro') return 'dinheiro'
    if (rule.method === 'pix') {
      const a = findDebitAccount(accounts, rule.bank, 'pix')
      return a ? `pix:${a.id}` : 'pix'
    }
    return ''
  })()
  const last = readLastPay()
  const pay = chosenPay ?? (fromRule || (options.some((o) => o.id === last) ? last : ''))
  const category = chosenCategory ?? rule?.category ?? ''

  async function submit(e: FormEvent) {
    e.preventDefault()
    const value = parseAmount(amount)
    if (value <= 0) return setError('Informe o valor.')
    setBusy(true)
    setError(null)
    try {
      const date = todayISO()
      const card = pay.startsWith('card:') ? (cards.find((c) => `card:${c.id}` === pay) ?? null) : null
      const account = pay.startsWith('pix:') ? (contas.find((a) => `pix:${a.id}` === pay) ?? null) : null
      const method = card ? 'cartao' : pay === 'dinheiro' ? 'dinheiro' : pay.startsWith('pix') ? 'pix' : null
      const place = card
        ? cardStatementMonth(card, date)
        : { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) }
      const description = desc.trim() || 'Sem descrição'
      await onAdd({
        ...place,
        description,
        amount: value,
        occurred_on: date,
        // no cartão fica "a pagar" até a fatura ser paga
        paid: !card,
        due_date: card ? cardDueDate(card, date) : null,
        method,
        category: category || null,
        bank: card ? card.bank || card.name : account ? account.institution || account.name : (rule?.bank ?? null),
        note: null,
        card_id: card?.id ?? null,
        debit_account_id: account?.id ?? null,
        recurring_id: null,
      })
      try {
        if (pay) localStorage.setItem(LAST_PAY, pay)
      } catch {
        // sem armazenamento: só não lembra a última forma
      }
      setSaved(`${description} · ${formatBRL(value)}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não consegui salvar. Confira a internet e tente de novo.')
    } finally {
      setBusy(false)
    }
  }

  function another() {
    setAmount('')
    setDesc('')
    setChosenPay(null)
    setChosenCategory(null)
    setSaved(null)
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950 p-4 pt-[calc(1rem+env(safe-area-inset-top))]"
      role="dialog"
      aria-label="Lançamento rápido"
    >
      <div className="mx-auto max-w-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Lançar gasto</h2>
          <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={onClose}>
            Abrir o app
          </button>
        </div>

        {saved ? (
          <div className="card p-5 text-center" role="status">
            <p className="text-3xl" aria-hidden="true">✅</p>
            <p className="mt-2 text-sm font-semibold text-emerald-300">Salvo!</p>
            <p className="mt-1 text-sm text-slate-300">{saved}</p>
            <button type="button" className="btn-primary mt-4 w-full" onClick={another}>
              Lançar outro
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <input
              className="input py-3 text-center text-3xl font-bold tabular-nums"
              placeholder="0,00"
              aria-label="Valor"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
            <input
              className="input"
              placeholder="Em que você gastou?"
              aria-label="Descrição"
              enterKeyHint="done"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Como pagou">
              {options.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={pay === o.id}
                  onClick={() => setChosenPay(pay === o.id ? '' : o.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                    pay === o.id
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-700 text-slate-300'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <select
              className="input"
              aria-label="Categoria"
              value={category}
              onChange={(e) => setChosenCategory(e.target.value)}
            >
              <option value="">Categoria (opcional)</option>
              <CategoryOptions />
            </select>
            {error && <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>}
            <button className="btn-primary w-full py-3" disabled={busy}>
              {busy ? 'Salvando…' : 'Salvar'}
            </button>
            <p className="text-center text-[11px] text-slate-500">
              Lançado com a data de hoje. No cartão fica a pagar, na fatura certa.
            </p>
          </form>
        )}
      </div>
    </div>,
    document.body,
  )
}

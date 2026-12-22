import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type {
  Card,
  CategoryRule,
  FixedExpense,
  PaymentMethod,
  RecurringExpense,
  MonthSummary,
  SavingsAccount,
  Transaction,
} from '../types'
import { METHOD_LABEL } from '../types'
import type { FixedShare, TxItem, TxShare } from '../types'
import { fixedSpent, resolveSplit, spent, type SplitRow } from '../lib/split'
import SplitFields from './SplitFields'
import { MONTHS, formatBRL, formatDate, parseAmount, todayISO } from '../lib/format'
import MoneyInput from './MoneyInput'
import MethodBadge from './MethodBadge'
import CategoryTag from './CategoryTag'
import BankTag from './BankTag'
import NoteText from './NoteText'
import { fixedDueDate, fixedForMonth, parseDueDay, isFixedLate } from '../lib/fixedExpense'
import type { AmountScope } from '../lib/fixedChanges'
import AmountScopeOptions from './AmountScopeOptions'
import { cardDueDate, cardStatementMonth, findDebitAccount } from '../lib/cards'
import type { CardInput } from '../lib/useCards'
import type { RecurringInput } from '../lib/useRecurring'
import type { RuleInput } from '../lib/useRules'
import { matchRule, suggestKeyword } from '../lib/rules'
import CardModal from './CardModal'
import BankOrCardField from './BankOrCardField'
import CopyMonthModal from './CopyMonthModal'
import { monthForecast } from '../lib/forecast'
import CategoryOptions from './CategoryOptions'
import { useCategories } from '../lib/categories'
import ItemsEditor, { emptyItem, rowsToItems, type ItemRow } from './ItemsEditor'
import TransactionDetail from './TransactionDetail'
import type { ItemInput } from '../lib/items'

interface Props {
  /** Itens de cada lançamento (ex.: carne, cebola…). */
  itemsByTx: Map<string, TxItem[]>
  onSaveItems: (txId: string, items: ItemInput[]) => Promise<void>
  year: number
  summary: MonthSummary
  transactions: Transaction[]
  fixedExpenses: FixedExpense[]
  hasSalaryOverride: boolean
  knownBanks: string[]
  cards: Card[]
  availableOf: (card: Card) => number
  savingsAccounts: SavingsAccount[]
  balanceOf: (accountId: string) => number
  isFixedPaid: (fixedExpenseId: string, month: number) => boolean
  /** Vai pro mês anterior (-1) ou seguinte (1). */
  onNavigate: (delta: -1 | 1) => void
  onCreateCard: (c: CardInput) => Promise<Card>
  /** Blocos extras (recorrentes, orçamento…) mostrados logo abaixo do formulário. */
  /** Fica entre o cabeçalho do mês e as abas, sempre visível (ex.: saldo das contas). */
  balanceSlot?: ReactNode
  /** Conteúdo da aba Resumo (saldo, receitas, orçamento, comparação). */
  children?: ReactNode
  /** Conteúdo extra da aba Lançamentos, logo abaixo do formulário (ex.: lembretes de recorrentes). */
  launchSlot?: ReactNode
  loadMonth: (year: number, month: number) => Promise<Transaction[]>
  onCopyTransactions: (rows: Transaction[], toYear: number, toMonth: number) => Promise<number>
  onCopied?: (count: number) => void
  /** Cria um gasto fixo (vale do mês atual em diante). */
  onAddFixed: (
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
      dueDay?: number | null
    },
  ) => Promise<void>
  /** Cria um recorrente de valor variável e devolve o item criado. */
  onAddRecurring: (r: RecurringInput) => Promise<RecurringExpense>
  onNotify?: (message: string) => void
  /** Abre o pagamento de um boleto (marca pago e desconta de uma conta). */
  onPayBoleto: (tx: Transaction) => void
  onPayFixedBoleto: (f: FixedExpense) => void
  /** Há receitas fixas cadastradas: o tile mostra recebido x previsto em vez do salário. */
  usingIncomeTemplates?: boolean
  rules: CategoryRule[]
  onSaveRule: (r: RuleInput) => Promise<void>
  /** Edita um gasto fixo (vale pra todos os meses em que ele se aplica). */
  onChangeFixedAmount: (id: string, amount: number, scope: AmountScope) => Promise<void>
  onUpdateFixed: (
    id: string,
    patch: Partial<
      Pick<
        FixedExpense,
        | 'name'
        | 'amount'
        | 'category'
        | 'method'
        | 'bank'
        | 'card_id'
        | 'account_id'
        | 'note'
        | 'start_year'
        | 'start_month'
        | 'end_year'
        | 'end_month'
        | 'due_day'
      >
    >,
  ) => Promise<void>
  onSetMonthSalary: (month: number, value: number) => Promise<void>
  onSetFixedPaid: (fixedExpenseId: string, month: number, paid: boolean) => Promise<void>
  /** Partes de pessoas por lançamento (gastos divididos). */
  /** Nomes já usados em divisões (sugestões no campo "dividir com"). */
  knownPeople: string[]
  sharesByTx: Map<string, TxShare[]>
  /** Partes de pessoas por gasto fixo. */
  fixedSharesByFixed: Map<string, FixedShare[]>
  onSplitFixed: (f: FixedExpense) => void
  onSplit: (tx: Transaction) => void
  onAddTransaction: (t: {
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
    split?: Array<{ name: string; amount: number }>
    items?: Array<{ name: string; amount: number }>
  }) => Promise<void>
  onAddInstallments: (p: {
    description: string
    count: number
    amount: number
    startYear: number
    startMonth: number
    day: number
    method?: PaymentMethod | null
    category?: string | null
    bank?: string | null
    note?: string | null
    cardId?: string | null
    due?: { offset: number; day: number }
    split?: Array<{ name: string; amount: number }>
  }) => Promise<{ addedThisYear: number; addedNextYears: number }>
  onInstallmentsAdded?: (message: string) => void
  onSetPaid: (id: string, paid: boolean) => Promise<void>
  /** Marca vários lançamentos de uma vez como pagos / a pagar. */
  onSetPaidMany: (ids: string[], paid: boolean) => Promise<void>
  onPostpone: (id: string) => Promise<void>
  /** Edita uma parcela e leva a mesma mudança às parcelas seguintes do parcelamento. */
  onUpdateFollowing: (id: string, patch: Partial<Transaction>) => Promise<void>
  onUpdateTransaction: (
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
      >
    >,
  ) => Promise<void>
  onDeleteTransaction: (tx: Transaction) => void
}

const METHOD_OPTIONS = Object.entries(METHOD_LABEL) as [PaymentMethod, string][]

const normText = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

const NO_BANK = 'Sem banco'
const NO_CATEGORY = 'Sem categoria'
const NO_CARD = 'Sem cartão'

type GroupBy = 'bank' | 'category' | 'none'

const GROUP_OPTIONS: { value: GroupBy; label: string }[] = [
  { value: 'bank', label: 'Banco' },
  { value: 'category', label: 'Categoria' },
  { value: 'none', label: 'Sem agrupar' },
]

export default function MonthDetail({
  year,
  summary,
  transactions,
  fixedExpenses,
  hasSalaryOverride,
  knownBanks,
  cards,
  availableOf,
  savingsAccounts,
  balanceOf,
  isFixedPaid,
  onNavigate,
  onCreateCard,
  children,
  balanceSlot,
  launchSlot,
  loadMonth,
  onCopyTransactions,
  onCopied,
  onAddFixed,
  onAddRecurring,
  onNotify,
  onPayBoleto,
  onPayFixedBoleto,
  usingIncomeTemplates,
  rules,
  onSaveRule,
  onUpdateFixed,
  onChangeFixedAmount,
  onSetMonthSalary,
  onSetFixedPaid,
  knownPeople,
  sharesByTx,
  fixedSharesByFixed,
  onSplitFixed,
  onSplit,
  onAddTransaction,
  onAddInstallments,
  onInstallmentsAdded,
  onSetPaid,
  onSetPaidMany,
  onPostpone,
  onUpdateTransaction,
  onUpdateFollowing,
  itemsByTx,
  onSaveItems,
  onDeleteTransaction,
}: Props) {
  const { labelOf } = useCategories()
  const { month } = summary
  const rows = useMemo(
    () => transactions.filter((t) => t.month === month),
    [transactions, month],
  )
  const activeFixed = useMemo(
    () => fixedForMonth(fixedExpenses, year, month),
    [fixedExpenses, year, month],
  )
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingFixedId, setEditingFixedId] = useState<string | null>(null)
  // aba do mês: lançar (formulário, fixos, lançamentos) ou resumo (saldo, previsão, comparação)
  const [tab, setTabState] = useState<'lancar' | 'resumo'>(() => {
    try {
      return localStorage.getItem('mes-tab') === 'resumo' ? 'resumo' : 'lancar'
    } catch {
      return 'lancar'
    }
  })
  function setTab(t: 'lancar' | 'resumo') {
    setTabState(t)
    try {
      localStorage.setItem('mes-tab', t)
    } catch {
      /* sem storage: só não lembra */
    }
  }
  // gastos fixos do mês começam recolhidos
  const [fixedOpen, setFixedOpen] = useState(false)
  const fixedShown = fixedOpen || editingFixedId != null
  const [groupBy, setGroupBy] = useState<GroupBy>('bank')
  // grupos de "Lançamentos e contas" começam recolhidos; aqui ficam os que você abriu
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set())
  const groupKey = (name: string) => `${groupBy}:${name}`
  const cardKey = (group: string, cardId: string) => `${groupBy}:${group}|card:${cardId}`
  function toggleGroup(name: string) {
    setOpenGroups((cur) => {
      const next = new Set(cur)
      const k = groupKey(name)
      if (next.has(k)) next.delete(k)
      else next.add(k)
      return next
    })
  }

  const cardLabel = (id: string | null) => (id ? (cards.find((c) => c.id === id)?.name ?? NO_CARD) : NO_CARD)

  // O que foi gasto em cada cartão neste mês (compras da fatura + fixos no cartão)
  const perCard = useMemo(() => {
    const map = new Map<string, number>()
    for (const t of rows) if (t.card_id) map.set(cardLabel(t.card_id), (map.get(cardLabel(t.card_id)) ?? 0) + Number(t.amount))
    for (const f of activeFixed) {
      if (f.card_id) map.set(cardLabel(f.card_id), (map.get(cardLabel(f.card_id)) ?? 0) + Number(f.amount))
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, activeFixed, cards])

  // Soma dos gastos fixos por banco/categoria, pra somar junto do grupo de
  // "Lançamentos e contas" (sem duplicar a linha — o fixo já aparece na
  // lista de cima, aqui só entra no total do grupo).
  const fixedKeyTotals = useMemo(() => {
    const map = new Map<string, number>()
    if (groupBy === 'none') return map
    for (const f of activeFixed) {
      const key = groupBy === 'bank' ? f.bank || NO_BANK : f.category || NO_CATEGORY
      map.set(key, (map.get(key) ?? 0) + Number(f.amount))
    }
    return map
  }, [activeFixed, groupBy])

  // gastos fixos no cartão, por grupo e cartão (entram no total do cartão dentro do grupo)
  const fixedCardTotals = useMemo(() => {
    const map = new Map<string, number>()
    if (groupBy === 'none') return map
    for (const f of activeFixed) {
      if (!f.card_id) continue
      const key = groupBy === 'bank' ? f.bank || NO_BANK : f.category || NO_CATEGORY
      const k = `${key}\u0001${f.card_id}`
      map.set(k, (map.get(k) ?? 0) + Number(f.amount))
    }
    return map
  }, [activeFixed, groupBy])

  const groups = useMemo(() => {
    if (groupBy === 'none') return null
    const map = new Map<string, Transaction[]>()
    for (const t of rows) {
      const key = groupBy === 'bank' ? t.bank || NO_BANK : t.category || NO_CATEGORY
      const arr = map.get(key)
      if (arr) arr.push(t)
      else map.set(key, [t])
    }
    for (const key of fixedKeyTotals.keys()) {
      if (!map.has(key)) map.set(key, [])
    }
    return [...map.entries()]
      .map(([name, txs]) => {
        // dentro do grupo, as compras de cada cartão viram um subgrupo; o resto fica solto embaixo
        const cardIds = new Set<string>()
        for (const t of txs) if (t.card_id) cardIds.add(t.card_id)
        for (const k of fixedCardTotals.keys()) {
          const [g, id] = k.split('\u0001')
          if (g === name) cardIds.add(id)
        }
        const cardGroups = [...cardIds]
          .map((id) => {
            const cardTxs = txs.filter((t) => t.card_id === id)
            const fixed = fixedCardTotals.get(`${name}\u0001${id}`) ?? 0
            return {
              id,
              name: cardLabel(id),
              txs: cardTxs,
              fixed,
              total: cardTxs.reduce((s, t) => s + Number(t.amount), 0) + fixed,
            }
          })
          .sort((a, b) => b.total - a.total)
        return {
          name,
          txs,
          cardGroups,
          loose: txs.filter((t) => !t.card_id),
          total: txs.reduce((s, t) => s + Number(t.amount), 0) + (fixedKeyTotals.get(name) ?? 0),
        }
      })
      .sort((a, b) => b.total - a.total)
  }, [rows, groupBy, fixedKeyTotals, fixedCardTotals, cards])

  const [desc, setDesc] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(defaultDate(year, month))
  const [due, setDue] = useState('')
  const [method, setMethod] = useState<PaymentMethod | ''>('')
  const [category, setCategory] = useState('')
  const [bank, setBank] = useState('')
  const [cardId, setCardId] = useState('')
  const [debit, setDebit] = useState(true)
  const [note, setNote] = useState('')
  const [splitRows, setSplitRows] = useState<SplitRow[]>([])
  const [itemRows, setItemRows] = useState<ItemRow[]>([])
  const [detailId, setDetailId] = useState<string | null>(null)
  const [paid, setPaidState] = useState(true)
  const [installments, setInstallments] = useState(false)
  const [repeat, setRepeat] = useState<'none' | 'fixed' | 'recurring'>('none')
  const [count, setCount] = useState(2)
  const [formOpen, setFormOpen] = useState(false)
  const [newCardOpen, setNewCardOpen] = useState(false)
  const [copyOpen, setCopyOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const card = cards.find((c) => c.id === cardId) ?? null
  const debitAccount = installments || repeat === 'fixed' ? null : findDebitAccount(savingsAccounts, bank, method)

  function applyCard(c: Card, onDate: string) {
    setCardId(c.id)
    setBank(c.bank || c.name)
    setDue(cardDueDate(c, onDate))
    // compra no cartão fica "a pagar" até a fatura ser paga
    setPaidState(false)
  }

  function pickMethod(m: PaymentMethod | '') {
    setMethod(m)
    if (m === 'cartao') {
      setPaidState(false)
      if (!card && cards.length === 1) applyCard(cards[0], date)
    } else {
      if (cardId) setCardId('')
      setPaidState(true)
    }
  }

  function pickCard(id: string) {
    const c = cards.find((x) => x.id === id)
    if (c) applyCard(c, date)
    else setCardId('')
  }

  function pickDate(d: string) {
    setDate(d)
    if (card && d) setDue(cardDueDate(card, d))
  }

  const appliedRule = matchRule(rules, desc)
  const keyword = suggestKeyword(desc)

  function onDescChange(v: string) {
    setDesc(v)
    const r = matchRule(rules, v)
    if (!r) return
    // só preenche o que você ainda não escolheu
    if (r.category && !category) setCategory(r.category)
    if (r.method && !method) pickMethod(r.method)
    if (r.bank && !bank && (r.method ?? method) !== 'cartao') setBank(r.bank)
  }

  async function createRule() {
    await onSaveRule({
      keyword,
      category: category || null,
      method: method || null,
      bank: method === 'cartao' ? null : bank.trim() || null,
    })
    onNotify?.(`Regra criada: "${keyword}" preenche ${category} sozinho.`)
  }

  // aviso de possível duplicado: mesma descrição e valor num intervalo de 45 dias
  const duplicate = useMemo(() => {
    const d = normText(desc)
    const v = parseAmount(amount)
    if (!d || v <= 0) return null
    const base = new Date(date).getTime()
    return (
      transactions.find(
        (t) =>
          normText(t.description) === d &&
          Math.abs(Number(t.amount) - v) < 0.005 &&
          Math.abs(new Date(t.occurred_on.slice(0, 10)).getTime() - base) <= 45 * 86400000,
      ) ?? null
    )
  }, [desc, amount, date, transactions])

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    const v = parseAmount(amount)
    if (v <= 0) return
    const resolved = resolveSplit(v, splitRows, parseAmount)
    if (resolved.mine < -0.005) {
      onNotify?.('As partes das pessoas passam do valor total. Ajuste a divisão.')
      return
    }
    setBusy(true)
    try {
      const splitNames = resolved.people.map((p) => ({ name: p.name, amount: p.amount }))
      const bankValue = method === 'cartao' && card ? card.bank || card.name : bank.trim() || null
      if (repeat === 'fixed') {
        // gasto fixo já conta em todos os meses a partir deste: não cria lançamento avulso
        await onAddFixed(desc.trim() || 'Sem descrição', v, {
          category: category || null,
          method: method || null,
          bank: bankValue,
          note: note.trim() || null,
          startYear: year,
          startMonth: month,
          cardId: card?.id ?? null,
          dueDay: !card && due ? Number(due.slice(8, 10)) : null,
        })
        onNotify?.('Gasto fixo criado: vale deste mês em diante.')
      } else if (installments && count > 1) {
        // sem cartão, a 1ª parcela cai no mês da data escolhida
        let startYear = !card && date ? Number(date.slice(0, 4)) : year
        let startMonth = !card && date ? Number(date.slice(5, 7)) : month
        let day = Number(date.slice(8, 10)) || 1
        let due: { offset: number; day: number } | undefined
        if (card) {
          // 1ª parcela no mês da fatura (pela configuração do cartão); cada parcela vence no dia de vencimento
          const st = cardStatementMonth(card, date)
          const first = cardDueDate(card, date)
          startYear = st.year
          startMonth = st.month
          due = {
            offset: Number(first.slice(0, 4)) * 12 + Number(first.slice(5, 7)) - (st.year * 12 + st.month),
            day: Number(first.slice(8, 10)),
          }
        }
        const res = await onAddInstallments({
          description: desc.trim() || 'Sem descrição',
          count,
          amount: v,
          startYear,
          startMonth,
          day,
          method: method || null,
          category: category || null,
          bank: bankValue,
          note: note.trim() || null,
          cardId: card?.id ?? null,
          due,
          split: splitNames,
        })
        const extra = res.addedNextYears > 0 ? ` (${res.addedNextYears} em anos seguintes)` : ''
        onInstallmentsAdded?.(`${count} parcelas adicionadas${extra}.`)
      } else {
        let recurringId: string | null = null
        if (repeat === 'recurring') {
          const dayOf = (iso: string) => Math.min(31, Math.max(1, Number(iso.slice(8, 10)) || 1))
          const item = await onAddRecurring({
            name: desc.trim() || 'Sem descrição',
            amount: v,
            category: category || null,
            method: method || null,
            bank: bankValue,
            card_id: card?.id ?? null,
            // com vencimento (ou ainda a pagar) vira conta com dia; senão entra como gasto já pago
            day: due || !paid ? dayOf(due || date) : null,
            active: true,
          })
          recurringId = item.id
          onNotify?.('Recorrente criado: nos próximos meses aparece o lembrete pra lançar.')
        }
        // sem cartão, o lançamento vai pro mês da data escolhida; com cartão, pro mês da fatura
        const place = card && date
          ? cardStatementMonth(card, date)
          : date
            ? { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) }
            : { year, month }
        if (place.year !== year || place.month !== month) {
          onNotify?.(
            `Lançado em ${MONTHS[place.month - 1]}/${place.year}, ${
              card ? 'pelo mês da fatura do cartão' : 'pelo mês da data escolhida'
            }.`,
          )
        }
        await onAddTransaction({
          year: place.year,
          month: place.month,
          description: desc.trim() || 'Sem descrição',
          amount: v,
          occurred_on: date,
          paid,
          due_date: due || null,
          method: method || null,
          category: category || null,
          bank: bankValue,
          note: note.trim() || null,
          card_id: card?.id ?? null,
          debit_account_id: debitAccount && debit ? debitAccount.id : null,
          recurring_id: recurringId,
          split: splitNames,
          items: rowsToItems(itemRows),
        })
      }
      setDesc('')
      setAmount('')
      setDue('')
      setMethod('')
      setCategory('')
      setBank('')
      setCardId('')
      setDebit(true)
      setNote('')
      setSplitRows([])
      setItemRows([])
      setPaidState(true)
      setInstallments(false)
      setRepeat('none')
      setCount(2)
    } finally {
      setBusy(false)
    }
  }

  const positive = summary.remaining >= 0
  const forecast = monthForecast({ transactions, year, month, remaining: summary.remaining })
  const prev = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 }
  const today = todayISO()
  const cardName = (id: string | null) => (id ? cards.find((c) => c.id === id)?.name : undefined)
  const accountName = (id: string | null) =>
    id ? savingsAccounts.find((a) => a.id === id)?.name : undefined

  function renderTxRow(t: Transaction) {
    return editingId === t.id ? (
      <TransactionEditRow
        key={t.id}
        tx={t}
        knownBanks={knownBanks}
        cards={cards}
        savingsAccounts={savingsAccounts}
        onNewCard={() => setNewCardOpen(true)}
        onCancel={() => setEditingId(null)}
        onSave={async (patch, scope) => {
          if (scope === 'following') await onUpdateFollowing(t.id, patch)
          else await onUpdateTransaction(t.id, patch)
          setEditingId(null)
        }}
      />
    ) : (
      <TransactionViewRow
        key={t.id}
        tx={t}
        today={today}
        cardName={cardName(t.card_id)}
        accountName={t.paid ? accountName(t.debit_account_id) : undefined}
        onTogglePaid={(v) => void onSetPaid(t.id, v)}
        onPostpone={() => void onPostpone(t.id)}
        onPayBoleto={t.method === 'boleto' && !t.paid ? () => onPayBoleto(t) : undefined}
        shares={sharesByTx.get(t.id)}
        onSplit={() => onSplit(t)}
        itemsCount={itemsByTx.get(t.id)?.length ?? 0}
        onDetail={() => setDetailId(t.id)}
        onEdit={() => setEditingId(t.id)}
        onRemove={() => onDeleteTransaction(t)}
      />
    )
  }

  return (
    <div className="card p-4 sm:p-5">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center justify-between gap-1 sm:justify-start">
          <button
            className="btn-ghost px-2.5 py-1"
            onClick={() => onNavigate(-1)}
            title="Mês anterior"
            aria-label="Mês anterior"
          >
            ‹
          </button>
          <h2 className="flex-1 text-center text-lg font-bold sm:min-w-[9.5rem] sm:flex-none">
            {MONTHS[month - 1]} <span className="text-slate-500">{year}</span>
          </h2>
          <button
            className="btn-ghost px-2.5 py-1"
            onClick={() => onNavigate(1)}
            title="Próximo mês"
            aria-label="Próximo mês"
          >
            ›
          </button>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-lg bg-slate-800/40 px-3 py-2 text-sm font-semibold sm:flex-col sm:items-end sm:gap-y-0 sm:bg-transparent sm:p-0">
          <span className={positive ? 'text-emerald-400' : 'text-rose-400'}>
            Sobra {formatBRL(summary.remaining)}
          </span>
          {summary.pendingCount > 0 && (
            <span className="text-xs text-amber-300">{formatBRL(summary.pendingTotal)} a pagar</span>
          )}
        </div>
      </div>

      {balanceSlot}

      <div className="mb-4 flex rounded-lg bg-slate-800/60 p-0.5 text-sm font-semibold">
        {(
          [
            ['lancar', 'Lançamentos'],
            ['resumo', 'Resumo'],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            onClick={() => setTab(v)}
            className={`flex-1 rounded-md px-4 py-1.5 transition ${
              tab === v ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'lancar' && (
        <>
      <div className="mb-5">
        <button type="button" className="btn-ghost px-2.5 py-1 text-xs" onClick={() => setFormOpen((o) => !o)}>
          {formOpen ? 'Fechar' : '+ Novo lançamento'}
        </button>
      {formOpen && (
      <form onSubmit={handleAdd} className="mt-3 space-y-2 rounded-xl bg-slate-800/40 p-3">
        <div className="grid grid-cols-[1fr_7rem] gap-2 sm:grid-cols-[1fr_8rem_auto]">
          <input
            className="input col-span-2 sm:col-span-1"
            placeholder="Descrição (ex: mercado, conta de luz)"
            value={desc}
            onChange={(e) => onDescChange(e.target.value)}
          />
          <input
            className="input"
            placeholder="Valor 0,00"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <button className="btn-primary" disabled={busy}>
            {busy
              ? 'Salvando…'
              : installments
                ? `Adicionar ${count}x`
                : repeat === 'fixed'
                  ? 'Criar gasto fixo'
                  : repeat === 'recurring'
                    ? 'Adicionar e repetir'
                    : 'Adicionar'}
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <select
            className="input"
            value={method}
            onChange={(e) => pickMethod(e.target.value as PaymentMethod | '')}
          >
            <option value="">Forma…</option>
            {METHOD_OPTIONS.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Categoria…</option>
            <CategoryOptions />
          </select>
          <BankOrCardField
            method={method}
            bank={bank}
            onBank={setBank}
            cardId={cardId}
            onCard={pickCard}
            cards={cards}
            knownBanks={knownBanks}
            listId="banks-add"
            onNewCard={() => setNewCardOpen(true)}
          />
        </div>
        {card && (
          <p className="text-[11px] text-slate-400">
            💳 {card.name}: disponível {formatBRL(availableOf(card))}
            {due && <> · fatura vence {formatDate(due)}</>}
          </p>
        )}
        {appliedRule && (
          <div className="flex items-center gap-2 rounded-lg border border-sky-500/20 bg-sky-500/5 px-3 py-1.5 text-[11px] text-sky-200">
            <span aria-hidden="true">🪄</span>
            <span>
              Regra <strong>"{appliedRule.keyword}"</strong> aplicada ao que estava vazio.
            </span>
          </div>
        )}
        {!appliedRule && category && keyword.length >= 3 && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2">
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-xs font-semibold text-sky-200">🪄 Criar regra automática?</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-slate-300">
                <span>
                  Quando a descrição tiver <strong className="text-slate-100">"{keyword}"</strong>, preencher
                </span>
                <CategoryTag category={category} />
                {method && <MethodBadge method={method} />}
              </p>
            </div>
            <button
              type="button"
              className="btn-ghost shrink-0 border-sky-500/50 px-3 py-1 text-xs text-sky-200 hover:bg-sky-500/10"
              onClick={() => void createRule()}
            >
              Criar regra
            </button>
          </div>
        )}
        {duplicate && (
          <p className="rounded-lg bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
            ⚠️ Já existe "{duplicate.description}" de {formatBRL(Number(duplicate.amount))} em{' '}
            {formatDate(duplicate.occurred_on)}. Se for outra compra, é só adicionar.
          </p>
        )}
        {debitAccount && (
          <DebitCheck
            account={debitAccount}
            balance={balanceOf(debitAccount.id)}
            checked={debit}
            onChange={setDebit}
            willWaitPayment={!paid}
          />
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-700/60 pt-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Mais opções</p>
          {repeat !== 'none' && (
            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-sky-300">
              🔁 {repeat === 'fixed' ? 'repete todo mês (fixo)' : 'repete todo mês (valor muda)'}
            </span>
          )}
        </div>
        <div className="space-y-3">
            <textarea
              className="input w-full resize-y"
              rows={2}
              placeholder="Observação (opcional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-4">
              <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                {installments ? '1ª parcela' : 'data'}
                <input
                  type="date"
                  className="input"
                  value={date}
                  onChange={(e) => pickDate(e.target.value)}
                />
              </label>
              {!installments && (
                <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                  vencimento
                  <input
                    type="date"
                    className="input"
                    value={due}
                    onChange={(e) => setDue(e.target.value)}
                  />
                </label>
              )}
              {installments ? (
                <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                  parcelas
                  <input
                    type="number"
                    min={2}
                    max={120}
                    className="input w-full"
                    value={count}
                    onChange={(e) => setCount(Math.max(2, Math.floor(Number(e.target.value) || 2)))}
                  />
                </label>
              ) : (
                <label className="flex items-center gap-1.5 self-center pt-4 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-emerald-500"
                    checked={paid}
                    onChange={(e) => setPaidState(e.target.checked)}
                  />
                  já pago
                </label>
              )}
            </div>
            <SplitFields
              total={parseAmount(amount)}
              rows={splitRows}
              onChange={setSplitRows}
              knownPeople={knownPeople}
              disabled={repeat === 'fixed'}
            />
            {!installments && repeat === 'none' && (
              <div>
                {itemRows.length === 0 ? (
                  <button type="button" className="btn-ghost px-2.5 py-1 text-xs" onClick={() => setItemRows([emptyItem()])}>
                    + detalhar itens (ex.: carne, cebola…)
                  </button>
                ) : (
                  <div className="space-y-1.5 rounded-lg border border-slate-700/70 p-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-300">Itens desta compra</p>
                      <button type="button" className="text-[11px] text-slate-500 hover:text-slate-300" onClick={() => setItemRows([])}>
                        remover itens
                      </button>
                    </div>
                    <ItemsEditor rows={itemRows} onChange={setItemRows} total={parseAmount(amount)} />
                  </div>
                )}
              </div>
            )}
            <label className="flex items-center gap-1.5 text-xs text-slate-300">
              <input
                type="checkbox"
                className="h-4 w-4 accent-emerald-500"
                checked={installments}
                disabled={repeat !== 'none'}
                onChange={(e) => {
                  setInstallments(e.target.checked)
                  if (e.target.checked) setRepeat('none')
                }}
              />
              parcelar essa compra
            </label>
            <div>
              <label className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                Repete?
                <select
                  className="input w-auto py-1 text-xs"
                  value={repeat}
                  disabled={installments}
                  onChange={(e) => setRepeat(e.target.value as 'none' | 'fixed' | 'recurring')}
                >
                  <option value="none">Não repete</option>
                  <option value="fixed">Todo mês, mesmo valor (gasto fixo)</option>
                  <option value="recurring">Todo mês, valor muda (recorrente)</option>
                </select>
              </label>
              {repeat === 'fixed' && (
                <p className="mt-1 text-[11px] text-slate-500">
                  Vira um gasto fixo a partir deste mês e entra sozinho nos próximos. Não cria um
                  lançamento avulso (o fixo já conta no mês).
                </p>
              )}
              {repeat === 'recurring' && (
                <p className="mt-1 text-[11px] text-slate-500">
                  Lança agora e, nos próximos meses, aparece um lembrete "Pra lançar neste mês" com
                  este valor sugerido.
                </p>
              )}
            </div>
        </div>
      </form>
      )}
      </div>

      {launchSlot}

      {activeFixed.length > 0 && (
        <>
          <div className={`${fixedShown ? 'mb-2' : 'mb-4'} flex items-center justify-between gap-2`}>
            {(() => {
              const pendingFixed = activeFixed.filter((f) => !isFixedPaid(f.id, month)).length
              const totalFixed = activeFixed.reduce((t, f) => t + Number(f.amount), 0)
              const isOpen = fixedShown
              return (
                <button
                  type="button"
                  className="flex min-w-0 flex-wrap items-center gap-x-1.5 rounded-md px-1 py-0.5 text-left hover:bg-slate-800/50"
                  onClick={() => setFixedOpen((v) => !v)}
                  aria-expanded={isOpen}
                >
                  <span className="text-[10px] text-slate-400">{isOpen ? '▾' : '▸'}</span>
                  <h3 className="text-sm font-semibold text-slate-300">Gastos fixos do mês</h3>
                  <span className="text-[11px] text-slate-500">
                    · {activeFixed.length} {activeFixed.length === 1 ? 'fixo' : 'fixos'}
                    {pendingFixed > 0 ? (
                      <span className="text-amber-300"> · {pendingFixed} a pagar</span>
                    ) : (
                      <span className="text-emerald-400"> · tudo pago</span>
                    )}{' '}
                    · {formatBRL(totalFixed)}
                  </span>
                </button>
              )
            })()}
            {(() => {
              const allPaid = activeFixed.every((f) => isFixedPaid(f.id, month))
              return (
                <button
                  className="btn-ghost shrink-0 whitespace-nowrap px-2 py-0.5 text-[11px]"
                  onClick={() => {
                    for (const f of activeFixed) void onSetFixedPaid(f.id, month, !allPaid)
                  }}
                >
                  {allPaid ? 'desmarcar todos' : 'marcar todos pagos'}
                </button>
              )
            })()}
          </div>
          {fixedShown && (
          <ul className="mb-4 divide-y divide-slate-800 rounded-xl bg-slate-800/30 px-3">
            {activeFixed.map((f) => {
              const isPaid = isFixedPaid(f.id, month)
              if (editingFixedId === f.id) {
                return (
                  <FixedEditRow
                    key={f.id}
                    fixed={f}
                    cards={cards}
                    accounts={savingsAccounts}
                    knownBanks={knownBanks}
                    onCancel={() => setEditingFixedId(null)}
                    monthLabel={`${String(month).padStart(2, '0')}/${year}`}
                    onSave={async (patch, change) => {
                      await onUpdateFixed(f.id, patch)
                      if (change) await onChangeFixedAmount(f.id, change.amount, change.scope)
                      setEditingFixedId(null)
                    }}
                  />
                )
              }
              return (
                <li key={f.id} className="flex flex-col gap-1.5 py-2 text-sm sm:flex-row sm:items-start sm:gap-2">
                  <div className="flex min-w-0 items-start gap-2 sm:flex-1">
                  <input
                    type="checkbox"
                    checked={isPaid}
                    onChange={(e) => void onSetFixedPaid(f.id, month, e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
                    title={isPaid ? 'Pago neste mês' : 'Marcar como pago neste mês'}
                  />
                  <div className="min-w-0 flex-1">
                    <span
                      className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 ${isPaid ? 'text-slate-400' : 'text-slate-100'}`}
                    >
                      {f.name}
                      <MethodBadge method={f.method} />
                      <BankTag bank={f.bank} />
                      {f.account_id && f.method !== 'cartao' && (
                        <span className="text-[11px] text-slate-500">
                          desconta de {accountName(f.account_id)}
                        </span>
                      )}
                      <CategoryTag category={f.category} />
                      {!isPaid && fixedDueDate(f, year, month) && (
                        <span className="text-[11px] text-slate-500">
                          vence {formatDate(fixedDueDate(f, year, month))}
                        </span>
                      )}
                      {!isPaid &&
                        (isFixedLate(f, year, month) ? (
                          <span className="text-[11px] font-semibold text-rose-400">atrasado</span>
                        ) : (
                          <span className="text-[11px] text-amber-300">a pagar</span>
                        ))}
                    </span>
                    <NoteText
                      note={f.note}
                      onSave={(v) => void onUpdateFixed(f.id, { note: v || null })}
                    />
                  </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 self-end sm:self-auto">
                  <span
                    className={`shrink-0 tabular-nums ${isPaid ? 'text-slate-500 line-through' : 'text-rose-300'}`}
                  >
                    {formatBRL(Number(f.amount))}
                  </span>
                  {(fixedSharesByFixed.get(f.id)?.length ?? 0) > 0 && (
                    <span className="hidden shrink-0 text-[11px] text-emerald-300 sm:inline" title="Dividido: só a sua parte conta como gasto">
                      minha parte {formatBRL(fixedSpent(f))}
                    </span>
                  )}
                  {f.method === 'boleto' && !isPaid && (
                    <button
                      className="btn-primary shrink-0 px-2.5 py-0.5 text-[11px]"
                      onClick={() => onPayFixedBoleto(f)}
                      title="Pagar este boleto e descontar de uma conta"
                    >
                      pagar boleto
                    </button>
                  )}
                  <button
                    className="btn-ghost shrink-0 px-2 py-0.5 text-xs"
                    onClick={() => onSplitFixed(f)}
                    title="Dividir este gasto fixo com outras pessoas"
                  >
                    dividir
                  </button>
                  <button
                    className="btn-ghost shrink-0 px-2 py-0.5 text-xs"
                    onClick={() => setEditingFixedId(f.id)}
                    title="Editar este gasto fixo"
                  >
                    editar
                  </button>
                  </div>
                </li>
              )
            })}
          </ul>
          )}
        </>
      )}

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-300">Lançamentos e contas</h3>
          <button
            type="button"
            className="btn-ghost px-2 py-0.5 text-[11px]"
            onClick={() => setCopyOpen(true)}
            title="Trazer lançamentos do mês anterior"
          >
            copiar do mês anterior
          </button>
          {rows.length > 0 &&
            (() => {
              const allPaid = rows.every((t) => t.paid)
              return (
                <button
                  type="button"
                  className="btn-ghost px-2 py-0.5 text-[11px]"
                  onClick={() =>
                    void onSetPaidMany(
                      rows.map((t) => t.id),
                      !allPaid,
                    )
                  }
                  title={allPaid ? 'Voltar todos os lançamentos do mês para "a pagar"' : 'Marcar todos os lançamentos do mês como pagos'}
                >
                  {allPaid ? 'desmarcar todos' : 'marcar todos pagos'}
                </button>
              )
            })()}
        </div>
        {(rows.length > 0 || activeFixed.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {groups && groups.length > 0 && (
              <button
                type="button"
                className="btn-ghost px-2 py-0.5 text-[11px]"
                onClick={() =>
                  setOpenGroups(
                    groups.every((g) => openGroups.has(groupKey(g.name)))
                      ? new Set()
                      : new Set(groups.flatMap((g) => [groupKey(g.name), ...g.cardGroups.map((c) => cardKey(g.name, c.id))])),
                  )
                }
              >
                {groups.every((g) => openGroups.has(groupKey(g.name))) ? 'recolher tudo' : 'expandir tudo'}
              </button>
            )}
            <span className="text-[11px] text-slate-500">Agrupar por</span>
            <div className="flex rounded-lg bg-slate-800/60 p-0.5 text-xs font-semibold">
              {GROUP_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setGroupBy(opt.value)}
                  className={`rounded-md px-2 py-0.5 transition ${
                    groupBy === opt.value ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      {perCard.length > 0 && (
        <div className="mb-3 rounded-lg bg-slate-800/30 p-3 text-xs">
          <p className="mb-2 font-semibold text-slate-300">Gasto por cartão</p>
          <ul className={`grid gap-2 ${perCard.length > 1 ? 'sm:grid-cols-2' : ''}`}>
            {perCard.map(([name, total]) => (
              <li
                key={name}
                className="flex items-center justify-between gap-3 rounded-md border border-slate-700/70 bg-slate-900/60 px-3 py-2 text-slate-400"
              >
                <span className="min-w-0 truncate">💳 {name}</span>
                <span className="shrink-0 font-semibold tabular-nums text-slate-200">{formatBRL(total)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {groups ? (
        groups.length === 0 ? (
          <p className="py-3 text-xs text-slate-500">Nada lançado neste mês.</p>
        ) : (
          <div className="space-y-3">
            {groups.map((g) => {
              const isOpen = openGroups.has(groupKey(g.name)) || g.txs.some((t) => t.id === editingId)
              const pending = g.txs.filter((t) => !t.paid).length
              return (
                <div key={g.name}>
                  <button
                    type="button"
                    className="mb-1 flex w-full items-center justify-between gap-2 rounded-md px-1 py-1 text-left hover:bg-slate-800/50"
                    onClick={() => toggleGroup(g.name)}
                    aria-expanded={isOpen}
                  >
                    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs font-semibold text-slate-400">
                      <span className="text-[10px]">{isOpen ? '▾' : '▸'}</span>
                      <span>{groupBy === 'category' ? labelOf(g.name) : g.name}</span>
                      <span className="font-normal text-slate-500">
                        · {g.txs.length} {g.txs.length === 1 ? 'lançamento' : 'lançamentos'}
                      </span>
                      {g.txs.length > 0 &&
                        (pending > 0 ? (
                          <span className="font-normal text-amber-300">· {pending} a pagar</span>
                        ) : (
                          <span className="font-normal text-emerald-400">· tudo pago</span>
                        ))}
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-slate-500 tabular-nums">
                      {formatBRL(g.total)}
                    </span>
                  </button>
                  {isOpen &&
                    (g.txs.length > 0 || g.cardGroups.length > 0 ? (
                      <div className="space-y-1.5">
                        {g.cardGroups.map((c) => {
                          const cOpen = openGroups.has(cardKey(g.name, c.id)) || c.txs.some((t) => t.id === editingId)
                          const cPending = c.txs.filter((t) => !t.paid).length
                          return (
                            <div key={c.id} className="ml-2 border-l-2 border-slate-800 pl-2 sm:ml-3 sm:pl-3">
                              <button
                                type="button"
                                className="flex w-full items-center justify-between gap-2 rounded-md px-1 py-1 text-left hover:bg-slate-800/50"
                                onClick={() => toggleGroup(`${g.name}|card:${c.id}`)}
                                aria-expanded={cOpen}
                              >
                                <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs font-semibold text-slate-300">
                                  <span className="text-[10px] text-slate-400">{cOpen ? '▾' : '▸'}</span>
                                  <span>💳 {c.name}</span>
                                  <span className="font-normal text-slate-500">
                                    · {c.txs.length} {c.txs.length === 1 ? 'compra' : 'compras'}
                                    {c.fixed > 0 && ` + fixos ${formatBRL(c.fixed)}`}
                                  </span>
                                  {c.txs.length > 0 &&
                                    (cPending > 0 ? (
                                      <span className="font-normal text-amber-300">· {cPending} a pagar</span>
                                    ) : (
                                      <span className="font-normal text-emerald-400">· tudo pago</span>
                                    ))}
                                </span>
                                <span className="shrink-0 text-xs font-semibold text-slate-400 tabular-nums">
                                  {formatBRL(c.total)}
                                </span>
                              </button>
                              {cOpen &&
                                (c.txs.length > 0 ? (
                                  <ul className="divide-y divide-slate-800">{c.txs.map(renderTxRow)}</ul>
                                ) : (
                                  <p className="pb-1 text-[11px] text-slate-500">Só gastos fixos neste cartão.</p>
                                ))}
                            </div>
                          )
                        })}
                        {g.loose.length > 0 && <ul className="divide-y divide-slate-800">{g.loose.map(renderTxRow)}</ul>}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500">Só gastos fixos deste grupo.</p>
                    ))}
                </div>
              )
            })}
          </div>
        )
      ) : rows.length === 0 ? (
        <p className="py-3 text-xs text-slate-500">Nada lançado neste mês.</p>
      ) : (
        <ul className="divide-y divide-slate-800">{rows.map(renderTxRow)}</ul>
      )}
        </>
      )}

      {tab === 'resumo' && (
        <>
      <div className="mb-4 grid grid-cols-2 gap-2 text-sm">
        {usingIncomeTemplates ? (
          <div className="rounded-lg bg-slate-800/50 p-3">
            <p className="text-[11px] uppercase text-slate-500">Receitas do mês</p>
            <p className="mt-2 text-lg font-bold text-emerald-400 tabular-nums">
              {formatBRL(summary.incomeReceived)}
            </p>
            <p className="mt-1 text-[10px] text-slate-500">
              recebido de {formatBRL(summary.salary)} previstos
              {summary.incomePending > 0 && ` · ${formatBRL(summary.incomePending)} a receber`}
            </p>
          </div>
        ) : (
          <div className="rounded-lg bg-slate-800/50 p-3">
            <p className="text-[11px] uppercase text-slate-500">Salário do mês</p>
            <MoneyInput
              value={summary.baseSalary}
              onCommit={(v) => void onSetMonthSalary(month, v)}
              className="mt-1"
              ariaLabel="Salário do mês"
            />
            <p className="mt-1 text-[10px] text-slate-500">
              {hasSalaryOverride ? 'Valor específico deste mês' : 'Usando o salário padrão'}
              {summary.extra > 0 && ` · + ${formatBRL(summary.extra)} de rendas extras`}
            </p>
          </div>
        )}
        <div className="rounded-lg bg-slate-800/50 p-3">
          <p className="text-[11px] uppercase text-slate-500">Gasto do mês</p>
          <p className="mt-2 text-lg font-bold text-rose-400 tabular-nums">{formatBRL(summary.spent)}</p>
          <p className="mt-1 text-[10px] text-slate-500">
            Fixos {formatBRL(summary.fixedTotal)} + variáveis {formatBRL(summary.variableTotal)}
          </p>
        </div>
      </div>

      {forecast && (
        <div className="mb-4 rounded-xl bg-slate-800/30 px-3 py-2.5 text-sm">
          <p className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="text-slate-400">Previsão pro fim do mês</span>
            <span
              className={`font-bold tabular-nums ${forecast.value >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
            >
              {formatBRL(forecast.value)}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {forecast.basis === 'nenhuma'
              ? 'Só o que já está lançado (ainda sem histórico pra estimar o dia a dia).'
              : `Considera ≈ ${formatBRL(forecast.extra)} de gastos do dia a dia ainda por vir (${
                  forecast.basis === 'ritmo' ? 'pelo seu ritmo neste mês' : 'pela média dos meses anteriores'
                }).`}
          </p>
        </div>
      )}

      {children}
        </>
      )}

      {/* modais vão pro <body>: dentro do card (backdrop-blur) o "fixed" ficaria preso ao card e fora da tela */}
      {detailId && (() => {
        const dt = transactions.find((x) => x.id === detailId)
        if (!dt) return null
        return (
          <TransactionDetail
            tx={dt}
            cardName={cardName(dt.card_id)}
            accountName={dt.paid ? accountName(dt.debit_account_id) : undefined}
            shares={sharesByTx.get(dt.id)}
            items={itemsByTx.get(dt.id) ?? []}
            siblings={dt.group_id ? transactions.filter((x) => x.group_id === dt.group_id) : []}
            today={today}
            onClose={() => setDetailId(null)}
            onTogglePaid={(v) => void onSetPaid(dt.id, v)}
            onEdit={() => {
              setDetailId(null)
              setEditingId(dt.id)
            }}
            onSplit={() => {
              setDetailId(null)
              onSplit(dt)
            }}
            onSaveItems={(items) => onSaveItems(dt.id, items)}
          />
        )
      })()}

      {copyOpen &&
        createPortal(
        <CopyMonthModal
          fromYear={prev.y}
          fromMonth={prev.m}
          toYear={year}
          toMonth={month}
          load={() => loadMonth(prev.y, prev.m)}
          onCopy={(rows) => onCopyTransactions(rows, year, month)}
          onDone={(n) => onCopied?.(n)}
          onClose={() => setCopyOpen(false)}
        />,
        document.body,
      )}

      {newCardOpen &&
        createPortal(
        <CardModal
          knownBanks={knownBanks}
          onClose={() => setNewCardOpen(false)}
          onSave={async (c) => {
            const created = await onCreateCard(c)
            // o cartão acabou de nascer e ainda não está na lista local: aplica direto
            setMethod('cartao')
            applyCard(created, date)
          }}
        />,
        document.body,
      )}
    </div>
  )
}

/** "Descontar do saldo de {conta}": aparece quando o banco do lançamento é uma conta cadastrada. */
function DebitCheck({
  account,
  balance,
  checked,
  onChange,
  willWaitPayment,
}: {
  account: SavingsAccount
  balance?: number
  checked: boolean
  onChange: (v: boolean) => void
  willWaitPayment: boolean
}) {
  return (
    <label className="flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
      <input
        type="checkbox"
        className="h-4 w-4 accent-emerald-500"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      descontar do saldo de <span className="font-semibold">{account.name}</span>
      {balance != null && <span className="text-slate-500">({formatBRL(balance)})</span>}
      {checked && willWaitPayment && (
        <span className="text-[11px] text-amber-300">· só quando marcar como pago</span>
      )}
    </label>
  )
}

function defaultDate(year: number, month: number): string {
  const now = new Date()
  const day =
    now.getFullYear() === year && now.getMonth() + 1 === month
      ? String(now.getDate()).padStart(2, '0')
      : '01'
  return `${year}-${String(month).padStart(2, '0')}-${day}`
}

function TransactionViewRow({
  tx,
  today,
  cardName,
  accountName,
  onTogglePaid,
  onPayBoleto,
  onPostpone,
  shares,
  onSplit,
  itemsCount,
  onDetail,
  onEdit,
  onRemove,
}: {
  tx: Transaction
  today: string
  cardName?: string
  accountName?: string
  onTogglePaid: (v: boolean) => void
  onPayBoleto?: () => void
  onPostpone: () => void
  shares?: TxShare[]
  onSplit: () => void
  itemsCount: number
  onDetail: () => void
  onEdit: () => void
  onRemove: () => void
}) {
  const overdue = !tx.paid && tx.due_date != null && tx.due_date < today
  return (
    <li className="flex flex-col gap-1.5 py-2.5 text-sm sm:flex-row sm:items-center sm:gap-2">
      <div className="flex min-w-0 items-start gap-2 sm:flex-1">
        <input
          type="checkbox"
          checked={tx.paid}
          onChange={(e) => onTogglePaid(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
          title={tx.paid ? 'Pago' : 'Marcar como pago'}
        />
        <div
          className="min-w-0 flex-1 cursor-pointer text-left"
          onClick={onDetail}
          onKeyDown={(e) => e.key === 'Enter' && onDetail()}
          role="button"
          tabIndex={0}
          title="Ver detalhes"
        >
          <p className={`break-words ${tx.paid ? 'text-slate-300' : 'text-slate-100'}`}>
            {tx.description}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
            <MethodBadge method={tx.method} />
            <BankTag bank={cardName ? `💳 ${cardName}` : tx.bank} />
            <CategoryTag category={tx.category} />
            {accountName && (
              <span className="text-slate-500" title="Valor descontado do saldo desta conta">
                saiu de {accountName}
              </span>
            )}
            {tx.due_date ? (
              <span className={overdue ? 'font-semibold text-rose-400' : ''}>
                vence {formatDate(tx.due_date)}
                {overdue ? ' · atrasada' : ''}
              </span>
            ) : (
              <span>{formatDate(tx.occurred_on)}</span>
            )}
            {!tx.paid && !overdue && <span className="text-amber-300">a pagar</span>}
            {itemsCount > 0 && (
              <span className="rounded bg-slate-700/60 px-1.5 py-0.5 font-semibold text-slate-300" title="Esta compra tem itens detalhados">
                🧾 {itemsCount} {itemsCount === 1 ? 'item' : 'itens'}
              </span>
            )}
            {shares && shares.length > 0 && (
              <span
                className="text-emerald-300"
                title="Dividido: só a sua parte conta como gasto nos gráficos e no resumo"
              >
                dividido · minha parte {formatBRL(spent(tx))} · {shares.map((s) => s.person_name).join(', ')}
                {shares.some((s) => !s.paid) ? ` (${shares.filter((s) => !s.paid).length} a receber)` : ' (todos pagaram)'}
              </span>
            )}
          </p>
          <NoteText note={tx.note} />
        </div>
      </div>
      <div className="flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2 self-end sm:self-auto">
        <span
          className={`tabular-nums ${tx.paid ? 'text-slate-400 line-through' : 'text-rose-300'}`}
        >
          {formatBRL(Number(tx.amount))}
        </span>
        {onPayBoleto && (
          <button
            className="btn-primary px-2.5 py-0.5 text-[11px]"
            onClick={onPayBoleto}
            title="Pagar este boleto e descontar de uma conta"
          >
            pagar boleto
          </button>
        )}
        {overdue && (
          <button
            className="btn-ghost px-2 py-0.5 text-[11px]"
            onClick={onPostpone}
            title="Mover esta conta para o próximo mês"
          >
            adiar →
          </button>
        )}
        <button
          className="btn-ghost px-2 py-0.5 text-xs"
          onClick={onSplit}
          title="Dividir este gasto com outras pessoas"
        >
          dividir
        </button>
        <button className="btn-ghost px-2 py-0.5 text-xs" onClick={onEdit} title="Editar lançamento">
          editar
        </button>
        <button
          className="btn-danger px-2 py-0.5 text-xs"
          onClick={onRemove}
          title={tx.group_id ? 'Apagar parcelamento inteiro' : 'Remover'}
        >
          ✕
        </button>
      </div>
    </li>
  )
}

function TransactionEditRow({
  tx,
  knownBanks,
  cards,
  savingsAccounts,
  onNewCard,
  onSave,
  onCancel,
}: {
  tx: Transaction
  knownBanks: string[]
  cards: Card[]
  savingsAccounts: SavingsAccount[]
  onNewCard: () => void
  onSave: (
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
        | 'year'
        | 'month'
      >
    >,
    scope?: 'one' | 'following',
  ) => Promise<void>
  onCancel: () => void
}) {
  const [scope, setScope] = useState<'one' | 'following'>('one')
  const [description, setDescription] = useState(tx.description)
  const [amount, setAmount] = useState(
    Number(tx.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 }),
  )
  const [occurredOn, setOccurredOn] = useState(tx.occurred_on.slice(0, 10))
  const [dueDate, setDueDate] = useState(tx.due_date ? tx.due_date.slice(0, 10) : '')
  const [method, setMethod] = useState<PaymentMethod | ''>(tx.method ?? '')
  const [category, setCategory] = useState(tx.category ?? '')
  const [bank, setBank] = useState(tx.bank ?? '')
  const [cardId, setCardId] = useState(tx.card_id ?? '')
  const [debit, setDebit] = useState(tx.debit_account_id != null)
  const [note, setNote] = useState(tx.note ?? '')
  const [paid, setPaid] = useState(tx.paid)
  const [busy, setBusy] = useState(false)

  const card = cards.find((c) => c.id === cardId) ?? null
  const debitAccount = findDebitAccount(savingsAccounts, bank, method)

  async function save(e: FormEvent) {
    e.preventDefault()
    const v = parseAmount(amount)
    if (v <= 0 || !description.trim()) return
    setBusy(true)
    try {
      const usesCard = method === 'cartao' && card
      await onSave({
        description: description.trim(),
        amount: v,
        occurred_on: occurredOn,
        due_date: dueDate || null,
        method: method || null,
        category: category || null,
        bank: usesCard ? card.bank || card.name : bank.trim() || null,
        note: note.trim() || null,
        paid,
        card_id: usesCard ? card.id : null,
        debit_account_id: debitAccount && debit ? debitAccount.id : null,
        // sem cartão, mudar a data pra outro mês leva o lançamento pra esse mês
        ...(occurredOn && occurredOn !== tx.occurred_on.slice(0, 10)
          ? usesCard
            ? (() => {
                const st = cardStatementMonth(card, occurredOn)
                return { year: st.year, month: st.month }
              })()
            : { year: Number(occurredOn.slice(0, 4)), month: Number(occurredOn.slice(5, 7)) }
          : {}),
      }, tx.group_id ? scope : 'one')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="py-2">
      <form onSubmit={save} className="space-y-2 rounded-lg bg-slate-800/40 p-2">
        <input
          className="input"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Descrição"
          autoFocus
        />
        <input
          className="input"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Valor 0,00"
        />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <select
            className="input"
            value={method}
            onChange={(e) => {
              const m = e.target.value as PaymentMethod | ''
              setMethod(m)
              if (m !== 'cartao') setCardId('')
            }}
          >
            <option value="">Forma…</option>
            {METHOD_OPTIONS.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">Categoria…</option>
            <CategoryOptions />
          </select>
          <BankOrCardField
            method={method}
            bank={bank}
            onBank={setBank}
            cardId={cardId}
            onCard={(id) => {
              setCardId(id)
              const c = cards.find((x) => x.id === id)
              if (c) {
                setBank(c.bank || c.name)
                setDueDate(cardDueDate(c, occurredOn))
              }
            }}
            cards={cards}
            knownBanks={knownBanks}
            listId="banks-edit"
            onNewCard={onNewCard}
          />
        </div>
        {debitAccount && (
          <DebitCheck
            account={debitAccount}
            checked={debit}
            onChange={setDebit}
            willWaitPayment={!paid}
          />
        )}
        <textarea
          className="input w-full resize-y"
          rows={2}
          placeholder="Observação (opcional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-[11px] text-slate-400">
            data
            <input
              type="date"
              className="input"
              value={occurredOn}
              onChange={(e) => {
                const d = e.target.value
                setOccurredOn(d)
                // compra no cartão: mudou a data, o vencimento acompanha a fatura em que ela cai
                if (method === 'cartao' && card && d) setDueDate(cardDueDate(card, d))
              }}
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-slate-400">
            vencimento
            <input
              type="date"
              className="input"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
          <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-300">
            <input
              type="checkbox"
              className="h-4 w-4 accent-emerald-500"
              checked={paid}
              onChange={(e) => setPaid(e.target.checked)}
            />
            pago
          </label>
        </div>
        {tx.group_id && (
          <fieldset className="space-y-1">
            <legend className="mb-1 text-[11px] text-slate-400">Parcelamento: valer para</legend>
            {(
              [
                ['one', 'Só esta parcela'],
                ['following', 'Esta e as seguintes (data, vencimento, valor, categoria… andam juntos)'],
              ] as const
            ).map(([v, label]) => (
              <label key={v} className="flex cursor-pointer items-start gap-2 text-xs text-slate-200">
                <input
                  type="radio"
                  name="installment-scope"
                  className="mt-0.5 accent-emerald-500"
                  checked={scope === v}
                  onChange={() => setScope(v)}
                />
                {label}
              </label>
            ))}
          </fieldset>
        )}
        <div className="flex gap-2">
          <button type="submit" className="btn-primary flex-1 py-1.5" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar'}
          </button>
          <button type="button" className="btn-ghost px-3 py-1.5" onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </form>
    </li>
  )
}

function FixedEditRow({
  fixed,
  cards,
  accounts,
  knownBanks,
  onSave,
  onCancel,
  monthLabel,
}: {
  fixed: FixedExpense
  cards: Card[]
  accounts: SavingsAccount[]
  knownBanks: string[]
  onSave: (
    patch: Partial<
      Pick<
        FixedExpense,
        | 'name'
        | 'category'
        | 'method'
        | 'bank'
        | 'card_id'
        | 'account_id'
        | 'note'
        | 'start_year'
        | 'start_month'
        | 'end_year'
        | 'end_month'
        | 'due_day'
      >
    >,
    change?: { amount: number; scope: AmountScope },
  ) => Promise<void>
  onCancel: () => void
  monthLabel: string
}) {
  const [scope, setScope] = useState<AmountScope>('from')
  const [name, setName] = useState(fixed.name)
  const [amount, setAmount] = useState(
    Number(fixed.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 }),
  )
  const [method, setMethod] = useState<PaymentMethod | ''>(fixed.method ?? '')
  const [category, setCategory] = useState(fixed.category ?? '')
  const [bank, setBank] = useState(fixed.bank ?? '')
  const [cardId, setCardId] = useState(fixed.card_id ?? '')
  const [accountId, setAccountId] = useState(fixed.account_id ?? '')
  const [note, setNote] = useState(fixed.note ?? '')
  const [start, setStart] = useState(
    fixed.start_year != null && fixed.start_month != null
      ? `${fixed.start_year}-${String(fixed.start_month).padStart(2, '0')}`
      : '',
  )
  const [end, setEnd] = useState(
    fixed.end_year != null && fixed.end_month != null
      ? `${fixed.end_year}-${String(fixed.end_month).padStart(2, '0')}`
      : '',
  )
  const [dueDay, setDueDay] = useState(fixed.due_day ? String(fixed.due_day) : '')
  const [busy, setBusy] = useState(false)

  const card = method === 'cartao' ? cards.find((c) => c.id === cardId) : undefined

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    try {
      const [sy, sm] = start ? start.split('-').map(Number) : [null, null]
      const [ey, em] = end ? end.split('-').map(Number) : [null, null]
      const newAmount = parseAmount(amount)
      const newDueDay = parseDueDay(dueDay)
      await onSave({
        // só manda quando mudou
        ...(newDueDay !== (fixed.due_day ?? null) ? { due_day: newDueDay } : {}),
        name: name.trim(),
        category: category || null,
        method: method || null,
        bank: card ? card.bank || card.name : bank.trim() || null,
        card_id: card?.id ?? null,
        account_id: method === 'cartao' ? null : accountId || null,
        note: note.trim() || null,
        start_year: sy,
        start_month: sm,
        end_year: ey,
        end_month: em,
      }, newAmount !== Number(fixed.amount) ? { amount: newAmount, scope } : undefined)
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="py-2">
      <form onSubmit={save} className="space-y-2 rounded-lg bg-slate-800/40 p-2">
        <div className="grid grid-cols-[1fr_7rem] gap-2">
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome"
            autoFocus
          />
          <input
            className="input"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Valor 0,00"
          />
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <select
            className="input"
            value={method}
            onChange={(e) => {
              const m = e.target.value as PaymentMethod | ''
              setMethod(m)
              if (m !== 'cartao') setCardId('')
            }}
          >
            <option value="">Forma…</option>
            {METHOD_OPTIONS.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Categoria…</option>
            <CategoryOptions />
          </select>
          <BankOrCardField
            method={method}
            bank={bank}
            onBank={setBank}
            cardId={cardId}
            onCard={(id) => {
              setCardId(id)
              const c = cards.find((x) => x.id === id)
              if (c) setBank(c.bank || c.name)
            }}
            cards={cards}
            knownBanks={knownBanks}
            listId="banks-fixed-edit"
          />
        </div>
        {method !== 'cartao' && accounts.some((a) => a.kind === 'conta') && (
          <select
            className="input"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            title="Conta de onde sai o pagamento: marcar como pago desconta do saldo dela"
          >
            <option value="">Sem conta (não desconta ao marcar como pago)</option>
            {accounts
              .filter((a) => a.kind === 'conta')
              .map((a) => (
                <option key={a.id} value={a.id}>
                  Sai de {a.name}
                </option>
              ))}
          </select>
        )}
        <textarea
          className="input w-full resize-y"
          rows={2}
          placeholder="Observação (opcional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {method !== 'cartao' && (
          <label className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            vence todo dia
            <input
              className="input w-16 py-1 text-[11px]"
              inputMode="numeric"
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              placeholder="—"
            />
            <span className="text-slate-500">(vazio = sem dia)</span>
          </label>
        )}
        <label className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
          começa em
          <input
            type="month"
            className="input w-36 py-1 text-[11px]"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
          <span className="text-slate-500">(vazio = vale desde sempre)</span>
        </label>
        <label className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
          termina em
          <input
            type="month"
            className="input w-36 py-1 text-[11px]"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
          <span className="text-slate-500">(último mês em que vale; vazio = sem fim)</span>
        </label>
        {parseAmount(amount) !== Number(fixed.amount) && (
          <AmountScopeOptions value={scope} onChange={setScope} monthLabel={monthLabel} />
        )}
        <div className="flex gap-2">
          <button type="submit" className="btn-primary flex-1 py-1.5" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar'}
          </button>
          <button type="button" className="btn-ghost px-3 py-1.5" onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </form>
    </li>
  )
}

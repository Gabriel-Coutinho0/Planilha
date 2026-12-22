import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Card, FixedExpense, Transaction } from '../types'
import { COMMON_BANKS } from '../types'
import { useAuth } from '../lib/useAuth'
import { DEMO } from '../lib/demo'
import { useYearData } from '../lib/useYearData'
import { useSavings } from '../lib/useSavings'
import { useShares } from '../lib/useShares'
import { addLoanShares, applySplit, groupTransactions, removeLoanShare, setSharePaid } from '../lib/shares'
import { applyFixedSplit } from '../lib/fixedShares'
import type { SplitPerson } from '../lib/shares'
import { useNotices } from '../lib/useNotices'
import { useCards } from '../lib/useCards'
import { useBudgets } from '../lib/useBudgets'
import { useRecurring } from '../lib/useRecurring'
import { openFixedBills, paidKey } from '../lib/openBills'
import { useOpenBills } from '../lib/useOpenBills'
import { useCollapsed } from '../lib/useCollapsed'
import { useCommitments } from '../lib/useCommitments'
import {
  categoryTrends,
  installmentsEnd,
  patrimonyHistory,
  savedByMonth,
  subscriptions,
  topExpenses,
  upcomingDue,
} from '../lib/informativos'
import { useRules } from '../lib/useRules'
import { useInstallments } from '../lib/useInstallments'
import { fixedAt, fixedForMonth } from '../lib/fixedExpense'
import { refreshChangeMyAmounts, type AmountScope } from '../lib/fixedChanges'
import { buildInvoices, invoiceMonthKey, type Invoice } from '../lib/invoices'
import {
  disableReminders,
  enableReminders,
  remindersEnabled,
  remindersSupported,
  useDueReminders,
} from '../lib/reminders'
import { formatBRL, formatDate, todayISO } from '../lib/format'
import Header from './Header'
import StatCard from './StatCard'
import MonthCard from './MonthCard'
import MonthDetail from './MonthDetail'
import CategoriesPanel from './CategoriesPanel'
import { useCategoryData } from '../lib/useCategoryData'
import SplitModal from './SplitModal'
import SharesPanel from './SharesPanel'
import DebtsPanel from './DebtsPanel'
import { VIEW_TITLE, useViewRoute } from '../lib/routes'
import AnalysisPanel from './AnalysisPanel'
import { analyze } from '../lib/insights'
import { useCategories } from '../lib/categories'
import { BottomNav, Sidebar, type View } from './AppNav'
import SettleModal from './SettleModal'
import { useDebts } from '../lib/useDebts'
import { useItems } from '../lib/useItems'
import { deletePreset, loadPresets, mostUsedPair, savePreset, suggestTransfer } from '../lib/transfers'
import type { TransferPreset } from '../types'
import { saveItems } from '../lib/items'
import { addDebt, applySettlement, planSettlement, removeDebt, setDebtPaid, settleOffers, undoSettlement } from '../lib/debts'
import InstallmentModal from './InstallmentModal'
import BillsPanel from './BillsPanel'
import IncomesBlock from './IncomesBlock'
import IncomeTemplatesPanel from './IncomeTemplatesPanel'
import CashflowCard from './CashflowCard'
import { computeCashflow, contasBridge } from '../lib/cashflow'
import { estimatedBalance } from '../lib/yield'
import { useCashflowSources } from '../lib/useCashflow'
import { monthIncomeItems, templateAppliesToMonth, type IncomeItem } from '../lib/incomes'
import ImportStatementModal from './ImportStatementModal'
import PayBoletoModal from './PayBoletoModal'
import { cardDueDate, findDebitAccount } from '../lib/cards'
import ReorganizeCardModal, { findMisplaced } from './ReorganizeCardModal'
import MonthComparison from './MonthComparison'
import InstallmentsPanel from './InstallmentsPanel'
import EmergencyCard from './EmergencyCard'
import RulesPanel from './RulesPanel'
import FixedExpensesPanel from './FixedExpensesPanel'
import SavingsPanel from './SavingsPanel'
import CardsPanel from './CardsPanel'
import CardModal from './CardModal'
import InvoicesPanel from './InvoicesPanel'
import PayInvoiceModal from './PayInvoiceModal'
import BudgetsPanel from './BudgetsPanel'
// gráficos (recharts) carregam sob demanda: a primeira tela abre mais rápido
const BreakdownChart = lazy(() => import('./BreakdownChart'))
const SummaryChart = lazy(() => import('./SummaryChart'))
const CommitmentChart = lazy(() => import('./CommitmentChart'))
const PatrimonyHistoryChart = lazy(() => import('./PatrimonyHistoryChart'))
import RecurringPanel from './RecurringPanel'
import RecurringBlock from './RecurringBlock'
import SearchPanel from './SearchPanel'
import TransferModal from './TransferModal'
import NewSavingsAccountModal from './NewSavingsAccountModal'
import SavingsDetailModal from './SavingsDetailModal'
import PatrimonyCard from './PatrimonyCard'
import QuickSummary from './QuickSummary'
import QuickAdd from './QuickAdd'
import InsightsExtras from './InsightsExtras'
import InstallmentsEndCard from './InstallmentsEndCard'
import NoticeModal from './NoticeModal'
import MoneyInput from './MoneyInput'
import Toast from './Toast'
import ConfirmDialog from './ConfirmDialog'

export default function Dashboard() {
  const { user } = useAuth()
  const [year, setYear] = useState(new Date().getFullYear())
  const [view, goView] = useViewRoute()
  const [month, setMonth] = useState(new Date().getMonth() + 1)
  const [cardModal, setCardModal] = useState<{ card?: Card } | null>(null)
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null)
  const [transferOpen, setTransferOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [boletoTarget, setBoletoTarget] = useState<
    { kind: 'tx'; tx: Transaction } | { kind: 'fixed'; f: FixedExpense; month: number } | null
  >(null)
  const [reorganizeOpen, setReorganizeOpen] = useState(false)
  const [remindersOn, setRemindersOn] = useState(remindersEnabled())
  const [installmentOpen, setInstallmentOpen] = useState(false)
  const [noticeOpen, setNoticeOpen] = useState(false)
  useEffect(() => {
    document.title = `${VIEW_TITLE[view]} · Planilha de Gastos`
  }, [view])
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)
  const [confirmState, setConfirmState] = useState<{
    title: string
    message: string
    danger?: boolean
    confirmLabel?: string
    onConfirm: () => void
  } | null>(null)
  const data = useYearData(DEMO ? 'demo' : user!.id, year)
  // lançamentos geram retiradas nas contas e consomem limite dos cartões: recarrega junto
  const savings = useSavings(DEMO ? 'demo' : user!.id, data.transactions)
  const categoriesApi = useCategoryData(DEMO ? 'demo' : user!.id, () => void data.reload())
  // partes de gastos fixos aparecem até o mês em tela (na aba Ano, até o mês de hoje)
  const sharesUpToKey = useMemo(() => {
    const now = new Date()
    return view === 'month' ? year * 12 + (month - 1) : now.getFullYear() * 12 + now.getMonth()
  }, [view, year, month])
  const shares = useShares(DEMO ? 'demo' : user!.id, data.transactions, data.fixedExpenses, sharesUpToKey)
  const [monthAccountsOpen, setMonthAccountsOpen] = useState(false)
  const [balanceOpen, toggleBalance] = useCollapsed('mes-saldo', false)
  const debts = useDebts(DEMO ? 'demo' : user!.id)
  const txItems = useItems(DEMO ? 'demo' : user!.id, [data.transactions])
  const [settlePerson, setSettlePerson] = useState<string | null>(null)
  const settleOffersMap = useMemo(() => settleOffers(shares.shares, debts.debts), [shares.shares, debts.debts])
  const [splitTarget, setSplitTarget] = useState<Transaction | null>(null)
  const [fixedSplitTarget, setFixedSplitTarget] = useState<FixedExpense | null>(null)
  const cards = useCards(DEMO ? 'demo' : user!.id, data.fixedExpenses, [
    data.transactions,
    data.fixedStatus,
  ])
  const budgets = useBudgets(DEMO ? 'demo' : user!.id)
  const recurring = useRecurring(DEMO ? 'demo' : user!.id)
  const commitments = useCommitments(DEMO ? 'demo' : user!.id, [data.transactions])
  const invoices = useMemo(
    () => buildInvoices(cards.cards, cards.pendingTx, cards.pendingFixed, new Date()),
    [cards.cards, cards.pendingTx, cards.pendingFixed],
  )
  // faturas pagas que vencem no mês em tela, pra poder desfazer um pagamento feito sem querer
  // mês das faturas em tela: o selecionado na aba Mês; na aba Ano, o mês de hoje
  const invoiceYM = useMemo(() => {
    const now = new Date()
    return view === 'month' ? { y: year, m: month } : { y: now.getFullYear(), m: now.getMonth() + 1 }
  }, [view, year, month])
  // na aba Cartões aparecem todas as faturas em aberto (de qualquer mês) e as pagas dos últimos meses
  const allInvoices = view === 'cards'
  const paidInvoices = useMemo(() => {
    const now = new Date()
    const key = invoiceYM.y * 12 + (invoiceYM.m - 1)
    const paidTx = data.transactions.filter((t) => t.card_id && t.paid)
    return buildInvoices(cards.cards, paidTx, cards.paidFixedList, now)
      .filter((i) => {
        const k = invoiceMonthKey(i, now)
        return allInvoices ? k >= now.getFullYear() * 12 + now.getMonth() - 2 : k === key
      })
      .reverse()
  }, [cards.cards, cards.paidFixedList, data.transactions, invoiceYM, allInvoices])
  // o que está em aberto é visto pela data de hoje, não pelo ano em tela (senão some na virada do ano)
  const open = useOpenBills(DEMO ? 'demo' : user!.id, [data.transactions, data.fixedStatus])
  const openFixed = useMemo(
    () => (open.ready ? openFixedBills(data.fixedExpenses, open.paidFixed) : []),
    [data.fixedExpenses, open],
  )
  const fixedBills = useMemo(
    () => openFixed.flatMap((f) => (f.date ? [{ name: f.name, amount: f.amount, date: f.date }] : [])),
    [openFixed],
  )
  useDueReminders(remindersOn, open.bills, invoices, fixedBills)
  // fixos atrasados de meses anteriores também saem do previsto (os do mês atual já entram por ele)
  const lateFixedTotal = useMemo(() => {
    const now = new Date()
    const nowKey = now.getFullYear() * 12 + now.getMonth() + 1
    return openFixed.filter((f) => f.late && f.year * 12 + f.month < nowKey).reduce((s, f) => s + f.amount, 0)
  }, [openFixed])
  const misplaced = useMemo(
    () => findMisplaced(cards.pendingTx, cards.cards),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cards.pendingTx, cards.cards, cards.invoiceBasis],
  )
  const cardsOverLimit = cards.cards.filter((c) => {
    const limit = Number(c.credit_limit)
    return limit > 0 && (cards.usedOf(c.id) / limit) * 100 >= cards.alertPct
  })
  const notices = useNotices(DEMO ? 'demo' : user!.id)
  const cashSources = useCashflowSources(DEMO ? 'demo' : user!.id, [
    data.transactions,
    data.extraIncomes,
    data.fixedStatus,
  ])
  const rules = useRules(DEMO ? 'demo' : user!.id)
  const plans = useInstallments(DEMO ? 'demo' : user!.id, [data.transactions])
  // atalho "Lançar gasto" do celular (/?novo=1): abre a tela de lançamento rápido
  const [quickOpen, setQuickOpen] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('novo'),
  )
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('novo'))
      window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [])
  const [newSavingsOpen, setNewSavingsOpen] = useState(false)
  const [openSavingsAccountId, setOpenSavingsAccountId] = useState<string | null>(null)
  const openSavingsAccount = openSavingsAccountId
    ? savings.accounts.find((a) => a.id === openSavingsAccountId) ?? null
    : null

  const knownBanks = useMemo(() => {
    const set = new Set(COMMON_BANKS)
    for (const t of data.transactions) if (t.bank) set.add(t.bank)
    for (const c of cards.cards) if (c.bank) set.add(c.bank)
    return [...set].sort()
  }, [data.transactions, cards.cards])

  const thisYear = new Date().getFullYear()
  const thisMonth = new Date().getMonth() + 1
  const currentMonth = thisYear === year ? thisMonth : null
  // Painel "Contas a pagar": mostra até o mês corrente (ano atual), o ano todo
  // (anos passados) ou nada (anos futuros). Parcelas de meses à frente ficam de fora.
  const billsThroughMonth = year < thisYear ? 12 : year > thisYear ? 0 : thisMonth
  // Gastos fixos "a pagar" no painel: só o mês corrente (ano atual) ou todos (anos passados)
  const fixedMonths =
    year < thisYear
      ? Array.from({ length: 12 }, (_, i) => i + 1)
      : year > thisYear
        ? []
        : Array.from({ length: thisMonth }, (_, i) => i + 1)

  const selected = data.summaries.find((s) => s.month === month) ?? null
  const isCurrentMonthView = year === thisYear && month === thisMonth
  // saldo do card: contas + caixinhas (padrão) ou só contas; a escolha fica neste navegador
  const [withCaixinhas, setWithCaixinhasState] = useState(() => {
    try {
      return localStorage.getItem('saldo-caixinhas') !== 'off'
    } catch {
      return true
    }
  })
  function setWithCaixinhas(v: boolean) {
    setWithCaixinhasState(v)
    try {
      localStorage.setItem('saldo-caixinhas', v ? 'on' : 'off')
    } catch {
      // sem armazenamento: vale só nesta sessão
    }
  }
  const caixinhas = useMemo(() => savings.accounts.filter((a) => a.kind === 'caixinha'), [savings.accounts])
  // valor das caixinhas numa data, com o rendimento estimado até ela (o mesmo cálculo do card da caixinha)
  const caixinhasAt = useCallback(
    (dateISO: string, yieldUntil?: string) =>
      caixinhas.reduce(
        (s, a) =>
          s +
          estimatedBalance(
            savings.movements.filter((m) => m.account_id === a.id && m.occurred_on.slice(0, 10) <= dateISO),
            savings.cdiRate,
            a.cdi_percent ?? null,
            yieldUntil ?? dateISO,
          ).balance,
        0,
      ),
    [caixinhas, savings.movements, savings.cdiRate],
  )
  // o que ainda falta receber e pagar até dezembro do ano atual (sempre com as caixinhas: é o patrimônio todo)
  const yearEndDelta = useMemo(() => {
    const f = computeCashflow({
      year: thisYear,
      month: 12,
      now: new Date(),
      accounts: savings.accounts,
      movements: savings.movements,
      unpaidTx: cashSources.unpaidTx,
      incomeRows: cashSources.incomeRows,
      templates: data.incomeTemplates,
      fixedExpenses: data.fixedExpenses,
      paidFixedNow: cashSources.paidFixedNow,
      overdueFixed: lateFixedTotal,
      unpaidDebts: debts.debts.filter((d) => !d.paid),
    })
    return f.expected - f.balance
  }, [thisYear, savings.accounts, savings.movements, cashSources, data.incomeTemplates, data.fixedExpenses, debts.debts, lateFixedTotal])

  // atalhos de transferência e sugestão do quanto guardar
  const [transferPresets, setTransferPresets] = useState<TransferPreset[]>([])
  const reloadPresets = useCallback(async () => setTransferPresets(await loadPresets(DEMO ? 'demo' : user!.id)), [user])
  useEffect(() => {
    void reloadPresets()
  }, [reloadPresets])
  const monthEndContas = useMemo(
    () =>
      computeCashflow({
        year: thisYear,
        month: thisMonth,
        now: new Date(),
        accounts: savings.accounts,
        movements: savings.movements,
        unpaidTx: cashSources.unpaidTx,
        incomeRows: cashSources.incomeRows,
        templates: data.incomeTemplates,
        fixedExpenses: data.fixedExpenses,
        paidFixedNow: cashSources.paidFixedNow,
        overdueFixed: lateFixedTotal,
        unpaidDebts: debts.debts.filter((d) => !d.paid),
      }).expected,
    [thisYear, thisMonth, savings.accounts, savings.movements, cashSources, data.incomeTemplates, data.fixedExpenses, debts.debts, lateFixedTotal],
  )
  // média do gasto variável dos últimos (até 3) meses já fechados do ano
  const avgVariable = useMemo(() => {
    const past = data.summaries.filter((s) => year === thisYear && s.month < thisMonth && s.variableTotal > 0).slice(-3)
    return past.length ? past.reduce((t, s) => t + s.variableTotal, 0) / past.length : 0
  }, [data.summaries, year, thisYear, thisMonth])
  const transferPair = useMemo(() => mostUsedPair(savings.movements), [savings.movements])
  const suggestFor = useCallback(
    (fromId: string, toId: string) =>
      suggestTransfer({
        from: savings.accounts.find((a) => a.id === fromId),
        to: savings.accounts.find((a) => a.id === toId),
        fromBalance: savings.balanceOf(fromId),
        toBalance: savings.balanceOf(toId),
        monthEndForecast: monthEndContas,
        reserve: data.lowBalanceAlert,
        avgDailySpend: avgVariable,
      }),
    [savings.accounts, savings.balanceOf, monthEndContas, data.lowBalanceAlert, avgVariable],
  )

  const cashflow = useMemo(
    () =>
      computeCashflow({
        year,
        month,
        now: new Date(),
        accounts: savings.accounts,
        movements: savings.movements,
        unpaidTx: cashSources.unpaidTx,
        incomeRows: cashSources.incomeRows,
        templates: data.incomeTemplates,
        fixedExpenses: data.fixedExpenses,
        paidFixedNow: cashSources.paidFixedNow,
        overdueFixed: lateFixedTotal,
        unpaidDebts: debts.debts.filter((d) => !d.paid),
        caixinhasAt: withCaixinhas && caixinhas.length > 0 ? caixinhasAt : undefined,
      }),
    [
      year,
      month,
      savings.accounts,
      savings.movements,
      cashSources,
      data.incomeTemplates,
      data.fixedExpenses,
      debts.debts,
      lateFixedTotal,
      withCaixinhas,
      caixinhas,
      caixinhasAt,
    ],
  )

  const bridge = useMemo(
    () => contasBridge(savings.accounts, savings.movements, year, month),
    [savings.accounts, savings.movements, year, month],
  )

  function navigateMonth(delta: -1 | 1) {
    const m = month + delta
    if (m < 1) {
      setYear(year - 1)
      setMonth(12)
    } else if (m > 12) {
      setYear(year + 1)
      setMonth(1)
    } else setMonth(m)
  }

  const today = todayISO()
  const overdue = open.bills.filter((t) => t.due_date != null && t.due_date < today)
  const overdueFixed = openFixed.filter((f) => f.late)
  const overdueCount = overdue.length + overdueFixed.length
  const overdueTotal =
    overdue.reduce((s, t) => s + Number(t.amount), 0) + overdueFixed.reduce((s, f) => s + f.amount, 0)
  // o painel "Contas a pagar" é por ano: se há atraso no ano atual vai pra ele; senão, pro mais antigo
  const overdueYears = [...overdue, ...overdueFixed].map((i) => i.year)
  const overdueYear = overdueYears.includes(thisYear) ? thisYear : Math.min(...overdueYears)
  const olderOverdue = overdueYears.filter((y) => y < overdueYear || (overdueYear === thisYear && y < thisYear))
  function openOverdue(targetYear: number) {
    setYear(targetYear)
    // "Contas a pagar" só existe na aba Ano: vai pra ela e rola até o painel (espera o ano carregar)
    goView('year')
    let tries = 0
    const scroll = () => {
      const el = document.getElementById('contas-a-pagar')
      if (el) el.scrollIntoView({ block: 'start' })
      if (tries++ < 8) window.setTimeout(scroll, 150)
    }
    window.setTimeout(scroll, 150)
  }

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  function showToast(message: string, undo?: () => void) {
    window.clearTimeout(toastTimer.current)
    setToast({ message, undo })
    toastTimer.current = window.setTimeout(() => setToast(null), 6000)
  }

  async function toggleReminders() {
    if (remindersOn) {
      disableReminders()
      setRemindersOn(false)
      showToast('Lembretes desativados.')
      return
    }
    const ok = await enableReminders()
    setRemindersOn(ok)
    showToast(
      ok
        ? 'Lembretes ativados: aviso quando algo vencer amanhã ou hoje.'
        : 'Não consegui ativar: permita notificações nas configurações do navegador.',
    )
  }

  type TxPatch = Parameters<typeof data.updateTransaction>[1]
  type FixedPatch = Parameters<typeof data.updateFixed>[1]

  /** Guarda os valores antigos dos campos alterados pra poder desfazer. */
  function snapshot(prev: object, patch: object): Record<string, unknown> {
    const old: Record<string, unknown> = {}
    for (const k of Object.keys(patch)) old[k] = (prev as Record<string, unknown>)[k]
    return old
  }

  async function updateTransactionUndo(id: string, patch: TxPatch) {
    const prev = data.transactions.find((t) => t.id === id)
    await data.updateTransaction(id, patch)
    if (!prev) return
    const old = snapshot(prev, patch) as TxPatch
    showToast('Lançamento atualizado.', async () => {
      await data.updateTransaction(id, old)
      setToast(null)
    })
  }

  /** Edita a parcela e leva a mesma mudança às seguintes do parcelamento. */
  async function updateFollowingUndo(id: string, patch: TxPatch) {
    const base = data.transactions.find((t) => t.id === id)
    if (!base) return
    const old = snapshot(base, patch) as TxPatch
    const { count, undo } = await data.updateFollowing(base, patch)
    await data.updateTransaction(id, patch)
    showToast(
      count > 0
        ? `Parcela e mais ${count} ${count === 1 ? 'seguinte atualizada' : 'seguintes atualizadas'}.`
        : 'Parcela atualizada (não há parcelas seguintes).',
      async () => {
        await data.applyPatches([{ id, patch: old }, ...undo])
        setToast(null)
      },
    )
  }

  async function setPaidUndo(id: string, paid: boolean) {
    await data.setPaid(id, paid)
    showToast(paid ? 'Marcado como pago.' : 'Marcado como a pagar.', async () => {
      await data.setPaid(id, !paid)
      setToast(null)
    })
  }

  async function setPaidManyUndo(ids: string[], paid: boolean) {
    // só mexe no que realmente muda, pra o "Desfazer" não alterar o que já estava assim
    const changed = data.transactions.filter((t) => ids.includes(t.id) && t.paid !== paid).map((t) => t.id)
    if (changed.length === 0) return
    await data.setPaidMany(changed, paid)
    showToast(
      `${changed.length} ${changed.length === 1 ? 'lançamento marcado' : 'lançamentos marcados'} como ${paid ? 'pagos' : 'a pagar'}.`,
      async () => {
        await data.setPaidMany(changed, !paid)
        setToast(null)
      },
    )
  }

  async function receiveIncome(item: IncomeItem, amount: number, accountId: string | null) {
    const today = todayISO()
    if (item.id) {
      await data.updateIncome(item.id, {
        received: true,
        received_on: today,
        amount,
        account_id: accountId,
      })
    } else {
      await data.addIncome(month, item.description, amount, {
        received: true,
        accountId,
        day: item.day,
        templateId: item.templateId,
      })
    }
    showToast(`${item.description}: ${formatBRL(amount)} recebido${accountId ? ' e somado na conta' : ''}.`)
  }

  async function unreceiveIncome(item: IncomeItem) {
    if (!item.id) return
    if (item.templateId) await data.removeIncome(item.id)
    else await data.updateIncome(item.id, { received: false, received_on: null })
  }

  async function updateFixedUndo(id: string, patch: FixedPatch) {
    const prev = data.fixedExpenses.find((f) => f.id === id)
    await data.updateFixed(id, patch)
    if (!prev) return
    const old = snapshot(prev, patch) as FixedPatch
    showToast('Gasto fixo atualizado.', async () => {
      await data.updateFixed(id, old)
      setToast(null)
    })
  }

  async function changeFixedAmount(id: string, amount: number, y: number, m: number, scope: AmountScope) {
    await data.changeFixedAmount(id, amount, y, m, scope)
    await shares.reload()
    const mm = `${String(m).padStart(2, '0')}/${y}`
    showToast(
      scope === 'only'
        ? `Valor de ${formatBRL(amount)} só em ${mm}.`
        : scope === 'from'
          ? `Valor de ${formatBRL(amount)} de ${mm} em diante; meses anteriores intactos.`
          : `Valor de ${formatBRL(amount)} em todos os meses.`,
    )
  }

  async function saveFixedSplit(f: FixedExpense, people: SplitPerson[], since?: string) {
    const uid = DEMO ? 'demo' : user!.id
    const now = new Date()
    const [sy, sm] = (since || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`).split('-').map(Number)
    await applyFixedSplit(uid, f, people, { year: sy, month: sm })
    await refreshChangeMyAmounts(uid, f.id)
    await data.reload()
    await shares.reload()
    showToast(people.length ? 'Divisão do gasto fixo salva.' : 'Divisão do gasto fixo removida.')
  }

  async function saveSplit(tx: Transaction, people: SplitPerson[], all: boolean) {
    const uid = DEMO ? 'demo' : user!.id
    const txs = all && tx.group_id ? await groupTransactions(uid, tx.group_id) : [tx]
    await applySplit(uid, txs, tx, people)
    await data.reload()
    showToast(people.length ? 'Divisão salva.' : 'Divisão removida.')
  }

  async function confirmBoleto(accountId: string | null, paidOn: string) {
    const target = boletoTarget
    if (!target) return
    if (target.kind === 'tx') {
      const tx = target.tx
      const prev = { paid: tx.paid, debit_account_id: tx.debit_account_id, paid_on: tx.paid_on }
      await data.updateTransaction(tx.id, { paid: true, debit_account_id: accountId, paid_on: paidOn })
      showToast(
        `Boleto "${tx.description}" pago${accountId ? ' e descontado da conta' : ''}.`,
        async () => {
          await data.updateTransaction(tx.id, prev)
          setToast(null)
        },
      )
    } else {
      const { f, month: m } = target
      await data.setFixedPaid(f.id, m, true, { accountId, paidOn })
      showToast(`Boleto "${f.name}" pago${accountId ? ' e descontado da conta' : ''}.`, async () => {
        await data.setFixedPaid(f.id, m, false)
        setToast(null)
      })
    }
  }

  async function handlePayInvoice(inv: Invoice, accountId: string | null) {
    const txIds = inv.txs.map((t) => t.id)
    const fixedIds = inv.fixed.map((f) => ({ id: f.id, fy: f.fy, fm: f.fm }))
    await data.setPaidMany(txIds, true)
    await cards.payFixed(fixedIds)
    let movementId: string | null = null
    if (accountId) {
      movementId = await savings.addMovement({
        account_id: accountId,
        amount: inv.total,
        kind: 'retirada',
        occurred_on: todayISO(),
        note: `Fatura ${inv.card.name} (vence ${formatDate(inv.dueDate)})`,
      })
    }
    await data.reload()
    await cards.reload()
    showToast(`Fatura de ${inv.card.name} paga: ${formatBRL(inv.total)}.`, async () => {
      await data.setPaidMany(txIds, false)
      await cards.payFixed(fixedIds, false)
      if (movementId) await savings.removeMovement(movementId)
      await data.reload()
      await cards.reload()
      setToast(null)
    })
  }

  /** Volta uma fatura paga pra "a pagar" e devolve à conta o valor que saiu quando ela foi paga. */
  function handleUnpayInvoice(inv: Invoice) {
    const note = `Fatura ${inv.card.name} (vence ${formatDate(inv.dueDate)})`
    const moves = savings.movements.filter((m) => m.kind === 'retirada' && m.note === note)
    const refund = moves.reduce((s, m) => s + Number(m.amount), 0)
    setConfirmState({
      title: 'Desfazer pagamento da fatura?',
      message: `A fatura de ${inv.card.name} (${formatBRL(inv.total)}) volta para "a pagar".${
        moves.length > 0
          ? ` ${formatBRL(refund)} voltam para o saldo da conta de onde saiu.`
          : ' Não achei uma retirada de conta ligada a ela, então nenhum saldo muda.'
      }`,
      confirmLabel: 'Desfazer pagamento',
      danger: false,
      onConfirm: async () => {
        setConfirmState(null)
        await data.setPaidMany(inv.txs.map((t) => t.id), false)
        await cards.payFixed(inv.fixed.map((f) => ({ id: f.id, fy: f.fy, fm: f.fm })), false)
        for (const m of moves) await savings.removeMovement(m.id)
        await data.reload()
        await cards.reload()
        showToast(`Pagamento da fatura de ${inv.card.name} desfeito.`)
      },
    })
  }

  function handleDeleteTransaction(tx: Transaction) {
    if (tx.group_id) {
      const n = data.transactions.filter((x) => x.group_id === tx.group_id).length
      setConfirmState({
        title: 'Apagar parcelamento?',
        message: `"${tx.description}" faz parte de um parcelamento. Isso apaga todas as ${n} parcelas deste ano.`,
        danger: true,
        confirmLabel: 'Apagar todas',
        onConfirm: async () => {
          setConfirmState(null)
          await data.removeTransaction(tx.id, tx.group_id)
          showToast('Parcelamento removido.')
        },
      })
      return
    }
    void (async () => {
      await data.removeTransaction(tx.id)
      showToast('Lançamento excluído.', async () => {
        await data.restoreTransaction(tx)
        setToast(null)
      })
    })()
  }

  // renda prevista de qualquer mês: no ano em tela vem do resumo (receitas fixas, extras, salário do mês);
  // em outros anos, das receitas fixas (ou do salário padrão, sem receitas fixas)
  const incomeOf = useCallback(
    (y: number, m: number) => {
      if (y === year) return data.summaries.find((s) => s.month === m)?.salary ?? 0
      if (data.usingIncomeTemplates)
        return data.incomeTemplates
          .filter((t) => templateAppliesToMonth(t, y, m))
          .reduce((s, t) => s + Number(t.amount), 0)
      return data.defaultSalary
    },
    [year, data.summaries, data.usingIncomeTemplates, data.incomeTemplates, data.defaultSalary],
  )
  const chartFallback = <div className="card h-64 animate-pulse bg-slate-900/40" />
  const fixedNow = fixedForMonth(data.fixedExpenses, thisYear, thisMonth)
    .reduce((s, f) => s + Number(f.amount), 0)

  const patrimonyEl = (
        <PatrimonyCard
          contas={savings.patrimonyTotals.contas}
          caixinhas={savings.patrimonyTotals.caixinhas}
          investimentos={savings.patrimonyTotals.investimentos}
          forecastDelta={yearEndDelta}
          endLabel={`dez/${thisYear}`}
        />
  )
  // gráficos do mês (ficam no Resumo, seguem o mês em tela) e do ano (aba Ano)
  const monthChartsEl = (
    <Suspense fallback={chartFallback}>
      <BreakdownChart
        kind="category"
        year={year}
        transactions={data.transactions}
        fixedExpenses={data.fixedExpenses}
        cards={cards.cards}
        month={month}
      />
      <BreakdownChart
        kind="payment"
        year={year}
        transactions={data.transactions}
        fixedExpenses={data.fixedExpenses}
        cards={cards.cards}
        month={month}
      />
    </Suspense>
  )
  const chartsEl = (
    <Suspense fallback={chartFallback}>
      <BreakdownChart
        kind="category"
        year={year}
        transactions={data.transactions}
        fixedExpenses={data.fixedExpenses}
        cards={cards.cards}
        month={null}
      />
      <BreakdownChart
        kind="payment"
        year={year}
        transactions={data.transactions}
        fixedExpenses={data.fixedExpenses}
        cards={cards.cards}
        month={null}
      />
      <SummaryChart year={year} summaries={data.summaries} />
    </Suspense>
  )
  const installmentsEl = <InstallmentsPanel plans={plans} cards={cards.cards} />
  const savingsEl = (
        <SavingsPanel
          accounts={savings.accounts}
          balanceOf={savings.balanceOf}
          yieldOf={savings.yieldOf}
          cdiRate={savings.cdiRate}
          onSetCdiRate={(v) => void savings.setCdiRate(v)}
          totals={savings.totals}
          loading={savings.loading}
          onNew={() => setNewSavingsOpen(true)}
          onTransfer={() => setTransferOpen(true)}
          onOpen={(a) => setOpenSavingsAccountId(a.id)}
        />
  )
  const cardsEl = (
        <CardsPanel
          cards={cards.cards}
          loading={cards.loading}
          usedOf={cards.usedOf}
          availableOf={cards.availableOf}
          alertPct={cards.alertPct}
          invoiceBasis={cards.invoiceBasis}
          onSetInvoiceBasis={(v) => void cards.setBasis(v)}
          onSetAlertPct={(v) => void cards.setAlertPct(v)}
          onNew={() => setCardModal({})}
          onEdit={(card) => setCardModal({ card })}
        />
  )
  const invoicesEl = (
        <InvoicesPanel
          year={invoiceYM.y}
          month={invoiceYM.m}
          allMonths={allInvoices}
          invoices={invoices}
          paidInvoices={paidInvoices}
          onUnpay={handleUnpayInvoice}
          hasCards={cards.cards.length > 0}
          onPay={(inv) => setPayInvoice(inv)}
          onImport={() => setImportOpen(true)}
          misplacedCount={misplaced.length}
          onReorganize={() => setReorganizeOpen(true)}
        />
  )

  // mudar de tela volta ao topo (a página é longa e cada tela tem seu próprio assunto)
  function changeView(v: View) {
    goView(v)
    window.scrollTo({ top: 0 })
  }
  const viewKey = year * 12 + (month - 1)
  // até o mês em tela: o que as pessoas ainda me devem e o que ainda devo a elas
  const owedToMe = shares.shares
    .filter((x) => !x.paid && x.year * 12 + (x.month - 1) <= viewKey)
    .reduce((t, x) => t + Number(x.amount), 0)
  const iOwe = debts.debts
    .filter((d) => !d.paid && d.year * 12 + (d.month - 1) <= viewKey)
    .reduce((t, d) => t + Number(d.amount), 0)
  const { parentOf } = useCategories()
  const analysis = useMemo(
    () =>
      analyze({
        year,
        month,
        summaries: data.summaries,
        transactions: data.transactions,
        fixedExpenses: data.fixedExpenses,
        budgets: budgets.budgets,
        lowBalance: data.lowBalanceAlert,
        cards: cards.cards.map((c) => ({
          name: c.name,
          used: cards.usedOf(c.id),
          limit: Number(c.credit_limit),
          alertPct: cards.alertPct,
        })),
        overdueCount,
        overdueTotal,
        commitments,
        parentOf,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [year, month, data.summaries, data.transactions, data.fixedExpenses, budgets.budgets, data.lowBalanceAlert, cards.cards, cards.pendingTx, cards.pendingFixed, overdueCount, overdueTotal, commitments, parentOf],
  )
  const upcoming = useMemo(
    () =>
      upcomingDue(
        open.bills,
        invoices,
        todayISO(),
        7,
        open.ready ? data.fixedExpenses : [],
        (id, y, m) => open.paidFixed.has(paidKey(id, y, m)),
      ),
    [open, invoices, data.fixedExpenses],
  )
  const patrimonyPoints = useMemo(
    () => patrimonyHistory(savings.accounts, savings.movements, savings.cdiRate, new Date()),
    [savings.accounts, savings.movements, savings.cdiRate],
  )
  const installmentsEndInfo = useMemo(() => installmentsEnd(commitments, new Date()), [commitments])
  const savedMonths = useMemo(
    () => savedByMonth(savings.accounts, savings.movements, year),
    [savings.accounts, savings.movements, year],
  )
  const savedYear = savedMonths.reduce((s, v) => s + v, 0)
  const topSpent = useMemo(
    () => topExpenses(data.transactions, data.fixedExpenses, year, month),
    [data.transactions, data.fixedExpenses, year, month],
  )
  const trendInfo = useMemo(
    () => categoryTrends(data.transactions, data.fixedExpenses, year, month, parentOf),
    [data.transactions, data.fixedExpenses, year, month, parentOf],
  )
  const subsInfo = useMemo(() => subscriptions(data.fixedExpenses, year, month), [data.fixedExpenses, year, month])
  const navBadges: Partial<Record<View, number>> = {
    insights: analysis.alerts.filter((i) => i.level === 'alert' || i.level === 'warn').length,
    people:
      shares.shares.filter((x) => !x.paid && x.year * 12 + (x.month - 1) <= viewKey).length +
      debts.debts.filter((d) => !d.paid && d.year * 12 + (d.month - 1) <= viewKey).length,
    cards: invoices.filter((i) => i.dueDate <= todayISO()).length,
  }
  const navActions = {
    remindersSupported,
    remindersOn,
    onToggleReminders: () => void toggleReminders(),
    onNotice: () => setNoticeOpen(true),
    onInstallment: () => setInstallmentOpen(true),
  }

  return (
    <div className="min-h-screen">
      <Header
        year={year}
        onYearChange={setYear}
        loading={data.loading}
        onHome={() => {
          // início = Mês de hoje
          setYear(thisYear)
          setMonth(thisMonth)
          changeView('month')
        }}
      />

      <div className="mx-auto flex max-w-7xl gap-6 px-4 lg:px-6">
      <Sidebar view={view} onChange={changeView} badges={navBadges} actions={navActions} />

      <main className="min-w-0 flex-1 space-y-4 py-4 pb-28 sm:space-y-6 sm:py-6 lg:pb-8">
        {data.error && (
          <div className="card border-rose-800 bg-rose-950/40 p-4 text-sm text-rose-200">
            <p className="font-semibold">Não consegui carregar os dados.</p>
            <p className="mt-1 text-rose-300/80">{data.error}</p>
            <p className="mt-2 text-xs text-rose-300/60">
              Verifique se você rodou o <code>supabase/schema.sql</code> e se as variáveis
              VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY estão corretas.
            </p>
          </div>
        )}

        {view === 'month' && overdueCount > 0 && (
          <div className="rounded-2xl border border-rose-800 bg-rose-950/40 text-xs text-rose-100 sm:text-sm">
            <a
              href="#contas-a-pagar"
              onClick={(e) => {
                e.preventDefault()
                openOverdue(overdueYear)
              }}
              className="flex items-center justify-between gap-3 rounded-2xl px-3 py-2 transition hover:bg-rose-950/60 sm:px-4 sm:py-3"
            >
              <span className="font-semibold">
                ⚠️ {overdueCount} {overdueCount === 1 ? 'conta atrasada' : 'contas atrasadas'} —{' '}
                {formatBRL(overdueTotal)}
              </span>
              <span className="shrink-0 text-xs text-rose-300 underline">ver contas</span>
            </a>
            {olderOverdue.length > 0 && (
              <button
                type="button"
                className="w-full border-t border-rose-900/60 px-3 py-2 text-left text-xs text-rose-300 underline sm:px-4"
                onClick={() => openOverdue(Math.min(...olderOverdue))}
              >
                {olderOverdue.length} {olderOverdue.length === 1 ? 'é' : 'são'} de anos anteriores: ver em{' '}
                {Math.min(...olderOverdue)}
              </button>
            )}
          </div>
        )}

        {view === 'month' && cardsOverLimit.map((c) => {
          const used = cards.usedOf(c.id)
          return (
            <div
              key={c.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-amber-800 bg-amber-950/40 px-3 py-2 text-xs text-amber-100 sm:px-4 sm:py-3 sm:text-sm"
            >
              <span className="font-semibold">
                💳 {c.name}: {Math.round((used / Number(c.credit_limit)) * 100)}% do limite usado
                (disponível {formatBRL(cards.availableOf(c))})
              </span>
            </div>
          )
        })}

        {view === 'month' && notices.notices.length > 0 && (
          <div className="space-y-2">
            {notices.notices.map((n) => (
              <div
                key={n.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-sky-800 bg-sky-950/40 px-3 py-2 text-xs text-sky-100 sm:px-4 sm:py-3 sm:text-sm"
              >
                <span className="font-medium">📌 {n.text}</span>
                <button
                  className="shrink-0 text-xs text-sky-300 hover:text-sky-100"
                  onClick={() => void notices.removeNotice(n.id)}
                  title="Remover aviso"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        {view === 'month' && (
          <QuickSummary
            items={upcoming}
            days={7}
            contas={savings.patrimonyTotals.contas}
            caixinhas={savings.patrimonyTotals.caixinhas}
            investimentos={savings.patrimonyTotals.investimentos}
            forecastDelta={yearEndDelta}
            endLabel={`dez/${thisYear}`}
            onOpenCards={() => changeView('cards')}
            onOpenAccounts={() => changeView('accounts')}
          />
        )}

        {(view === 'accounts' || view === 'year') && patrimonyEl}

        {view === 'month' && selected && (
          <MonthDetail
            key={`${year}-${month}`}
            year={year}
            summary={selected}
            transactions={data.transactions}
            fixedExpenses={data.fixedExpenses}
            hasSalaryOverride={data.salaries.some((s) => s.month === selected.month)}
            knownBanks={knownBanks}
            cards={cards.cards}
            availableOf={cards.availableOf}
            savingsAccounts={savings.accounts}
            balanceOf={savings.balanceOf}
            isFixedPaid={data.isFixedPaid}
            onNavigate={navigateMonth}
            onCreateCard={cards.addCard}
            onSetMonthSalary={data.setMonthSalary}
            onSetFixedPaid={data.setFixedPaid}
            knownPeople={shares.people}
            sharesByTx={shares.byTx}
            fixedSharesByFixed={shares.byFixed}
            onSplitFixed={setFixedSplitTarget}
            onSplit={setSplitTarget}
            onAddTransaction={data.addTransaction}
            onAddInstallments={data.addInstallments}
            onInstallmentsAdded={(message) => showToast(message)}
            onSetPaid={setPaidUndo}
            onSetPaidMany={setPaidManyUndo}
            onPayBoleto={(tx) => setBoletoTarget({ kind: 'tx', tx })}
            onPayFixedBoleto={(f) => setBoletoTarget({ kind: 'fixed', f, month })}
            onPostpone={data.postponeTransaction}
            onUpdateTransaction={updateTransactionUndo}
            onUpdateFollowing={updateFollowingUndo}
            itemsByTx={txItems.byTx}
            onSaveItems={async (txId, items) => {
              await saveItems(DEMO ? 'demo' : user!.id, txId, items)
              await txItems.reload()
              showToast('Itens salvos.')
            }}
            onDeleteTransaction={handleDeleteTransaction}
            loadMonth={data.loadMonthTransactions}
            onCopyTransactions={data.copyTransactions}
            onCopied={(n) => showToast(`${n} lançamentos copiados do mês anterior.`)}
            onAddFixed={data.addFixed}
            onUpdateFixed={updateFixedUndo}
            onChangeFixedAmount={(id, amount, scope) => changeFixedAmount(id, amount, year, month, scope)}
            rules={rules.rules}
            onSaveRule={rules.save}
            onAddRecurring={recurring.add}
            onNotify={(message) => showToast(message)}
            usingIncomeTemplates={data.usingIncomeTemplates}
            balanceSlot={
              <>
                <button
                  type="button"
                  className="mb-4 flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-slate-800/30 px-3 py-2.5 text-left hover:bg-slate-800/50"
                  onClick={toggleBalance}
                  aria-expanded={balanceOpen}
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-300">
                    <span className="text-[10px] text-slate-400">{balanceOpen ? '▾' : '▸'}</span>
                    Saldo e contas
                  </span>
                  {savings.accounts.some((a) => a.kind === 'conta') && (
                    <span className="text-xs text-slate-400">
                      {cashflow.kind === 'past' ? 'terminou com ' : 'previsto no fim do mês '}
                      <strong className="tabular-nums text-slate-200">{formatBRL(cashflow.expected)}</strong>
                    </span>
                  )}
                </button>
                {balanceOpen && (
                  <>
                <CashflowCard
                  year={year}
                  month={month}
                  flow={cashflow}
                  bridge={bridge}
                  hasAccounts={savings.accounts.some((a) => a.kind === 'conta')}
                  hasCaixinhas={caixinhas.length > 0}
                  withCaixinhas={withCaixinhas}
                  onWithCaixinhas={setWithCaixinhas}
                />
                {savings.accounts.length > 0 && (
                  <div className="mb-4">
                    <button
                      type="button"
                      className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-slate-800/30 px-3 py-2 text-left hover:bg-slate-800/50"
                      onClick={() => setMonthAccountsOpen((v) => !v)}
                      aria-expanded={monthAccountsOpen}
                    >
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-300">
                        <span className="text-[10px] text-slate-400">{monthAccountsOpen ? '▾' : '▸'}</span>
                        Contas
                        {!isCurrentMonthView && (
                          <span className="rounded bg-slate-700/60 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                            saldo de hoje
                          </span>
                        )}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-400">
                        {savings.accounts.map((a) => (
                          <span key={a.id} className="whitespace-nowrap">
                            {a.name}{' '}
                            <span className="font-semibold text-slate-200 tabular-nums">
                              {formatBRL(savings.balanceOf(a.id))}
                            </span>
                          </span>
                        ))}
                      </span>
                    </button>
                    {monthAccountsOpen && <div className="mt-2">{savingsEl}</div>}
                  </div>
                )}
                  </>
                )}
              </>
            }
            launchSlot={
              <>
                <RecurringBlock
                  year={year}
                  month={month}
                  items={recurring.items}
                  transactions={data.transactions}
                  cards={cards.cards}
                  onLaunch={data.addTransaction}
              />
              <IncomesBlock
              items={monthIncomeItems(data.incomeTemplates, data.extraIncomes, year, month)}
              accounts={savings.accounts}
              onReceive={(item, amount, accountId) => receiveIncome(item, amount, accountId)}
              onUnreceive={unreceiveIncome}
              onSkip={async (item) => {
                // "pular": vira uma linha de valor 0 neste mês (a receita fixa continua nos outros)
                if (item.id) {
                  await data.updateIncome(item.id, { amount: 0, received: true, received_on: todayISO() })
                } else {
                  await data.addIncome(month, item.description, 0, {
                    received: true,
                    templateId: item.templateId,
                  })
                }
              }}
              onRemove={async (item) => {
                if (item.id) await data.removeIncome(item.id)
              }}
              onDeleteTemplate={async (item) => {
                if (!item.templateId) return
                await data.removeTemplate(item.templateId)
                showToast(`Receita fixa "${item.description}" excluída.`)
              }}
              onEdit={async (item, v, scope) => {
                if (scope === 'all' && item.templateId) {
                  await data.updateTemplate(item.templateId, {
                    name: v.description,
                    amount: v.amount,
                    day: v.day,
                    account_id: v.accountId,
                  })
                  showToast('Receita fixa atualizada em todos os meses.')
                } else if (item.id) {
                  await data.updateIncome(item.id, {
                    description: v.description,
                    amount: v.amount,
                    day: v.day,
                    account_id: v.accountId,
                    ...(item.received && v.receivedOn ? { received_on: v.receivedOn } : {}),
                  })
                } else {
                  // previsto de uma receita fixa: vira uma linha só deste mês, com os valores editados
                  await data.addIncome(month, v.description, v.amount, {
                    received: false,
                    accountId: v.accountId,
                    day: v.day,
                    templateId: item.templateId,
                  })
                }
              }}
              onAdd={async (description, amount, opts) => {
                if (opts.repeat) {
                  const tpl = await data.addTemplate({
                    name: description,
                    amount,
                    day: opts.day,
                    account_id: opts.accountId,
                    active: true,
                    start_year: year,
                    start_month: month,
                  })
                  if (opts.received) {
                    await data.addIncome(month, description, amount, {
                      received: true,
                      accountId: opts.accountId,
                      day: opts.day,
                      templateId: tpl.id,
                    })
                  }
                } else {
                  await data.addIncome(month, description, amount, {
                    received: opts.received,
                    accountId: opts.accountId,
                    day: opts.day,
                  })
                }
              }}
            />
              </>
            }
          >
            <BudgetsPanel
              year={year}
              month={month}
              transactions={data.transactions}
              fixedExpenses={data.fixedExpenses}
              budgets={budgets.budgets}
              onSetBudget={budgets.setBudget}
            />
            <MonthComparison
              year={year}
              month={month}
              transactions={data.transactions}
              fixedExpenses={data.fixedExpenses}
              loadMonth={data.loadMonthTransactions}
            />
            {monthChartsEl}
          </MonthDetail>
        )}

        {view === 'people' && (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              {(
                [
                  ['Me devem', owedToMe, 'text-emerald-300'],
                  ['Eu devo', iOwe, 'text-rose-300'],
                  ['Saldo entre nós', owedToMe - iOwe, owedToMe - iOwe >= 0 ? 'text-emerald-300' : 'text-rose-300'],
                ] as const
              ).map(([label, value, tone]) => (
                <div key={label} className="card px-2 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                  <p className={`text-sm font-bold tabular-nums sm:text-base ${tone}`}>{formatBRL(value)}</p>
                </div>
              ))}
            </div>
            <SharesPanel
              year={year}
              month={month}
              shares={shares.shares}
              accounts={savings.accounts.filter((a) => a.kind === 'conta')}
              onSetPaid={async (s, paid, accountId) => {
                await setSharePaid(DEMO ? 'demo' : user!.id, s, paid, accountId, todayISO())
                await shares.reload()
                await savings.reload()
                showToast(paid ? `${s.person_name} pagou ${formatBRL(Number(s.amount))}.` : 'Pagamento desmarcado.')
              }}
              offers={settleOffersMap}
              onSettle={setSettlePerson}
              people={shares.people}
              onAdd={async (p) => {
                await addLoanShares(DEMO ? 'demo' : user!.id, p)
                await shares.reload()
                showToast(`${p.person} te deve ${formatBRL(p.total)}.`)
              }}
              onRemove={async (s) => {
                setConfirmState({
                  title: 'Apagar este valor?',
                  message: `${s.person_name} deixa de te dever ${formatBRL(Number(s.amount))} (${s.description}).${
                    s.paid && s.account_id ? ' O depósito na conta também é removido.' : ''
                  }`,
                  danger: true,
                  confirmLabel: 'Apagar',
                  onConfirm: async () => {
                    setConfirmState(null)
                    await removeLoanShare(DEMO ? 'demo' : user!.id, s)
                    await shares.reload()
                    await savings.reload()
                    showToast('Valor removido.')
                  },
                })
              }}
            />
            <DebtsPanel
              year={year}
              month={month}
              debts={debts.debts}
              settlements={debts.settlements}
              accounts={savings.accounts.filter((a) => a.kind === 'conta')}
              people={shares.people}
              offers={settleOffersMap}
              onAdd={async (p) => {
                await addDebt(DEMO ? 'demo' : user!.id, p)
                await debts.reload()
                if (p.kind === 'purchase') await data.reload()
                showToast(`Dívida de ${formatBRL(p.total)} com ${p.person} registrada.`)
              }}
              onSetPaid={async (d, paid, accountId) => {
                await setDebtPaid(DEMO ? 'demo' : user!.id, d, paid, accountId, todayISO())
                await debts.reload()
                await savings.reload()
                showToast(paid ? `Você pagou ${formatBRL(Number(d.amount))} a ${d.person_name}.` : 'Pagamento desmarcado.')
              }}
              onRemove={async (d) => {
                setConfirmState({
                  title: 'Apagar esta parcela?',
                  message: `${d.description} (${formatBRL(Number(d.amount))}) com ${d.person_name}.${
                    d.transaction_id ? ' O gasto ligado a ela também é apagado.' : ''
                  }${d.paid && d.account_id ? ' A saída da conta também é removida.' : ''}`,
                  danger: true,
                  confirmLabel: 'Apagar',
                  onConfirm: async () => {
                    setConfirmState(null)
                    await removeDebt(DEMO ? 'demo' : user!.id, d)
                    await debts.reload()
                    await savings.reload()
                    if (d.transaction_id) await data.reload()
                    showToast('Parcela removida.')
                  },
                })
              }}
              onSettle={setSettlePerson}
              onUndoSettle={async (s) => {
                await undoSettlement(DEMO ? 'demo' : user!.id, s, shares.shares, debts.debts)
                await shares.reload()
                await debts.reload()
                showToast('Abatimento desfeito.')
              }}
            />
          </>
        )}

        {view === 'insights' && (
          <AnalysisPanel
            analysis={analysis}
            year={year}
            month={month}
            onNavigate={navigateMonth}
            onGo={(v) => changeView(v)}
          />
        )}

        {view === 'insights' && (
          <InsightsExtras
            year={year}
            month={month}
            income={analysis.income}
            spentMonth={analysis.spent}
            savedMonth={savedMonths[month - 1] ?? 0}
            savedYear={savedYear}
            incomeYear={data.annual.salary}
            top={topSpent}
            trends={trendInfo}
            subs={subsInfo}
            fixedExpenses={data.fixedExpenses}
            loadMonth={data.loadMonthTransactions}
          />
        )}

        {view === 'month' && invoicesEl}

        {view === 'cards' && (
          <>
            {invoicesEl}
            {installmentsEl}
            {cardsEl}
          </>
        )}

        {view === 'accounts' && savingsEl}

        {view === 'config' && (
          <>
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="card p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Salário padrão / mês
            </p>
            <MoneyInput
              value={data.defaultSalary}
              onCommit={(v) => void data.setDefaultSalary(v)}
              className="mt-2"
              ariaLabel="Salário padrão mensal"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              {data.usingIncomeTemplates
                ? 'Em desuso: você tem receitas fixas cadastradas.'
                : `Fixos: ${formatBRL(data.annual.fixedMonthly)}/mês`}
            </p>
          </div>
          <div className="card p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Alerta de sobra baixa
            </p>
            <MoneyInput
              value={data.lowBalanceAlert}
              onCommit={(v) => void data.setLowBalanceAlert(v)}
              className="mt-2"
              ariaLabel="Alerta de sobra baixa"
            />
            <p className="mt-1 text-[11px] text-slate-500">Sobra fica amarela abaixo desse valor</p>
          </div>
            </section>

            <CategoriesPanel api={categoriesApi} />

        <FixedExpensesPanel
          items={data.fixedExpenses.map((f) => fixedAt(f, thisYear, thisMonth))}
          monthLabel={`${String(thisMonth).padStart(2, '0')}/${thisYear}`}
          onChangeAmount={(id, amount, scope) => changeFixedAmount(id, amount, thisYear, thisMonth, scope)}
          cards={cards.cards}
          accounts={savings.accounts}
          knownBanks={knownBanks}
          onAdd={data.addFixed}
          onUpdate={updateFixedUndo}
          onRemove={data.removeFixed}
          sharesByFixed={shares.byFixed}
          onSplit={setFixedSplitTarget}
        />

        <IncomeTemplatesPanel
          templates={data.incomeTemplates}
          accounts={savings.accounts}
          onAdd={data.addTemplate}
          onUpdate={data.updateTemplate}
          onRemove={data.removeTemplate}
        />

        <RecurringPanel
          items={recurring.items}
          cards={cards.cards}
          knownBanks={knownBanks}
          onAdd={recurring.add}
          onUpdate={recurring.update}
          onRemove={recurring.remove}
        />

        <RulesPanel
          rules={rules.rules}
          knownBanks={knownBanks}
          onSave={rules.save}
          onRemove={rules.remove}
        />
          </>
        )}

        {view === 'search' && (
          <SearchPanel
            year={year}
            transactions={data.transactions}
            cards={cards.cards}
            onOpenMonth={(m) => {
              setMonth(m)
              goView('month')
              window.scrollTo({ top: 0 })
            }}
          />
        )}

        {view === 'year' && (
        <>
        {/* Resumo anual */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard
            label={`Renda ${year}`}
            value={data.annual.salary}
            tone="neutral"
            hint={data.annual.extra > 0 ? `inclui ${formatBRL(data.annual.extra)} extras` : undefined}
          />
          <StatCard label="Gasto no ano" value={data.annual.spent} tone="rose" />
          <StatCard
            label="Sobra no ano"
            value={data.annual.remaining}
            tone="auto"
            hint={data.annual.remaining >= 0 ? 'no azul 🎉' : 'no vermelho'}
          />
          <StatCard
            label="Guardado no ano"
            value={savedYear}
            tone="auto"
            hint={data.annual.salary > 0 ? `${Math.round((savedYear / data.annual.salary) * 100)}% da renda` : undefined}
          />
        </section>

        <h2 className="text-sm font-semibold text-slate-300">Meses de {year}</h2>

        {data.loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="card h-40 animate-pulse bg-slate-900/40" />
            ))}
          </div>
        ) : (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {data.summaries.map((s) => (
              <MonthCard
                key={s.month}
                summary={s}
                txCount={data.transactions.filter((t) => t.month === s.month).length}
                isCurrent={currentMonth === s.month}
                lowBalanceAlert={data.lowBalanceAlert}
                onOpen={() => {
                  setMonth(s.month)
                  goView('month')
                  window.scrollTo({ top: 0 })
                }}
              />
            ))}
          </section>
        )}

        <BillsPanel
          year={year}
          throughMonth={billsThroughMonth}
          fixedMonths={fixedMonths}
          transactions={data.transactions}
          fixedExpenses={data.fixedExpenses}
          isFixedPaid={data.isFixedPaid}
          onSetPaid={setPaidUndo}
          onPayBoleto={(tx) => setBoletoTarget({ kind: 'tx', tx })}
          onPayFixedBoleto={(f, m) => setBoletoTarget({ kind: 'fixed', f, month: m })}
          onSetFixedPaid={data.setFixedPaid}
          onPostpone={data.postponeTransaction}
          onDeleteTransaction={handleDeleteTransaction}
        />

        {chartsEl}

        <Suspense fallback={chartFallback}>
          <PatrimonyHistoryChart points={patrimonyPoints} />
        </Suspense>

        <Suspense fallback={chartFallback}>
          <CommitmentChart
            rows={commitments}
            fixedExpenses={data.fixedExpenses}
            incomeOf={incomeOf}
          />
        </Suspense>

        <InstallmentsEndCard data={installmentsEndInfo} />

        <EmergencyCard
          saved={savings.patrimonyTotals.caixinhas}
          fixedMonthly={fixedNow}
          targetMonths={savings.emergencyMonths}
          onSetTarget={(m) => void savings.setEmergencyMonths(m)}
        />

        </>
        )}
      </main>
      </div>

      <BottomNav view={view} onChange={changeView} badges={navBadges} actions={navActions} />

      {quickOpen && (
        <QuickAdd
          cards={cards.cards}
          accounts={savings.accounts}
          rules={rules.rules}
          onAdd={data.addTransaction}
          onClose={() => setQuickOpen(false)}
        />
      )}

      {noticeOpen && (
        <NoticeModal onClose={() => setNoticeOpen(false)} onAdd={notices.addNotice} />
      )}

      {installmentOpen && (
        <InstallmentModal
          year={year}
          knownBanks={knownBanks}
          cards={cards.cards}
          onClose={() => setInstallmentOpen(false)}
          onAdd={data.addInstallments}
          onAdded={(message) => showToast(message)}
        />
      )}

      {payInvoice && (
        <PayInvoiceModal
          invoice={payInvoice}
          accounts={savings.accounts}
          balanceOf={savings.balanceOf}
          onClose={() => setPayInvoice(null)}
          onConfirm={(accountId) => handlePayInvoice(payInvoice, accountId)}
        />
      )}

      {reorganizeOpen && (
        <ReorganizeCardModal
          items={misplaced}
          onClose={() => setReorganizeOpen(false)}
          onMove={async (moves) => {
            const back = moves.map((mv) => {
              const t = misplaced.find((i) => i.tx.id === mv.id)!.tx
              return { id: mv.id, year: t.year, month: t.month, due_date: t.due_date }
            })
            // o vencimento acompanha a fatura em que a compra cai
            const withDue = moves.map((mv) => {
              const t = misplaced.find((i) => i.tx.id === mv.id)!.tx
              const card = cards.cards.find((c) => c.id === t.card_id)
              return card ? { ...mv, due_date: cardDueDate(card, t.occurred_on) } : mv
            })
            await data.moveTransactions(withDue)
            showToast(
              `${moves.length} ${moves.length === 1 ? 'lançamento movido' : 'lançamentos movidos'} pro mês da fatura.`, async () => {
              await data.moveTransactions(back)
              setToast(null)
            })
          }}
        />
      )}

      {settlePerson && (() => {
        const plan = planSettlement(shares.shares, debts.debts, settlePerson)
        return (
          <SettleModal
            person={settlePerson}
            mine={shares.shares.filter((s) => s.person_name === settlePerson && !s.paid).reduce((t, s) => t + Number(s.amount), 0)}
            theirs={debts.debts.filter((d) => d.person_name === settlePerson && !d.paid).reduce((t, d) => t + Number(d.amount), 0)}
            amount={plan.amount}
            onClose={() => setSettlePerson(null)}
            onConfirm={async () => {
              const done = await applySettlement(DEMO ? 'demo' : user!.id, shares.shares, debts.debts, settlePerson)
              await shares.reload()
              await debts.reload()
              showToast(`Abatidos ${formatBRL(done)} com ${settlePerson}.`)
            }}
          />
        )
      })()}

      {fixedSplitTarget && (
        <SplitModal
          tx={{ description: fixedSplitTarget.name, amount: Number(fixedAt(fixedSplitTarget, thisYear, thisMonth).amount), group_id: null }}
          shares={(shares.byFixed.get(fixedSplitTarget.id) ?? []).map((s) => ({
            person_name: s.person_name,
            amount: s.amount,
          }))}
          since={(() => {
            const first = shares.byFixed.get(fixedSplitTarget.id)?.[0]
            if (first) return `${first.since_year}-${String(first.since_month).padStart(2, '0')}`
            const now = new Date()
            return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
          })()}
          knownPeople={shares.people}
          onClose={() => setFixedSplitTarget(null)}
          onSave={(people, _all, since) => saveFixedSplit(fixedSplitTarget, people, since)}
        />
      )}

      {splitTarget && (
        <SplitModal
          tx={splitTarget}
          shares={shares.byTx.get(splitTarget.id) ?? []}
          knownPeople={shares.people}
          onClose={() => setSplitTarget(null)}
          onSave={(people, all) => saveSplit(splitTarget, people, all)}
        />
      )}

      {boletoTarget && (
        <PayBoletoModal
          title={boletoTarget.kind === 'tx' ? boletoTarget.tx.description : boletoTarget.f.name}
          dueDate={boletoTarget.kind === 'tx' ? boletoTarget.tx.due_date : null}
          amount={Number(boletoTarget.kind === 'tx' ? boletoTarget.tx.amount : boletoTarget.f.amount)}
          accounts={savings.accounts.filter((a) => a.kind === 'conta')}
          balanceOf={savings.balanceOf}
          defaultAccountId={
            (boletoTarget.kind === 'fixed' ? boletoTarget.f.account_id : null) ??
            findDebitAccount(
              savings.accounts,
              boletoTarget.kind === 'tx' ? boletoTarget.tx.bank : boletoTarget.f.bank,
              'boleto',
            )?.id ??
            null
          }
          onClose={() => setBoletoTarget(null)}
          onConfirm={confirmBoleto}
        />
      )}

      {importOpen && (
        <ImportStatementModal
          cards={cards.cards}
          rules={rules.rules}
          existing={data.transactions}
          onClose={() => setImportOpen(false)}
          onImport={data.importTransactions}
          onDone={(n, y, m) => {
            // leva você pro mês da compra mais recente do arquivo
            setYear(y)
            setMonth(m)
            goView('month')
            window.scrollTo({ top: 0 })
            showToast(`${n} lançamentos importados (abrindo ${m.toString().padStart(2, '0')}/${y}).`)
          }}
        />
      )}

      {transferOpen && (
        <TransferModal
          accounts={savings.accounts}
          balanceOf={savings.balanceOf}
          onClose={() => setTransferOpen(false)}
          onTransfer={savings.transfer}
          presets={transferPresets}
          onSavePreset={async (p) => {
            await savePreset(DEMO ? 'demo' : user!.id, p)
            await reloadPresets()
            showToast('Atalho de transferência salvo.')
          }}
          onDeletePreset={async (id) => {
            await deletePreset(id)
            await reloadPresets()
          }}
          defaultPair={transferPair}
          suggest={suggestFor}
        />
      )}

      {cardModal && (
        <CardModal
          card={cardModal.card}
          knownBanks={knownBanks}
          onClose={() => setCardModal(null)}
          onSave={(c) =>
            cardModal.card ? cards.updateCard(cardModal.card.id, c) : cards.addCard(c)
          }
          onRemove={
            cardModal.card
              ? () => {
                  const target = cardModal.card!
                  setCardModal(null)
                  setConfirmState({
                    title: 'Excluir cartão?',
                    message: `"${target.name}" será removido. Os lançamentos feitos nele continuam, só perdem o vínculo com o cartão.`,
                    danger: true,
                    confirmLabel: 'Excluir',
                    onConfirm: async () => {
                      setConfirmState(null)
                      await cards.removeCard(target.id)
                      await data.reload()
                    },
                  })
                }
              : undefined
          }
        />
      )}

      {newSavingsOpen && (
        <NewSavingsAccountModal
          knownBanks={knownBanks}
          onClose={() => setNewSavingsOpen(false)}
          onCreate={savings.addAccount}
        />
      )}

      {openSavingsAccount && (
        <SavingsDetailModal
          account={openSavingsAccount}
          movements={savings.movements.filter((m) => m.account_id === openSavingsAccount.id)}
          balance={savings.balanceOf(openSavingsAccount.id)}
          yielded={savings.yieldOf(openSavingsAccount.id)}
          cdiRate={savings.cdiRate}
          onSetCdiPercent={savings.setCdiPercent}
          onSetGoal={savings.setGoal}
          onClose={() => setOpenSavingsAccountId(null)}
          onAddMovement={savings.addMovement}
          onRemoveMovement={savings.removeMovement}
          onRemoveAccount={savings.removeAccount}
          onSetIncludeInPatrimony={savings.setIncludeInPatrimony}
        />
      )}

      {toast && (
        <Toast
          message={toast.message}
          actionLabel={toast.undo ? 'Desfazer' : undefined}
          onAction={toast.undo}
          onClose={() => setToast(null)}
        />
      )}

      {confirmState && (
        <ConfirmDialog
          title={confirmState.title}
          message={confirmState.message}
          danger={confirmState.danger}
          confirmLabel={confirmState.confirmLabel}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}

      <footer className="mx-auto hidden max-w-6xl px-4 pb-8 pt-2 text-center text-[11px] text-slate-600 lg:block">
        Dados isolados por conta via Supabase Row Level Security.
      </footer>
    </div>
  )
}

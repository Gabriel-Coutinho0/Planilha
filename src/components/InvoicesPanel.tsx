import { useState } from 'react'
import { invoiceMonthKey, type Invoice } from '../lib/invoices'
import { MONTHS_SHORT, formatBRL, formatDate, todayISO } from '../lib/format'

interface Props {
  /** Mês em tela: mostra as faturas dele (e as atrasadas); as dos meses seguintes viram só um aviso. */
  year: number
  month: number
  /** Aba Cartões: mostra todas as faturas em aberto, sem filtrar pelo mês. */
  allMonths?: boolean
  invoices: Invoice[]
  /** Faturas já pagas (recentes), com a opção de desfazer o pagamento. */
  paidInvoices: Invoice[]
  onUnpay: (invoice: Invoice) => void
  hasCards: boolean
  onPay: (invoice: Invoice) => void
  onImport: () => void
  /** Quantas compras de cartão estão fora do mês da fatura em que caem. */
  misplacedCount: number
  onReorganize: () => void
}

function dueLabel(dueDate: string, today: string): { text: string; tone: string } {
  const a = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10))
  const b = Date.UTC(+dueDate.slice(0, 4), +dueDate.slice(5, 7) - 1, +dueDate.slice(8, 10))
  const days = Math.round((b - a) / 86400000)
  if (days < 0) return { text: `venceu há ${-days} ${-days === 1 ? 'dia' : 'dias'}`, tone: 'text-rose-400' }
  if (days === 0) return { text: 'vence hoje', tone: 'text-rose-400' }
  if (days === 1) return { text: 'vence amanhã', tone: 'text-amber-300' }
  if (days <= 7) return { text: `vence em ${days} dias`, tone: 'text-amber-300' }
  return { text: `vence ${formatDate(dueDate)}`, tone: 'text-slate-400' }
}

const MONTH_NAMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

function InvoiceItems({ inv }: { inv: Invoice }) {
  return (
    <ul className="divide-y divide-slate-800 border-t border-slate-800 px-3 text-sm">
      {inv.txs.map((t) => (
        <li key={t.id} className="flex items-center justify-between gap-2 py-1.5">
          <span className="min-w-0 truncate text-slate-300">
            {t.description} <span className="text-[11px] text-slate-500">{formatDate(t.occurred_on)}</span>
          </span>
          <span className="shrink-0 tabular-nums text-slate-300">{formatBRL(Number(t.amount))}</span>
        </li>
      ))}
      {inv.fixed.map((f) => (
        <li key={`${f.id}:${f.fy}-${f.fm}`} className="flex items-center justify-between gap-2 py-1.5">
          <span className="min-w-0 truncate text-slate-300">
            {f.name}{' '}
            <span className="text-[11px] text-slate-500">gasto fixo · {MONTHS_SHORT[f.fm - 1].toLowerCase()}</span>
          </span>
          <span className="shrink-0 tabular-nums text-slate-300">{formatBRL(Number(f.amount))}</span>
        </li>
      ))}
    </ul>
  )
}

/** Uma fatura: cartão, vencimento, total e botão de pagar; clicar abre os itens. */
function InvoiceCard({
  inv,
  today,
  isOpen,
  onToggle,
  onPay,
  compact = false,
}: {
  inv: Invoice
  today: string
  isOpen: boolean
  onToggle: () => void
  onPay: (inv: Invoice) => void
  compact?: boolean
}) {
  const due = dueLabel(inv.dueDate, today)
  const count = inv.txs.length + inv.fixed.length
  return (
    <li className="rounded-xl border border-slate-800 bg-slate-900/60">
      <div className={`flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3 ${compact ? 'p-2.5' : 'p-3'}`}>
        <button className="min-w-0 text-left sm:flex-1" onClick={onToggle} aria-expanded={isOpen}>
          <p className={`truncate font-semibold text-slate-100 ${compact ? 'text-sm' : ''}`}>💳 {inv.card.name}</p>
          <p className="text-[11px]">
            <span className={due.tone}>{due.text}</span>
            <span className="text-slate-500">
              {' '}
              · {count} {count === 1 ? 'item' : 'itens'} {isOpen ? '▾' : '▸'}
            </span>
          </p>
        </button>
        <div className="flex items-center justify-between gap-3">
          <span className={`font-bold tabular-nums text-rose-300 ${compact ? 'text-base' : 'text-lg'}`}>
            {formatBRL(inv.total)}
          </span>
          <button className={`btn-primary shrink-0 ${compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5'}`} onClick={() => onPay(inv)}>
            Pagar fatura
          </button>
        </div>
      </div>
      {isOpen && <InvoiceItems inv={inv} />}
    </li>
  )
}

export default function InvoicesPanel({
  year,
  month,
  allMonths = false,
  invoices: allInvoices,
  paidInvoices,
  onUnpay,
  hasCards,
  onPay,
  onImport,
  misplacedCount,
  onReorganize,
}: Props) {
  const [open, setOpen] = useState<string | null>(null)
  const [openMonths, setOpenMonths] = useState<Set<number> | null>(null)
  const [showPaid, setShowPaid] = useState(false)
  const today = todayISO()
  if (!hasCards) return null
  const now = new Date()
  const viewKey = year * 12 + (month - 1)
  // aba Cartões: o que vence até este mês (inclusive atrasadas) fica em destaque; o resto, agrupado por mês
  const dueKey = (i: Invoice) => Number(i.dueDate.slice(0, 4)) * 12 + (Number(i.dueDate.slice(5, 7)) - 1)
  const nowDueKey = now.getFullYear() * 12 + now.getMonth()
  const invoices = allMonths
    ? allInvoices.filter((i) => dueKey(i) <= nowDueKey)
    : allInvoices.filter((i) => invoiceMonthKey(i, now) <= viewKey)
  const later = allMonths ? [] : allInvoices.filter((i) => invoiceMonthKey(i, now) > viewKey)
  const laterTotal = later.reduce((s, i) => s + i.total, 0)
  const total = invoices.reduce((s, i) => s + i.total, 0)
  const upcoming = allMonths
    ? [...allInvoices.filter((i) => dueKey(i) > nowDueKey).reduce((m, i) => {
        const k = dueKey(i)
        m.set(k, [...(m.get(k) ?? []), i])
        return m
      }, new Map<number, Invoice[]>())]
        .sort((a, b) => a[0] - b[0])
        .map(([k, list]) => ({
          key: k,
          label: `${MONTH_NAMES[k % 12]} ${Math.floor(k / 12)}`,
          invoices: list,
          total: list.reduce((s, i) => s + i.total, 0),
        }))
    : []
  const upcomingTotal = upcoming.reduce((s, m) => s + m.total, 0)
  // por padrão só o primeiro mês seguinte vem aberto
  const monthsOpen = openMonths ?? new Set(upcoming.length > 0 ? [upcoming[0].key] : [])
  const toggleMonth = (k: number) => {
    const next = new Set(monthsOpen)
    if (next.has(k)) next.delete(k)
    else next.add(k)
    setOpenMonths(next)
  }

  return (
    <div className="card p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1 basis-48">
          <h3 className="text-sm font-semibold text-slate-200">Faturas em aberto</h3>
          <p className="text-[11px] text-slate-500">
            {allMonths ? 'Todas as faturas em aberto' : 'Faturas do mês e atrasadas'}, por vencimento. Pagar a fatura marca tudo como pago.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!allMonths && invoices.length > 0 && (
            <span className="text-sm font-bold text-rose-400 tabular-nums">{formatBRL(total)}</span>
          )}
          <button className="btn-ghost px-3 py-1.5" onClick={onImport}>
            ⬆ Importar fatura
          </button>
        </div>
      </div>

      {misplacedCount > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-800 bg-amber-950/30 px-3 py-2 text-xs text-amber-100">
          <span>
            {misplacedCount} {misplacedCount === 1 ? 'compra de cartão está' : 'compras de cartão estão'} num
            mês diferente do mês da fatura (pelo fechamento do cartão).
          </span>
          <button className="btn-ghost shrink-0 px-2.5 py-1 text-xs" onClick={onReorganize}>
            Reorganizar
          </button>
        </div>
      )}

      {allMonths && (
        <div className="mb-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-slate-800/40 px-2 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Pagar agora</p>
            <p className="text-base font-bold tabular-nums text-rose-300">{formatBRL(total)}</p>
          </div>
          <div className="rounded-xl bg-slate-800/40 px-2 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Próximos meses</p>
            <p className="text-base font-bold tabular-nums text-slate-200">{formatBRL(upcomingTotal)}</p>
          </div>
        </div>
      )}
      {allMonths && invoices.length > 0 && (
        <h4 className="mb-1.5 text-xs font-semibold text-slate-400">Pagar agora (vencidas e deste mês)</h4>
      )}
      {invoices.length === 0 ? (
        <p className="py-2 text-xs text-slate-400">{allMonths ? 'Nenhuma fatura em aberto. 🎉' : 'Nenhuma fatura em aberto neste mês. 🎉'}</p>
      ) : (
        <ul className="space-y-2">
          {invoices.map((inv) => {
            return (
              <InvoiceCard
                key={inv.key}
                inv={inv}
                today={today}
                isOpen={open === inv.key}
                onToggle={() => setOpen(open === inv.key ? null : inv.key)}
                onPay={onPay}
              />
            )
          })}
        </ul>
      )}

      {allMonths && upcoming.length > 0 && (
        <div className="mt-4">
          <h4 className="mb-1.5 text-xs font-semibold text-slate-400">Próximos meses (previsão)</h4>
          <ul className="space-y-1.5">
            {upcoming.map((m) => {
              const isOpen = monthsOpen.has(m.key)
              return (
                <li key={m.key} className="rounded-xl border border-slate-800/80 bg-slate-900/30">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left"
                    onClick={() => toggleMonth(m.key)}
                    aria-expanded={isOpen}
                  >
                    <span className="text-sm font-semibold text-slate-200">
                      <span className="mr-1 text-[10px] text-slate-500">{isOpen ? '▾' : '▸'}</span>
                      {m.label}
                      <span className="ml-2 text-[11px] font-normal text-slate-500">
                        {m.invoices.length} {m.invoices.length === 1 ? 'fatura' : 'faturas'}
                      </span>
                    </span>
                    <span className="text-sm font-bold tabular-nums text-slate-300">{formatBRL(m.total)}</span>
                  </button>
                  {isOpen && (
                    <ul className="space-y-1.5 px-2 pb-2">
                      {m.invoices.map((inv) => (
                        <InvoiceCard
                          key={inv.key}
                          inv={inv}
                          compact
                          today={today}
                          isOpen={open === inv.key}
                          onToggle={() => setOpen(open === inv.key ? null : inv.key)}
                          onPay={onPay}
                        />
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {later.length > 0 && (
        <p className="mt-2 text-[11px] text-slate-500">
          + {later.length} {later.length === 1 ? 'fatura' : 'faturas'} nos meses seguintes · {formatBRL(laterTotal)}{' '}
          (aparecem no mês de cada uma)
        </p>
      )}

      {paidInvoices.length > 0 && (
        <div className="mt-3 border-t border-slate-800 pt-2">
          <button
            type="button"
            className="text-[11px] font-medium text-slate-400 hover:text-slate-200"
            onClick={() => setShowPaid((v) => !v)}
          >
            {showPaid ? '▾' : '▸'} Faturas pagas do mês ({paidInvoices.length}) · pagou sem querer? dá pra desfazer
          </button>
          {showPaid && (
            <ul className="mt-2 space-y-1.5">
              {paidInvoices.map((inv) => (
                <li
                  key={inv.key}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/60 px-3 py-2 text-sm"
                >
                  <span className="min-w-0 text-slate-300">
                    💳 {inv.card.name}{' '}
                    <span className="text-[11px] text-slate-500">
                      vence {formatDate(inv.dueDate)} · {inv.txs.length + inv.fixed.length} itens
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="tabular-nums text-slate-400">{formatBRL(inv.total)}</span>
                    <button className="btn-ghost px-2.5 py-0.5 text-xs" onClick={() => onUnpay(inv)}>
                      desfazer pagamento
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

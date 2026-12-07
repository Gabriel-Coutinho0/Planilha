import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { SavingsAccount, TransferPreset } from '../types'
import { SAVINGS_KIND_LABEL } from '../types'
import { formatBRL, parseAmount, todayISO } from '../lib/format'
import type { TransferSuggestion } from '../lib/transfers'

interface Props {
  accounts: SavingsAccount[]
  balanceOf: (id: string) => number
  onClose: () => void
  onTransfer: (t: {
    from: string
    to: string
    amount: number
    occurred_on: string
    note?: string | null
  }) => Promise<void>
  /** Atalhos salvos (origem, destino e valor já definidos). */
  presets: TransferPreset[]
  onSavePreset: (p: { name: string; from_account_id: string; to_account_id: string; amount: number }) => Promise<void>
  onDeletePreset: (id: string) => Promise<void>
  /** Par de contas mais usado nas transferências: já vem selecionado. */
  defaultPair: { from: string; to: string } | null
  /** Quanto dá pra guardar entre essas duas contas (null = não se aplica). */
  suggest: (fromId: string, toId: string) => TransferSuggestion | null
}

const money = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function TransferModal({
  accounts,
  balanceOf,
  onClose,
  onTransfer,
  presets,
  onSavePreset,
  onDeletePreset,
  defaultPair,
  suggest,
}: Props) {
  const validPair = defaultPair && accounts.some((a) => a.id === defaultPair.from) && accounts.some((a) => a.id === defaultPair.to)
  const [from, setFrom] = useState(validPair ? defaultPair!.from : (accounts[0]?.id ?? ''))
  const [to, setTo] = useState(validPair ? defaultPair!.to : (accounts[1]?.id ?? ''))
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savingPreset, setSavingPreset] = useState(false)
  const [presetName, setPresetName] = useState('')

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const suggestion = useMemo(() => suggest(from, to), [suggest, from, to])
  const nameOf = (id: string) => accounts.find((a) => a.id === id)?.name ?? ''
  const value = parseAmount(amount)
  // não oferece salvar de novo um atalho que já existe
  const alreadySaved = presets.some(
    (p) => p.from_account_id === from && p.to_account_id === to && Number(p.amount) === value,
  )
  const canSavePreset = from && to && from !== to && value > 0 && !alreadySaved

  async function submit(e: FormEvent) {
    e.preventDefault()
    const v = parseAmount(amount)
    if (!from || !to) return setError('Escolha origem e destino.')
    if (from === to) return setError('Origem e destino precisam ser diferentes.')
    if (v <= 0) return setError('Informe o valor.')
    setBusy(true)
    setError(null)
    try {
      await onTransfer({ from, to, amount: v, occurred_on: date, note: note.trim() || null })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não consegui transferir.')
      setBusy(false)
    }
  }

  async function savePreset() {
    setError(null)
    try {
      await onSavePreset({
        name: presetName.trim() || `${nameOf(from)} → ${nameOf(to)}`,
        from_account_id: from,
        to_account_id: to,
        amount: value,
      })
      setSavingPreset(false)
      setPresetName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não consegui salvar o atalho.')
    }
  }

  const option = (a: SavingsAccount) => (
    <option key={a.id} value={a.id}>
      {a.name} · {SAVINGS_KIND_LABEL[a.kind]} ({formatBRL(balanceOf(a.id))})
    </option>
  )

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="card max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-b-none p-5 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold">Transferir</h2>
            <p className="text-xs text-slate-400">
              Move o dinheiro entre contas e caixinhas sem contar como gasto.
            </p>
          </div>
          <button className="btn-ghost px-2 py-1" onClick={onClose}>
            Fechar
          </button>
        </div>

        {presets.length > 0 && (
          <div className="mb-3">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Atalhos</p>
            <ul className="flex flex-wrap gap-1.5">
              {presets.map((p) => (
                <li key={p.id} className="flex items-center overflow-hidden rounded-lg border border-slate-700 bg-slate-800/50 text-xs">
                  <button
                    type="button"
                    className="px-2.5 py-1.5 text-left text-slate-200 hover:bg-slate-700/60"
                    onClick={() => {
                      setFrom(p.from_account_id)
                      setTo(p.to_account_id)
                      setAmount(money(Number(p.amount)))
                    }}
                    title={`${nameOf(p.from_account_id)} → ${nameOf(p.to_account_id)}`}
                  >
                    <span className="font-semibold">{p.name}</span>{' '}
                    <span className="tabular-nums text-emerald-300">{formatBRL(Number(p.amount))}</span>
                  </button>
                  <button
                    type="button"
                    className="border-l border-slate-700 px-2 py-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300"
                    onClick={() => void onDeletePreset(p.id)}
                    aria-label={`Apagar atalho ${p.name}`}
                    title="Apagar atalho"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">De</label>
            <select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>
              {accounts.map(option)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">Para</label>
            <select className="input" value={to} onChange={(e) => setTo(e.target.value)}>
              {accounts.map(option)}
            </select>
          </div>

          {suggestion && (
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-xs">
              {suggestion.amount > 0 ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-300">
                      💡 Dá pra guardar <strong className="tabular-nums text-emerald-300">{formatBRL(suggestion.amount)}</strong>
                    </span>
                    <button
                      type="button"
                      className="btn-ghost shrink-0 border-emerald-500/40 px-2.5 py-0.5 text-[11px] text-emerald-200"
                      onClick={() => setAmount(money(suggestion.amount))}
                    >
                      usar valor
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-500">
                    Previsto das contas no fim do mês {formatBRL(suggestion.forecast)} − reserva {formatBRL(suggestion.reserve)}
                    {suggestion.daily > 0 && ` − gasto do dia a dia esperado ${formatBRL(suggestion.daily)}`}
                    {suggestion.balanceCap && ' (limitado ao saldo da conta)'}
                    {suggestion.goalCap != null && ` (limitado à meta do mês da caixinha: ${formatBRL(suggestion.goalCap)})`}.
                  </p>
                </>
              ) : (
                <p className="text-slate-400">
                  Sem folga pra guardar agora: previsto das contas no fim do mês {formatBRL(suggestion.forecast)}, reserva{' '}
                  {formatBRL(suggestion.reserve)}
                  {suggestion.daily > 0 && `, gasto do dia a dia esperado ${formatBRL(suggestion.daily)}`}.
                </p>
              )}
            </div>
          )}

          <div className="flex gap-2">
            <input
              className="input flex-1"
              placeholder="Valor 0,00"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
            <input
              type="date"
              className="input w-40"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <input
            className="input"
            placeholder="Nota (opcional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />

          {canSavePreset && (
            <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="text-xs font-semibold text-sky-200">★ Salvar como atalho?</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
                    Da próxima vez, um clique preenche{' '}
                    <strong className="text-slate-100">{formatBRL(value)}</strong> de{' '}
                    <strong className="text-slate-100">{nameOf(from)}</strong> para{' '}
                    <strong className="text-slate-100">{nameOf(to)}</strong>.
                  </p>
                </div>
                {!savingPreset && (
                  <button
                    type="button"
                    className="btn-ghost shrink-0 border-sky-500/50 px-3 py-1 text-xs text-sky-200 hover:bg-sky-500/10"
                    onClick={() => setSavingPreset(true)}
                  >
                    Criar atalho
                  </button>
                )}
              </div>
              {savingPreset && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    className="input min-w-0 flex-1 basis-40 py-1.5 text-sm"
                    placeholder={`Nome (ex.: ${nameOf(from)} → ${nameOf(to)})`}
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    autoFocus
                  />
                  <button
                    type="button"
                    className="btn-ghost shrink-0 border-sky-500/50 px-3 py-1.5 text-xs text-sky-200 hover:bg-sky-500/10"
                    onClick={() => void savePreset()}
                  >
                    Salvar atalho
                  </button>
                  <button
                    type="button"
                    className="shrink-0 px-1 text-[11px] text-slate-500 hover:text-slate-300"
                    onClick={() => setSavingPreset(false)}
                  >
                    cancelar
                  </button>
                </div>
              )}
            </div>
          )}

          {error && <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>}
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? 'Transferindo…' : 'Transferir'}
          </button>
        </form>
      </div>
    </div>
  )
}

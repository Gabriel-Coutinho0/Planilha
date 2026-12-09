import { useEffect, useMemo, useState } from 'react'
import type { FixedExpense, Transaction } from '../types'
import { MONTHS, formatBRL } from '../lib/format'
import { fixedForMonth } from '../lib/fixedExpense'
import { fixedSpent, spent } from '../lib/split'
import type { CategoryTrend, Subscriptions, TopExpense } from '../lib/informativos'
import CategoryGlyph from './CategoryGlyph'

interface Props {
  year: number
  month: number
  /** Renda do mês e gasto do mês em tela. */
  income: number
  spentMonth: number
  savedMonth: number
  savedYear: number
  incomeYear: number
  top: TopExpense[]
  trends: { months: string[]; trends: CategoryTrend[] }
  subs: Subscriptions
  fixedExpenses: FixedExpense[]
  loadMonth: (year: number, month: number) => Promise<Transaction[]>
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-4">
      <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
      {hint ? <p className="mb-3 text-[11px] text-slate-500">{hint}</p> : <div className="mb-3" />}
      {children}
    </section>
  )
}

const pct = (v: number) => `${Math.round(v * 100)}%`

function Sparkline({ values, tone }: { values: number[]; tone: string }) {
  const max = Math.max(...values, 1)
  const w = 72
  const h = 22
  const pts = values.map((v, i) => `${values.length === 1 ? w / 2 : (i / (values.length - 1)) * w},${h - 2 - (v / max) * (h - 4)}`)
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0" aria-hidden="true">
      <polyline points={pts.join(' ')} fill="none" stroke={tone} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={pts[pts.length - 1].split(',')[0]} cy={pts[pts.length - 1].split(',')[1]} r="2.2" fill={tone} />
    </svg>
  )
}

/** Mais informativos da tela Análises: guardado, maiores gastos, tendência, assinaturas e o mesmo mês do ano passado. */
export default function InsightsExtras({
  year,
  month,
  income,
  spentMonth,
  savedMonth,
  savedYear,
  incomeYear,
  top,
  trends,
  subs,
  fixedExpenses,
  loadMonth,
}: Props) {
  const [lastYear, setLastYear] = useState<Transaction[] | null>(null)
  useEffect(() => {
    let cancelled = false
    setLastYear(null)
    loadMonth(year - 1, month)
      .then((r) => !cancelled && setLastYear(r))
      .catch(() => !cancelled && setLastYear([]))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month])

  const lastYearSpent = useMemo(() => {
    if (!lastYear) return null
    const tx = lastYear.reduce((s, t) => s + spent(t), 0)
    const fx = fixedForMonth(fixedExpenses, year - 1, month).reduce((s, f) => s + fixedSpent(f), 0)
    return tx + fx
  }, [lastYear, fixedExpenses, year, month])

  const rate = income > 0 ? savedMonth / income : null
  const rateYear = incomeYear > 0 ? savedYear / incomeYear : null
  const topMax = top[0]?.amount ?? 0

  return (
    <div className="space-y-4 sm:space-y-6">
      <Section
        title="Quanto você guardou"
        hint="Depósitos menos retiradas em caixinhas e investimentos (transferências para elas contam)."
      >
        <dl className="grid grid-cols-2 gap-2 text-center">
          {(
            [
              [`${MONTHS[month - 1]}`, savedMonth, rate],
              [`Ano ${year}`, savedYear, rateYear],
            ] as const
          ).map(([label, value, r]) => (
            <div key={label} className="rounded-xl bg-slate-800/40 px-2 py-2">
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
              <dd className={`text-sm font-bold tabular-nums sm:text-base ${value >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                {formatBRL(value)}
              </dd>
              <dd className="text-[11px] text-slate-400">{r != null ? `${pct(r)} da renda` : 'sem renda'}</dd>
            </div>
          ))}
        </dl>
        {rate != null && (
          <p className="mt-2 text-[11px] leading-snug text-slate-500">
            {rate >= 0.2
              ? 'Acima de 20% da renda: um ótimo ritmo.'
              : rate >= 0.1
                ? 'Entre 10% e 20% da renda: um bom começo; guardar 20% é uma meta comum.'
                : 'Abaixo de 10% da renda. Mesmo um valor pequeno todo mês cria o hábito.'}
          </p>
        )}
      </Section>

      <Section title="Maiores gastos do mês" hint="Os 5 maiores (só a sua parte), entre lançamentos e gastos fixos.">
        {top.length === 0 ? (
          <p className="text-xs text-slate-400">Nenhum gasto neste mês ainda.</p>
        ) : (
          <ul className="space-y-2">
            {top.map((t, i) => (
              <li key={t.key}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex min-w-0 items-center gap-1.5 text-slate-200">
                    <span className="w-4 shrink-0 text-xs text-slate-500">{i + 1}.</span>
                    <CategoryGlyph category={t.category ?? 'Sem categoria'} className="h-3.5 w-3.5" />
                    <span className="truncate">{t.label}</span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-300">
                    {spentMonth > 0 ? `${pct(t.amount / spentMonth)} · ` : ''}
                    {formatBRL(t.amount)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full rounded-full bg-rose-400/70" style={{ width: `${topMax > 0 ? Math.max(3, (t.amount / topMax) * 100) : 0}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Tendência por categoria"
        hint={
          trends.months.length > 1
            ? `Últimos ${trends.months.length} meses (${trends.months[0]} a ${trends.months[trends.months.length - 1]}), das categorias que mais pesam neste mês.`
            : 'A tendência aparece a partir do segundo mês do ano com gastos.'
        }
      >
        {trends.trends.length === 0 || trends.months.length < 2 ? (
          <p className="text-xs text-slate-400">Ainda sem meses suficientes para comparar.</p>
        ) : (
          <ul className="space-y-2.5">
            {trends.trends.map((t) => {
              const up = t.avg != null && t.avg > 0 ? t.current / t.avg - 1 : null
              const tone = up == null ? '#94a3b8' : up > 0.15 ? '#fb7185' : up < -0.15 ? '#34d399' : '#94a3b8'
              return (
                <li key={t.name} className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-1.5 text-sm text-slate-200">
                    <CategoryGlyph category={t.name} className="h-3.5 w-3.5" />
                    <span className="truncate">{t.name}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <Sparkline values={t.values} tone={tone} />
                    <span className="w-24 text-right text-xs tabular-nums text-slate-300">
                      {formatBRL(t.current)}
                      {up != null && Math.abs(up) >= 0.15 && (
                        <span className={`block text-[10px] ${up > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                          {up > 0 ? '▲' : '▼'} {Math.round(Math.abs(up) * 100)}% vs média
                        </span>
                      )}
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </Section>

      <Section
        title="Assinaturas"
        hint="Gastos fixos da categoria “Assinaturas”. Vale revisar o que você não usa mais."
      >
        {subs.items.length === 0 ? (
          <p className="text-xs text-slate-400">
            Nenhum gasto fixo na categoria “Assinaturas” neste mês. Cadastre as suas (streaming, apps, planos) com essa
            categoria para ver quanto custam por ano.
          </p>
        ) : (
          <>
            <div className="mb-3 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-slate-800/40 px-2 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Por mês</p>
                <p className="text-sm font-bold tabular-nums text-rose-300 sm:text-base">{formatBRL(subs.monthly)}</p>
              </div>
              <div className="rounded-xl bg-slate-800/40 px-2 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Por ano</p>
                <p className="text-sm font-bold tabular-nums text-rose-300 sm:text-base">{formatBRL(subs.yearly)}</p>
              </div>
            </div>
            <ul className="space-y-1">
              {subs.items.map((s) => (
                <li key={s.name} className="flex justify-between gap-3 text-xs text-slate-300">
                  <span className="truncate">{s.name}</span>
                  <span className="shrink-0 tabular-nums">{formatBRL(s.monthly)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>

      <Section title={`Contra ${MONTHS[month - 1]} de ${year - 1}`} hint="O mesmo mês do ano passado, bom para gastos sazonais.">
        {lastYearSpent == null ? (
          <div className="h-10 animate-pulse rounded-lg bg-slate-800/40" />
        ) : lastYearSpent <= 0 ? (
          <p className="text-xs text-slate-400">Sem gastos registrados em {MONTHS[month - 1]} de {year - 1}.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-slate-800/40 px-2 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{year - 1}</p>
                <p className="text-sm font-bold tabular-nums text-slate-200 sm:text-base">{formatBRL(lastYearSpent)}</p>
              </div>
              <div className="rounded-xl bg-slate-800/40 px-2 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{year}</p>
                <p className="text-sm font-bold tabular-nums text-slate-200 sm:text-base">{formatBRL(spentMonth)}</p>
              </div>
            </div>
            {(() => {
              const d = spentMonth - lastYearSpent
              const p = d / lastYearSpent
              return (
                <p className={`mt-2 text-xs ${d > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                  {d > 0 ? '▲' : '▼'} {Math.round(Math.abs(p) * 100)}% ({formatBRL(Math.abs(d))}) {d > 0 ? 'a mais' : 'a menos'} que no
                  mesmo mês do ano passado.
                </p>
              )
            })()}
          </>
        )}
      </Section>
    </div>
  )
}

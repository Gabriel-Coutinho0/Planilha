import type { Analysis, Insight, Level } from '../lib/insights'
import { MONTHS, formatBRL } from '../lib/format'
import CategoryGlyph from './CategoryGlyph'
import type { View } from './AppNav'

interface Props {
  analysis: Analysis
  year: number
  month: number
  onNavigate: (delta: -1 | 1) => void
  onGo: (view: View) => void
}

const STYLE: Record<Level, { border: string; bg: string; icon: string; tone: string }> = {
  alert: { border: 'border-rose-500/50', bg: 'bg-rose-500/10', icon: '⚠️', tone: 'text-rose-200' },
  warn: { border: 'border-amber-500/50', bg: 'bg-amber-500/10', icon: '🔶', tone: 'text-amber-200' },
  info: { border: 'border-sky-500/40', bg: 'bg-sky-500/10', icon: '💡', tone: 'text-sky-200' },
  good: { border: 'border-emerald-500/40', bg: 'bg-emerald-500/10', icon: '✅', tone: 'text-emerald-200' },
}

function Card({ item, onGo }: { item: Insight; onGo: (v: View) => void }) {
  const s = STYLE[item.level]
  return (
    <li className={`flex flex-wrap items-start justify-between gap-x-3 gap-y-2 rounded-xl border ${s.border} ${s.bg} px-3 py-2.5`}>
      <div className="min-w-0 flex-1 basis-56">
        <p className={`text-sm font-semibold ${s.tone}`}>
          <span aria-hidden="true">{s.icon}</span> {item.title}
        </p>
        <p className="mt-0.5 text-xs leading-snug text-slate-300">{item.detail}</p>
      </div>
      {item.go && (
        <button
          className="btn-ghost shrink-0 px-2.5 py-1 text-xs"
          onClick={() => onGo(item.go!.view)}
        >
          {item.go.label} →
        </button>
      )}
    </li>
  )
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-4">
      <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
      {hint && <p className="mb-3 text-[11px] text-slate-500">{hint}</p>}
      {!hint && <div className="mb-3" />}
      {children}
    </section>
  )
}

/** Análise do mês em três partes: cuidado, para onde foi o dinheiro e o que fazer para melhorar. */
export default function AnalysisPanel({ analysis: a, year, month, onNavigate, onGo }: Props) {
  const max = a.slices[0]?.value ?? 0
  const empty = a.slices.length === 0

  return (
    <div className="space-y-4 sm:space-y-6">
      <section className="card p-4">
        <div className="flex items-center justify-between gap-2">
          <button className="btn-ghost px-2.5 py-1" onClick={() => onNavigate(-1)} aria-label="Mês anterior">
            ‹
          </button>
          <h2 className="text-lg font-bold">
            Análise de {MONTHS[month - 1]} <span className="text-slate-500">{year}</span>
          </h2>
          <button className="btn-ghost px-2.5 py-1" onClick={() => onNavigate(1)} aria-label="Próximo mês">
            ›
          </button>
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          {(
            [
              ['Renda', a.income, 'text-emerald-300'],
              ['Gasto', a.spent, 'text-rose-300'],
              ['Sobra', a.remaining, a.remaining >= 0 ? 'text-emerald-300' : 'text-rose-300'],
            ] as const
          ).map(([label, value, tone]) => (
            <div key={label} className="rounded-xl bg-slate-800/40 px-2 py-2">
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
              <dd className={`text-sm font-bold tabular-nums sm:text-base ${tone}`}>{formatBRL(value)}</dd>
            </div>
          ))}
        </dl>
        {a.committedPct != null && (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-[11px] text-slate-400">
              <span>Já comprometido com fixos e parcelas</span>
              <span className="tabular-nums font-semibold text-slate-200">{Math.round(a.committedPct * 100)}% da renda</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full ${a.committedPct >= 0.6 ? 'bg-rose-400' : a.committedPct >= 0.5 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                style={{ width: `${Math.min(100, a.committedPct * 100)}%` }}
              />
            </div>
          </div>
        )}
        {a.future && (
          <p className="mt-3 rounded-lg bg-slate-800/40 px-3 py-2 text-xs text-slate-400">
            Este mês ainda não chegou: a análise mostra só o que já está lançado (fixos, parcelas e contas).
          </p>
        )}
      </section>

      <Section
        title="Cuidado"
        hint="O que merece atenção agora: atrasos, orçamento, limite do cartão e gastos acima do seu normal."
      >
        {a.alerts.length > 0 ? (
          <ul className="space-y-2">
            {a.alerts.map((i) => (
              <Card key={i.id} item={i} onGo={onGo} />
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-400">Nada preocupante por aqui. 🎉</p>
        )}
        {a.goods.length > 0 && (
          <ul className="mt-2 space-y-2">
            {a.goods.map((i) => (
              <Card key={i.id} item={i} onGo={onGo} />
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Para onde está indo o dinheiro"
        hint={
          a.baseMonths >= 2
            ? `Comparado com a sua média dos últimos ${a.baseMonths} meses.`
            : 'As comparações com a média aparecem quando houver pelo menos 2 meses anteriores com gastos.'
        }
      >
        {empty ? (
          <p className="text-xs text-slate-400">Nenhum gasto neste mês ainda.</p>
        ) : (
          <ul className="space-y-2">
            {a.slices.slice(0, 8).map((s) => (
              <li key={s.name}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex min-w-0 items-center gap-1.5 text-slate-200">
                    <CategoryGlyph category={s.name} className="h-3.5 w-3.5" />
                    <span className="truncate">{s.name}</span>
                    {s.vsAvg != null && Math.abs(s.vsAvg) >= 0.15 && (
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          s.vsAvg > 0 ? 'bg-rose-500/15 text-rose-300' : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                        title={`Média: ${formatBRL(s.avg ?? 0)}`}
                      >
                        {s.vsAvg > 0 ? '▲' : '▼'} {Math.round(Math.abs(s.vsAvg) * 100)}% vs média
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-300">
                    {Math.round(s.pct * 100)}% · {formatBRL(s.value)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-sky-400/80"
                    style={{ width: `${max > 0 ? Math.max(2, (s.value / max) * 100) : 0}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="O que fazer para melhorar"
        hint={
          a.totalSaving > 0
            ? `Voltar as categorias acima da média ao normal economiza ${formatBRL(a.totalSaving)} por mês.`
            : 'Dicas práticas a partir dos seus números.'
        }
      >
        {a.tips.length > 0 ? (
          <ul className="space-y-2">
            {a.tips.map((i) => (
              <Card key={i.id} item={i} onGo={onGo} />
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-400">Sem dicas por enquanto: continue lançando para o app aprender o seu padrão.</p>
        )}
      </Section>

      <p className="px-1 text-center text-[11px] text-slate-600">
        Análise feita no seu aparelho, só com os dados deste app, sem enviar nada para fora. São regras simples, não conselho
        financeiro.
      </p>
    </div>
  )
}

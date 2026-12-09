import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { PatrimonyPoint } from '../lib/informativos'
import { formatBRL } from '../lib/format'
import { AXIS, COLOR, GRID, TOOLTIP_STYLE, kFormat } from '../lib/chartStyle'

interface Props {
  points: PatrimonyPoint[]
}

/** Como o patrimônio (contas + caixinhas + investimentos) cresceu nos últimos meses. */
export default function PatrimonyHistoryChart({ points }: Props) {
  if (points.length < 2) {
    return (
      <div className="card p-4">
        <h3 className="text-sm font-semibold text-slate-200">Evolução do patrimônio</h3>
        <p className="mt-1 text-xs text-slate-400">
          O gráfico aparece quando houver pelo menos dois meses de histórico nas suas contas e caixinhas.
        </p>
      </div>
    )
  }
  const first = points[0]
  const last = points[points.length - 1]
  const delta = last.total - first.total
  const data = points.map((p) => ({
    mes: p.label,
    Contas: Math.round(p.contas),
    Caixinhas: Math.round(p.caixinhas),
    Investimentos: Math.round(p.investimentos),
  }))
  const hasInvest = points.some((p) => Math.abs(p.investimentos) > 0.5)
  const hasCaixinhas = points.some((p) => Math.abs(p.caixinhas) > 0.5)

  return (
    <div className="card p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-200">Evolução do patrimônio</h3>
          <p className="text-[11px] text-slate-500">
            Saldo no fim de cada mês (contas, caixinhas e investimentos que contam no patrimônio)
          </p>
        </div>
        <p
          className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums ${
            delta >= 0 ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300'
          }`}
        >
          {delta >= 0 ? '▲ +' : '▼ −'}
          {formatBRL(Math.abs(delta))} desde {first.label}
        </p>
      </div>
      <div className="h-56" role="img" aria-label="Evolução do patrimônio nos últimos meses">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="mes" stroke={AXIS} fontSize={11} tickLine={false} />
            <YAxis stroke={AXIS} fontSize={11} tickLine={false} tickFormatter={kFormat} />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v: number) => formatBRL(v)} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Area type="monotone" dataKey="Contas" stackId="p" stroke={COLOR.balance} fill={COLOR.balance} fillOpacity={0.35} />
            {hasCaixinhas && (
              <Area type="monotone" dataKey="Caixinhas" stackId="p" stroke={COLOR.income} fill={COLOR.income} fillOpacity={0.35} />
            )}
            {hasInvest && (
              <Area type="monotone" dataKey="Investimentos" stackId="p" stroke={COLOR.installments} fill={COLOR.installments} fillOpacity={0.35} />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">
        Hoje: <strong className="text-slate-300">{formatBRL(last.total)}</strong>. Os meses passados usam o rendimento estimado
        das caixinhas na época.
      </p>
    </div>
  )
}

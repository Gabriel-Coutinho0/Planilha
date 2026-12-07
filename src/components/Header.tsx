import { useAuth } from '../lib/useAuth'
import { DEMO } from '../lib/demo'

interface Props {
  year: number
  onYearChange: (year: number) => void
  loading?: boolean
  /** Clicar no logo/nome leva para a tela inicial (o Mês de hoje). */
  onHome: () => void
}

export default function Header({ year, onYearChange, loading, onHome }: Props) {
  const { user, signOut } = useAuth()
  const now = new Date().getFullYear()
  const years = Array.from({ length: 7 }, (_, i) => now - 3 + i)

  return (
    <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:px-4">
        <a
          href="/"
          onClick={(e) => {
            // clique normal: troca de tela sem recarregar; Ctrl/botão do meio ainda abre em outra aba
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return
            e.preventDefault()
            onHome()
          }}
          className="flex min-w-0 items-center gap-2.5 rounded-xl outline-none transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-emerald-500/60"
          title="Ir para o início"
          aria-label="Planilha de Gastos: ir para o início"
        >
          <div className="hidden h-9 w-9 shrink-0 items-end gap-[3px] rounded-xl bg-slate-800 p-2 min-[400px]:flex">
            <span className="w-1 flex-1 rounded-sm bg-emerald-400" style={{ height: '45%' }} />
            <span className="w-1 flex-1 rounded-sm bg-emerald-400" style={{ height: '75%' }} />
            <span className="w-1 flex-1 rounded-sm bg-rose-400" style={{ height: '100%' }} />
          </div>
          <div className="min-w-0 leading-tight">
            <h1 className="flex items-center gap-2 text-sm font-bold sm:text-base">
              <span className="truncate">Planilha de Gastos</span>
              {DEMO && (
                <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                  DEMO
                </span>
              )}
            </h1>
            <p className="hidden truncate text-[11px] text-slate-400 sm:block">
              {DEMO ? 'dados fictícios, nada é salvo' : user?.email}
            </p>
          </div>
        </a>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {loading && (
            <div
              className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-slate-700 border-t-emerald-400"
              title="Carregando…"
            />
          )}
          <select
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm font-semibold outline-none focus:border-emerald-500"
            value={year}
            onChange={(e) => onYearChange(Number(e.target.value))}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            className="btn-ghost px-2.5 py-1.5 sm:px-3"
            onClick={() => (DEMO ? window.location.reload() : void signOut())}
          >
            {DEMO ? 'Reiniciar' : 'Sair'}
          </button>
        </div>
      </div>
    </header>
  )
}

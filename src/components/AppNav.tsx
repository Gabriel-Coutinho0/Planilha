import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export type View = 'month' | 'people' | 'cards' | 'accounts' | 'year' | 'insights' | 'search' | 'config'

interface Item {
  view: View
  label: string
  /** Nome curto para a barra de baixo do celular (cabe pouco texto). */
  short?: string
  hint: string
  icon: ReactNode
}

const Svg = ({ children }: { children: ReactNode }) => (
  <svg
    viewBox="0 0 24 24"
    className="h-5 w-5 shrink-0"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
)

const ICON = {
  month: (
    <Svg>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </Svg>
  ),
  people: (
    <Svg>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </Svg>
  ),
  cards: (
    <Svg>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
    </Svg>
  ),
  accounts: (
    <Svg>
      <path d="M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M2 10l10-7 10 7" />
    </Svg>
  ),
  year: (
    <Svg>
      <path d="M3 3v18h18" />
      <path d="M8 17v-6M13 17V7M18 17v-4" />
    </Svg>
  ),
  search: (
    <Svg>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </Svg>
  ),
  config: (
    <Svg>
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </Svg>
  ),
  more: (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <circle cx="19" cy="12" r="1.7" />
    </svg>
  ),
  insights: (
    <Svg>
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
    </Svg>
  ),
  bell: (
    <Svg>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" />
    </Svg>
  ),
  note: (
    <Svg>
      <path d="M12 17v5M9 3h6l-1 7 4 4H6l4-4z" />
    </Svg>
  ),
  split: (
    <Svg>
      <path d="M4 7h16M4 12h16M4 17h10" />
    </Svg>
  ),
}

/** Telas do app, na ordem em que aparecem. As três primeiras do celular ficam na barra de baixo. */
const ITEMS: Item[] = [
  { view: 'month', label: 'Mês', hint: 'Lançamentos, gastos fixos e saldo do mês', icon: ICON.month },
  { view: 'people', label: 'Devo e me devem', short: 'Dívidas', hint: 'Quem me deve e quem eu devo', icon: ICON.people },
  { view: 'cards', label: 'Cartões', hint: 'Faturas, limites e parcelamentos', icon: ICON.cards },
  { view: 'accounts', label: 'Contas', hint: 'Contas, caixinhas e investimentos', icon: ICON.accounts },
  { view: 'year', label: 'Ano', hint: 'Resumo e gráficos do ano', icon: ICON.year },
  { view: 'insights', label: 'Análises', hint: 'Para onde vai o dinheiro e o que melhorar', icon: ICON.insights },
  { view: 'search', label: 'Buscar', hint: 'Procurar um lançamento', icon: ICON.search },
  { view: 'config', label: 'Configurar', hint: 'Fixos, receitas, categorias e regras', icon: ICON.config },
]
const BOTTOM: View[] = ['month', 'people', 'cards', 'accounts']
const MORE: View[] = ['insights', 'year', 'search', 'config']

export interface NavActions {
  remindersSupported: boolean
  remindersOn: boolean
  onToggleReminders: () => void
  onNotice: () => void
  onInstallment: () => void
}

interface Props {
  view: View
  onChange: (v: View) => void
  /** Pontinho/contador ao lado do item (ex.: pendências em Dívidas). */
  badges?: Partial<Record<View, number>>
  actions: NavActions
}

function Badge({ n }: { n?: number }) {
  if (!n) return null
  return (
    <span className="ml-auto rounded-full bg-amber-400/20 px-1.5 text-[10px] font-bold tabular-nums text-amber-300">
      {n > 99 ? '99+' : n}
    </span>
  )
}

function ActionButtons({ actions, onDone }: { actions: NavActions; onDone?: () => void }) {
  const run = (fn: () => void) => () => {
    fn()
    onDone?.()
  }
  const cls =
    'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-slate-300 transition hover:bg-slate-800/70'
  return (
    <>
      {actions.remindersSupported && (
        <button className={cls} onClick={run(actions.onToggleReminders)}>
          <span className={actions.remindersOn ? 'text-emerald-300' : 'text-slate-400'}>{ICON.bell}</span>
          <span className="flex-1">Lembretes de vencimento</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              actions.remindersOn ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-400'
            }`}
          >
            {actions.remindersOn ? 'ligado' : 'desligado'}
          </span>
        </button>
      )}
      <button className={cls} onClick={run(actions.onNotice)}>
        <span className="text-slate-400">{ICON.note}</span>
        Novo aviso
      </button>
      <button className={cls} onClick={run(actions.onInstallment)}>
        <span className="text-slate-400">{ICON.split}</span>
        Novo parcelamento
      </button>
    </>
  )
}

/** Menu lateral (telas grandes). */
export function Sidebar({ view, onChange, badges, actions }: Props) {
  return (
    <aside className="sticky top-[4.25rem] hidden h-[calc(100vh-5.5rem)] w-56 shrink-0 self-start overflow-y-auto py-6 lg:block">
      <nav aria-label="Telas" className="space-y-0.5">
        {ITEMS.map((it) => {
          const on = view === it.view
          return (
            <button
              key={it.view}
              onClick={() => onChange(it.view)}
              aria-current={on ? 'page' : undefined}
              title={it.hint}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                on
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
              }`}
            >
              {it.icon}
              {it.label}
              <Badge n={badges?.[it.view]} />
            </button>
          )
        })}
      </nav>
      <p className="mb-1 mt-6 px-3 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Atalhos</p>
      <ActionButtons actions={actions} />
    </aside>
  )
}

/** Barra de baixo (celular e tablet) + folha "Mais" com o resto das telas e dos atalhos. */
export function BottomNav({ view, onChange, badges, actions }: Props) {
  const [moreOpen, setMoreOpen] = useState(false)
  const moreActive = MORE.includes(view)

  useEffect(() => {
    if (!moreOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMoreOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [moreOpen])

  const tab = (on: boolean) =>
    `relative flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1 pb-1.5 pt-2 text-[11px] font-semibold transition ${
      on ? 'text-emerald-300' : 'text-slate-400'
    }`

  return (
    <>
      <nav
        aria-label="Telas"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800 bg-slate-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex max-w-xl">
          {BOTTOM.map((v) => {
            const it = ITEMS.find((i) => i.view === v)!
            const on = view === v
            const n = badges?.[v]
            return (
              <button key={v} onClick={() => onChange(v)} aria-current={on ? 'page' : undefined} className={tab(on)}>
                {on && <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-emerald-400" />}
                <span className="relative">
                  {it.icon}
                  {n ? <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-amber-400" /> : null}
                </span>
                <span className="truncate">{it.short ?? it.label}</span>
              </button>
            )
          })}
          <button onClick={() => setMoreOpen(true)} aria-expanded={moreOpen} className={tab(moreActive)}>
            {moreActive && <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-emerald-400" />}
            {ICON.more}
            <span>Mais</span>
          </button>
        </div>
      </nav>

      {moreOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-40 flex items-end bg-black/60 backdrop-blur-sm lg:hidden"
            onClick={() => setMoreOpen(false)}
          >
            <div
              className="card max-h-[85dvh] w-full overflow-y-auto rounded-b-none p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-label="Mais telas"
            >
              <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-700" />
              <nav className="space-y-0.5">
                {MORE.map((v) => {
                  const it = ITEMS.find((i) => i.view === v)!
                  const on = view === v
                  return (
                    <button
                      key={v}
                      onClick={() => {
                        onChange(v)
                        setMoreOpen(false)
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${
                        on ? 'bg-emerald-500/15 text-emerald-300' : 'text-slate-200 hover:bg-slate-800/70'
                      }`}
                    >
                      {it.icon}
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{it.label}</span>
                        <span className="block text-[11px] text-slate-500">{it.hint}</span>
                      </span>
                    </button>
                  )
                })}
              </nav>
              <p className="mb-1 mt-3 px-3 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Atalhos</p>
              <ActionButtons actions={actions} onDone={() => setMoreOpen(false)} />
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

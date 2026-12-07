import { useMemo, useSyncExternalStore } from 'react'

export interface Category {
  id: string
  name: string
  color: string
  /** Chave do ícone em `categoryIcons` (ex.: "shopping-cart"). */
  icon: string
  position: number
  /** Categoria-mãe, quando esta é uma subcategoria (só um nível). */
  parent_id?: string | null
}

/** Categorias que todo mundo começa tendo (o usuário pode renomear, trocar ícone/cor ou apagar). */
export const DEFAULT_CATEGORIES: Array<Pick<Category, 'name' | 'color' | 'icon'>> = [
  { name: 'Mercado', color: '#34d399', icon: 'shopping-cart' },
  { name: 'Alimentação', color: '#fb923c', icon: 'utensils' },
  { name: 'Transporte', color: '#60a5fa', icon: 'car' },
  { name: 'Moradia', color: '#f59e0b', icon: 'home' },
  { name: 'Saúde', color: '#f472b6', icon: 'heart-pulse' },
  { name: 'Lazer', color: '#a78bfa', icon: 'gamepad' },
  { name: 'Educação', color: '#22d3ee', icon: 'graduation-cap' },
  { name: 'Assinaturas', color: '#fb7185', icon: 'repeat' },
  { name: 'Roupas', color: '#c084fc', icon: 'shirt' },
  { name: 'Contas', color: '#facc15', icon: 'receipt' },
  { name: 'Dívidas', color: '#ef4444', icon: 'landmark' },
  { name: 'Presente', color: '#2dd4bf', icon: 'gift' },
  { name: 'Outro', color: '#94a3b8', icon: 'tag' },
]

export const defaultCategoryList = (): Category[] =>
  DEFAULT_CATEGORIES.map((c, i) => ({ id: `default:${c.name}`, position: i, ...c }))

/** Cores de categorias "automáticas" que não ficam no cadastro. */
const SYSTEM_COLOR: Record<string, string> = {
  'Sem categoria': '#64748b',
  Fixos: '#a3b2c7',
}
const FALLBACK_COLOR = '#94a3b8'

/** alpha = ordem alfabética ("Outro" sempre no fim); custom = a ordem que a pessoa montou (position). */
export type CategoryOrder = 'alpha' | 'custom'
const ORDER_KEY = 'cat-order'

function readOrder(): CategoryOrder {
  try {
    return localStorage.getItem(ORDER_KEY) === 'custom' ? 'custom' : 'alpha'
  } catch {
    return 'alpha'
  }
}

/** Ordem alfabética em português, com "Outro" no fim. */
const alphaCmp = (a: Category, b: Category) => {
  if (a.name === 'Outro') return 1
  if (b.name === 'Outro') return -1
  return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })
}
const positionCmp = (a: Category, b: Category) => a.position - b.position

/** Lista plana em ordem de árvore: cada categoria seguida das suas subcategorias (cada nível pela ordem escolhida). */
function flatten(list: Category[], cmp: (a: Category, b: Category) => number): Category[] {
  const ids = new Set(list.map((c) => c.id))
  const top = list.filter((c) => !c.parent_id || !ids.has(c.parent_id)).sort(cmp)
  const kids = new Map<string, Category[]>()
  for (const c of list) {
    if (c.parent_id && ids.has(c.parent_id)) kids.set(c.parent_id, [...(kids.get(c.parent_id) ?? []), c])
  }
  return top.flatMap((c) => [c, ...(kids.get(c.id) ?? []).sort(cmp)])
}

/** Ordem alfabética em português, com "Outro" no fim; subcategorias logo depois da categoria-mãe. */
export function sortAlpha(list: Category[]): Category[] {
  return flatten(list, alphaCmp)
}

function sortBy(list: Category[], order: CategoryOrder): Category[] {
  return flatten(list, order === 'alpha' ? alphaCmp : positionCmp)
}

// Store simples (fora do React) pra qualquer componente ler as categorias atuais sem receber props.
let state: { list: Category[]; version: number; order: CategoryOrder } = {
  list: sortBy(defaultCategoryList(), readOrder()),
  version: 0,
  order: readOrder(),
}
const listeners = new Set<() => void>()

/** `bump` avisa que algo foi renomeado/apagado: quem carrega dados por categoria deve recarregar. */
export function setCategories(list: Category[], bump = false) {
  state = { ...state, list: sortBy(list, state.order), version: state.version + (bump ? 1 : 0) }
  listeners.forEach((l) => l())
}

/** Troca a ordem das categorias em todo o app (fica guardada neste navegador). */
export function setCategoryOrder(order: CategoryOrder) {
  try {
    localStorage.setItem(ORDER_KEY, order)
  } catch {
    // sem armazenamento: vale só nesta sessão
  }
  state = { ...state, order, list: sortBy(state.list, order) }
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useCategories() {
  const s = useSyncExternalStore(subscribe, () => state)
  return useMemo(() => {
    const byName = new Map(s.list.map((c) => [c.name, c]))
    const byId = new Map(s.list.map((c) => [c.id, c]))
    const parentOf = (name: string | null | undefined) => {
      const pid = name ? byName.get(name)?.parent_id : null
      return pid ? (byId.get(pid)?.name ?? null) : null
    }
    return {
      list: s.list,
      parentOf,
      /** "Alimentação › Bebidas" para subcategorias; o próprio nome nas demais. */
      labelOf: (name: string) => {
        const p = parentOf(name)
        return p ? `${p} › ${name}` : name
      },
      order: s.order,
      names: s.list.map((c) => c.name),
      version: s.version,
      colorOf: (name: string | null | undefined) =>
        (name && (byName.get(name)?.color ?? SYSTEM_COLOR[name])) ||
        byName.get('Outro')?.color ||
        FALLBACK_COLOR,
      iconOf: (name: string | null | undefined) => (name ? byName.get(name)?.icon : undefined) ?? 'tag',
    }
  }, [s])
}

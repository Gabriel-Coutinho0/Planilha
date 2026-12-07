import { useCallback, useEffect, useRef, useState } from 'react'
import type { View } from '../components/AppNav'

/** Endereço de cada tela. O Mês é a página inicial. */
const PATHS: Record<View, string> = {
  month: '/',
  people: '/dividas',
  cards: '/cartoes',
  accounts: '/contas',
  year: '/ano',
  insights: '/analises',
  search: '/buscar',
  config: '/configurar',
}

export const VIEW_TITLE: Record<View, string> = {
  month: 'Mês',
  people: 'Devo e me devem',
  cards: 'Cartões',
  accounts: 'Contas',
  year: 'Ano',
  insights: 'Análises',
  search: 'Buscar',
  config: 'Configurar',
}

export function pathFor(view: View): string {
  return PATHS[view]
}

/** Tela de um endereço (aceita /mes, barra no fim e maiúsculas); endereço desconhecido cai no Mês. */
export function viewFromPath(pathname: string): View {
  const p = pathname.toLowerCase().replace(/\/+$/, '') || '/'
  if (p === '/mes') return 'month'
  return (Object.keys(PATHS) as View[]).find((v) => PATHS[v] === p) ?? 'month'
}

/**
 * Tela atual guardada no endereço do navegador: cada troca de tela cria uma entrada no histórico, então o
 * botão Voltar (setinha, mouse, celular) volta para a tela anterior em vez de sair do app, e recarregar a
 * página ou abrir um link como /cartoes cai na mesma tela.
 */
export function useViewRoute(): [View, (v: View) => void] {
  const [view, setView] = useState<View>(() => viewFromPath(window.location.pathname))
  const current = useRef(view)
  current.current = view

  useEffect(() => {
    // endereço desconhecido ou com variação (/Mes, /cartoes/): arruma sem criar entrada nova
    const canonical = pathFor(current.current)
    if (window.location.pathname !== canonical) {
      window.history.replaceState({ view: current.current }, '', canonical + window.location.search)
    }
    const onPop = () => {
      setView(viewFromPath(window.location.pathname))
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const go = useCallback((v: View) => {
    if (current.current === v) return
    window.history.pushState({ view: v }, '', pathFor(v))
    setView(v)
  }, [])

  return [view, go]
}

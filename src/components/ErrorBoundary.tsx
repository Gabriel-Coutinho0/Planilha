import { Component, type ReactNode } from 'react'

/**
 * No lugar da tela branca quando algo quebra ao desenhar (ou quando um pedaço do app não carrega logo
 * depois de uma versão nova): explica e oferece recarregar.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-lg font-semibold text-slate-100">Algo deu errado</h1>
        <p className="text-sm text-slate-400">
          O app não conseguiu mostrar esta tela. O que já foi salvo continua salvo. Recarregar costuma resolver.
        </p>
        <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
          Recarregar
        </button>
      </main>
    )
  }
}

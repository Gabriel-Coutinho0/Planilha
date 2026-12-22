import { useEffect, useState } from 'react'
import { errorMessage } from '../lib/errorMessage'

/** Avisa quando uma ação falha e ninguém tratou o erro (ex.: o Supabase recusou salvar). */
export default function ErrorNotice() {
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    const show = (e: PromiseRejectionEvent) => setMessage(errorMessage(e.reason))
    window.addEventListener('unhandledrejection', show)
    return () => window.removeEventListener('unhandledrejection', show)
  }, [])

  if (!message) return null
  return (
    <div
      role="alert"
      className="fixed inset-x-3 top-3 z-[100] mx-auto max-w-md rounded-xl border border-rose-700 bg-rose-950 p-3 text-xs text-rose-100 shadow-xl"
    >
      <p className="font-semibold">⚠️ Não deu certo. A alteração pode não ter sido salva.</p>
      <p className="mt-1 break-words text-rose-200">{message}</p>
      <div className="mt-2 flex gap-2">
        <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => window.location.reload()}>
          Recarregar
        </button>
        <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setMessage(null)}>
          Fechar
        </button>
      </div>
    </div>
  )
}

/** Texto para mostrar quando algo falha (os erros do Supabase são objetos com `message` e `code`). */
export function errorMessage(reason: unknown): string {
  const e = (reason ?? {}) as { message?: string; code?: string }
  const message = e.message ?? (typeof reason === 'string' ? reason : '')
  // coluna ou tabela que o app usa e o banco ainda não tem
  if (['PGRST204', 'PGRST205', '42703', '42P01'].includes(e.code ?? '')) {
    return 'O banco está desatualizado: rode o supabase/schema.sql no Supabase.'
  }
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return 'Sem conexão. Confira a internet e tente de novo.'
  }
  return message || 'Erro desconhecido.'
}

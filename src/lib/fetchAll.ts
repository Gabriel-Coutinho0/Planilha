/** O Supabase devolve no máximo 1.000 linhas por consulta. */
export const PAGE_SIZE = 1000

/**
 * Busca todas as linhas, uma página por vez. `page` monta a consulta de novo a cada chamada e precisa
 * ter uma ordem estável (terminando em `id`), senão uma linha pode repetir ou faltar entre as páginas.
 */
export async function fetchAll<T, E>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: E | null }>,
): Promise<{ data: T[] | null; error: E | null }> {
  const all: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1)
    if (error) return { data: null, error }
    all.push(...(data ?? []))
    if ((data?.length ?? 0) < PAGE_SIZE) return { data: all, error: null }
  }
}

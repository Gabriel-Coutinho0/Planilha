import { useCategories } from '../lib/categories'

/** `<option>` de todas as categorias cadastradas (pra usar dentro de um `<select>`); subcategorias vêm recuadas. */
export default function CategoryOptions() {
  const { list } = useCategories()
  return (
    <>
      {list.map((c) => (
        <option key={c.id} value={c.name}>
          {c.parent_id ? `\u00a0\u00a0↳ ${c.name}` : c.name}
        </option>
      ))}
    </>
  )
}

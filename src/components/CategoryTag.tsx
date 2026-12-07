import CategoryGlyph from './CategoryGlyph'
import { useCategories } from '../lib/categories'

export default function CategoryTag({ category }: { category: string | null }) {
  const { labelOf } = useCategories()
  if (!category) return null
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400" title={labelOf(category)}>
      <CategoryGlyph category={category} className="h-3 w-3" />
      {category}
    </span>
  )
}

import { SlidersHorizontal } from 'lucide-react'
import { pillClass } from '../lib/pillStyles'
import { Switch } from './ui/Switch'

interface Props {
  allCategoryNames: string[]
  hiddenCategories: Set<string>
  onToggleCategoryVisible: (categoryName: string, visible: boolean) => void
  onManageCategories: () => void
  groupByCategoryOn: boolean
  onToggleGroupByCategory: (on: boolean) => void
}

export function CategoryFilterPopout({
  allCategoryNames,
  hiddenCategories,
  onToggleCategoryVisible,
  onManageCategories,
  groupByCategoryOn,
  onToggleGroupByCategory,
}: Props) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex flex-wrap items-center gap-1.5 pb-3">
        {allCategoryNames.map((name) => {
          const visible = !hiddenCategories.has(name)
          return (
            <button
              key={name}
              type="button"
              onClick={() => onToggleCategoryVisible(name, !visible)}
              aria-pressed={visible}
              className={`${pillClass(visible, 'accent')} active:scale-95`}
            >
              {name}
            </button>
          )
        })}
      </div>
      <Switch checked={groupByCategoryOn} onChange={() => onToggleGroupByCategory(!groupByCategoryOn)} label="Group by category" />
      <button
        type="button"
        onClick={onManageCategories}
        className="mt-2 flex w-full items-center gap-2 border-t border-hairline pt-2 text-left text-sm text-muted transition-colors hover:text-ink"
      >
        <SlidersHorizontal size={16} strokeWidth={2} />
        Manage categories
      </button>
    </div>
  )
}

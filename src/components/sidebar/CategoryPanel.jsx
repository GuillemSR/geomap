/**
 * CategoryPanel - Category-based filtering with expandable sections
 * Supports multiselect and range filter types
 */
import { useMemo, useCallback } from 'react'
import { 
  ChevronDown, 
  ChevronRight, 
  Info,
  Pickaxe,
  Shield,
  Zap,
  Anchor
} from 'lucide-react'
import { useMapStore } from '../../store/useMapStore'
import { DataRegistry } from '../../services/data/DataRegistry'
import RangeFilter from './RangeFilter'
import FilterValuesPanel from './FilterValuesPanel'

// Icon mapping for categories
const CATEGORY_ICONS = {
  minerals: Pickaxe,
  military: Shield,
  energy: Zap,
  ports: Anchor
}

export default function CategoryPanel() {
  const {
    filteredPoints,
    enabledCategories,
    toggleCategory,
    expandedCategories,
    toggleCategoryExpanded,
    categoryFilters,
    toggleCategoryFilterValue,
    setRangeFilter,
    clearRangeFilter
  } = useMapStore()

  const registry = useMemo(() => DataRegistry.getInstance(), [])
  const categories = useMemo(() => registry.getAllCategories(), [registry])

  // Get counts per category
  const categoryCounts = useMemo(() => {
    const counts = {}
    for (const point of filteredPoints) {
      const cat = point.properties.category
      counts[cat] = (counts[cat] || 0) + 1
    }
    return counts
  }, [filteredPoints])

  // Get unique values for a filter - increased limit for pagination
  const getFilterValues = useCallback((categoryId, filterId, fieldPath) => {
    const values = registry.getUniqueValues(fieldPath, { 
      categoryFilter: categoryId,
      limit: 200  // Increased for pagination support
    })
    return values
  }, [registry])

  // Render multiselect filter with new FilterValuesPanel
  const renderMultiselectFilter = (categoryId, filterId, filterConfig, selectedValues) => {
    const fieldPath = `properties.${filterConfig.field}`
    const values = getFilterValues(categoryId, filterId, fieldPath)

    if (values.length === 0) return null

    return (
      <div key={filterId} className="category-filter fade-in">
        <div className="filter-header">
          <span className="filter-name">{filterConfig.name}</span>
          <button 
            className="filter-info" 
            title={`Filtrar por ${filterConfig.name}`}
            aria-label={`Información sobre ${filterConfig.name}`}
          >
            <Info size={14} />
          </button>
        </div>

        <FilterValuesPanel
          values={values}
          selectedValues={selectedValues}
          onToggleValue={(value) => toggleCategoryFilterValue(categoryId, filterId, value)}
          filterName={filterConfig.name}
        />
      </div>
    )
  }

  // Render range filter
  const renderRangeFilter = (categoryId, filterId, filterConfig) => {
    const currentValue = categoryFilters[categoryId]?.[filterId]
    
    return (
      <div key={filterId} className="category-filter">
        <RangeFilter
          filterConfig={filterConfig}
          categoryId={categoryId}
          currentValue={Array.isArray(currentValue) ? currentValue : null}
          onRangeChange={setRangeFilter}
          onClear={clearRangeFilter}
        />
      </div>
    )
  }

  return (
    <div className="filter-panel" role="region" aria-label="Filtros por categoría">
      {Object.entries(categories).map(([categoryId, category]) => {
        const Icon = CATEGORY_ICONS[categoryId] || Pickaxe
        const isEnabled = enabledCategories.has(categoryId)
        const isExpanded = expandedCategories.includes(categoryId)
        const count = categoryCounts[categoryId] || 0

        return (
          <div 
            key={categoryId} 
            className={`category-panel ${isEnabled ? 'enabled' : 'disabled'}`}
          >
            {/* Category Header */}
            <div 
              className="category-header"
              role="button"
              tabIndex={0}
              aria-expanded={isExpanded}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  toggleCategoryExpanded(categoryId)
                }
              }}
            >
              <button
                className="category-expand"
                onClick={() => toggleCategoryExpanded(categoryId)}
                aria-label={isExpanded ? 'Contraer' : 'Expandir'}
              >
                {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </button>
              
              <div 
                className="category-icon"
                style={{ backgroundColor: category.color + '20', color: category.color }}
              >
                <Icon size={20} aria-hidden="true" />
              </div>
              
              <div className="category-info">
                <span className="category-name">{category.nameShort}</span>
                <span className="category-count" aria-label={`${count.toLocaleString()} puntos`}>
                  {count.toLocaleString()}
                </span>
              </div>

              <label className="toggle-switch" onClick={(e) => e.stopPropagation()}>
                <input
                  type="checkbox"
                  checked={isEnabled}
                  onChange={() => toggleCategory(categoryId)}
                  aria-label={`${isEnabled ? 'Desactivar' : 'Activar'} ${category.nameShort}`}
                />
                <span className="toggle-slider"></span>
              </label>
            </div>

            {/* Category Filters (expanded) */}
            {isExpanded && isEnabled && category.filters && (
              <div className="category-filters slide-up">
                {Object.entries(category.filters).map(([filterId, filterConfig]) => {
                  const selectedValues = categoryFilters[categoryId]?.[filterId] || new Set()

                  // Render based on filter type
                  if (filterConfig.type === 'range') {
                    return renderRangeFilter(categoryId, filterId, filterConfig)
                  } else {
                    // Default to multiselect
                    return renderMultiselectFilter(categoryId, filterId, filterConfig, selectedValues)
                  }
                })}
              </div>
            )}

            {/* Disabled state message */}
            {isExpanded && !isEnabled && (
              <div className="category-disabled-msg">
                Activa esta categoría para ver filtros
              </div>
            )}

            {/* Coming soon for disabled categories */}
            {isExpanded && !category.enabled && (
              <div className="category-coming-soon">
                Próximamente disponible
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

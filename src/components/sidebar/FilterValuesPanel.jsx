/**
 * FilterValuesPanel - Multiselect filter with pagination and search
 * Displays filter values with search capability and "load more" pagination
 * Selected values appear at the top for easy access
 */
import { useState, useMemo, useCallback } from 'react'
import { Search, X, ChevronDown, ChevronUp } from 'lucide-react'
import { translateValue } from '../../utils/i18n'

const ITEMS_PER_PAGE = 10

export default function FilterValuesPanel({
  values,
  selectedValues,
  onToggleValue,
  filterName
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_PAGE)
  const [isExpanded, setIsExpanded] = useState(false)

  // Separate selected and unselected values (keeping original order)
  const { selectedItems, unselectedItems } = useMemo(() => {
    const selected = []
    const unselected = []
    
    for (const item of values) {
      if (selectedValues instanceof Set && selectedValues.has(item.value)) {
        selected.push(item)
      } else {
        unselected.push(item)
      }
    }
    
    return { selectedItems: selected, unselectedItems: unselected }
  }, [values, selectedValues])

  // Filter unselected values based on search query (matches both original and translated)
  const filteredUnselectedValues = useMemo(() => {
    if (!searchQuery.trim()) {
      return unselectedItems
    }
    const query = searchQuery.toLowerCase().trim()
    return unselectedItems.filter(({ value }) => {
      const originalValue = String(value).toLowerCase()
      const translatedValue = translateValue(String(value), filterName).toLowerCase()
      return originalValue.includes(query) || translatedValue.includes(query)
    })
  }, [unselectedItems, searchQuery, filterName])

  // Filter selected values based on search query (matches both original and translated)
  const filteredSelectedValues = useMemo(() => {
    if (!searchQuery.trim()) {
      return selectedItems
    }
    const query = searchQuery.toLowerCase().trim()
    return selectedItems.filter(({ value }) => {
      const originalValue = String(value).toLowerCase()
      const translatedValue = translateValue(String(value), filterName).toLowerCase()
      return originalValue.includes(query) || translatedValue.includes(query)
    })
  }, [selectedItems, searchQuery, filterName])

  // Get visible unselected values based on pagination
  const visibleUnselectedValues = useMemo(() => {
    return filteredUnselectedValues.slice(0, visibleCount)
  }, [filteredUnselectedValues, visibleCount])

  // Calculate remaining unselected values
  const remainingCount = filteredUnselectedValues.length - visibleCount
  const hasMore = remainingCount > 0
  const totalCount = values.length
  const totalUnselectedCount = unselectedItems.length

  // Handle search input
  const handleSearchChange = useCallback((e) => {
    setSearchQuery(e.target.value)
    setVisibleCount(ITEMS_PER_PAGE) // Reset pagination when searching
  }, [])

  // Clear search
  const handleClearSearch = useCallback(() => {
    setSearchQuery('')
    setVisibleCount(ITEMS_PER_PAGE)
  }, [])

  // Load more values
  const handleLoadMore = useCallback(() => {
    setVisibleCount(prev => prev + ITEMS_PER_PAGE)
  }, [])

  // Collapse to initial state
  const handleCollapse = useCallback(() => {
    setVisibleCount(ITEMS_PER_PAGE)
    setIsExpanded(false)
  }, [])

  // Show all values
  const handleShowAll = useCallback(() => {
    setVisibleCount(filteredUnselectedValues.length)
    setIsExpanded(true)
  }, [filteredUnselectedValues.length])

  // Determine if search should be shown (more than 10 total values)
  const showSearch = totalCount > ITEMS_PER_PAGE

  // Check if there are any results
  const hasResults = filteredSelectedValues.length > 0 || visibleUnselectedValues.length > 0
  const hasNoSearchResults = searchQuery && !hasResults

  // Render a filter value item
  const renderValueItem = ({ value, count }, isSelected) => {
    const rawValue = String(value)
    const displayValue = translateValue(rawValue, filterName)
    const needsTruncation = displayValue.length > 25

    return (
      <label
        key={value}
        className={`filter-value ${isSelected ? 'selected' : ''}`}
        title={needsTruncation ? displayValue : undefined}
      >
        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => onToggleValue(value)}
          aria-label={`${displayValue} (${count})`}
        />
        <span className="filter-value-name">{displayValue}</span>
        <span className="filter-value-count">{count.toLocaleString()}</span>
      </label>
    )
  }

  return (
    <div className="filter-values-panel">
      {/* Search input - only show if there are many values */}
      {showSearch && (
        <div className="filter-search-wrapper">
          <Search size={14} className="filter-search-icon" />
          <input
            type="text"
            className="filter-search-input"
            placeholder={`Buscar ${filterName.toLowerCase()}...`}
            value={searchQuery}
            onChange={handleSearchChange}
            aria-label={`Buscar en ${filterName}`}
          />
          {searchQuery && (
            <button 
              className="filter-search-clear"
              onClick={handleClearSearch}
              aria-label="Limpiar búsqueda"
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {/* Selected values - always shown at top */}
      {filteredSelectedValues.length > 0 && (
        <div className="filter-selected-section">
          <div className="filter-selected-header">
            <span className="filter-selected-label">Seleccionados</span>
            <span className="filter-selected-count">{selectedItems.length}</span>
          </div>
          <div className="filter-values filter-values-selected">
            {filteredSelectedValues.map((item) => renderValueItem(item, true))}
          </div>
        </div>
      )}

      {/* Divider between selected and unselected */}
      {filteredSelectedValues.length > 0 && visibleUnselectedValues.length > 0 && (
        <div className="filter-divider" />
      )}

      {/* Unselected values with pagination */}
      <div className="filter-values">
        {hasNoSearchResults ? (
          <div className="filter-no-results">
            No se encontraron resultados para "{searchQuery}"
          </div>
        ) : (
          visibleUnselectedValues.map((item) => renderValueItem(item, false))
        )}
      </div>

      {/* Pagination controls - only for unselected values */}
      {filteredUnselectedValues.length > ITEMS_PER_PAGE && (
        <div className="filter-pagination">
          {hasMore ? (
            <>
              <button 
                className="filter-load-more"
                onClick={handleLoadMore}
                aria-label={`Cargar ${Math.min(remainingCount, ITEMS_PER_PAGE)} más`}
              >
                <ChevronDown size={14} />
                <span>+{Math.min(remainingCount, ITEMS_PER_PAGE)} más</span>
              </button>
              
              {remainingCount > ITEMS_PER_PAGE && (
                <button 
                  className="filter-show-all"
                  onClick={handleShowAll}
                  aria-label={`Ver todos (${filteredUnselectedValues.length})`}
                >
                  Ver todos ({filteredUnselectedValues.length})
                </button>
              )}
            </>
          ) : (
            <button 
              className="filter-collapse"
              onClick={handleCollapse}
              aria-label="Mostrar menos"
            >
              <ChevronUp size={14} />
              <span>Mostrar menos</span>
            </button>
          )}
          
          {/* Results count indicator */}
          <span className="filter-results-count">
            {visibleCount >= filteredUnselectedValues.length 
              ? `${filteredUnselectedValues.length} de ${totalUnselectedCount}`
              : `${visibleCount} de ${filteredUnselectedValues.length}`
            }
            {searchQuery && ` (filtrado)`}
          </span>
        </div>
      )}

      {/* Simple count for small lists with search */}
      {filteredUnselectedValues.length <= ITEMS_PER_PAGE && filteredUnselectedValues.length > 0 && searchQuery && (
        <div className="filter-pagination">
          <span className="filter-results-count">
            {filteredUnselectedValues.length} resultado{filteredUnselectedValues.length !== 1 ? 's' : ''}
          </span>
        </div>
      )}
    </div>
  )
}

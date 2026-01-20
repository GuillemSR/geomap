/**
 * GeographicFilter - Multi-level geographic filtering
 * Tabs: Continentes | Regiones | Países | Bloques
 */
import { useMemo } from 'react'
import { Check, Globe2, MapPin, Flag, Users } from 'lucide-react'
import { useMapStore } from '../../store/useMapStore'
import { FilterEngine } from '../../services/filtering/FilterEngine'

const LEVEL_CONFIG = {
  continents: { label: 'Continentes', icon: Globe2 },
  regions: { label: 'Regiones', icon: MapPin },
  countries: { label: 'Países', icon: Flag },
  blocs: { label: 'Bloques', icon: Users }
}

export default function GeographicFilter() {
  const {
    points,
    geoLevel,
    setGeoLevel,
    selectedContinents,
    selectedRegions,
    selectedCountries,
    selectedBlocs,
    toggleContinent,
    toggleRegion,
    toggleCountry,
    toggleBloc,
    selectAllGeo,
    selectNoneGeo
  } = useMapStore()

  const filterEngine = useMemo(() => new FilterEngine(), [])

  // Get items for current level with counts
  const levelItems = useMemo(() => {
    switch (geoLevel) {
      case 'continents':
        return filterEngine.getContinentsWithCounts(points)
      case 'regions':
        return filterEngine.getRegionsWithCounts(points)
      case 'countries':
        return filterEngine.getCountriesWithCounts(points)
      case 'blocs':
        return filterEngine.getBlocsWithCounts(points)
      default:
        return []
    }
  }, [geoLevel, points, filterEngine])

  // Get selected set for current level
  const getSelectedSet = () => {
    switch (geoLevel) {
      case 'continents': return selectedContinents
      case 'regions': return selectedRegions
      case 'countries': return selectedCountries
      case 'blocs': return selectedBlocs
      default: return new Set()
    }
  }

  // Get toggle function for current level
  const getToggleFunction = () => {
    switch (geoLevel) {
      case 'continents': return toggleContinent
      case 'regions': return toggleRegion
      case 'countries': return toggleCountry
      case 'blocs': return toggleBloc
      default: return () => {}
    }
  }

  const selectedSet = getSelectedSet()
  const toggleFn = getToggleFunction()

  return (
    <div className="filter-panel">
      {/* Level Tabs */}
      <div className="level-tabs">
        {Object.entries(LEVEL_CONFIG).map(([level, config]) => {
          const Icon = config.icon
          return (
            <button
              key={level}
              className={`level-tab ${geoLevel === level ? 'active' : ''}`}
              onClick={() => setGeoLevel(level)}
              title={config.label}
            >
              <Icon size={16} />
              <span className="level-tab-label">{config.label}</span>
            </button>
          )
        })}
      </div>

      {/* Quick Actions */}
      <div className="quick-actions">
        <button
          className="quick-action-btn"
          onClick={() => selectAllGeo(geoLevel)}
        >
          TODO
        </button>
        <button
          className="quick-action-btn"
          onClick={() => selectNoneGeo(geoLevel)}
        >
          NADA
        </button>
        <span className="quick-action-count">
          {selectedSet.size} seleccionados
        </span>
      </div>

      {/* Items List */}
      <div className="filter-list">
        {levelItems.map(item => {
          const itemId = item.id || item.code
          const isSelected = selectedSet.has(itemId)
          const itemName = item.nameEs || item.name
          const count = item.count || item.pointCount || 0

          return (
            <label
              key={itemId}
              className={`filter-item ${isSelected ? 'selected' : ''}`}
            >
              <div className="filter-checkbox">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggleFn(itemId)}
                />
                <span className="checkbox-mark">
                  {isSelected && <Check size={12} />}
                </span>
              </div>
              
              <span className="filter-item-content">
                {item.flag && <span className="filter-item-flag">{item.flag}</span>}
                <span className="filter-item-name">{itemName}</span>
              </span>
              
              <span className="filter-item-count">{count.toLocaleString()}</span>
            </label>
          )
        })}

        {levelItems.length === 0 && (
          <div className="filter-empty">
            No hay datos disponibles
          </div>
        )}
      </div>
    </div>
  )
}

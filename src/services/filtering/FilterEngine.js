/**
 * FilterEngine - Core filtering logic for cascading filters
 * Handles geographic, category, and attribute-based filtering
 */
import geographyConfig from '../../config/geography.json'

// Countries data will be loaded dynamically
let countriesCache = null

export class FilterEngine {
  constructor(countriesData = null) {
    this.geography = geographyConfig
    this.countries = countriesData?.countries || countriesCache?.countries || []
    if (countriesData) {
      countriesCache = countriesData
    }
    this.continentsById = this.buildContinentsLookup()
    this.regionsById = this.buildRegionsLookup()
    this.countryByCode = this.buildCountryLookup()
    this.blocMembers = this.buildBlocMembersLookup()
  }

  static setCountriesData(data) {
    countriesCache = data
  }

  buildContinentsLookup() {
    const lookup = {}
    if (Array.isArray(this.geography.continents)) {
      this.geography.continents.forEach(c => {
        lookup[c.id] = c
      })
    }
    return lookup
  }

  buildRegionsLookup() {
    const lookup = {}
    if (Array.isArray(this.geography.regions)) {
      this.geography.regions.forEach(r => {
        lookup[r.id] = r
      })
    }
    return lookup
  }

  buildCountryLookup() {
    const lookup = {}
    this.countries.forEach(country => {
      lookup[country.code] = country
    })
    return lookup
  }

  buildBlocMembersLookup() {
    const lookup = {}
    // Handle both 'geopoliticalBlocks' and 'geopoliticalBlocs'
    const blocs = this.geography.geopoliticalBlocks || this.geography.geopoliticalBlocs || []
    
    if (Array.isArray(blocs)) {
      blocs.forEach(bloc => {
        lookup[bloc.id] = new Set(bloc.countries || bloc.members || [])
      })
    } else if (typeof blocs === 'object') {
      for (const [blocId, bloc] of Object.entries(blocs)) {
        lookup[blocId] = new Set(bloc.countries || bloc.members || [])
      }
    }
    return lookup
  }

  /**
   * Main filter function - applies all active filters
   */
  filter(points, filterState) {
    const {
      geoLevel,
      selectedContinents,
      selectedRegions,
      selectedCountries,
      selectedBlocs,
      enabledCategories,
      categoryFilters,
      searchQuery
    } = filterState

    let filtered = points

    // Apply geographic filter based on current level
    filtered = this.applyGeoFilter(filtered, {
      level: geoLevel,
      continents: selectedContinents,
      regions: selectedRegions,
      countries: selectedCountries,
      blocs: selectedBlocs
    })

    // Apply category filter
    // If no categories are enabled, show no points
    if (enabledCategories.size === 0) {
      return []
    }
    filtered = filtered.filter(point => 
      enabledCategories.has(point.properties.category)
    )

    // Apply category-specific attribute filters
    filtered = this.applyCategoryFilters(filtered, categoryFilters)

    // Apply search filter
    if (searchQuery && searchQuery.trim().length > 0) {
      filtered = this.applySearchFilter(filtered, searchQuery.trim().toLowerCase())
    }

    return filtered
  }

  /**
   * Apply geographic filter based on the active level
   */
  applyGeoFilter(points, geoState) {
    const { level, continents, regions, countries, blocs } = geoState

    // If nothing is selected, show all points
    switch (level) {
      case 'continents':
        if (continents.size === 0) return points
        return points.filter(p => continents.has(p.properties.location.continent))

      case 'regions':
        if (regions.size === 0) return points
        return points.filter(p => regions.has(p.properties.location.region))

      case 'countries':
        if (countries.size === 0) return points
        return points.filter(p => countries.has(p.properties.location.countryCode))

      case 'blocs':
        if (blocs.size === 0) return points
        return points.filter(p => {
          const countryCode = p.properties.location.countryCode
          return Array.from(blocs).some(blocId => 
            this.blocMembers[blocId]?.has(countryCode)
          )
        })

      default:
        return points
    }
  }

  /**
   * Apply category-specific attribute filters
   * Supports both Set (multiselect) and Array [min, max] (range) filters
   */
  applyCategoryFilters(points, categoryFilters) {
    if (!categoryFilters || Object.keys(categoryFilters).length === 0) {
      return points
    }

    return points.filter(point => {
      const category = point.properties.category
      const filters = categoryFilters[category]

      if (!filters) return true

      // Point must match ALL active filters for its category
      for (const [filterId, filterValue] of Object.entries(filters)) {
        const pointValue = this.getPointFilterValue(point, filterId)
        
        // Check if this is a range filter (Array with [min, max])
        if (Array.isArray(filterValue)) {
          // Range filter - filterValue is [min, max]
          if (filterValue.length === 2 && filterValue[0] !== null && filterValue[1] !== null) {
            const [min, max] = filterValue
            const numValue = parseFloat(pointValue)
            
            // Skip points with invalid numeric values
            if (isNaN(numValue)) continue
            
            // Check if value is within range
            if (numValue < min || numValue > max) {
              return false
            }
          }
        } else if (filterValue instanceof Set) {
          // Multiselect filter - filterValue is a Set
          if (filterValue.size === 0) continue
          
          if (!filterValue.has(pointValue)) {
            return false
          }
        }
      }

      return true
    })
  }

  /**
   * Get the value of a filter field from a point
   */
  getPointFilterValue(point, filterId) {
    // Map common filter IDs to point paths
    const fieldMap = {
      'primaryCommodity': 'properties.attributes.primaryCommodity',
      'developmentStage': 'properties.attributes.developmentStage',
      'company': 'properties.attributes.company',
      'assetType': 'properties.attributes.assetType'
    }

    const path = fieldMap[filterId] || `properties.attributes.${filterId}`
    return this.getNestedValue(point, path)
  }

  /**
   * Apply text search filter
   */
  applySearchFilter(points, query) {
    return points.filter(point => 
      point.searchIndex && point.searchIndex.includes(query)
    )
  }

  /**
   * Count points matching a geographic filter
   */
  countByGeo(points, level, id) {
    switch (level) {
      case 'continents':
        return points.filter(p => p.properties.location.continent === id).length

      case 'regions':
        return points.filter(p => p.properties.location.region === id).length

      case 'countries':
        return points.filter(p => p.properties.location.countryCode === id).length

      case 'blocs':
        const members = this.blocMembers[id]
        if (!members) return 0
        return points.filter(p => members.has(p.properties.location.countryCode)).length

      default:
        return 0
    }
  }

  /**
   * Count points matching a filter value
   */
  countByFilterValue(points, categoryId, filterId, value) {
    return points.filter(point => {
      if (point.properties.category !== categoryId) return false
      const pointValue = this.getPointFilterValue(point, filterId)
      return pointValue === value
    }).length
  }

  /**
   * Get all continent IDs
   */
  getAllContinentIds() {
    return Object.keys(this.continentsById)
  }

  /**
   * Get all region IDs
   */
  getAllRegionIds() {
    return Object.keys(this.regionsById)
  }

  /**
   * Get all country codes
   */
  getAllCountryCodes() {
    return this.countries.map(c => c.code)
  }

  /**
   * Get all bloc IDs
   */
  getAllBlocIds() {
    return Object.keys(this.blocMembers)
  }

  /**
   * Get continents with point counts
   */
  getContinentsWithCounts(points) {
    const result = []
    
    for (const [id, continent] of Object.entries(this.continentsById)) {
      const count = this.countByGeo(points, 'continents', id)
      result.push({
        id,
        name: continent.name,
        nameEs: continent.name, // Already in Spanish in config
        icon: continent.icon,
        count
      })
    }
    
    return result.sort((a, b) => b.count - a.count)
  }

  /**
   * Get regions with point counts
   */
  getRegionsWithCounts(points, continentFilter = null) {
    const result = []
    
    for (const [id, region] of Object.entries(this.regionsById)) {
      if (continentFilter && region.continent !== continentFilter) continue
      
      const count = this.countByGeo(points, 'regions', id)
      result.push({
        id,
        name: region.name,
        nameEs: region.name,
        continent: region.continent,
        count
      })
    }
    
    return result.sort((a, b) => b.count - a.count)
  }

  /**
   * Get countries with point counts
   */
  getCountriesWithCounts(points, regionFilter = null) {
    const result = []
    
    for (const country of this.countries) {
      if (regionFilter && country.region !== regionFilter) continue
      
      const count = points.filter(p => p.properties.location.countryCode === country.code).length
      
      if (count > 0) {
        result.push({
          code: country.code,
          name: country.name?.en || country.name,
          nameEs: country.name?.es || country.name,
          flag: country.flag,
          continent: country.continent,
          region: country.region,
          count
        })
      }
    }
    
    return result.sort((a, b) => b.count - a.count)
  }

  /**
   * Get blocs with point counts
   */
  getBlocsWithCounts(points) {
    const result = []
    const blocs = this.geography.geopoliticalBlocks || this.geography.geopoliticalBlocs || []
    const blocsArray = Array.isArray(blocs) ? blocs : Object.values(blocs)
    
    for (const bloc of blocsArray) {
      const id = bloc.id
      const count = this.countByGeo(points, 'blocs', id)
      result.push({
        id,
        name: bloc.name,
        icon: bloc.icon,
        memberCount: (bloc.countries || bloc.members || []).length,
        pointCount: count
      })
    }
    
    return result.sort((a, b) => b.pointCount - a.pointCount)
  }

  getNestedValue(obj, path) {
    return path.split('.').reduce((current, key) => current?.[key], obj)
  }
}

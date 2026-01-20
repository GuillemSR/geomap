/**
 * DataRegistry - Central catalog of all datasets and collections
 * Manages loading, caching, and access to point data
 */
import { DataLoader } from './DataLoader'
import { DataNormalizer } from './DataNormalizer'
import { DataMerger } from './DataMerger'
import datasetsConfig from '../../config/datasets.json'
import categoriesConfig from '../../config/categories.json'

export class DataRegistry {
  static instance = null

  constructor() {
    this.collections = new Map()
    this.datasets = new Map()
    this.points = []
    this.pointsById = new Map()
    this.countriesData = null
    this.isLoaded = false
    this.isLoading = false
  }

  static getInstance() {
    if (!DataRegistry.instance) {
      DataRegistry.instance = new DataRegistry()
    }
    return DataRegistry.instance
  }

  static resetInstance() {
    DataRegistry.instance = null
  }

  /**
   * Load countries lookup data
   */
  async loadCountriesData() {
    if (this.countriesData) return this.countriesData
    
    try {
      const response = await fetch('/data/lookups/countries.json')
      this.countriesData = await response.json()
      return this.countriesData
    } catch (error) {
      console.error('Error loading countries data:', error)
      this.countriesData = { countries: [] }
      return this.countriesData
    }
  }

  /**
   * Load all collections defined in config
   */
  async loadAllCollections() {
    // Prevent double loading
    if (this.isLoaded || this.isLoading) {
      console.log('Already loaded or loading, skipping...')
      return
    }
    this.isLoading = true
    
    // First load countries data
    await this.loadCountriesData()
    
    const collectionConfigs = datasetsConfig.collections
    
    for (const [collectionId, collectionConfig] of Object.entries(collectionConfigs)) {
      await this.loadCollection(collectionId, collectionConfig)
    }

    this.isLoaded = true
    this.isLoading = false
    console.log(`DataRegistry loaded: ${this.points.length} total points`)
  }

  /**
   * Load a single collection (which may contain multiple datasets)
   */
  async loadCollection(collectionId, collectionConfig) {
    console.log(`Loading collection: ${collectionId}`)
    
    const datasetIds = collectionConfig.datasets || []
    const normalizedDatasets = []

    for (const datasetId of datasetIds) {
      const datasetConfig = datasetsConfig.datasets[datasetId]
      
      if (!datasetConfig) {
        console.warn(`Dataset not found: ${datasetId}`)
        continue
      }

      try {
        // Load raw data
        const rawData = await DataLoader.load(datasetConfig.source)
        console.log(`Loaded ${rawData.length} raw records from ${datasetId}`)

        // Normalize data (pass countries data)
        const normalizer = new DataNormalizer({
          ...datasetConfig,
          category: collectionConfig.category
        }, this.countriesData)
        const normalizedData = normalizer.normalize(rawData)
        console.log(`Normalized ${normalizedData.length} points from ${datasetId}`)

        normalizedDatasets.push(normalizedData)
        this.datasets.set(datasetId, {
          config: datasetConfig,
          pointCount: normalizedData.length
        })
      } catch (error) {
        console.error(`Error loading dataset ${datasetId}:`, error)
      }
    }

    // Merge datasets with deduplication
    const merger = new DataMerger(collectionConfig.deduplication || {})
    const mergedPoints = merger.merge(normalizedDatasets)

    // Store collection
    this.collections.set(collectionId, {
      config: collectionConfig,
      points: mergedPoints,
      pointCount: mergedPoints.length
    })

    // Add to global points array
    this.points.push(...mergedPoints)
    
    // Index by ID for fast lookup
    mergedPoints.forEach(point => {
      this.pointsById.set(point.id, point)
    })

    console.log(`Collection ${collectionId} loaded: ${mergedPoints.length} points`)
  }

  /**
   * Get all loaded points
   */
  getAllPoints() {
    return this.points
  }

  /**
   * Get points for a specific collection
   */
  getCollectionPoints(collectionId) {
    return this.collections.get(collectionId)?.points || []
  }

  /**
   * Get a single point by ID
   */
  getPointById(pointId) {
    return this.pointsById.get(pointId)
  }

  /**
   * Get collection metadata
   */
  getCollectionInfo(collectionId) {
    return this.collections.get(collectionId)
  }

  /**
   * Get all collection IDs
   */
  getCollectionIds() {
    return Array.from(this.collections.keys())
  }

  /**
   * Get category configuration
   */
  getCategoryConfig(categoryId) {
    return categoriesConfig.categories[categoryId]
  }

  /**
   * Get all categories
   */
  getAllCategories() {
    return categoriesConfig.categories
  }

  /**
   * Get unique values for a field across all points
   * Useful for building dynamic filter options
   */
  getUniqueValues(fieldPath, options = {}) {
    const { categoryFilter, limit } = options
    const valueCounts = new Map()

    const pointsToScan = categoryFilter 
      ? this.points.filter(p => p.properties.category === categoryFilter)
      : this.points

    for (const point of pointsToScan) {
      const value = this.getNestedValue(point, fieldPath)
      
      if (value !== null && value !== undefined && value !== '') {
        const count = valueCounts.get(value) || 0
        valueCounts.set(value, count + 1)
      }
    }

    // Sort by count (descending) and convert to array
    let result = Array.from(valueCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([value, count]) => ({ value, count }))

    if (limit) {
      result = result.slice(0, limit)
    }

    return result
  }

  getNestedValue(obj, path) {
    return path.split('.').reduce((current, key) => current?.[key], obj)
  }

  /**
   * Get statistics about loaded data
   */
  getStats() {
    const stats = {
      totalPoints: this.points.length,
      collections: {},
      byCategory: {},
      byCountry: {},
      byContinent: {}
    }

    for (const [id, collection] of this.collections) {
      stats.collections[id] = collection.pointCount
    }

    for (const point of this.points) {
      // By category
      const category = point.properties.category
      stats.byCategory[category] = (stats.byCategory[category] || 0) + 1

      // By country
      const country = point.properties.location.countryCode || 'unknown'
      stats.byCountry[country] = (stats.byCountry[country] || 0) + 1

      // By continent
      const continent = point.properties.location.continent || 'unknown'
      stats.byContinent[continent] = (stats.byContinent[continent] || 0) + 1
    }

    return stats
  }
}

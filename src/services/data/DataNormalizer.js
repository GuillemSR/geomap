/**
 * DataNormalizer - Transforms raw data into a unified schema
 * Handles field mapping, geocoding, and data enrichment
 */
import geographyConfig from '../../config/geography.json'

export class DataNormalizer {
  constructor(datasetConfig, countriesData) {
    this.config = datasetConfig
    this.schema = datasetConfig.schema
    this.countriesData = countriesData
    this.countriesLookup = this.buildCountriesLookup()
  }

  buildCountriesLookup() {
    const lookup = {}
    if (!this.countriesData?.countries) return lookup
    
    this.countriesData.countries.forEach(country => {
      // Handle both formats: {name: "USA"} or {name: {en: "USA", es: "EE.UU."}}
      const nameEn = typeof country.name === 'string' ? country.name : country.name?.en
      const nameEs = country.name_es || (typeof country.name === 'object' ? country.name?.es : country.name)
      
      if (!nameEn) return
      
      // Index by ISO alpha-2 code (e.g., "US", "GB")
      lookup[country.code.toLowerCase()] = country
      
      // Index by ISO alpha-3 code if available (e.g., "USA", "GBR")
      if (country.code3) {
        lookup[country.code3.toLowerCase()] = country
      }
      
      // Index by names
      lookup[nameEn.toLowerCase()] = country
      if (nameEs) lookup[nameEs.toLowerCase()] = country
      
      // Also index common variations
      if (country.code === 'US') {
        lookup['united states of america'] = country
      }
      if (country.code === 'GB') {
        lookup['uk'] = country
        lookup['united kingdom'] = country
      }
    })
    return lookup
  }

  normalize(rawData) {
    return rawData
      .map((item, index) => this.normalizeItem(item, index))
      .filter(item => item !== null)
  }

  normalizeItem(item, index) {
    try {
      const { schema } = this
      
      // Extract coordinates
      const lat = this.getFieldValue(item, schema.latField)
      const lon = this.getFieldValue(item, schema.lonField)
      
      // Skip items without valid coordinates
      if (!this.isValidCoordinate(lat, lon)) {
        return null
      }

      // Get country info
      const countryRaw = this.getFieldValue(item, schema.countryField)
      const countryInfo = this.resolveCountry(countryRaw)
      
      // Get country name (handle both formats)
      const countryName = countryInfo 
        ? (typeof countryInfo.name === 'string' ? countryInfo.name : countryInfo.name?.en)
        : countryRaw

      // Build normalized point
      const normalizedPoint = {
        id: this.generateId(item, index),
        sourceDatasetId: this.config.id,
        geometry: {
          type: 'Point',
          coordinates: [parseFloat(lon), parseFloat(lat)],
          accuracy: this.determineAccuracy(item)
        },
        properties: {
          name: this.getFieldValue(item, schema.nameField) || 'Unknown',
          type: this.config.id.includes('mine') ? 'mine' : 'point',
          category: this.config.category || 'uncategorized',
          location: {
            country: countryName || 'Unknown',
            countryCode: countryInfo?.code || null,
            continent: countryInfo?.continent || 'unknown',
            region: countryInfo?.region || 'unknown',
            flag: countryInfo?.flag || null
          },
          attributes: this.extractAttributes(item),
          metadata: {
            source: this.config.metadata?.source || this.config.name,
            quality: this.config.metadata?.quality || 'medium',
            lastUpdated: this.config.metadata?.lastUpdated || new Date().toISOString().slice(0, 7)
          }
        },
        // Pre-compute search index for fast filtering
        searchIndex: this.buildSearchIndex(item, countryInfo)
      }

      return normalizedPoint
    } catch (error) {
      console.warn(`Error normalizing item at index ${index}:`, error)
      return null
    }
  }

  getFieldValue(item, fieldPath) {
    if (!fieldPath) return null
    
    // Handle nested paths like "properties.name"
    const parts = fieldPath.split('.')
    let value = item
    
    for (const part of parts) {
      if (value === null || value === undefined) return null
      value = value[part]
    }
    
    return value
  }

  isValidCoordinate(lat, lon) {
    const latNum = parseFloat(lat)
    const lonNum = parseFloat(lon)
    
    return !isNaN(latNum) && !isNaN(lonNum) &&
           latNum >= -90 && latNum <= 90 &&
           lonNum >= -180 && lonNum <= 180
  }

  generateId(item, index) {
    const { schema } = this
    const idValue = this.getFieldValue(item, schema.idField)
    
    if (idValue) {
      return `${this.config.id}_${idValue}`
    }
    
    return `${this.config.id}_${index}`
  }

  determineAccuracy(item) {
    // Could be enhanced to check coordinate decimal places
    const lat = this.getFieldValue(item, this.schema.latField)
    if (!lat) return 'low'
    
    const decimalPlaces = (lat.toString().split('.')[1] || '').length
    
    if (decimalPlaces >= 5) return 'high'
    if (decimalPlaces >= 3) return 'medium'
    return 'low'
  }

  resolveCountry(countryRaw) {
    if (!countryRaw) return null
    
    const key = countryRaw.toString().toLowerCase().trim()
    return this.countriesLookup[key] || null
  }

  extractAttributes(item) {
    const { schema } = this
    const attributes = {}
    
    if (schema.attributes) {
      for (const [attrKey, fieldPath] of Object.entries(schema.attributes)) {
        const value = this.getFieldValue(item, fieldPath)
        if (value !== null && value !== undefined && value !== '') {
          attributes[attrKey] = value
        }
      }
    }
    
    return attributes
  }

  buildSearchIndex(item, countryInfo) {
    const parts = []
    
    // Add name
    const name = this.getFieldValue(item, this.schema.nameField)
    if (name) parts.push(name.toLowerCase())
    
    // Add country names (handle both formats)
    if (countryInfo) {
      const nameEn = typeof countryInfo.name === 'string' ? countryInfo.name : countryInfo.name?.en
      const nameEs = countryInfo.name_es || (typeof countryInfo.name === 'object' ? countryInfo.name?.es : null)
      
      if (nameEn) parts.push(nameEn.toLowerCase())
      if (nameEs) parts.push(nameEs.toLowerCase())
      parts.push(countryInfo.code.toLowerCase())
    }
    
    // Add key attributes
    if (this.schema.attributes) {
      for (const fieldPath of Object.values(this.schema.attributes)) {
        const value = this.getFieldValue(item, fieldPath)
        if (value && typeof value === 'string') {
          parts.push(value.toLowerCase())
        }
      }
    }
    
    return parts.join(' ')
  }
}

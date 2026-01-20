/**
 * i18n - Internationalization utilities for translating data values
 * 
 * This module translates English data values (from raw data files) to Spanish
 * for display in the UI, while preserving proper names (companies, ports, etc.)
 */
import translations from '../i18n/translations.json'

// Context detection patterns - maps field/filter names to translation dictionaries
const contextPatterns = {
  commodities: [
    'commodity', 'primarycommodity', 'secondarycommodity', 'othercommodities',
    'mineral', 'commodity principal', 'commodities'
  ],
  fuelTypes: [
    'fuel', 'primaryfuel', 'otherfuel', 'combustible', 'tipo de combustible',
    'energy', 'energía', 'fueltype'
  ],
  assetTypes: [
    'assettype', 'asset', 'tipo de activo', 'type', 'facility'
  ],
  portSizes: [
    'portsize', 'port size', 'tamaño', 'tamaño del puerto', 'size'
  ],
  confidence: [
    'confidence', 'confianza', 'reliability', 'certainty'
  ]
}

/**
 * Detect which translation dictionary to use based on context/field name
 * @param {string} context - The field name or filter name
 * @returns {string|null} - Dictionary key or null if not found
 */
function detectDictionary(context) {
  if (!context) return null
  
  const normalizedContext = context.toLowerCase().trim()
  
  for (const [dictKey, patterns] of Object.entries(contextPatterns)) {
    for (const pattern of patterns) {
      if (normalizedContext.includes(pattern)) {
        return dictKey
      }
    }
  }
  
  return null
}

/**
 * Translate a single value using the specified dictionary
 * @param {string} value - The value to translate
 * @param {string} dictKey - The dictionary key to use
 * @returns {string} - Translated value or original if not found
 */
function translateFromDict(value, dictKey) {
  if (!value || !dictKey) return value
  
  const dict = translations[dictKey]
  if (!dict) return value
  
  const normalizedValue = value.toLowerCase().trim()
  
  // Direct lookup
  if (dict[normalizedValue]) {
    return dict[normalizedValue]
  }
  
  return null
}

/**
 * Translate a value based on its context (field name)
 * This is the main function to use throughout the application
 * 
 * @param {string} value - The value to translate (e.g., "gold", "Coal", "Mine")
 * @param {string} context - The field/filter name for context detection
 * @returns {string} - Translated value or original if no translation found
 * 
 * @example
 * translateValue("gold", "primaryCommodity") // "Oro"
 * translateValue("Coal", "primaryFuel") // "Carbón"
 * translateValue("Mine;Plant", "assetType") // "Mina y planta"
 * translateValue("Exxon Mobil", "owner") // "Exxon Mobil" (preserved)
 */
export function translateValue(value, context) {
  if (!value || typeof value !== 'string') {
    return value ?? ''
  }
  
  const trimmedValue = value.trim()
  if (!trimmedValue) return ''
  
  // Detect which dictionary to use
  const dictKey = detectDictionary(context)
  
  if (dictKey) {
    // Try direct translation
    const translated = translateFromDict(trimmedValue, dictKey)
    if (translated) {
      return translated
    }
  }
  
  // Try generic translations (unknown, other, none, etc.)
  const genericTranslation = translateFromDict(trimmedValue, 'generic')
  if (genericTranslation) {
    return genericTranslation
  }
  
  // No translation found - return formatted original
  // This preserves proper names (companies, ports, etc.)
  return formatProperName(trimmedValue)
}

/**
 * Format a proper name with appropriate capitalization
 * Used for values that don't have translations (company names, etc.)
 * 
 * @param {string} value - The value to format
 * @returns {string} - Formatted value
 */
export function formatProperName(value) {
  if (!value) return ''
  
  // Already properly capitalized (starts with uppercase)
  if (value[0] === value[0].toUpperCase()) {
    return value
  }
  
  // Capitalize first letter of each word for multi-word values
  return value
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
}

/**
 * Batch translate multiple values
 * Useful for translating arrays of filter options
 * 
 * @param {string[]} values - Array of values to translate
 * @param {string} context - The field/filter name for context detection
 * @returns {Array<{original: string, translated: string}>} - Array of original and translated pairs
 */
export function translateValues(values, context) {
  if (!Array.isArray(values)) return []
  
  return values.map(value => ({
    original: value,
    translated: translateValue(value, context)
  }))
}

/**
 * Get all available translations for a specific category
 * Useful for debugging or showing all possible values
 * 
 * @param {string} category - The category key (commodities, fuelTypes, etc.)
 * @returns {Object} - Dictionary of translations for that category
 */
export function getTranslations(category) {
  return translations[category] || {}
}

/**
 * Check if a value has a translation available
 * 
 * @param {string} value - The value to check
 * @param {string} context - The field/filter name for context detection
 * @returns {boolean} - True if translation exists
 */
export function hasTranslation(value, context) {
  if (!value) return false
  
  const dictKey = detectDictionary(context)
  if (!dictKey) return false
  
  const dict = translations[dictKey]
  if (!dict) return false
  
  return dict[value.toLowerCase().trim()] !== undefined
}

export default {
  translateValue,
  translateValues,
  formatProperName,
  getTranslations,
  hasTranslation
}

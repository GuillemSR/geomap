/**
 * DataLoader - Handles loading data from various sources
 * Supports JSON, CSV (via PapaParse), and future API endpoints
 */
import Papa from 'papaparse'

export class DataLoader {
  static async load(source) {
    const { type, path, url, dataPath } = source
    
    let data
    switch (type) {
      case 'json':
        data = await DataLoader.loadJSON(path || url, dataPath)
        break
      case 'csv':
        data = await DataLoader.loadCSV(path || url)
        break
      case 'api':
        data = await DataLoader.loadAPI(url, source.options)
        break
      default:
        throw new Error(`Unsupported source type: ${type}`)
    }
    
    return data
  }

  static async loadJSON(path, dataPath = null) {
    try {
      const response = await fetch(path)
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }
      let data = await response.json()
      
      // If dataPath is specified, navigate to that path
      if (dataPath) {
        data = dataPath.split('.').reduce((obj, key) => obj?.[key], data)
        if (Array.isArray(data)) return data
        return data ? [data] : []
      }
      
      // Handle both array and object with features array (GeoJSON-like)
      if (Array.isArray(data)) {
        return data
      } else if (data.features && Array.isArray(data.features)) {
        return data.features
      } else if (data.data && Array.isArray(data.data)) {
        return data.data
      }
      
      // If it's an object, wrap it in an array
      return [data]
    } catch (error) {
      console.error(`Error loading JSON from ${path}:`, error)
      throw error
    }
  }

  static async loadCSV(path) {
    try {
      const response = await fetch(path)
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }
      const text = await response.text()
      
      return new Promise((resolve, reject) => {
        Papa.parse(text, {
          header: true,
          skipEmptyLines: true,
          dynamicTyping: true,
          complete: (results) => {
            if (results.errors.length > 0) {
              console.warn('CSV parsing warnings:', results.errors)
            }
            resolve(results.data)
          },
          error: (error) => {
            reject(error)
          }
        })
      })
    } catch (error) {
      console.error(`Error loading CSV from ${path}:`, error)
      throw error
    }
  }

  static async loadAPI(url, options = {}) {
    try {
      const response = await fetch(url, {
        method: options.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...options.headers
        },
        body: options.body ? JSON.stringify(options.body) : undefined
      })
      
      if (!response.ok) {
        throw new Error(`API error! status: ${response.status}`)
      }
      
      const data = await response.json()
      
      // Navigate to the data array using a path if provided
      if (options.dataPath) {
        return options.dataPath.split('.').reduce((obj, key) => obj?.[key], data) || []
      }
      
      return Array.isArray(data) ? data : [data]
    } catch (error) {
      console.error(`Error loading from API ${url}:`, error)
      throw error
    }
  }
}

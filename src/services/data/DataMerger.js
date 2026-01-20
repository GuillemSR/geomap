/**
 * DataMerger - Merges multiple datasets with deduplication
 * Uses spatial proximity to identify and merge duplicate points
 */

export class DataMerger {
  constructor(options = {}) {
    this.radiusMeters = options.radiusMeters || 100
    this.priorityField = options.priorityField || 'metadata.quality'
    this.priorityOrder = { high: 3, medium: 2, low: 1 }
  }

  /**
   * Merge multiple datasets into one, removing duplicates by proximity
   * @param {Array<Array>} datasets - Array of normalized point arrays
   * @returns {Array} Merged and deduplicated points
   */
  merge(datasets) {
    if (datasets.length === 0) return []
    if (datasets.length === 1) return datasets[0]

    // Flatten all points
    const allPoints = datasets.flat()
    
    if (allPoints.length === 0) return []

    // Build spatial index for deduplication
    return this.deduplicateByProximity(allPoints)
  }

  /**
   * Remove duplicate points that are within radiusMeters of each other
   * Keeps the point with higher priority (or first if equal)
   */
  deduplicateByProximity(points) {
    const deduplicated = []
    const processed = new Set()

    // Sort by priority (highest first)
    const sortedPoints = [...points].sort((a, b) => {
      const priorityA = this.getPriority(a)
      const priorityB = this.getPriority(b)
      return priorityB - priorityA
    })

    for (const point of sortedPoints) {
      if (processed.has(point.id)) continue

      // Check if this point is too close to any already accepted point
      const isDuplicate = deduplicated.some(existing => 
        this.arePointsNearby(point, existing)
      )

      if (!isDuplicate) {
        deduplicated.push(point)
      }

      processed.add(point.id)
    }

    console.log(`Deduplication: ${points.length} -> ${deduplicated.length} points (removed ${points.length - deduplicated.length} duplicates)`)

    return deduplicated
  }

  /**
   * Check if two points are within the deduplication radius
   */
  arePointsNearby(point1, point2) {
    const [lon1, lat1] = point1.geometry.coordinates
    const [lon2, lat2] = point2.geometry.coordinates

    const distance = this.haversineDistance(lat1, lon1, lat2, lon2)
    return distance <= this.radiusMeters
  }

  /**
   * Calculate distance between two points in meters using Haversine formula
   */
  haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371000 // Earth's radius in meters
    const dLat = this.toRad(lat2 - lat1)
    const dLon = this.toRad(lon2 - lon1)
    
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2)
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    
    return R * c
  }

  toRad(deg) {
    return deg * (Math.PI / 180)
  }

  /**
   * Get priority value for a point
   */
  getPriority(point) {
    const value = this.getNestedValue(point, this.priorityField)
    return this.priorityOrder[value] || 0
  }

  getNestedValue(obj, path) {
    return path.split('.').reduce((current, key) => current?.[key], obj)
  }
}

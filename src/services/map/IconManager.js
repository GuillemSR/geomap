/**
 * IconManager - Handles loading and registering SVG icons with MapLibre
 * Converts SVG icons to image format for use in symbol layers
 */
import mapIconsConfig from '../../config/mapIcons.json'

// Import all SVG icons
import pickaxeSvg from '../../assets/icons/minerals/pickaxe.svg'
import mountainSvg from '../../assets/icons/minerals/mountain.svg'
import factorySvg from '../../assets/icons/minerals/factory.svg'
import sunSvg from '../../assets/icons/energy/sun.svg'
import windSvg from '../../assets/icons/energy/wind.svg'
import dropletSvg from '../../assets/icons/energy/droplet.svg'
import radiationSvg from '../../assets/icons/energy/radiation.svg'
import flameSvg from '../../assets/icons/energy/flame.svg'
import zapSvg from '../../assets/icons/energy/zap.svg'
import anchorSvg from '../../assets/icons/ports/anchor.svg'
import shipSvg from '../../assets/icons/ports/ship.svg'
import sailboatSvg from '../../assets/icons/ports/sailboat.svg'

// Icon SVG mapping
const ICON_SVGS = {
  pickaxe: pickaxeSvg,
  mountain: mountainSvg,
  factory: factorySvg,
  sun: sunSvg,
  wind: windSvg,
  droplet: dropletSvg,
  radiation: radiationSvg,
  flame: flameSvg,
  zap: zapSvg,
  anchor: anchorSvg,
  ship: shipSvg,
  sailboat: sailboatSvg
}

export class IconManager {
  constructor(map) {
    this.map = map
    this.config = mapIconsConfig
    this.loadedIcons = new Set()
  }

  /**
   * Load all icons into the map
   * Creates colored versions for each category/type combination
   */
  async loadAllIcons() {
    const promises = []

    // Load each icon in each color variant needed
    for (const [categoryId, category] of Object.entries(this.config.categories)) {
      for (const [typeName, typeConfig] of Object.entries(category.types)) {
        const iconName = `${categoryId}-${typeName.toLowerCase().replace(/\s+/g, '-')}`
        promises.push(
          this.loadIcon(iconName, typeConfig.icon, typeConfig.color)
        )
      }
      
      // Also load default icon for category
      promises.push(
        this.loadIcon(`${categoryId}-default`, category.defaultIcon, category.defaultColor)
      )
    }

    await Promise.all(promises)
    console.log(`IconManager: Loaded ${this.loadedIcons.size} icons`)
  }

  /**
   * Load a single icon with specified color
   */
  async loadIcon(name, iconKey, color) {
    if (this.loadedIcons.has(name)) return
    if (this.map.hasImage(name)) {
      this.loadedIcons.add(name)
      return
    }

    const svgUrl = ICON_SVGS[iconKey]
    if (!svgUrl) {
      console.warn(`IconManager: Unknown icon key "${iconKey}"`)
      return
    }

    try {
      // Fetch the SVG content
      const response = await fetch(svgUrl)
      let svgText = await response.text()

      // Replace stroke color with our custom color
      svgText = svgText.replace(/stroke="currentColor"/g, `stroke="${color}"`)
      svgText = svgText.replace(/stroke-width="2"/g, 'stroke-width="2.5"')

      // Add a white background circle for better visibility
      const svgWithBackground = this.addBackgroundToSvg(svgText, color)

      // Convert to image
      const img = await this.svgToImage(svgWithBackground, 32, 32)

      // Add to map
      this.map.addImage(name, img, { sdf: false })
      this.loadedIcons.add(name)
    } catch (error) {
      console.error(`IconManager: Failed to load icon "${name}":`, error)
    }
  }

  /**
   * Add a circular background to SVG for better map visibility
   */
  addBackgroundToSvg(svgText, strokeColor) {
    // Parse the SVG
    const parser = new DOMParser()
    const doc = parser.parseFromString(svgText, 'image/svg+xml')
    const svg = doc.querySelector('svg')

    if (!svg) return svgText

    // Create background circle
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    bg.setAttribute('cx', '12')
    bg.setAttribute('cy', '12')
    bg.setAttribute('r', '11')
    bg.setAttribute('fill', '#1e293b')  // Dark background
    bg.setAttribute('stroke', strokeColor)
    bg.setAttribute('stroke-width', '1.5')

    // Insert background as first child
    svg.insertBefore(bg, svg.firstChild)

    // Serialize back to string
    const serializer = new XMLSerializer()
    return serializer.serializeToString(svg)
  }

  /**
   * Convert SVG string to HTMLImageElement
   */
  svgToImage(svgText, width, height) {
    return new Promise((resolve, reject) => {
      const img = new Image(width, height)
      const blob = new Blob([svgText], { type: 'image/svg+xml' })
      const url = URL.createObjectURL(blob)

      img.onload = () => {
        URL.revokeObjectURL(url)
        resolve(img)
      }

      img.onerror = (e) => {
        URL.revokeObjectURL(url)
        reject(e)
      }

      img.src = url
    })
  }

  /**
   * Get the icon name for a specific point based on its properties
   */
  getIconName(point) {
    const category = point.properties?.category
    const attributes = point.properties?.attributes || {}

    if (!category || !this.config.categories[category]) {
      return 'minerals-default' // Fallback
    }

    const categoryConfig = this.config.categories[category]

    // Determine type based on category
    let type = null
    switch (category) {
      case 'minerals':
        type = attributes.assetType
        break
      case 'energy':
        type = attributes.primaryFuel
        break
      case 'ports':
        type = attributes.portSize
        break
    }

    // Check if we have this specific type
    if (type && categoryConfig.types[type]) {
      return `${category}-${type.toLowerCase().replace(/\s+/g, '-')}`
    }

    return `${category}-default`
  }

  /**
   * Get icon configuration for a type
   */
  getIconConfig(category, type) {
    const categoryConfig = this.config.categories[category]
    if (!categoryConfig) return null

    if (type && categoryConfig.types[type]) {
      return categoryConfig.types[type]
    }

    return {
      icon: categoryConfig.defaultIcon,
      color: categoryConfig.defaultColor,
      size: 1.0
    }
  }

  /**
   * Get network style configuration
   */
  getNetworkStyle(networkType) {
    return this.config.networks[networkType] || null
  }

  /**
   * Generate the icon expression for MapLibre style
   * Returns a match expression that selects icon based on category and type
   */
  generateIconExpression() {
    const cases = []

    // Build match cases for each category/type
    for (const [categoryId, category] of Object.entries(this.config.categories)) {
      for (const typeName of Object.keys(category.types)) {
        const iconName = `${categoryId}-${typeName.toLowerCase().replace(/\s+/g, '-')}`
        cases.push(`${categoryId}|${typeName}`)
        cases.push(iconName)
      }
    }

    // Return expression that concatenates category and type for matching
    return [
      'match',
      ['concat', ['get', 'category'], '|', ['coalesce', ['get', 'subtype'], 'default']],
      ...cases,
      'minerals-default' // Fallback
    ]
  }

  /**
   * Generate size expression based on type
   */
  generateSizeExpression() {
    const cases = []

    for (const [categoryId, category] of Object.entries(this.config.categories)) {
      for (const [typeName, typeConfig] of Object.entries(category.types)) {
        cases.push(`${categoryId}|${typeName}`)
        cases.push(typeConfig.size || 1.0)
      }
    }

    return [
      'match',
      ['concat', ['get', 'category'], '|', ['coalesce', ['get', 'subtype'], 'default']],
      ...cases,
      1.0 // Fallback size
    ]
  }
}

export default IconManager

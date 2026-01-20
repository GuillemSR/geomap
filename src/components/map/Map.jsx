/**
 * Map Component - MapLibre GL JS integration
 * Handles map rendering, layers, and interactions
 * Now with symbol layers using custom icons
 */
import { useEffect, useRef, useCallback, useState } from 'react'
import maplibregl from 'maplibre-gl'
import { useMapStore } from '../../store/useMapStore'
import { IconManager } from '../../services/map/IconManager'
import { translateValue } from '../../utils/i18n'

// Free tile providers
const MAP_STYLES = {
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  voyager: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json'
}

// Category colors for clusters and fallbacks
const CATEGORY_COLORS = {
  minerals: '#f59e0b',
  energy: '#22c55e',
  ports: '#3b82f6',
  military: '#ef4444'
}

export default function Map() {
  const mapContainer = useRef(null)
  const map = useRef(null)
  const popupRef = useRef(null)
  const hoverPopupRef = useRef(null)
  const iconManagerRef = useRef(null)
  const [mapReady, setMapReady] = useState(false)
  const [iconsLoaded, setIconsLoaded] = useState(false)
  
  const { 
    filteredPoints,
    networkData,
    enabledNetworks,
    setMapInstance, 
    setSelectedPoint,
    mapCenter,
    mapZoom
  } = useMapStore()

  // Initialize map
  useEffect(() => {
    if (map.current) return

    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: MAP_STYLES.dark,
      center: mapCenter,
      zoom: mapZoom,
      minZoom: 1,
      maxZoom: 18,
      attributionControl: false
    })

    map.current.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      'bottom-right'
    )

    map.current.addControl(
      new maplibregl.NavigationControl({ showCompass: true }),
      'top-right'
    )

    map.current.addControl(
      new maplibregl.ScaleControl({ maxWidth: 100 }),
      'bottom-left'
    )

    setMapInstance(map.current)

    map.current.on('load', async () => {
      // Initialize icon manager and load all icons
      iconManagerRef.current = new IconManager(map.current)
      await iconManagerRef.current.loadAllIcons()
      setIconsLoaded(true)
      
      setupLayers()
      setMapReady(true)
    })

    return () => {
      if (map.current) {
        map.current.remove()
        map.current = null
      }
    }
  }, [])

  // Setup data source and layers
  const setupLayers = useCallback(() => {
    if (!map.current) return

    // ===================== NETWORK LAYERS =====================
    // Add network lines source
    map.current.addSource('network-lines', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] }
    })

    // Add network terminals source
    map.current.addSource('network-terminals', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] }
    })

    // ---------- GAS PIPELINES ----------
    // Glow effect (outer layer)
    map.current.addLayer({
      id: 'network-gas-pipeline-glow',
      type: 'line',
      source: 'network-lines',
      filter: ['all',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'networkType'], 'gas_pipeline']
      ],
      layout: {
        'line-join': 'round',
        'line-cap': 'round'
      },
      paint: {
        'line-color': '#3b82f6',
        'line-width': [
          'interpolate', ['linear'], ['zoom'],
          2, 6,
          8, 12
        ],
        'line-opacity': 0.15,
        'line-blur': 3
      }
    })

    // Main line
    map.current.addLayer({
      id: 'network-gas-pipeline',
      type: 'line',
      source: 'network-lines',
      filter: ['all',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'networkType'], 'gas_pipeline']
      ],
      layout: {
        'line-join': 'round',
        'line-cap': 'round'
      },
      paint: {
        'line-color': '#3b82f6',
        'line-width': [
          'match', ['get', 'importance'],
          'critical', 4,
          'major', 3,
          'medium', 2.5,
          2
        ],
        'line-opacity': 0.85
      }
    })

    // Animated dashes for gas
    map.current.addLayer({
      id: 'network-gas-pipeline-flow',
      type: 'line',
      source: 'network-lines',
      filter: ['all',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'networkType'], 'gas_pipeline']
      ],
      layout: {
        'line-join': 'round',
        'line-cap': 'round'
      },
      paint: {
        'line-color': '#93c5fd',
        'line-width': [
          'match', ['get', 'importance'],
          'critical', 2,
          'major', 1.5,
          1
        ],
        'line-opacity': 0.9,
        'line-dasharray': [2, 4]
      }
    })

    // ---------- OIL PIPELINES ----------
    // Glow effect
    map.current.addLayer({
      id: 'network-oil-pipeline-glow',
      type: 'line',
      source: 'network-lines',
      filter: ['all',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'networkType'], 'oil_pipeline']
      ],
      layout: {
        'line-join': 'round',
        'line-cap': 'round'
      },
      paint: {
        'line-color': '#f59e0b',
        'line-width': [
          'interpolate', ['linear'], ['zoom'],
          2, 6,
          8, 12
        ],
        'line-opacity': 0.15,
        'line-blur': 3
      }
    })

    // Main line
    map.current.addLayer({
      id: 'network-oil-pipeline',
      type: 'line',
      source: 'network-lines',
      filter: ['all',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'networkType'], 'oil_pipeline']
      ],
      layout: {
        'line-join': 'round',
        'line-cap': 'round'
      },
      paint: {
        'line-color': '#f59e0b',
        'line-width': [
          'match', ['get', 'importance'],
          'critical', 4,
          'major', 3,
          'medium', 2.5,
          2
        ],
        'line-opacity': 0.85
      }
    })

    // ---------- SHIPPING ROUTES ----------
    // Glow effect
    map.current.addLayer({
      id: 'network-shipping-route-glow',
      type: 'line',
      source: 'network-lines',
      filter: ['all',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'networkType'], 'shipping_route']
      ],
      layout: {
        'line-join': 'round',
        'line-cap': 'round'
      },
      paint: {
        'line-color': '#06b6d4',
        'line-width': [
          'interpolate', ['linear'], ['zoom'],
          2, 5,
          8, 10
        ],
        'line-opacity': 0.12,
        'line-blur': 3
      }
    })

    // Main line
    map.current.addLayer({
      id: 'network-shipping-route',
      type: 'line',
      source: 'network-lines',
      filter: ['all',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'networkType'], 'shipping_route']
      ],
      layout: {
        'line-join': 'round',
        'line-cap': 'round'
      },
      paint: {
        'line-color': '#06b6d4',
        'line-width': [
          'match', ['get', 'importance'],
          'critical', 3,
          'major', 2.5,
          'medium', 2,
          1.5
        ],
        'line-opacity': 0.7,
        'line-dasharray': [1, 2]
      }
    })

    // ---------- HIT AREA LAYERS (invisible, wider for easier hover/click) ----------
    // Gas pipeline hit area
    map.current.addLayer({
      id: 'network-gas-pipeline-hitarea',
      type: 'line',
      source: 'network-lines',
      filter: ['all',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'networkType'], 'gas_pipeline']
      ],
      layout: {
        'line-join': 'round',
        'line-cap': 'round'
      },
      paint: {
        'line-color': '#3b82f6',
        'line-width': 20,
        'line-opacity': 0
      }
    })

    // Oil pipeline hit area
    map.current.addLayer({
      id: 'network-oil-pipeline-hitarea',
      type: 'line',
      source: 'network-lines',
      filter: ['all',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'networkType'], 'oil_pipeline']
      ],
      layout: {
        'line-join': 'round',
        'line-cap': 'round'
      },
      paint: {
        'line-color': '#f59e0b',
        'line-width': 20,
        'line-opacity': 0
      }
    })

    // Shipping route hit area
    map.current.addLayer({
      id: 'network-shipping-route-hitarea',
      type: 'line',
      source: 'network-lines',
      filter: ['all',
        ['==', ['geometry-type'], 'LineString'],
        ['==', ['get', 'networkType'], 'shipping_route']
      ],
      layout: {
        'line-join': 'round',
        'line-cap': 'round'
      },
      paint: {
        'line-color': '#06b6d4',
        'line-width': 20,
        'line-opacity': 0
      }
    })

    // ---------- TERMINAL POINTS ----------
    // Origin terminals (larger, filled)
    map.current.addLayer({
      id: 'network-terminals-origin',
      type: 'circle',
      source: 'network-terminals',
      filter: ['==', ['get', 'terminalType'], 'origin'],
      paint: {
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          2, 4,
          6, 6,
          10, 8
        ],
        'circle-color': [
          'match', ['get', 'networkType'],
          'gas_pipeline', '#3b82f6',
          'oil_pipeline', '#f59e0b',
          'shipping_route', '#06b6d4',
          '#888888'
        ],
        'circle-stroke-width': 2,
        'circle-stroke-color': '#ffffff',
        'circle-opacity': 1
      }
    })

    // Destination terminals (ring style)
    map.current.addLayer({
      id: 'network-terminals-destination',
      type: 'circle',
      source: 'network-terminals',
      filter: ['==', ['get', 'terminalType'], 'destination'],
      paint: {
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          2, 4,
          6, 6,
          10, 8
        ],
        'circle-color': 'transparent',
        'circle-stroke-width': 3,
        'circle-stroke-color': [
          'match', ['get', 'networkType'],
          'gas_pipeline', '#3b82f6',
          'oil_pipeline', '#f59e0b',
          'shipping_route', '#06b6d4',
          '#888888'
        ],
        'circle-opacity': 1
      }
    })

    // Terminal inner dot for destination
    map.current.addLayer({
      id: 'network-terminals-destination-dot',
      type: 'circle',
      source: 'network-terminals',
      filter: ['==', ['get', 'terminalType'], 'destination'],
      paint: {
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          2, 2,
          6, 3,
          10, 4
        ],
        'circle-color': [
          'match', ['get', 'networkType'],
          'gas_pipeline', '#3b82f6',
          'oil_pipeline', '#f59e0b',
          'shipping_route', '#06b6d4',
          '#888888'
        ],
        'circle-opacity': 0.7
      }
    })

    // ===================== POINT LAYERS =====================
    // Add points source with clustering
    map.current.addSource('points', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
      cluster: true,
      clusterMaxZoom: 14,
      clusterRadius: 50,
      clusterProperties: {
        // Count by category for cluster info
        minerals_count: ['+', ['case', ['==', ['get', 'category'], 'minerals'], 1, 0]],
        energy_count: ['+', ['case', ['==', ['get', 'category'], 'energy'], 1, 0]],
        ports_count: ['+', ['case', ['==', ['get', 'category'], 'ports'], 1, 0]]
      }
    })

    // Cluster circles with gradient colors based on size
    map.current.addLayer({
      id: 'clusters',
      type: 'circle',
      source: 'points',
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': [
          'step',
          ['get', 'point_count'],
          '#51bbd6',  // < 20
          20, '#f1f075', // 20-100
          100, '#f28cb1', // 100-500
          500, '#e55e5e'  // > 500
        ],
        'circle-radius': [
          'step',
          ['get', 'point_count'],
          18,   // < 20
          20, 22,  // 20-100
          100, 28, // 100-500
          500, 34  // > 500
        ],
        'circle-stroke-width': 3,
        'circle-stroke-color': '#ffffff'
      }
    })

    // Cluster count labels
    map.current.addLayer({
      id: 'cluster-count',
      type: 'symbol',
      source: 'points',
      filter: ['has', 'point_count'],
      layout: {
        'text-field': '{point_count_abbreviated}',
        'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'],
        'text-size': 13
      },
      paint: {
        'text-color': '#1e293b'
      }
    })

    // Individual points using symbols (icons)
    map.current.addLayer({
      id: 'unclustered-point',
      type: 'symbol',
      source: 'points',
      filter: ['!', ['has', 'point_count']],
      layout: {
        'icon-image': [
          'match',
          ['concat', ['get', 'category'], '-', ['coalesce', ['get', 'subtype'], 'default']],
          // Minerals
          'minerals-mine', 'minerals-mine',
          'minerals-deposit', 'minerals-deposit',
          'minerals-processing-plant', 'minerals-processing-plant',
          // Energy
          'energy-solar', 'energy-solar',
          'energy-wind', 'energy-wind',
          'energy-hydro', 'energy-hydro',
          'energy-nuclear', 'energy-nuclear',
          'energy-coal', 'energy-coal',
          'energy-gas', 'energy-gas',
          'energy-oil', 'energy-oil',
          'energy-biomass', 'energy-biomass',
          'energy-geothermal', 'energy-geothermal',
          'energy-other', 'energy-other',
          // Ports
          'ports-major', 'ports-major',
          'ports-medium', 'ports-medium',
          'ports-small', 'ports-small',
          'ports-minor', 'ports-minor',
          // Default fallback based on category
          [
            'match',
            ['get', 'category'],
            'minerals', 'minerals-default',
            'energy', 'energy-default',
            'ports', 'ports-default',
            'minerals-default'
          ]
        ],
        'icon-size': [
          'interpolate', ['linear'], ['zoom'],
          2, 0.6,
          6, 0.8,
          10, 1.0,
          14, 1.2
        ],
        'icon-allow-overlap': true,
        'icon-ignore-placement': false,
        'icon-padding': 2
      }
    })

    // ===================== EVENT HANDLERS =====================
    
    // Click on cluster
    map.current.on('click', 'clusters', async (e) => {
      const features = map.current.queryRenderedFeatures(e.point, { layers: ['clusters'] })
      const clusterId = features[0].properties.cluster_id
      const pointCount = features[0].properties.point_count
      const coordinates = features[0].geometry.coordinates

      // Show cluster breakdown popup for small clusters
      if (pointCount <= 8) {
        try {
          const source = map.current.getSource('points')
          const clusterLeaves = await new Promise((resolve, reject) => {
            source.getClusterLeaves(clusterId, pointCount, 0, (err, features) => {
              if (err) reject(err)
              else resolve(features)
            })
          })

          const props = features[0].properties
          const breakdown = []
          if (props.minerals_count > 0) breakdown.push(`⛏️ ${props.minerals_count}`)
          if (props.energy_count > 0) breakdown.push(`⚡ ${props.energy_count}`)
          if (props.ports_count > 0) breakdown.push(`⚓ ${props.ports_count}`)

          const listItems = clusterLeaves.slice(0, 6).map(f => {
            const p = f.properties
            const icon = getCategoryEmoji(p.category)
            const location = typeof p.location === 'string' ? JSON.parse(p.location) : p.location
            return `<div class="cluster-item">${icon} ${p.name}<span class="cluster-item-country">${location?.flag || ''}</span></div>`
          }).join('')

          const moreText = pointCount > 6 ? `<div class="cluster-more">+${pointCount - 6} más</div>` : ''

          const popupContent = `
            <div class="map-popup cluster-popup">
              <h3 class="popup-title">${pointCount} puntos</h3>
              <div class="cluster-breakdown">${breakdown.join(' · ')}</div>
              <div class="cluster-list">${listItems}${moreText}</div>
              <div class="cluster-hint">Click para hacer zoom</div>
            </div>
          `

          if (popupRef.current) popupRef.current.remove()
          popupRef.current = new maplibregl.Popup({ closeButton: true, maxWidth: '300px', className: 'dark-popup' })
            .setLngLat(coordinates)
            .setHTML(popupContent)
            .addTo(map.current)
          
          // Clear ref when popup is closed
          popupRef.current.on('close', () => {
            popupRef.current = null
          })

        } catch (err) {
          console.warn('Error getting cluster leaves:', err)
        }
      }

      // Zoom to expand cluster
      map.current.getSource('points').getClusterExpansionZoom(clusterId, (err, zoom) => {
        if (err) return
        map.current.easeTo({
          center: coordinates,
          zoom: Math.min(zoom, 16)
        })
      })
    })

    // Click on individual point
    map.current.on('click', 'unclustered-point', (e) => {
      const feature = e.features[0]
      const coordinates = feature.geometry.coordinates.slice()
      const props = feature.properties

      const attributes = typeof props.attributes === 'string'
        ? JSON.parse(props.attributes)
        : props.attributes
      const location = typeof props.location === 'string'
        ? JSON.parse(props.location)
        : props.location
      const category = props.category

      const popupContent = buildPopupContent(props.name, category, location, attributes)

      if (popupRef.current) popupRef.current.remove()

      popupRef.current = new maplibregl.Popup({
        closeButton: true,
        closeOnClick: true,
        maxWidth: '320px',
        className: 'dark-popup'
      })
        .setLngLat(coordinates)
        .setHTML(popupContent)
        .addTo(map.current)
      
      // Clear ref when popup is closed
      popupRef.current.on('close', () => {
        popupRef.current = null
      })

      setSelectedPoint({
        id: props.id,
        coordinates,
        properties: { ...props, attributes, location }
      })
    })

    // Click on network lines
    const handleNetworkClick = (e) => {
      const feature = e.features[0]
      const props = feature.properties
      const coordinates = e.lngLat

      const networkType = props.networkType
      const typeLabels = {
        gas_pipeline: '🔵 Gasoducto',
        oil_pipeline: '🟠 Oleoducto',
        shipping_route: '🚢 Ruta Marítima'
      }
      
      const statusColors = {
        'Operational': '#22c55e',
        'Under Construction': '#f59e0b',
        'Planned': '#8b5cf6',
        'Suspended': '#ef4444',
        'Damaged': '#dc2626',
        'Closed': '#6b7280',
        'Partial': '#eab308',
        'Reduced': '#f97316'
      }

      let detailsHtml = ''
      
      // Capacity with unit
      if (props.capacity) {
        const unit = props.unit || ''
        detailsHtml += `<div class="popup-attribute"><span class="popup-label">Capacidad:</span><span class="popup-value">${props.capacity} ${unit}</span></div>`
      }
      
      // Operator
      if (props.operator) {
        detailsHtml += `<div class="popup-attribute"><span class="popup-label">Operador:</span><span class="popup-value">${props.operator}</span></div>`
      }
      
      // Status with color indicator
      if (props.status) {
        const statusColor = statusColors[props.status] || '#888'
        detailsHtml += `<div class="popup-attribute"><span class="popup-label">Estado:</span><span class="popup-value"><span class="status-dot" style="background:${statusColor}"></span>${props.status}</span></div>`
      }
      
      // Year
      if (props.year) {
        detailsHtml += `<div class="popup-attribute"><span class="popup-label">Año:</span><span class="popup-value">${props.year}</span></div>`
      }
      
      // Importance badge
      const importanceBadge = props.importance === 'critical' 
        ? '<span class="importance-badge critical">Crítico</span>'
        : props.importance === 'major'
        ? '<span class="importance-badge major">Principal</span>'
        : ''

      const popupContent = `
        <div class="map-popup network-popup">
          <div class="popup-header">
            <div class="popup-type-badge ${networkType}">${typeLabels[networkType] || 'Red'}</div>
            ${importanceBadge}
          </div>
          <h3 class="popup-title">${props.name || 'Sin nombre'}</h3>
          <div class="popup-details">
            ${detailsHtml}
          </div>
        </div>
      `

      // Close hover popup when clicking
      if (hoverPopupRef.current) {
        hoverPopupRef.current.remove()
        hoverPopupRef.current = null
      }

      if (popupRef.current) popupRef.current.remove()
      popupRef.current = new maplibregl.Popup({ closeButton: true, maxWidth: '320px', className: 'dark-popup' })
        .setLngLat(coordinates)
        .setHTML(popupContent)
        .addTo(map.current)
      
      // Clear ref when popup is closed
      popupRef.current.on('close', () => {
        popupRef.current = null
      })
    }

    // Use hitarea layers for click events (wider detection area)
    map.current.on('click', 'network-gas-pipeline-hitarea', handleNetworkClick)
    map.current.on('click', 'network-oil-pipeline-hitarea', handleNetworkClick)
    map.current.on('click', 'network-shipping-route-hitarea', handleNetworkClick)

    // Click on network terminals
    const handleTerminalClick = (e) => {
      const feature = e.features[0]
      const props = feature.properties
      const coordinates = feature.geometry.coordinates.slice()

      const typeLabels = {
        gas_pipeline: 'Gasoducto',
        oil_pipeline: 'Oleoducto',
        shipping_route: 'Ruta Marítima'
      }
      const typeEmojis = {
        gas_pipeline: '🔵',
        oil_pipeline: '🟠',
        shipping_route: '🚢'
      }
      const terminalLabels = {
        origin: 'Origen',
        destination: 'Destino'
      }
      const terminalEmojis = {
        origin: '▶',
        destination: '⏹'
      }

      const popupContent = `
        <div class="map-popup terminal-popup">
          <div class="popup-type-badge terminal-badge ${props.terminalType}">
            ${terminalEmojis[props.terminalType]} ${terminalLabels[props.terminalType]}
          </div>
          <div class="popup-network-type">
            ${typeEmojis[props.networkType]} ${typeLabels[props.networkType]}
          </div>
          <h3 class="popup-title">${props.name}</h3>
        </div>
      `

      if (popupRef.current) popupRef.current.remove()
      popupRef.current = new maplibregl.Popup({ closeButton: true, maxWidth: '280px', className: 'dark-popup' })
        .setLngLat(coordinates)
        .setHTML(popupContent)
        .addTo(map.current)
      
      // Clear ref when popup is closed
      popupRef.current.on('close', () => {
        popupRef.current = null
      })
    }

    map.current.on('click', 'network-terminals-origin', handleTerminalClick)
    map.current.on('click', 'network-terminals-destination', handleTerminalClick)

    // Hover effect for network lines - highlight on hover
    const handleNetworkHover = (e) => {
      map.current.getCanvas().style.cursor = 'pointer'
      
      // Don't show hover tooltip if there's already a click popup open
      if (popupRef.current) return
      
      const feature = e.features[0]
      const name = feature.properties.name
      const coords = e.lngLat
      
      // Use separate hover popup ref (doesn't interfere with click popup)
      if (hoverPopupRef.current) hoverPopupRef.current.remove()
      hoverPopupRef.current = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        className: 'network-hover-popup',
        offset: 10
      })
        .setLngLat(coords)
        .setHTML(`<div class="network-hover-label">${name}</div>`)
        .addTo(map.current)
    }

    const handleNetworkLeave = () => {
      map.current.getCanvas().style.cursor = ''
      // Only remove hover popup, not the click popup
      if (hoverPopupRef.current) {
        hoverPopupRef.current.remove()
        hoverPopupRef.current = null
      }
    }

    // Add hover handlers for network lines (use hitarea layers for wider detection)
    ;['network-gas-pipeline-hitarea', 'network-oil-pipeline-hitarea', 'network-shipping-route-hitarea'].forEach(layer => {
      map.current.on('mouseenter', layer, handleNetworkHover)
      map.current.on('mouseleave', layer, handleNetworkLeave)
    })

    // Cursor changes for other layers
    const pointerLayers = ['clusters', 'unclustered-point', 'network-terminals-origin', 'network-terminals-destination']
    pointerLayers.forEach(layer => {
      map.current.on('mouseenter', layer, () => {
        map.current.getCanvas().style.cursor = 'pointer'
      })
      map.current.on('mouseleave', layer, () => {
        map.current.getCanvas().style.cursor = ''
      })
    })

  }, [setSelectedPoint])

  // Update map data when filtered points change
  useEffect(() => {
    if (!map.current || !mapReady || !iconsLoaded) return

    const source = map.current.getSource('points')
    if (!source) return

    // Convert points to GeoJSON with subtype for icon selection
    const geojson = {
      type: 'FeatureCollection',
      features: filteredPoints.map(point => {
        const attrs = point.properties.attributes || {}
        let subtype = 'default'

        // Determine subtype based on category
        switch (point.properties.category) {
          case 'minerals':
            subtype = attrs.assetType?.toLowerCase().replace(/\s+/g, '-') || 'default'
            break
          case 'energy':
            subtype = attrs.primaryFuel?.toLowerCase() || 'default'
            break
          case 'ports':
            subtype = attrs.portSize?.toLowerCase() || 'default'
            break
        }

        return {
          type: 'Feature',
          geometry: point.geometry,
          properties: {
            id: point.id,
            name: point.properties.name,
            category: point.properties.category,
            subtype: subtype,
            location: point.properties.location,
            attributes: point.properties.attributes
          }
        }
      })
    }

    console.log('Setting map data:', geojson.features.length, 'features')
    source.setData(geojson)
  }, [filteredPoints, mapReady, iconsLoaded])

  // Update network data when it changes
  useEffect(() => {
    if (!map.current || !mapReady) return
    if (!networkData?.features) return

    const linesSource = map.current.getSource('network-lines')
    const terminalsSource = map.current.getSource('network-terminals')
    
    if (!linesSource || !terminalsSource) return

    // Separate lines from terminal points
    const lines = networkData.features.filter(f => f.geometry.type === 'LineString')
    const terminals = networkData.features.filter(f => f.geometry.type === 'Point')

    linesSource.setData({
      type: 'FeatureCollection',
      features: lines
    })

    terminalsSource.setData({
      type: 'FeatureCollection',
      features: terminals
    })

    console.log('Network data loaded:', lines.length, 'lines,', terminals.length, 'terminals')
  }, [networkData, mapReady])

  // Sync network layer visibility with store
  useEffect(() => {
    if (!map.current || !mapReady) return

    const networkLayers = [
      // Gas pipeline layers
      { id: 'network-gas-pipeline', type: 'gas_pipeline' },
      { id: 'network-gas-pipeline-glow', type: 'gas_pipeline' },
      { id: 'network-gas-pipeline-flow', type: 'gas_pipeline' },
      { id: 'network-gas-pipeline-hitarea', type: 'gas_pipeline' },
      // Oil pipeline layers
      { id: 'network-oil-pipeline', type: 'oil_pipeline' },
      { id: 'network-oil-pipeline-glow', type: 'oil_pipeline' },
      { id: 'network-oil-pipeline-hitarea', type: 'oil_pipeline' },
      // Shipping route layers
      { id: 'network-shipping-route', type: 'shipping_route' },
      { id: 'network-shipping-route-glow', type: 'shipping_route' },
      { id: 'network-shipping-route-hitarea', type: 'shipping_route' },
    ]

    // Terminal layers - show/hide based on any network being enabled
    const terminalLayers = [
      'network-terminals-origin',
      'network-terminals-destination',
      'network-terminals-destination-dot'
    ]

    networkLayers.forEach(({ id, type }) => {
      try {
        const visibility = enabledNetworks.has(type) ? 'visible' : 'none'
        map.current.setLayoutProperty(id, 'visibility', visibility)
      } catch (e) {
        // Layer might not exist yet
      }
    })

    // Filter terminals based on enabled network types
    terminalLayers.forEach(layerId => {
      try {
        // Build filter for enabled network types
        const enabledTypes = Array.from(enabledNetworks)
        if (enabledTypes.length === 0) {
          map.current.setLayoutProperty(layerId, 'visibility', 'none')
        } else {
          map.current.setLayoutProperty(layerId, 'visibility', 'visible')
          // Update filter to only show terminals for enabled networks
          const baseFilter = layerId.includes('origin') 
            ? ['==', ['get', 'terminalType'], 'origin']
            : ['==', ['get', 'terminalType'], 'destination']
          
          map.current.setFilter(layerId, [
            'all',
            baseFilter,
            ['in', ['get', 'networkType'], ['literal', enabledTypes]]
          ])
        }
      } catch (e) {
        // Layer might not exist yet
      }
    })
  }, [enabledNetworks, mapReady])

  return (
    <div className="map-wrapper">
      <div ref={mapContainer} className="map" />
      <div className="map-overlay-stats">
        <span className="stats-count">{filteredPoints.length.toLocaleString()}</span>
        <span className="stats-label">puntos</span>
      </div>
    </div>
  )
}

// Helper function to get category emoji
function getCategoryEmoji(category) {
  switch (category) {
    case 'minerals': return '⛏️'
    case 'energy': return '⚡'
    case 'ports': return '⚓'
    case 'military': return '🛡️'
    default: return '📍'
  }
}

// Helper function to build popup content
function buildPopupContent(name, category, location, attributes) {
  const categoryEmoji = getCategoryEmoji(category)
  const categoryLabels = {
    minerals: 'Minería',
    energy: 'Energía',
    ports: 'Puerto',
    military: 'Militar'
  }

  let attributesHtml = ''

  if (category === 'minerals') {
    if (attributes?.primaryCommodity) {
      attributesHtml += `
        <div class="popup-attribute">
          <span class="popup-label">Mineral:</span>
          <span class="popup-value">${translateValue(attributes.primaryCommodity, 'primaryCommodity')}</span>
        </div>
      `
    }
    if (attributes?.assetType) {
      attributesHtml += `
        <div class="popup-attribute">
          <span class="popup-label">Tipo:</span>
          <span class="popup-value">${translateValue(attributes.assetType, 'assetType')}</span>
        </div>
      `
    }
    if (attributes?.company) {
      attributesHtml += `
        <div class="popup-attribute">
          <span class="popup-label">Compañía:</span>
          <span class="popup-value">${attributes.company}</span>
        </div>
      `
    }
  } else if (category === 'energy') {
    if (attributes?.primaryFuel) {
      const fuelEmojis = {
        Solar: '☀️', Wind: '💨', Hydro: '💧', Nuclear: '☢️',
        Coal: '�ite', Gas: '🔥', Oil: '🛢️', Biomass: '🌿',
        Geothermal: '🌋'
      }
      attributesHtml += `
        <div class="popup-attribute">
          <span class="popup-label">Combustible:</span>
          <span class="popup-value">${fuelEmojis[attributes.primaryFuel] || '⚡'} ${translateValue(attributes.primaryFuel, 'primaryFuel')}</span>
        </div>
      `
    }
    if (attributes?.capacityMw) {
      attributesHtml += `
        <div class="popup-attribute">
          <span class="popup-label">Capacidad:</span>
          <span class="popup-value">${attributes.capacityMw.toLocaleString()} MW</span>
        </div>
      `
    }
    if (attributes?.owner) {
      attributesHtml += `
        <div class="popup-attribute">
          <span class="popup-label">Propietario:</span>
          <span class="popup-value">${attributes.owner}</span>
        </div>
      `
    }
    if (attributes?.commissioningYear) {
      attributesHtml += `
        <div class="popup-attribute">
          <span class="popup-label">Año:</span>
          <span class="popup-value">${attributes.commissioningYear}</span>
        </div>
      `
    }
  } else if (category === 'ports') {
    if (attributes?.portSize) {
      const sizeEmojis = { Major: '🚢', Medium: '⛴️', Small: '🚤', Minor: '⛵' }
      attributesHtml += `
        <div class="popup-attribute">
          <span class="popup-label">Tamaño:</span>
          <span class="popup-value">${sizeEmojis[attributes.portSize] || ''} ${translateValue(attributes.portSize, 'portSize')}</span>
        </div>
      `
    }
    if (attributes?.website) {
      const url = attributes.website.startsWith('http') ? attributes.website : `https://${attributes.website}`
      attributesHtml += `
        <div class="popup-attribute">
          <span class="popup-label">Web:</span>
          <span class="popup-value"><a href="${url}" target="_blank" rel="noopener">🔗 Visitar</a></span>
        </div>
      `
    }
  }

  return `
    <div class="map-popup">
      <div class="popup-category-badge" data-category="${category}">
        ${categoryEmoji} ${categoryLabels[category] || category}
      </div>
      <h3 class="popup-title">${name}</h3>
      <div class="popup-location">
        ${location?.flag || '🌍'} ${location?.country || 'Unknown'}
      </div>
      ${attributesHtml}
    </div>
  `
}

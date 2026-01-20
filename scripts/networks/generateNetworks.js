/**
 * Generate Network Infrastructure Data
 * Creates GeoJSON for major global pipelines and shipping routes
 */

import { writeFileSync, mkdirSync, existsSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const outputDir = join(__dirname, '../../public/data/processed')

// Ensure output directory exists
if (!existsSync(outputDir)) {
  mkdirSync(outputDir, { recursive: true })
}

// ==================== MAJOR GAS PIPELINES ====================
const gasPipelines = [
  // Europe
  {
    name: 'Nord Stream 1',
    coordinates: [[30.05, 59.93], [13.40, 54.35]],  // Russia to Germany
    capacity: '55 bcm/year',
    operator: 'Nord Stream AG',
    status: 'Operational',
    length: 1224
  },
  {
    name: 'Nord Stream 2',
    coordinates: [[30.05, 59.93], [13.50, 54.15]],
    capacity: '55 bcm/year',
    operator: 'Nord Stream 2 AG',
    status: 'Suspended',
    length: 1234
  },
  {
    name: 'TurkStream',
    coordinates: [[39.0, 44.0], [28.0, 41.5], [28.5, 42.0]],
    capacity: '31.5 bcm/year',
    operator: 'Gazprom',
    status: 'Operational',
    length: 930
  },
  {
    name: 'Trans Adriatic Pipeline (TAP)',
    coordinates: [[20.5, 40.0], [17.0, 40.5], [13.5, 41.0]],
    capacity: '10 bcm/year',
    operator: 'TAP AG',
    status: 'Operational',
    length: 878
  },
  {
    name: 'Trans-Anatolian Pipeline (TANAP)',
    coordinates: [[49.0, 40.5], [42.0, 40.0], [36.0, 39.5], [28.0, 40.5]],
    capacity: '16 bcm/year',
    operator: 'TANAP',
    status: 'Operational',
    length: 1850
  },
  {
    name: 'Yamal-Europe Pipeline',
    coordinates: [[73.0, 68.0], [55.0, 60.0], [37.5, 55.8], [24.0, 52.0], [14.5, 52.5]],
    capacity: '33 bcm/year',
    operator: 'Gazprom',
    status: 'Operational',
    length: 4196
  },
  {
    name: 'Interconnector UK',
    coordinates: [[-0.1, 51.5], [2.0, 51.3], [3.5, 51.4]],
    capacity: '25 bcm/year',
    operator: 'Interconnector Ltd',
    status: 'Operational',
    length: 235
  },

  // Middle East
  {
    name: 'Dolphin Pipeline',
    coordinates: [[52.0, 25.0], [55.0, 25.0], [56.0, 24.5]],
    capacity: '19 bcm/year',
    operator: 'Dolphin Energy',
    status: 'Operational',
    length: 364
  },
  {
    name: 'Arab Gas Pipeline',
    coordinates: [[31.0, 30.0], [34.5, 31.5], [36.0, 34.5], [36.5, 36.5]],
    capacity: '10 bcm/year',
    operator: 'GASCO',
    status: 'Operational',
    length: 1200
  },

  // Asia
  {
    name: 'Power of Siberia',
    coordinates: [[130.0, 50.0], [127.5, 45.0], [126.5, 43.0]],
    capacity: '38 bcm/year',
    operator: 'Gazprom',
    status: 'Operational',
    length: 3000
  },
  {
    name: 'Central Asia-China Pipeline',
    coordinates: [[60.0, 42.0], [68.0, 40.0], [75.0, 39.5], [80.0, 44.0], [87.0, 44.0]],
    capacity: '55 bcm/year',
    operator: 'CNPC',
    status: 'Operational',
    length: 1833
  },
  {
    name: 'Myanmar-China Pipeline',
    coordinates: [[94.5, 20.0], [98.0, 22.0], [103.0, 25.0]],
    capacity: '12 bcm/year',
    operator: 'CNPC',
    status: 'Operational',
    length: 793
  },

  // Africa
  {
    name: 'West African Gas Pipeline',
    coordinates: [[2.5, 6.5], [0.5, 5.5], [-0.5, 5.5], [-2.5, 4.5]],
    capacity: '5 bcm/year',
    operator: 'WAPCo',
    status: 'Operational',
    length: 678
  },
  {
    name: 'Trans-Mediterranean Pipeline (TransMed)',
    coordinates: [[8.0, 37.0], [10.0, 37.5], [12.5, 37.0], [14.0, 38.0]],
    capacity: '33.5 bcm/year',
    operator: 'ENI',
    status: 'Operational',
    length: 2475
  },
  {
    name: 'Medgaz Pipeline',
    coordinates: [[-0.5, 35.8], [-2.5, 36.5]],
    capacity: '8 bcm/year',
    operator: 'Sonatrach',
    status: 'Operational',
    length: 210
  },

  // Americas
  {
    name: 'Trans-Canada Mainline',
    coordinates: [[-114.0, 51.0], [-105.0, 52.0], [-97.0, 50.0], [-79.5, 43.5]],
    capacity: '35 bcm/year',
    operator: 'TC Energy',
    status: 'Operational',
    length: 4000
  },
  {
    name: 'Rockies Express Pipeline',
    coordinates: [[-110.0, 41.0], [-104.0, 40.0], [-95.0, 39.0], [-82.0, 40.0]],
    capacity: '18 bcm/year',
    operator: 'Tallgrass Energy',
    status: 'Operational',
    length: 2700
  },
  {
    name: 'Bolivia-Brazil Pipeline',
    coordinates: [[-63.0, -18.0], [-60.0, -20.0], [-54.0, -23.0], [-46.5, -23.5]],
    capacity: '30 million m3/day',
    operator: 'Petrobras',
    status: 'Operational',
    length: 3150
  }
]

// ==================== MAJOR OIL PIPELINES ====================
const oilPipelines = [
  // Middle East
  {
    name: 'Druzhba Pipeline',
    coordinates: [[50.0, 53.0], [40.0, 52.0], [30.0, 50.5], [22.0, 49.0], [14.0, 50.0]],
    capacity: '1.4 million bbl/day',
    operator: 'Transneft',
    status: 'Operational',
    length: 4000
  },
  {
    name: 'BTC Pipeline',
    coordinates: [[50.0, 40.0], [45.0, 41.5], [43.0, 41.5], [37.0, 36.5]],
    capacity: '1.2 million bbl/day',
    operator: 'BP',
    status: 'Operational',
    length: 1768
  },
  {
    name: 'East-West Pipeline (Petroline)',
    coordinates: [[50.0, 26.0], [45.0, 26.5], [40.0, 28.0], [38.5, 28.5]],
    capacity: '5 million bbl/day',
    operator: 'Saudi Aramco',
    status: 'Operational',
    length: 1200
  },
  {
    name: 'Kirkuk-Ceyhan Pipeline',
    coordinates: [[44.5, 35.5], [40.0, 37.0], [36.0, 36.5]],
    capacity: '1.6 million bbl/day',
    operator: 'BOTAS',
    status: 'Operational',
    length: 970
  },
  {
    name: 'SUMED Pipeline',
    coordinates: [[34.0, 29.0], [31.0, 30.0], [30.0, 31.0]],
    capacity: '2.5 million bbl/day',
    operator: 'SUMED',
    status: 'Operational',
    length: 320
  },

  // Asia
  {
    name: 'ESPO Pipeline',
    coordinates: [[115.0, 53.0], [125.0, 48.0], [132.0, 43.0]],
    capacity: '1.6 million bbl/day',
    operator: 'Transneft',
    status: 'Operational',
    length: 4857
  },
  {
    name: 'China-Kazakhstan Pipeline',
    coordinates: [[55.0, 46.0], [65.0, 44.0], [80.0, 44.0], [87.5, 44.0]],
    capacity: '400,000 bbl/day',
    operator: 'CNPC',
    status: 'Operational',
    length: 2798
  },
  {
    name: 'Myanmar-China Oil Pipeline',
    coordinates: [[93.0, 19.5], [97.5, 22.5], [102.5, 25.0]],
    capacity: '440,000 bbl/day',
    operator: 'CNPC',
    status: 'Operational',
    length: 771
  },

  // Africa
  {
    name: 'Chad-Cameroon Pipeline',
    coordinates: [[17.0, 10.0], [14.0, 7.0], [10.0, 4.0]],
    capacity: '250,000 bbl/day',
    operator: 'COTCO',
    status: 'Operational',
    length: 1070
  },
  {
    name: 'Trans-Saharan Pipeline',
    coordinates: [[6.0, 10.0], [5.0, 15.0], [3.0, 25.0], [0.0, 32.0], [-1.0, 36.0]],
    capacity: '30 bcm/year',
    operator: 'Proposed',
    status: 'Planned',
    length: 4128
  },

  // Americas
  {
    name: 'Keystone Pipeline',
    coordinates: [[-110.0, 52.0], [-105.0, 49.0], [-97.0, 40.0], [-95.0, 30.0]],
    capacity: '830,000 bbl/day',
    operator: 'TC Energy',
    status: 'Operational',
    length: 3456
  },
  {
    name: 'Trans-Alaska Pipeline',
    coordinates: [[-148.5, 70.0], [-146.0, 64.0], [-147.0, 61.0]],
    capacity: '500,000 bbl/day',
    operator: 'Alyeska',
    status: 'Operational',
    length: 1287
  },
  {
    name: 'Colonial Pipeline',
    coordinates: [[-95.5, 29.5], [-90.0, 30.0], [-84.0, 33.5], [-77.0, 38.5]],
    capacity: '2.5 million bbl/day',
    operator: 'Colonial Pipeline Co',
    status: 'Operational',
    length: 8850
  },
  {
    name: 'Enbridge Line 5',
    coordinates: [[-91.0, 47.0], [-86.0, 46.0], [-83.0, 43.0]],
    capacity: '540,000 bbl/day',
    operator: 'Enbridge',
    status: 'Operational',
    length: 1038
  }
]

// ==================== MAJOR SHIPPING ROUTES ====================
const shippingRoutes = [
  // Asia-Europe Trade
  {
    name: 'Suez Canal Route (Asia-Europe)',
    coordinates: [
      [104.0, 1.3],    // Singapore
      [80.0, 6.0],     // Sri Lanka
      [73.0, 14.0],    // Arabian Sea
      [58.0, 22.0],    // Gulf of Oman
      [43.5, 12.5],    // Bab el-Mandeb
      [33.0, 30.0],    // Suez
      [33.5, 31.5],    // Port Said
      [18.0, 35.0],    // Mediterranean
      [5.0, 36.0],     // Gibraltar
      [-5.5, 36.0],    // Atlantic
      [1.0, 51.0]      // English Channel
    ],
    type: 'Container Shipping',
    capacity: '20,000+ TEU vessels',
    status: 'Major Route'
  },
  {
    name: 'Cape of Good Hope Route',
    coordinates: [
      [104.0, 1.3],    // Singapore
      [80.0, 5.0],     // Sri Lanka
      [55.0, -5.0],    // Indian Ocean
      [40.0, -20.0],   // Mozambique Channel
      [20.0, -35.0],   // Cape of Good Hope
      [0.0, -30.0],    // South Atlantic
      [-10.0, 0.0],    // Equator
      [-20.0, 20.0],   // North Atlantic
      [-5.0, 36.0],    // Gibraltar approach
      [1.0, 51.0]      // English Channel
    ],
    type: 'Bulk Carrier',
    capacity: 'VLCC capable',
    status: 'Major Route'
  },
  {
    name: 'Trans-Pacific Route (Asia-Americas)',
    coordinates: [
      [121.5, 31.2],   // Shanghai
      [130.0, 33.0],   // East China Sea
      [140.0, 35.0],   // Japan
      [170.0, 40.0],   // North Pacific
      [-150.0, 45.0],  // Mid Pacific
      [-125.0, 48.0],  // West Coast approach
      [-122.5, 37.5]   // San Francisco
    ],
    type: 'Container Shipping',
    capacity: '15,000+ TEU vessels',
    status: 'Major Route'
  },
  {
    name: 'Panama Canal Route',
    coordinates: [
      [-122.5, 37.5],  // San Francisco
      [-120.0, 30.0],  // Pacific Coast
      [-95.0, 15.0],   // Central America
      [-80.0, 9.0],    // Panama
      [-79.5, 9.5],    // Panama Canal
      [-75.0, 12.0],   // Caribbean
      [-65.0, 18.0],   // Puerto Rico
      [-74.0, 40.5]    // New York
    ],
    type: 'Container Shipping',
    capacity: 'Neopanamax vessels',
    status: 'Major Route'
  },
  {
    name: 'Northern Sea Route',
    coordinates: [
      [30.0, 60.0],    // Baltic
      [42.0, 68.0],    // Murmansk
      [70.0, 75.0],    // Kara Sea
      [100.0, 78.0],   // Laptev Sea
      [140.0, 74.0],   // East Siberian Sea
      [170.0, 68.0],   // Chukchi Sea
      [-170.0, 66.0],  // Bering Strait
      [-175.0, 60.0]   // Bering Sea
    ],
    type: 'Ice-class vessels',
    capacity: 'Limited seasonal',
    status: 'Seasonal Route'
  },
  
  // Oil Tanker Routes
  {
    name: 'Persian Gulf - Asia Oil Route',
    coordinates: [
      [50.0, 26.5],    // Persian Gulf
      [56.5, 25.0],    // Strait of Hormuz
      [65.0, 20.0],    // Arabian Sea
      [75.0, 10.0],    // Indian Ocean
      [85.0, 5.0],     // Bay of Bengal
      [100.0, 3.0],    // Malacca approach
      [104.0, 1.3],    // Singapore
      [110.0, 5.0],    // South China Sea
      [120.0, 22.0]    // South China
    ],
    type: 'VLCC Tanker',
    capacity: '2M+ barrels',
    status: 'Major Route'
  },
  {
    name: 'Persian Gulf - Europe Oil Route',
    coordinates: [
      [50.0, 26.5],    // Persian Gulf
      [56.5, 25.0],    // Hormuz
      [58.0, 22.0],    // Gulf of Oman
      [48.0, 13.0],    // Gulf of Aden
      [43.5, 12.5],    // Bab el-Mandeb
      [38.0, 20.0],    // Red Sea
      [33.0, 30.0],    // Suez
      [30.0, 31.0],    // Mediterranean
      [5.0, 36.0],     // Gibraltar
      [-5.0, 54.0]     // North Sea
    ],
    type: 'Suezmax Tanker',
    capacity: '1M barrels',
    status: 'Major Route'
  },
  {
    name: 'West Africa - Americas Oil Route',
    coordinates: [
      [5.0, 4.0],      // Nigeria
      [0.0, 0.0],      // Gulf of Guinea
      [-20.0, -5.0],   // South Atlantic
      [-35.0, 0.0],    // Equator crossing
      [-45.0, 10.0],   // Brazil approach
      [-60.0, 20.0],   // Caribbean approach
      [-80.0, 25.0],   // Gulf of Mexico
      [-90.0, 28.0]    // Houston
    ],
    type: 'VLCC Tanker',
    capacity: '2M+ barrels',
    status: 'Major Route'
  },
  
  // LNG Routes
  {
    name: 'Qatar - Asia LNG Route',
    coordinates: [
      [51.5, 25.5],    // Qatar
      [56.5, 25.0],    // Hormuz
      [65.0, 20.0],    // Arabian Sea
      [80.0, 10.0],    // Indian Ocean
      [104.0, 1.3],    // Singapore
      [115.0, 5.0],    // Borneo
      [140.0, 35.0]    // Japan
    ],
    type: 'LNG Carrier',
    capacity: '170,000 m3',
    status: 'Major Route'
  },
  {
    name: 'Australia - Asia LNG Route',
    coordinates: [
      [116.0, -20.0],  // Western Australia
      [115.0, -10.0],  // Timor Sea
      [120.0, 0.0],    // Indonesia
      [120.0, 15.0],   // South China Sea
      [130.0, 30.0],   // East China Sea
      [139.5, 35.5]    // Tokyo
    ],
    type: 'LNG Carrier',
    capacity: '160,000 m3',
    status: 'Major Route'
  },
  {
    name: 'US Gulf - Europe LNG Route',
    coordinates: [
      [-93.0, 28.0],   // Louisiana
      [-90.0, 25.0],   // Gulf of Mexico
      [-80.0, 23.0],   // Florida Straits
      [-65.0, 25.0],   // Atlantic
      [-40.0, 35.0],   // Mid Atlantic
      [-10.0, 45.0],   // Bay of Biscay
      [1.0, 51.0]      // English Channel
    ],
    type: 'LNG Carrier',
    capacity: '175,000 m3',
    status: 'Growing Route'
  }
]

// ==================== GENERATE GEOJSON ====================

function createPipelineFeature(pipeline, networkType) {
  return {
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates: pipeline.coordinates
    },
    properties: {
      id: `${networkType}-${pipeline.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: pipeline.name,
      networkType: networkType,
      capacity: pipeline.capacity,
      operator: pipeline.operator,
      status: pipeline.status,
      length: pipeline.length
    }
  }
}

function createShippingRouteFeature(route) {
  return {
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates: route.coordinates
    },
    properties: {
      id: `shipping-${route.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: route.name,
      networkType: 'shipping_route',
      type: route.type,
      capacity: route.capacity,
      status: route.status
    }
  }
}

// Create combined networks GeoJSON
const networks = {
  type: 'FeatureCollection',
  features: [
    ...gasPipelines.map(p => createPipelineFeature(p, 'gas_pipeline')),
    ...oilPipelines.map(p => createPipelineFeature(p, 'oil_pipeline')),
    ...shippingRoutes.map(r => createShippingRouteFeature(r))
  ]
}

// Write output
const outputPath = join(outputDir, 'networks.json')
writeFileSync(outputPath, JSON.stringify(networks, null, 2))

console.log(`Generated ${networks.features.length} network features:`)
console.log(`  - ${gasPipelines.length} gas pipelines`)
console.log(`  - ${oilPipelines.length} oil pipelines`)
console.log(`  - ${shippingRoutes.length} shipping routes`)
console.log(`Output: ${outputPath}`)

// Also write individual files for reference
writeFileSync(
  join(outputDir, 'gas-pipelines.json'),
  JSON.stringify({
    type: 'FeatureCollection',
    features: gasPipelines.map(p => createPipelineFeature(p, 'gas_pipeline'))
  }, null, 2)
)

writeFileSync(
  join(outputDir, 'oil-pipelines.json'),
  JSON.stringify({
    type: 'FeatureCollection',
    features: oilPipelines.map(p => createPipelineFeature(p, 'oil_pipeline'))
  }, null, 2)
)

writeFileSync(
  join(outputDir, 'shipping-routes.json'),
  JSON.stringify({
    type: 'FeatureCollection',
    features: shippingRoutes.map(r => createShippingRouteFeature(r))
  }, null, 2)
)

console.log('Individual files also written for reference.')

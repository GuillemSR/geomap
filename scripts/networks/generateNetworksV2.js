/**
 * Generate Network Infrastructure Data V2
 * Creates high-quality GeoJSON with:
 * - Curved paths using great circle interpolation
 * - Terminal points (origins/destinations)
 * - Capacity/importance metadata for styling
 */

import { writeFileSync, mkdirSync, existsSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const outputDir = join(__dirname, '../../public/data/processed')

if (!existsSync(outputDir)) {
  mkdirSync(outputDir, { recursive: true })
}

// ==================== UTILITY FUNCTIONS ====================

/**
 * Convert degrees to radians
 */
function toRad(deg) {
  return deg * Math.PI / 180
}

/**
 * Convert radians to degrees
 */
function toDeg(rad) {
  return rad * 180 / Math.PI
}

/**
 * Calculate intermediate points along a great circle path
 * This creates curved lines that follow Earth's curvature
 */
function greatCirclePoints(start, end, numPoints = 50) {
  const [lon1, lat1] = start
  const [lon2, lat2] = end
  
  const φ1 = toRad(lat1)
  const φ2 = toRad(lat2)
  const λ1 = toRad(lon1)
  const λ2 = toRad(lon2)
  
  const points = []
  
  for (let i = 0; i <= numPoints; i++) {
    const f = i / numPoints
    
    // Spherical interpolation
    const d = Math.acos(
      Math.sin(φ1) * Math.sin(φ2) + 
      Math.cos(φ1) * Math.cos(φ2) * Math.cos(λ2 - λ1)
    )
    
    if (d === 0) {
      points.push([lon1, lat1])
      continue
    }
    
    const A = Math.sin((1 - f) * d) / Math.sin(d)
    const B = Math.sin(f * d) / Math.sin(d)
    
    const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2)
    const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2)
    const z = A * Math.sin(φ1) + B * Math.sin(φ2)
    
    const φ = Math.atan2(z, Math.sqrt(x * x + y * y))
    const λ = Math.atan2(y, x)
    
    points.push([
      Math.round(toDeg(λ) * 10000) / 10000,
      Math.round(toDeg(φ) * 10000) / 10000
    ])
  }
  
  return points
}

/**
 * Normalize coordinates that cross the antimeridian (±180°)
 * This prevents MapLibre from drawing lines around the world in the wrong direction
 * 
 * Problem: When a route goes from [180, 28] to [-179.85, 28], MapLibre sees a
 *          jump of 359.85° and draws a line the "short way" across all continents.
 * 
 * Solution: Convert [-179.85, 28] to [180.15, 28] (adding 360°) to maintain
 *           coordinate continuity. MapLibre can handle coordinates outside [-180, 180].
 */
function normalizeAntimeridianCrossing(coordinates) {
  if (coordinates.length < 2) return coordinates
  
  const normalized = [coordinates[0]] // First point unchanged
  
  for (let i = 1; i < coordinates.length; i++) {
    const prevLon = normalized[i - 1][0]
    const currLon = coordinates[i][0]
    const currLat = coordinates[i][1]
    
    let adjustedLon = currLon
    const lonDiff = currLon - prevLon
    
    // Detect antimeridian crossing (jump > 180°)
    if (lonDiff > 180) {
      // Jump from positive to negative: e.g., previous was near -180, current is near +180
      // This means we crossed from west to east, adjust by subtracting 360
      adjustedLon = currLon - 360
    } else if (lonDiff < -180) {
      // Jump from negative to positive: e.g., previous was near +180, current is near -180
      // This means we crossed from east to west, adjust by adding 360
      adjustedLon = currLon + 360
    }
    
    normalized.push([adjustedLon, currLat])
  }
  
  return normalized
}

/**
 * Create smooth path through multiple waypoints using great circles
 */
function createSmoothPath(waypoints, pointsPerSegment = 20) {
  if (waypoints.length < 2) return waypoints
  
  const allPoints = []
  
  for (let i = 0; i < waypoints.length - 1; i++) {
    const segmentPoints = greatCirclePoints(waypoints[i], waypoints[i + 1], pointsPerSegment)
    // Avoid duplicating points at segment joins
    if (i > 0) segmentPoints.shift()
    allPoints.push(...segmentPoints)
  }
  
  // Normalize antimeridian crossings to prevent MapLibre rendering issues
  const normalized = normalizeAntimeridianCrossing(allPoints)
  
  return normalized
}

/**
 * Calculate bearing between two points (for arrow direction)
 */
function calculateBearing(start, end) {
  const [lon1, lat1] = start
  const [lon2, lat2] = end
  
  const φ1 = toRad(lat1)
  const φ2 = toRad(lat2)
  const Δλ = toRad(lon2 - lon1)
  
  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  
  return toDeg(Math.atan2(y, x))
}

// ==================== MAJOR GAS PIPELINES (with detailed waypoints) ====================
const gasPipelines = [
  // EUROPE
  {
    name: 'Nord Stream 1',
    waypoints: [
      [28.73, 59.45],   // Vyborg, Russia
      [26.0, 59.8],     // Gulf of Finland
      [22.0, 59.5],     // Baltic Sea
      [18.0, 57.5],     // Gotland
      [13.38, 54.14]    // Lubmin, Germany
    ],
    capacity: 55,
    unit: 'bcm/year',
    operator: 'Nord Stream AG',
    status: 'Damaged',
    importance: 'major',
    year: 2011
  },
  {
    name: 'Nord Stream 2',
    waypoints: [
      [28.9, 59.7],     // Ust-Luga, Russia
      [25.0, 59.6],
      [20.0, 58.0],
      [15.0, 55.5],
      [13.65, 54.12]    // Lubmin, Germany
    ],
    capacity: 55,
    unit: 'bcm/year',
    operator: 'Nord Stream 2 AG',
    status: 'Suspended',
    importance: 'major',
    year: 2021
  },
  {
    name: 'TurkStream',
    waypoints: [
      [38.97, 44.62],   // Anapa, Russia
      [35.0, 43.5],     // Black Sea
      [31.0, 42.5],
      [28.82, 41.48]    // Kıyıköy, Turkey
    ],
    capacity: 31.5,
    unit: 'bcm/year',
    operator: 'Gazprom',
    status: 'Operational',
    importance: 'major',
    year: 2020
  },
  {
    name: 'Blue Stream',
    waypoints: [
      [37.78, 44.72],   // Beregovaya, Russia
      [35.0, 43.0],
      [32.0, 42.0],
      [31.79, 41.96]    // Samsun, Turkey
    ],
    capacity: 16,
    unit: 'bcm/year',
    operator: 'Gazprom/Eni',
    status: 'Operational',
    importance: 'medium',
    year: 2005
  },
  {
    name: 'Trans Adriatic Pipeline (TAP)',
    waypoints: [
      [20.47, 40.47],   // Greece-Albania border
      [19.82, 40.46],   // Albania
      [19.0, 40.8],     // Adriatic Sea
      [17.5, 41.0],
      [18.51, 40.47]    // Melendugno, Italy
    ],
    capacity: 10,
    unit: 'bcm/year',
    operator: 'TAP AG',
    status: 'Operational',
    importance: 'medium',
    year: 2020
  },
  {
    name: 'Trans-Anatolian Pipeline (TANAP)',
    waypoints: [
      [40.52, 41.64],   // Georgia-Turkey border
      [38.0, 40.5],
      [35.0, 39.5],
      [32.0, 39.0],
      [29.0, 39.5],
      [26.71, 40.18]    // Greece border
    ],
    capacity: 16,
    unit: 'bcm/year',
    operator: 'TANAP',
    status: 'Operational',
    importance: 'major',
    year: 2018
  },
  {
    name: 'Yamal-Europe Pipeline',
    waypoints: [
      [68.54, 67.54],   // Yamal Peninsula
      [66.0, 65.0],
      [60.0, 61.0],
      [50.0, 57.0],     // Russia
      [40.0, 55.0],
      [32.0, 52.5],     // Belarus
      [24.0, 52.2],     // Poland
      [17.04, 52.41],   // Frankfurt an der Oder
      [13.41, 52.52]    // Berlin area
    ],
    capacity: 33,
    unit: 'bcm/year',
    operator: 'Gazprom',
    status: 'Operational',
    importance: 'major',
    year: 1999
  },
  {
    name: 'Interconnector (UK-Belgium)',
    waypoints: [
      [1.45, 51.18],    // Bacton, UK
      [2.0, 51.4],
      [2.95, 51.35]     // Zeebrugge, Belgium
    ],
    capacity: 25.5,
    unit: 'bcm/year',
    operator: 'Fluxys',
    status: 'Operational',
    importance: 'medium',
    year: 1998
  },
  {
    name: 'Langeled Pipeline',
    waypoints: [
      [2.12, 61.24],    // Nyhamna, Norway
      [1.5, 59.0],
      [1.0, 56.0],
      [1.45, 51.18]     // Easington, UK
    ],
    capacity: 25.8,
    unit: 'bcm/year',
    operator: 'Gassco',
    status: 'Operational',
    importance: 'major',
    year: 2007
  },
  {
    name: 'Baltic Pipe',
    waypoints: [
      [5.71, 58.02],    // Norway (North Sea)
      [8.0, 56.5],
      [11.0, 55.5],
      [14.55, 54.76]    // Poland
    ],
    capacity: 10,
    unit: 'bcm/year',
    operator: 'Energinet/Gaz-System',
    status: 'Operational',
    importance: 'medium',
    year: 2022
  },

  // MIDDLE EAST
  {
    name: 'Dolphin Pipeline',
    waypoints: [
      [51.53, 25.37],   // Qatar (Ras Laffan)
      [52.5, 25.3],
      [54.0, 24.8],
      [54.37, 24.47],   // UAE (Taweelah)
      [56.0, 24.5],
      [56.28, 25.24]    // Oman
    ],
    capacity: 19,
    unit: 'bcm/year',
    operator: 'Dolphin Energy',
    status: 'Operational',
    importance: 'major',
    year: 2007
  },
  {
    name: 'Arab Gas Pipeline',
    waypoints: [
      [31.26, 30.05],   // Egypt (El-Arish)
      [33.5, 31.5],
      [35.0, 32.5],
      [35.5, 33.9],     // Jordan/Syria
      [36.29, 33.51]    // Syria (Homs)
    ],
    capacity: 10.3,
    unit: 'bcm/year',
    operator: 'GASCO',
    status: 'Partial',
    importance: 'medium',
    year: 2003
  },

  // ASIA
  {
    name: 'Power of Siberia',
    waypoints: [
      [116.97, 52.03],  // Chayandinskoye field
      [120.0, 50.0],
      [125.0, 47.0],
      [127.54, 50.25],  // Blagoveshchensk
      [126.98, 45.76]   // China (Heihe)
    ],
    capacity: 38,
    unit: 'bcm/year',
    operator: 'Gazprom',
    status: 'Operational',
    importance: 'major',
    year: 2019
  },
  {
    name: 'Central Asia-China Pipeline (Line A)',
    waypoints: [
      [61.68, 37.95],   // Turkmenistan
      [66.96, 39.65],   // Uzbekistan
      [69.6, 41.26],    // Kazakhstan
      [75.0, 40.0],
      [80.29, 44.85],   // Kazakhstan-China border
      [87.62, 43.79]    // Xinjiang, China
    ],
    capacity: 55,
    unit: 'bcm/year',
    operator: 'CNPC',
    status: 'Operational',
    importance: 'major',
    year: 2009
  },
  {
    name: 'Myanmar-China Gas Pipeline',
    waypoints: [
      [94.93, 19.76],   // Kyaukpyu, Myanmar
      [96.5, 21.5],
      [98.5, 23.0],
      [100.0, 24.5],
      [103.8, 25.04]    // Kunming, China
    ],
    capacity: 12,
    unit: 'bcm/year',
    operator: 'CNPC',
    status: 'Operational',
    importance: 'medium',
    year: 2013
  },
  {
    name: 'TAPI Pipeline',
    waypoints: [
      [62.45, 36.27],   // Galkynysh, Turkmenistan
      [63.5, 34.5],     // Afghanistan
      [66.0, 32.0],
      [67.0, 30.0],     // Pakistan
      [70.0, 28.0],
      [73.06, 26.91]    // Fazilka, India
    ],
    capacity: 33,
    unit: 'bcm/year',
    operator: 'TAPI Pipeline Company',
    status: 'Under Construction',
    importance: 'major',
    year: 2024
  },

  // AFRICA
  {
    name: 'West African Gas Pipeline',
    waypoints: [
      [5.08, 4.75],     // Nigeria (Escravos)
      [2.62, 6.36],     // Benin (Cotonou)
      [1.22, 6.14],     // Togo (Lome)
      [-0.19, 5.56]     // Ghana (Tema)
    ],
    capacity: 5,
    unit: 'bcm/year',
    operator: 'WAPCo',
    status: 'Operational',
    importance: 'medium',
    year: 2011
  },
  {
    name: 'TransMed (Enrico Mattei)',
    waypoints: [
      [9.86, 36.80],    // Tunisia
      [10.5, 37.0],
      [11.0, 37.5],     // Strait of Sicily
      [12.5, 37.5],
      [14.24, 37.07]    // Sicily, Italy
    ],
    capacity: 33.5,
    unit: 'bcm/year',
    operator: 'Eni/Sonatrach',
    status: 'Operational',
    importance: 'major',
    year: 1983
  },
  {
    name: 'Medgaz Pipeline',
    waypoints: [
      [-0.29, 35.90],   // Beni Saf, Algeria
      [-1.0, 36.2],
      [-1.89, 36.72]    // Almería, Spain
    ],
    capacity: 10.5,
    unit: 'bcm/year',
    operator: 'Medgaz S.A.',
    status: 'Operational',
    importance: 'major',
    year: 2011
  },
  {
    name: 'Greenstream Pipeline',
    waypoints: [
      [12.28, 32.90],   // Mellitah, Libya
      [12.5, 34.0],
      [12.5, 36.0],
      [12.62, 37.66]    // Gela, Sicily
    ],
    capacity: 11,
    unit: 'bcm/year',
    operator: 'Eni/NOC',
    status: 'Reduced',
    importance: 'medium',
    year: 2004
  },

  // AMERICAS
  {
    name: 'Trans-Canada Mainline',
    waypoints: [
      [-114.07, 51.05], // Alberta
      [-110.0, 51.5],
      [-105.0, 51.0],
      [-97.0, 49.5],    // Manitoba
      [-90.0, 48.0],
      [-85.0, 46.5],    // Ontario
      [-79.38, 43.65]   // Toronto area
    ],
    capacity: 35,
    unit: 'bcm/year',
    operator: 'TC Energy',
    status: 'Operational',
    importance: 'major',
    year: 1958
  },
  {
    name: 'Rockies Express Pipeline',
    waypoints: [
      [-110.0, 41.0],   // Wyoming
      [-106.0, 40.5],
      [-102.0, 40.0],
      [-97.0, 39.5],    // Kansas
      [-92.0, 39.5],
      [-86.0, 40.0],
      [-81.52, 39.96]   // Ohio
    ],
    capacity: 18,
    unit: 'bcm/year',
    operator: 'Tallgrass Energy',
    status: 'Operational',
    importance: 'major',
    year: 2009
  },
  {
    name: 'Bolivia-Brazil Pipeline (GASBOL)',
    waypoints: [
      [-62.83, -17.78], // Santa Cruz, Bolivia
      [-60.0, -19.0],
      [-56.0, -21.0],
      [-51.0, -23.0],
      [-46.63, -23.55]  // São Paulo, Brazil
    ],
    capacity: 30,
    unit: 'million m³/day',
    operator: 'TBG',
    status: 'Operational',
    importance: 'major',
    year: 1999
  }
]

// ==================== MAJOR OIL PIPELINES ====================
const oilPipelines = [
  // EUROPE & EURASIA
  {
    name: 'Druzhba Pipeline (Northern)',
    waypoints: [
      [51.53, 54.95],   // Almetyevsk, Russia
      [48.0, 54.0],
      [42.0, 53.0],
      [35.0, 52.0],     // Belarus
      [28.0, 52.0],
      [24.15, 53.13],   // Poland
      [14.55, 53.43]    // Schwedt, Germany
    ],
    capacity: 1.0,
    unit: 'million bbl/day',
    operator: 'Transneft',
    status: 'Operational',
    importance: 'major',
    year: 1964
  },
  {
    name: 'Druzhba Pipeline (Southern)',
    waypoints: [
      [51.53, 54.95],   // Almetyevsk
      [48.0, 53.5],
      [42.0, 51.5],
      [35.0, 50.0],
      [30.0, 49.0],     // Ukraine
      [22.3, 48.62],    // Hungary
      [18.62, 47.16]    // Hungary (Százhalombatta)
    ],
    capacity: 0.4,
    unit: 'million bbl/day',
    operator: 'Transneft',
    status: 'Operational',
    importance: 'major',
    year: 1964
  },
  {
    name: 'BTC Pipeline',
    waypoints: [
      [49.95, 40.37],   // Baku, Azerbaijan
      [46.0, 41.5],     // Georgia
      [43.0, 41.7],     // Tbilisi
      [40.0, 40.5],
      [36.16, 36.78]    // Ceyhan, Turkey
    ],
    capacity: 1.2,
    unit: 'million bbl/day',
    operator: 'BP',
    status: 'Operational',
    importance: 'major',
    year: 2006
  },
  {
    name: 'CPC Pipeline',
    waypoints: [
      [53.0, 46.95],    // Tengiz, Kazakhstan
      [50.0, 45.5],
      [45.0, 45.0],
      [40.0, 45.5],
      [37.79, 44.98]    // Novorossiysk, Russia
    ],
    capacity: 1.4,
    unit: 'million bbl/day',
    operator: 'CPC',
    status: 'Operational',
    importance: 'major',
    year: 2001
  },

  // MIDDLE EAST
  {
    name: 'East-West Pipeline (Petroline)',
    waypoints: [
      [49.62, 26.27],   // Abqaiq, Saudi Arabia
      [46.0, 26.5],
      [43.0, 27.0],
      [40.0, 28.0],
      [38.5, 28.38]     // Yanbu
    ],
    capacity: 5.0,
    unit: 'million bbl/day',
    operator: 'Saudi Aramco',
    status: 'Operational',
    importance: 'major',
    year: 1981
  },
  {
    name: 'Kirkuk-Ceyhan Pipeline',
    waypoints: [
      [44.39, 35.47],   // Kirkuk, Iraq
      [42.5, 36.5],
      [40.0, 37.0],
      [38.0, 37.0],
      [36.16, 36.78]    // Ceyhan, Turkey
    ],
    capacity: 1.6,
    unit: 'million bbl/day',
    operator: 'BOTAŞ',
    status: 'Operational',
    importance: 'major',
    year: 1977
  },
  {
    name: 'SUMED Pipeline',
    waypoints: [
      [34.09, 29.12],   // Ain Sukhna
      [32.5, 29.5],
      [31.0, 30.0],
      [30.0, 30.5],
      [29.85, 31.20]    // Sidi Kerir
    ],
    capacity: 2.5,
    unit: 'million bbl/day',
    operator: 'SUMED',
    status: 'Operational',
    importance: 'major',
    year: 1977
  },
  {
    name: 'IPSA Pipeline (Iraq-Saudi)',
    waypoints: [
      [47.0, 31.0],     // Iraq (southern)
      [46.0, 29.5],
      [45.0, 28.0],
      [44.0, 27.0],
      [40.0, 26.0],
      [38.5, 25.0]      // Saudi Arabia (Red Sea)
    ],
    capacity: 1.65,
    unit: 'million bbl/day',
    operator: 'Aramco',
    status: 'Closed',
    importance: 'medium',
    year: 1989
  },

  // ASIA
  {
    name: 'ESPO Pipeline',
    waypoints: [
      [118.0, 56.0],    // Taishet, Russia
      [120.0, 53.0],
      [125.0, 50.0],
      [130.0, 47.0],
      [132.87, 42.80]   // Kozmino Bay
    ],
    capacity: 1.6,
    unit: 'million bbl/day',
    operator: 'Transneft',
    status: 'Operational',
    importance: 'major',
    year: 2012
  },
  {
    name: 'ESPO Spur to China',
    waypoints: [
      [130.0, 48.5],    // Skovorodino
      [127.5, 47.0],
      [125.0, 45.5],
      [123.43, 45.76]   // Daqing, China
    ],
    capacity: 0.6,
    unit: 'million bbl/day',
    operator: 'Transneft/CNPC',
    status: 'Operational',
    importance: 'major',
    year: 2011
  },
  {
    name: 'Kazakhstan-China Pipeline',
    waypoints: [
      [53.0, 46.95],    // Atyrau
      [58.0, 45.0],
      [64.0, 44.0],
      [72.0, 43.5],
      [80.29, 44.85]    // Alashankou, China
    ],
    capacity: 0.4,
    unit: 'million bbl/day',
    operator: 'KCP',
    status: 'Operational',
    importance: 'major',
    year: 2009
  },
  {
    name: 'Myanmar-China Oil Pipeline',
    waypoints: [
      [93.55, 19.43],   // Maday Island, Myanmar
      [95.0, 20.5],
      [97.0, 22.5],
      [99.0, 24.0],
      [100.7, 24.88]    // Kunming, China
    ],
    capacity: 0.44,
    unit: 'million bbl/day',
    operator: 'SEAOP',
    status: 'Operational',
    importance: 'medium',
    year: 2017
  },

  // AFRICA
  {
    name: 'Chad-Cameroon Pipeline',
    waypoints: [
      [18.44, 9.14],    // Doba, Chad
      [16.0, 8.0],
      [14.0, 6.0],
      [11.0, 4.0],
      [9.91, 3.85]      // Kribi, Cameroon
    ],
    capacity: 0.25,
    unit: 'million bbl/day',
    operator: 'COTCO',
    status: 'Operational',
    importance: 'medium',
    year: 2003
  },
  {
    name: 'EACOP (East African)',
    waypoints: [
      [31.58, 1.49],    // Hoima, Uganda
      [32.5, 0.0],
      [34.0, -2.5],
      [36.0, -5.0],
      [39.28, -6.82]    // Tanga, Tanzania
    ],
    capacity: 0.23,
    unit: 'million bbl/day',
    operator: 'TotalEnergies',
    status: 'Under Construction',
    importance: 'medium',
    year: 2025
  },

  // AMERICAS
  {
    name: 'Keystone Pipeline',
    waypoints: [
      [-110.68, 52.27], // Hardisty, Alberta
      [-107.0, 50.5],
      [-102.0, 48.0],
      [-97.0, 44.0],    // South Dakota
      [-97.0, 38.0],    // Kansas
      [-97.33, 29.77]   // Houston area
    ],
    capacity: 0.59,
    unit: 'million bbl/day',
    operator: 'TC Energy',
    status: 'Operational',
    importance: 'major',
    year: 2010
  },
  {
    name: 'Trans-Alaska Pipeline',
    waypoints: [
      [-148.53, 70.26], // Prudhoe Bay
      [-148.0, 68.0],
      [-146.0, 65.0],
      [-145.5, 63.5],
      [-146.35, 61.13]  // Valdez
    ],
    capacity: 0.5,
    unit: 'million bbl/day',
    operator: 'Alyeska',
    status: 'Operational',
    importance: 'major',
    year: 1977
  },
  {
    name: 'Colonial Pipeline',
    waypoints: [
      [-95.36, 29.76],  // Houston
      [-93.0, 30.5],
      [-90.0, 31.0],
      [-87.0, 32.5],
      [-84.0, 33.5],    // Atlanta
      [-80.0, 35.5],
      [-77.0, 38.0],
      [-76.61, 39.29]   // Baltimore/DC area
    ],
    capacity: 2.5,
    unit: 'million bbl/day',
    operator: 'Colonial Pipeline Co',
    status: 'Operational',
    importance: 'major',
    year: 1963
  },
  {
    name: 'Enbridge Line 5',
    waypoints: [
      [-86.25, 46.55],  // Superior, Wisconsin
      [-87.0, 46.0],
      [-85.5, 45.0],    // Straits of Mackinac
      [-83.5, 43.0],
      [-82.42, 42.97]   // Sarnia, Ontario
    ],
    capacity: 0.54,
    unit: 'million bbl/day',
    operator: 'Enbridge',
    status: 'Operational',
    importance: 'major',
    year: 1953
  },
  {
    name: 'Trans-Panama Pipeline',
    waypoints: [
      [-79.89, 9.36],   // Charco Azul (Pacific)
      [-79.5, 9.3],
      [-79.55, 9.31]    // Chiriquí Grande (Caribbean)
    ],
    capacity: 0.1,
    unit: 'million bbl/day',
    operator: 'PETROTERMINAL',
    status: 'Operational',
    importance: 'medium',
    year: 1982
  }
]

// ==================== MAJOR SHIPPING ROUTES ====================
const shippingRoutes = [
  // ASIA-EUROPE (Suez)
  {
    name: 'Asia-Europe via Suez (Eastbound)',
    waypoints: [
      [103.82, 1.35],   // Singapore
      [98.0, 5.0],      // Malacca Strait
      [85.0, 10.0],     // Bay of Bengal
      [73.0, 12.0],     // Arabian Sea
      [60.0, 20.0],     // Gulf of Aden approach
      [48.0, 12.5],     // Bab el-Mandeb
      [43.0, 14.0],     // Red Sea
      [35.0, 24.0],
      [32.55, 29.95],   // Suez
      [32.31, 31.26],   // Port Said
      [25.0, 34.0],     // Mediterranean
      [15.0, 36.0],
      [5.0, 36.0],      // Gibraltar approach
      [-6.0, 36.0],     // Atlantic
      [-9.0, 42.0],
      [-5.0, 49.0],
      [1.0, 51.0],      // English Channel
      [3.75, 51.95]     // Rotterdam
    ],
    type: 'Container',
    capacity: '24,000 TEU',
    trafficVolume: 'very_high',
    importance: 'critical',
    direction: 'bidirectional'
  },
  {
    name: 'Cape of Good Hope Route',
    waypoints: [
      [103.82, 1.35],   // Singapore
      [95.0, 0.0],
      [80.0, -5.0],
      [65.0, -15.0],    // Indian Ocean
      [45.0, -25.0],
      [30.0, -32.0],
      [18.42, -33.92],  // Cape Town
      [10.0, -30.0],
      [0.0, -15.0],     // South Atlantic
      [-10.0, 5.0],
      [-20.0, 25.0],
      [-10.0, 40.0],
      [0.0, 48.0],
      [3.75, 51.95]     // Rotterdam
    ],
    type: 'Bulk/Tanker',
    capacity: 'VLCC',
    trafficVolume: 'high',
    importance: 'major',
    direction: 'bidirectional'
  },
  {
    name: 'Trans-Pacific (Asia-West Coast)',
    waypoints: [
      [121.47, 31.23],  // Shanghai
      [123.0, 32.0],
      [125.0, 33.0],
      [128.0, 34.0],
      [132.0, 34.5],    // South of Japan
      [136.0, 34.0],
      [140.0, 34.0],    // South of Tokyo
      [145.0, 35.0],
      [150.0, 36.0],
      [155.0, 37.0],
      [160.0, 38.0],
      [165.0, 38.5],
      [170.0, 39.0],    // Mid Pacific
      [175.0, 39.0],
      [180.0, 39.0],    // Date Line
      [-175.0, 39.0],
      [-170.0, 38.5],
      [-165.0, 38.0],
      [-160.0, 37.5],
      [-155.0, 37.0],
      [-150.0, 36.5],
      [-145.0, 36.0],
      [-140.0, 36.0],
      [-135.0, 36.0],
      [-130.0, 36.5],
      [-125.0, 37.0],
      [-122.42, 37.77]  // San Francisco
    ],
    type: 'Container',
    capacity: '15,000 TEU',
    trafficVolume: 'very_high',
    importance: 'critical',
    direction: 'bidirectional'
  },
  {
    name: 'Trans-Pacific (Asia-Los Angeles)',
    waypoints: [
      [114.17, 22.28],  // Hong Kong
      [116.0, 21.0],
      [118.0, 20.0],
      [120.0, 19.5],
      [123.0, 19.0],    // South of Taiwan
      [127.0, 19.0],
      [132.0, 20.0],
      [138.0, 21.0],
      [144.0, 22.0],
      [150.0, 23.0],
      [156.0, 24.0],
      [162.0, 25.0],
      [168.0, 26.0],
      [174.0, 27.0],
      [180.0, 28.0],    // Date Line
      [-174.0, 28.5],
      [-168.0, 29.0],
      [-162.0, 29.5],
      [-156.0, 30.0],
      [-150.0, 30.5],
      [-144.0, 31.0],
      [-138.0, 31.5],
      [-132.0, 32.0],
      [-126.0, 32.5],
      [-121.0, 33.0],
      [-118.25, 33.75]  // Los Angeles
    ],
    type: 'Container',
    capacity: '20,000 TEU',
    trafficVolume: 'very_high',
    importance: 'critical',
    direction: 'bidirectional'
  },
  {
    name: 'Panama Canal Route (Asia-US East)',
    waypoints: [
      [121.47, 31.23],  // Shanghai
      [123.0, 30.0],
      [125.0, 28.0],
      [128.0, 26.0],
      [132.0, 24.0],
      [137.0, 22.0],
      [143.0, 20.0],
      [150.0, 18.0],
      [158.0, 16.0],
      [166.0, 14.0],
      [174.0, 12.0],
      [-178.0, 10.0],
      [-170.0, 9.0],
      [-162.0, 8.5],
      [-154.0, 8.0],
      [-146.0, 7.5],
      [-138.0, 7.0],
      [-130.0, 7.0],
      [-122.0, 7.5],
      [-114.0, 8.0],
      [-106.0, 8.5],
      [-98.0, 9.0],
      [-90.0, 9.0],
      [-84.0, 9.0],     // Pacific approach to Panama
      [-79.55, 9.0],    // Panama Canal (Pacific side)
      [-79.5, 9.2],     // Inside canal
      [-79.4, 9.35],    // Gatun Lake
      [-79.92, 9.38],   // Canal exit (Caribbean side)
      [-78.0, 11.0],
      [-76.0, 14.0],
      [-74.0, 18.0],
      [-73.0, 23.0],
      [-72.0, 28.0],
      [-71.5, 33.0],
      [-72.0, 37.0],
      [-73.5, 40.0],
      [-74.0, 40.71]    // New York
    ],
    type: 'Container',
    capacity: 'Neopanamax',
    trafficVolume: 'high',
    importance: 'major',
    direction: 'bidirectional'
  },
  {
    name: 'Northern Sea Route',
    waypoints: [
      [30.26, 59.89],   // St. Petersburg
      [28.0, 60.2],
      [25.0, 60.0],
      [22.0, 60.0],
      [18.0, 60.5],
      [15.0, 63.0],
      [12.0, 66.0],
      [15.0, 69.0],
      [20.0, 70.0],
      [28.0, 70.5],
      [35.0, 69.5],
      [40.0, 69.0],
      [44.05, 68.97],   // Murmansk
      [50.0, 70.0],
      [57.0, 72.0],
      [65.0, 73.0],
      [72.0, 74.0],     // Novaya Zemlya passage
      [78.0, 75.0],
      [85.0, 76.0],     // Kara Sea
      [95.0, 77.0],
      [105.0, 77.5],
      [115.0, 77.0],    // Laptev Sea
      [125.0, 76.0],
      [135.0, 75.0],
      [145.0, 73.0],
      [155.0, 71.0],
      [165.0, 69.0],    // East Siberian Sea
      [175.0, 67.0],
      [-175.0, 66.0],   // Bering Strait approach
      [-170.0, 65.5],   // Bering Strait
      [-168.0, 64.5],
      [-167.0, 63.5],
      [-170.0, 60.0]    // Bering Sea
    ],
    type: 'Ice-class',
    capacity: 'Limited',
    trafficVolume: 'low',
    importance: 'medium',
    direction: 'bidirectional'
  },

  // TANKER ROUTES
  {
    name: 'Persian Gulf - Asia (Oil)',
    waypoints: [
      [50.0, 26.5],     // Persian Gulf
      [54.0, 26.0],
      [56.27, 25.52],   // Strait of Hormuz
      [60.0, 23.0],
      [67.0, 18.0],
      [77.0, 10.0],     // Indian Ocean
      [90.0, 5.0],
      [100.0, 2.0],     // Malacca approach
      [103.82, 1.35],   // Singapore
      [110.0, 5.0],
      [117.0, 15.0],
      [121.0, 25.0],
      [121.47, 31.23]   // Shanghai
    ],
    type: 'VLCC Tanker',
    capacity: '2M+ barrels',
    trafficVolume: 'very_high',
    importance: 'critical',
    direction: 'westbound_oil'
  },
  {
    name: 'Persian Gulf - Europe (Oil)',
    waypoints: [
      [50.0, 26.5],     // Persian Gulf
      [54.0, 26.0],
      [56.27, 25.52],   // Strait of Hormuz
      [58.0, 22.0],
      [52.0, 15.0],
      [45.0, 12.5],     // Bab el-Mandeb
      [42.0, 15.0],
      [37.0, 22.0],     // Red Sea
      [32.55, 29.95],   // Suez
      [32.31, 31.26],   // Port Said
      [20.0, 35.0],
      [5.0, 36.0],      // Gibraltar
      [-8.0, 43.0],
      [3.75, 51.95]     // Rotterdam
    ],
    type: 'Suezmax Tanker',
    capacity: '1M barrels',
    trafficVolume: 'high',
    importance: 'major',
    direction: 'westbound_oil'
  },
  {
    name: 'West Africa - Americas (Oil)',
    waypoints: [
      [3.39, 6.45],     // Lagos, Nigeria
      [5.0, 3.0],
      [0.0, -2.0],      // Gulf of Guinea
      [-15.0, -10.0],
      [-30.0, -5.0],    // South Atlantic
      [-42.0, 5.0],
      [-50.0, 15.0],
      [-65.0, 20.0],    // Caribbean approach
      [-82.0, 25.0],
      [-90.0, 28.5],    // Gulf of Mexico
      [-95.0, 29.5]     // Houston
    ],
    type: 'VLCC Tanker',
    capacity: '2M+ barrels',
    trafficVolume: 'medium',
    importance: 'major',
    direction: 'westbound_oil'
  },
  {
    name: 'Russia Baltic - Atlantic (Oil)',
    waypoints: [
      [27.76, 59.45],   // Primorsk, Russia
      [25.0, 59.0],
      [20.0, 58.5],
      [15.0, 56.0],     // Baltic Sea
      [12.0, 55.5],     // Denmark
      [8.0, 57.0],
      [3.0, 56.0],
      [-2.0, 53.0],
      [-5.0, 50.0],
      [-8.0, 48.0],     // Atlantic
      [-15.0, 42.0]     // Open Atlantic
    ],
    type: 'Aframax Tanker',
    capacity: '750K barrels',
    trafficVolume: 'high',
    importance: 'major',
    direction: 'westbound_oil'
  },

  // LNG ROUTES
  {
    name: 'Qatar - Asia LNG',
    waypoints: [
      [51.53, 25.37],   // Ras Laffan, Qatar
      [54.0, 25.0],
      [56.27, 25.52],   // Hormuz
      [62.0, 21.0],
      [72.0, 15.0],
      [82.0, 8.0],
      [95.0, 3.0],      // Malacca
      [103.82, 1.35],   // Singapore
      [115.0, 10.0],
      [125.0, 25.0],
      [130.0, 32.0],
      [139.69, 35.69]   // Tokyo Bay
    ],
    type: 'LNG Carrier',
    capacity: '170,000 m³',
    trafficVolume: 'very_high',
    importance: 'critical',
    direction: 'eastbound_lng'
  },
  {
    name: 'Australia - Asia LNG',
    waypoints: [
      [116.78, -20.31], // Dampier, WA
      [118.0, -15.0],
      [120.0, -8.0],
      [122.0, 0.0],
      [118.0, 10.0],
      [117.0, 20.0],
      [120.0, 28.0],
      [121.47, 31.23]   // Shanghai
    ],
    type: 'LNG Carrier',
    capacity: '175,000 m³',
    trafficVolume: 'high',
    importance: 'major',
    direction: 'northbound_lng'
  },
  {
    name: 'US Gulf - Europe LNG',
    waypoints: [
      [-93.22, 29.77],  // Sabine Pass, Louisiana
      [-92.0, 28.0],
      [-88.0, 25.0],
      [-82.0, 23.0],    // Florida Straits
      [-70.0, 28.0],
      [-55.0, 35.0],
      [-30.0, 42.0],
      [-10.0, 48.0],
      [0.0, 51.0],
      [3.75, 51.95]     // Rotterdam
    ],
    type: 'LNG Carrier',
    capacity: '175,000 m³',
    trafficVolume: 'high',
    importance: 'major',
    direction: 'eastbound_lng'
  },
  {
    name: 'US Gulf - Asia LNG',
    waypoints: [
      [-93.22, 29.77],  // Sabine Pass
      [-92.0, 28.0],
      [-90.0, 26.0],
      [-87.0, 23.0],
      [-84.0, 20.0],
      [-81.0, 15.0],
      [-80.0, 11.0],    // Caribbean
      [-79.55, 9.0],    // Panama Canal (Caribbean side)
      [-79.5, 9.2],
      [-79.92, 8.9],    // Panama Canal (Pacific side)
      [-82.0, 8.0],
      [-87.0, 8.0],
      [-95.0, 10.0],
      [-105.0, 13.0],
      [-115.0, 17.0],
      [-125.0, 21.0],
      [-135.0, 24.0],
      [-145.0, 27.0],
      [-155.0, 29.0],
      [-165.0, 31.0],
      [-175.0, 32.0],
      [175.0, 33.0],
      [165.0, 34.0],
      [155.0, 35.0],
      [145.0, 35.5],
      [139.69, 35.69]   // Tokyo
    ],
    type: 'LNG Carrier',
    capacity: '175,000 m³',
    trafficVolume: 'medium',
    importance: 'major',
    direction: 'westbound_lng'
  }
]

// ==================== GENERATE FEATURES ====================

function createNetworkFeature(item, networkType, index) {
  const smoothPath = createSmoothPath(item.waypoints, 40)
  
  // Calculate total approximate length
  const startPoint = item.waypoints[0]
  const endPoint = item.waypoints[item.waypoints.length - 1]
  const bearing = calculateBearing(startPoint, endPoint)
  
  return {
    type: 'Feature',
    geometry: {
      type: 'LineString',
      coordinates: smoothPath
    },
    properties: {
      id: `${networkType}-${index}`,
      name: item.name,
      networkType: networkType,
      capacity: item.capacity,
      unit: item.unit || '',
      operator: item.operator || '',
      status: item.status || 'Operational',
      importance: item.importance || 'medium',
      year: item.year || null,
      type: item.type || null,
      trafficVolume: item.trafficVolume || null,
      direction: item.direction || null,
      bearing: Math.round(bearing)
    }
  }
}

function createTerminalFeature(coordinates, name, terminalType, networkId, networkType) {
  return {
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: coordinates
    },
    properties: {
      id: `terminal-${networkId}-${terminalType}`,
      name: name,
      terminalType: terminalType, // 'origin' or 'destination'
      networkId: networkId,
      networkType: networkType
    }
  }
}

// Generate all features
const lineFeatures = []
const terminalFeatures = []

// Process gas pipelines
gasPipelines.forEach((pipeline, i) => {
  const feature = createNetworkFeature(pipeline, 'gas_pipeline', i)
  lineFeatures.push(feature)
  
  // Add terminal points
  const startCoord = pipeline.waypoints[0]
  const endCoord = pipeline.waypoints[pipeline.waypoints.length - 1]
  
  terminalFeatures.push(createTerminalFeature(
    startCoord, 
    `${pipeline.name} - Origin`, 
    'origin',
    feature.properties.id,
    'gas_pipeline'
  ))
  terminalFeatures.push(createTerminalFeature(
    endCoord,
    `${pipeline.name} - Destination`,
    'destination', 
    feature.properties.id,
    'gas_pipeline'
  ))
})

// Process oil pipelines
oilPipelines.forEach((pipeline, i) => {
  const feature = createNetworkFeature(pipeline, 'oil_pipeline', i)
  lineFeatures.push(feature)
  
  const startCoord = pipeline.waypoints[0]
  const endCoord = pipeline.waypoints[pipeline.waypoints.length - 1]
  
  terminalFeatures.push(createTerminalFeature(
    startCoord,
    `${pipeline.name} - Origin`,
    'origin',
    feature.properties.id,
    'oil_pipeline'
  ))
  terminalFeatures.push(createTerminalFeature(
    endCoord,
    `${pipeline.name} - Destination`,
    'destination',
    feature.properties.id,
    'oil_pipeline'
  ))
})

// Process shipping routes
shippingRoutes.forEach((route, i) => {
  const feature = createNetworkFeature(route, 'shipping_route', i)
  lineFeatures.push(feature)
  
  const startCoord = route.waypoints[0]
  const endCoord = route.waypoints[route.waypoints.length - 1]
  
  terminalFeatures.push(createTerminalFeature(
    startCoord,
    `${route.name} - Start`,
    'origin',
    feature.properties.id,
    'shipping_route'
  ))
  terminalFeatures.push(createTerminalFeature(
    endCoord,
    `${route.name} - End`,
    'destination',
    feature.properties.id,
    'shipping_route'
  ))
})

// Create combined output
const networks = {
  type: 'FeatureCollection',
  features: [...lineFeatures, ...terminalFeatures]
}

// Write main output
writeFileSync(
  join(outputDir, 'networks.json'),
  JSON.stringify(networks, null, 2)
)

// Write lines-only file (for map layers)
writeFileSync(
  join(outputDir, 'network-lines.json'),
  JSON.stringify({
    type: 'FeatureCollection',
    features: lineFeatures
  }, null, 2)
)

// Write terminals-only file
writeFileSync(
  join(outputDir, 'network-terminals.json'),
  JSON.stringify({
    type: 'FeatureCollection',
    features: terminalFeatures
  }, null, 2)
)

console.log('Generated network data V2:')
console.log(`  - ${gasPipelines.length} gas pipelines`)
console.log(`  - ${oilPipelines.length} oil pipelines`) 
console.log(`  - ${shippingRoutes.length} shipping routes`)
console.log(`  - ${lineFeatures.length} total line features`)
console.log(`  - ${terminalFeatures.length} terminal points`)
console.log('')
console.log('Output files:')
console.log('  - networks.json (combined)')
console.log('  - network-lines.json (lines only)')
console.log('  - network-terminals.json (terminals only)')

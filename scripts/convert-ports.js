/**
 * Script to convert Natural Earth ports GeoJSON to our standard format
 * Adds country information via simple reverse geocoding
 * Source: Natural Earth (ne_10m_ports)
 */

import fs from 'fs';

const INPUT_FILE = './public/data/raw/ports/natural-earth-ports.geojson';
const OUTPUT_FILE = './public/data/raw/ports/global-ports.json';
const COUNTRIES_FILE = './public/data/lookups/countries.json';

// Simple country bounding boxes for reverse geocoding
// Format: [minLon, minLat, maxLon, maxLat]
const COUNTRY_BOUNDS = {
  USA: [-125, 24, -66, 50],
  CAN: [-141, 41, -52, 84],
  MEX: [-118, 14, -86, 33],
  BRA: [-74, -34, -34, 6],
  ARG: [-74, -56, -53, -21],
  CHL: [-76, -56, -66, -17],
  PER: [-82, -18, -68, 0],
  COL: [-79, -4, -66, 13],
  VEN: [-73, 0, -59, 13],
  GBR: [-9, 49, 2, 61],
  FRA: [-5, 41, 10, 51],
  DEU: [5, 47, 16, 55],
  ESP: [-10, 35, 5, 44],
  PRT: [-10, 36, -6, 42],
  ITA: [6, 35, 19, 47],
  NLD: [3, 50, 8, 54],
  BEL: [2, 49, 7, 52],
  GRC: [19, 34, 30, 42],
  NOR: [4, 57, 32, 72],
  SWE: [10, 55, 25, 70],
  DNK: [7, 54, 16, 58],
  FIN: [19, 59, 32, 70],
  POL: [14, 48, 25, 55],
  RUS: [19, 41, 180, 82],
  CHN: [73, 17, 135, 54],
  JPN: [122, 24, 154, 46],
  KOR: [124, 33, 132, 39],
  TWN: [119, 21, 123, 26],
  IND: [68, 6, 98, 36],
  AUS: [112, -45, 154, -10],
  NZL: [165, -48, 179, -34],
  IDN: [94, -11, 141, 6],
  MYS: [99, 0, 120, 8],
  SGP: [103, 1, 104, 2],
  THA: [97, 5, 106, 21],
  VNM: [102, 8, 110, 24],
  PHL: [116, 4, 127, 21],
  ZAF: [16, -35, 33, -22],
  EGY: [24, 22, 37, 32],
  MAR: [-13, 27, -1, 36],
  NGA: [2, 4, 15, 14],
  SAU: [34, 15, 56, 33],
  ARE: [51, 22, 57, 27],
  TUR: [25, 35, 45, 43],
  IRN: [44, 25, 64, 40],
  PAK: [60, 23, 78, 37],
  BGD: [88, 20, 93, 27],
  PAN: [-83, 7, -77, 10],
  CUB: [-85, 19, -74, 24],
  JAM: [-79, 17, -76, 19],
  DOM: [-72, 17, -68, 20],
  TTO: [-62, 10, -60, 11],
  HKG: [113, 22, 115, 23],
  QAT: [50, 24, 52, 27],
  KWT: [46, 28, 49, 31],
  BHR: [50, 25, 51, 27],
  OMN: [51, 16, 60, 27],
  YEM: [42, 12, 55, 19],
  ISR: [34, 29, 36, 34],
  LBN: [35, 33, 37, 35],
  UKR: [22, 44, 41, 53],
  ROU: [20, 43, 30, 49],
  BGR: [22, 41, 29, 45],
  HRV: [13, 42, 20, 47],
  SVN: [13, 45, 17, 47],
  MNE: [18, 41, 21, 44],
  ALB: [19, 39, 22, 43],
  EST: [21, 57, 29, 60],
  LVA: [20, 55, 29, 58],
  LTU: [20, 53, 27, 57],
  ISL: [-25, 63, -13, 67],
  IRL: [-11, 51, -5, 56],
  PRI: [-68, 17, -65, 19],
  VIR: [-65, 17, -64, 19],
  GUM: [144, 13, 145, 14],
  CYP: [32, 34, 35, 36],
  MLT: [14, 35, 15, 36],
  SYC: [55, -5, 56, -4],
  MUS: [57, -21, 58, -19],
  MDG: [43, -26, 51, -11],
  MOZ: [30, -27, 41, -10],
  KEN: [33, -5, 42, 5],
  TZA: [29, -12, 41, -1],
  AGO: [11, -18, 24, -4],
  NAM: [11, -29, 26, -17],
  GHA: [-4, 4, 2, 12],
  CIV: [-9, 4, -2, 11],
  SEN: [-18, 12, -11, 17],
  GMB: [-17, 13, -13, 14],
  CPV: [-26, 14, -22, 18],
  CMR: [8, 1, 17, 14],
  GAB: [8, -4, 15, 3],
  COG: [11, -5, 19, 4],
  COD: [12, -14, 32, 6],
  SDN: [21, 8, 39, 23],
  LBY: [9, 19, 26, 34],
  TUN: [7, 30, 12, 38],
  DZA: [-9, 18, 12, 38],
  PNG: [140, -12, 157, -1],
  FJI: [176, -21, -179, -12],
  NCL: [163, -23, 169, -19],
  VUT: [166, -21, 170, -13],
  WSM: [-173, -15, -171, -13],
  TON: [-176, -22, -173, -15],
  PYF: [-155, -28, -134, -7],
  NRU: [166, -1, 167, 0],
  PLW: [131, 2, 135, 10],
  MHL: [160, 4, 172, 15],
  FSM: [137, 1, 164, 10],
  URY: [-59, -35, -53, -30],
  PRY: [-63, -28, -54, -19],
  BOL: [-70, -23, -57, -9],
  ECU: [-82, -5, -75, 2],
  GUY: [-62, 1, -56, 9],
  SUR: [-58, 1, -53, 6],
  GTM: [-93, 13, -88, 18],
  HND: [-90, 12, -83, 17],
  SLV: [-91, 13, -87, 15],
  NIC: [-88, 10, -82, 15],
  CRI: [-86, 8, -82, 12],
  BLZ: [-90, 15, -87, 19]
};

// Read countries data
const countriesData = JSON.parse(fs.readFileSync(COUNTRIES_FILE, 'utf-8'));
const countriesByCode3 = {};
countriesData.countries.forEach(c => {
  if (c.code3) {
    countriesByCode3[c.code3] = c;
  }
});

/**
 * Simple reverse geocoding using bounding boxes
 */
function getCountryCode(lon, lat) {
  for (const [code, bounds] of Object.entries(COUNTRY_BOUNDS)) {
    const [minLon, minLat, maxLon, maxLat] = bounds;
    if (lon >= minLon && lon <= maxLon && lat >= minLat && lat <= maxLat) {
      return code;
    }
  }
  return null;
}

/**
 * Determine port size/type based on scale rank
 */
function getPortSize(scalerank) {
  if (scalerank <= 3) return 'Major';
  if (scalerank <= 5) return 'Medium';
  if (scalerank <= 7) return 'Small';
  return 'Minor';
}

// Read and parse GeoJSON
console.log('Reading GeoJSON file...');
const geojsonContent = fs.readFileSync(INPUT_FILE, 'utf-8');
const geojson = JSON.parse(geojsonContent);

console.log(`Parsed ${geojson.features.length} features`);

// Transform records
const ports = geojson.features
  .filter(feature => {
    // Filter out features without valid coordinates
    if (!feature.geometry || feature.geometry.type !== 'Point') return false;
    const [lon, lat] = feature.geometry.coordinates;
    return !isNaN(lon) && !isNaN(lat) && 
           lat >= -90 && lat <= 90 && 
           lon >= -180 && lon <= 180;
  })
  .map((feature, index) => {
    const [lon, lat] = feature.geometry.coordinates;
    const props = feature.properties;
    const countryCode = getCountryCode(lon, lat);
    const countryInfo = countryCode ? countriesByCode3[countryCode] : null;
    
    return {
      id: `NE_${props.ne_id || index}`,
      name: props.name || 'Unknown Port',
      latitude: lat,
      longitude: lon,
      country: countryCode || 'UNK',
      countryLong: countryInfo?.name || 'Unknown',
      portSize: getPortSize(props.scalerank || 8),
      scalerank: props.scalerank || 8,
      website: props.website || null,
      featureClass: props.featurecla || 'Port'
    };
  });

console.log(`Transformed ${ports.length} valid port records`);

// Get statistics
const portSizes = {};
ports.forEach(p => {
  portSizes[p.portSize] = (portSizes[p.portSize] || 0) + 1;
});
console.log('Port sizes:', portSizes);

const countryCounts = {};
ports.forEach(p => {
  countryCounts[p.country] = (countryCounts[p.country] || 0) + 1;
});
const countryList = Object.entries(countryCounts)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 20);
console.log('Top 20 countries:', countryList.map(([c, n]) => `${c}:${n}`).join(', '));

// Count ports with unknown countries
const unknownCount = ports.filter(p => p.country === 'UNK').length;
console.log(`Ports with unknown country: ${unknownCount}`);

// Create output structure
const output = {
  metadata: {
    source: "Natural Earth - World Ports (ne_10m_ports)",
    version: "5.0.0",
    lastUpdated: "2024-01",
    url: "https://www.naturalearthdata.com/downloads/10m-cultural-vectors/ports/",
    license: "Public Domain",
    totalRecords: ports.length,
    portSizes: Object.keys(portSizes).sort()
  },
  data: ports
};

// Write JSON file
console.log('Writing JSON file...');
fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2));

const stats = fs.statSync(OUTPUT_FILE);
console.log(`Output file size: ${(stats.size / 1024).toFixed(2)} KB`);
console.log('Done!');

/**
 * Script to convert Global Power Plant Database CSV to JSON
 * Source: World Resources Institute (WRI)
 */

import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse/sync';

const INPUT_FILE = './public/data/raw/energy/global_power_plant_database.csv';
const OUTPUT_FILE = './public/data/raw/energy/global-power-plants.json';

// Read and parse CSV
console.log('Reading CSV file...');
const csvContent = fs.readFileSync(INPUT_FILE, 'utf-8');

const records = parse(csvContent, {
  columns: true,
  skip_empty_lines: true,
  trim: true
});

console.log(`Parsed ${records.length} records`);

// Filter and transform records
const plants = records
  .filter(record => {
    // Filter out records with invalid coordinates
    const lat = parseFloat(record.latitude);
    const lon = parseFloat(record.longitude);
    return !isNaN(lat) && !isNaN(lon) && 
           lat >= -90 && lat <= 90 && 
           lon >= -180 && lon <= 180;
  })
  .map(record => {
    const lat = parseFloat(record.latitude);
    const lon = parseFloat(record.longitude);
    const capacityMw = parseFloat(record.capacity_mw) || 0;
    const commissioningYear = record.commissioning_year ? parseInt(record.commissioning_year) : null;
    
    // Get latest generation data available
    const generationYears = ['2019', '2018', '2017', '2016', '2015', '2014', '2013'];
    let estimatedGeneration = null;
    for (const year of generationYears) {
      const val = parseFloat(record[`estimated_generation_gwh_${year}`]);
      if (!isNaN(val) && val > 0) {
        estimatedGeneration = val;
        break;
      }
    }

    return {
      id: record.gppd_idnr,
      name: record.name,
      latitude: lat,
      longitude: lon,
      country: record.country,
      countryLong: record.country_long,
      primaryFuel: record.primary_fuel,
      otherFuel1: record.other_fuel1 || null,
      otherFuel2: record.other_fuel2 || null,
      capacityMw: capacityMw,
      commissioningYear: commissioningYear,
      owner: record.owner || null,
      source: record.source,
      estimatedGenerationGwh: estimatedGeneration
    };
  });

console.log(`Filtered to ${plants.length} valid records`);

// Get unique fuel types for reference
const fuelTypes = [...new Set(plants.map(p => p.primaryFuel))].sort();
console.log('Fuel types found:', fuelTypes);

// Get capacity statistics
const capacities = plants.map(p => p.capacityMw).filter(c => c > 0);
console.log(`Capacity range: ${Math.min(...capacities).toFixed(2)} - ${Math.max(...capacities).toFixed(2)} MW`);
console.log(`Average capacity: ${(capacities.reduce((a, b) => a + b, 0) / capacities.length).toFixed(2)} MW`);

// Create output structure
const output = {
  metadata: {
    source: "World Resources Institute - Global Power Plant Database",
    version: "1.3.0",
    lastUpdated: "2021-06",
    url: "https://datasets.wri.org/dataset/globalpowerplantdatabase",
    license: "Creative Commons Attribution 4.0",
    totalRecords: plants.length,
    fuelTypes: fuelTypes
  },
  data: plants
};

// Write JSON file
console.log('Writing JSON file...');
fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2));

const stats = fs.statSync(OUTPUT_FILE);
console.log(`Output file size: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);
console.log('Done!');

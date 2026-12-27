import type { StyleSpecification, LayerSpecification, ExpressionSpecification } from 'maplibre-gl'
import type { Bounds } from '../lib/model'
export type Palette = 'atlas' | 'compare' | 'book'
const sines: Bounds = [-9.12, 37.73, -8.63, 38.13]
const tiles = (name: string) => [`pmtiles://${location.origin}/cartography/${name}.pmtiles/{z}/{x}/{y}`]
const zoom = (z: number, low: number, z2: number, high: number): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['zoom'],
  z,
  low,
  z2,
  high,
]

export function baseStyle(palette: Palette): StyleSpecification {
  const ink = palette === 'atlas',
    paper = palette === 'book'
  const color = (dark: string, page: string, chart: string) => (ink ? dark : paper ? page : chart)
  const water = color('#002936', '#97b9ae', '#d1eafa')
  const land = color('#304750', '#faf7ea', '#faf9f5')
  const coast = color('#9ac9ce', '#535d45', '#759dcc')
  const deep = color('#001526', '#97b8ad', '#c3e3f7')
  const road = color('#d4cbb8', '#56523d', '#e2dbce')
  function relief(
    name: string,
    opacity: number | ExpressionSpecification,
    minzoom: number,
  ): LayerSpecification {
    return {
      id: name,
      source: name,
      type: 'raster',
      minzoom,
      paint: {
        'raster-fade-duration': 0,
        'raster-opacity': opacity,
        'raster-saturation': ink ? 0 : -1,
        'raster-brightness-min': ink ? 0.03 : paper ? 0.72 : 0.69,
        'raster-contrast': ink ? 0.1 : paper ? 0.27 : 0.23,
      },
    }
  }
  const layers: LayerSpecification[] = [
    { id: 'ocean', type: 'background', paint: { 'background-color': water } },
    {
      id: 'bathymetry',
      type: 'fill',
      source: 'world',
      'source-layer': 'depth',
      paint: {
        'fill-color': [
          'interpolate',
          ['linear'],
          ['get', 'm'],
          0,
          water,
          200,
          color('#002232', '#95b6ab', '#cae7f8'),
          1000,
          color('#001b2a', '#9cbeb4', '#c7e4f8'),
          3000,
          deep,
          6000,
          color('#011320', '#92b4ac', '#bde0f7'),
        ],
        'fill-antialias': false,
      },
    },
    {
      id: 'depth-lines',
      type: 'line',
      source: 'world',
      'source-layer': 'depth-lines',
      minzoom: 3,
      layout: { 'line-join': 'round' },
      paint: {
        'line-width': zoom(2, 0.35, 9, 1.05),
        'line-color': color('#0c787e', '#f7f5de', '#94bbd2'),
        'line-opacity': ink ? zoom(3, 0.19, 7, 0.65) : paper ? 0.71 : 0.08,
      },
    },
    {
      id: 'shelf',
      type: 'line',
      source: 'world',
      'source-layer': 'shelf',
      minzoom: 6,
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': color('#138690', '#fdf8e3', '#94bbd2'),
        'line-width': zoom(6, 0.45, 10, 1.05),
        'line-opacity': ink ? 0.37 : paper ? 0.48 : 0.03,
      },
    },
    {
      id: 'coastal-ink',
      type: 'line',
      source: 'isolines',
      'source-layer': 'sea',
      minzoom: 10,
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': paper ? '#ffffe9' : '#0a7f8e',
        'line-width': 0.92,
        'line-opacity': paper ? 0.48 : ink ? 0.55 : 0,
      },
    },
    { id: 'land', type: 'fill', source: 'world', 'source-layer': 'land', paint: { 'fill-color': land } },
    {
      id: 'global',
      source: 'global',
      type: 'raster',
      maxzoom: 7.25,
      paint: {
        'raster-fade-duration': 0,
        'raster-opacity': [
          'interpolate',
          ['linear'],
          ['zoom'],
          0,
          ink ? 0.92 : 0.34,
          4,
          ink ? 0.85 : paper ? 0.3 : 0.38,
          6,
          ink ? 0.47 : 0.19,
          7.25,
          0,
        ],
      },
    },
    relief('relief', ink ? zoom(4, 0.25, 7, 1) : paper ? zoom(6, 0.19, 9, 0) : 0.45, 4),
    relief('litoral', ink ? zoom(9, 1, 13, 0.4) : paper ? zoom(9, 0.17, 12, 0.06) : 0.31, 9),
    {
      id: 'contours',
      source: 'isolines',
      'source-layer': 'height',
      type: 'line',
      minzoom: 9,
      paint: {
        'line-color': color('#a0afa2', '#727831', '#b5ada4'),
        'line-width': ['case', ['==', ['%', ['get', 'm'], 50], 0], 1.05, 0.58],
        'line-opacity': paper ? zoom(9, 0.08, 12, 0.87) : ink ? 0.16 : 0.09,
      },
    },
    {
      id: 'cohort',
      type: 'fill',
      source: 'world',
      'source-layer': 'land',
      filter: ['==', ['get', 'id'], ''],
      paint: { 'fill-color': '#5178eb', 'fill-opacity': 0.18 },
    },
    {
      id: 'urban',
      type: 'fill',
      source: 'world',
      'source-layer': 'urban',
      minzoom: 5,
      maxzoom: 11,
      paint: { 'fill-color': color('#bebab2', '#9d8b63', '#a1b5c2'), 'fill-opacity': ink ? 0.13 : 0.09 },
    },
    {
      id: 'lakes',
      type: 'fill',
      source: 'world',
      'source-layer': 'lakes',
      paint: { 'fill-color': color('#0c6070', '#aac3b5', '#b0d7ef') },
    },
    {
      id: 'rivers',
      type: 'line',
      source: 'world',
      'source-layer': 'rivers',
      minzoom: 3,
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': color('#74bec6', '#77a59a', '#8fc8eb'),
        'line-opacity': ink ? 0.8 : 0.65,
        'line-width': zoom(4, 0.5, 10, 1.55),
      },
    },
    {
      id: 'shores',
      type: 'line',
      source: 'world',
      'source-layer': 'country-lines',
      paint: { 'line-color': coast, 'line-width': zoom(2, 0.65, 9, 1.45), 'line-opacity': 0.88 },
      // At world scale a join is smaller than one CSS pixel. Capped
      // miters avoid extra triangles at each bend. Keep round joins
      // when the coast becomes large enough for them to be visible.
      layout: { 'line-join': ['step', ['zoom'], 'miter', 3, 'round'], 'line-miter-limit': 2 },
    },
    {
      id: 'highlights',
      type: 'line',
      source: 'world',
      'source-layer': 'country-lines',
      filter: ['==', ['get', 'id'], ''],
      paint: {
        'line-color': color('#e2e8de', '#445647', '#5b82af'),
        'line-width': zoom(2, 0.88, 6, 1.28),
      },
    },
    {
      id: 'roads',
      type: 'line',
      source: 'world',
      'source-layer': 'roads',
      minzoom: 4,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': road,
        'line-width': zoom(4, 0.4, 10, 1.65),
        'line-opacity': ink ? zoom(4, 0.15, 8, 0.72) : paper ? 0.66 : 0.34,
      },
    },
    {
      id: 'stream',
      type: 'line',
      source: 'local',
      'source-layer': 'waterways',
      minzoom: 9.5,
      paint: {
        'line-color': color('#62abb2', '#83ac9d', '#85b3d5'),
        'line-width': 0.85,
        'line-opacity': 0.65,
      },
    },
    {
      id: 'surface',
      type: 'fill',
      source: 'local',
      'source-layer': 'surface',
      minzoom: 10,
      paint: { 'fill-color': water },
    },
    {
      id: 'streets',
      type: 'line',
      source: 'local',
      'source-layer': 'streets',
      minzoom: 9,
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': road,
        'line-width': [
          'interpolate',
          ['linear'],
          ['zoom'],
          9,
          ['case', ['==', ['get', 'tier'], 0], 0.85, 0.3],
          13,
          ['case', ['==', ['get', 'tier'], 0], 2.65, 1.12],
        ],
        'line-opacity': zoom(9, 0.42, 12, 0.85),
      },
    },
    {
      id: 'road-inset',
      type: 'line',
      source: 'local',
      'source-layer': 'streets',
      minzoom: 11,
      filter: ['==', ['get', 'tier'], 0],
      paint: { 'line-color': land, 'line-width': zoom(11, 0.4, 13, 1.3), 'line-opacity': 0.9 },
    },
    {
      id: 'buildings',
      type: 'fill',
      source: 'local',
      'source-layer': 'buildings',
      minzoom: 10.4,
      paint: {
        'fill-color': color('#adbbbc', '#918871', '#d3c6b7'),
        'fill-opacity': zoom(10, 0.25, 13, 0.75),
        'fill-outline-color': color('#afafb0', '#4d5141', '#9d8e82'),
      },
    },
  ]
  return {
    version: 8,
    transition: { duration: 0, delay: 0 },
    layers,
    sources: {
      world: { type: 'vector', tiles: tiles('earth'), maxzoom: 5 },
      global: { type: 'raster', tiles: tiles('global'), tileSize: 512, maxzoom: 4 },
      relief: {
        type: 'raster',
        tiles: tiles('relief'),
        tileSize: 512,
        minzoom: 4,
        maxzoom: 8,
        bounds: [-10, 35.65, 4.7, 44.1],
      },
      litoral: {
        type: 'raster',
        tiles: tiles('litoral'),
        tileSize: 512,
        minzoom: 9,
        maxzoom: 9,
        bounds: [-9.95, 36.7, -7.2, 39.6],
      },
      isolines: { type: 'vector', tiles: tiles('contours'), minzoom: 8, maxzoom: 11, bounds: sines },
      local: { type: 'vector', tiles: tiles('sines-osm'), minzoom: 9, maxzoom: 13, bounds: sines },
    },
  }
}

import { setWorkerUrl, type Map as MLMap, type StyleSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { BoundaryData } from '../types'

// Vite's dependency pre-bundling moves the library; point MapLibre at the real worker file.
setWorkerUrl(workerUrl)

/** OpenFreeMap (OpenStreetMap data, free, no key). Attribution is kept by MapLibre's attribution control. */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
export const CENTER: [number, number] = [124.242, 8.23]
export const MAX_BOUNDS: [[number, number], [number, number]] = [[123.55, 7.7], [124.95, 8.75]]

/** Options that keep panning smooth on phones. */
export const PERF_OPTIONS = { fadeDuration: 0, renderWorldCopies: false, crossSourceCollisions: false, pixelRatio: Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, 2) } as const

export type Theme = 'dark' | 'light'
const MAP_BG = { dark: '#14171c', light: '#e6e9ec' }
export const fallbackStyle = (theme: Theme = 'light'): StyleSpecification => ({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': MAP_BG[theme] } }] })

// Layers that cost frames but add little for picking a problem location.
const DROP = /^(poi|airport|aerialway|ferry|housenumber|label_other|label_village|waterway_line_label|water_name_line|highway-shield|road_shield|aeroway)/

const cache: Partial<Record<Theme, Promise<{ style: StyleSpecification; ok: boolean }>>> = {}

/** OpenFreeMap style, neutral in light mode and neutral charcoal in dark mode (no blue cast). ok=false means tiles are unavailable. */
export function basemapStyle(theme: Theme): Promise<{ style: StyleSpecification; ok: boolean }> {
  cache[theme] ??= (async () => {
    try {
      const res = await fetch(STYLE_URL)
      if (!res.ok) throw new Error(String(res.status))
      const style = (await res.json()) as StyleSpecification
      const keep = style.layers.filter((l) => !DROP.test(l.id) && l.type !== 'fill-extrusion' && l.type !== 'hillshade')
      style.layers = theme === 'light' ? keep : keep.map((l) => {
        const id = l.id
        if (l.type === 'background') return { ...l, paint: { 'background-color': MAP_BG.dark } }
        if (l.type === 'fill') {
          const c = /water/.test(id) ? '#0c0f13' : /building/.test(id) ? '#252a31' : /park|wood|grass|forest|landcover/.test(id) ? '#1a211d' : '#1a1d22'
          return { ...l, paint: { ...l.paint, 'fill-color': c, 'fill-opacity': 1 } }
        }
        if (l.type === 'line') {
          const major = /motorway|trunk|primary/.test(id)
          const c = /waterway/.test(id) ? '#1b2530' : /boundary/.test(id) ? '#4a515c' : major ? '#6b7584' : '#363c46'
          return { ...l, paint: { ...l.paint, 'line-color': c, 'line-opacity': 1 } }
        }
        if (l.type === 'symbol') return { ...l, paint: { ...l.paint, 'text-color': '#b4bcc7', 'text-halo-color': '#101317', 'text-halo-width': 1.4, 'text-halo-blur': 0 } }
        return l
      })
      return { style, ok: true }
    } catch {
      delete cache[theme]
      return { style: fallbackStyle(theme), ok: false }
    }
  })()
  return cache[theme]!
}

const WORLD = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]

/** City perimeter, dimmed outside area, barangay lines/labels and highlight layers. Safe to call after every style load. */
export function addBoundaryLayers(map: MLMap, data: BoundaryData, theme: Theme = 'light') {
  const k = theme === 'dark'
    ? { mask: '#000000', maskO: 0.5, line: '#9fb6cc', lineO: 0.55, hl: '#2fb8ff', hlO: 0.28, hlLine: '#7fd6ff', city: '#5ad6ff', casing: '#2fb8ff', casingO: 0.25, label: '#d6e4f2', halo: '#101317' }
    : { mask: '#0c2033', maskO: 0.2, line: '#41627f', lineO: 0.6, hl: '#1479c9', hlO: 0.22, hlLine: '#0a62a8', city: '#0a62a8', casing: '#ffffff', casingO: 0.9, label: '#16436b', halo: '#ffffff' }
  const first = map.getStyle().layers?.find((l) => l.type === 'symbol')?.id
  const hasGlyphs = !!map.getStyle().glyphs
  const src = { type: 'geojson' as const, tolerance: 0.6, maxzoom: 14, buffer: 16 }
  map.addSource('city', { ...src, data: data.city })
  map.addSource('brgy', { ...src, data: { type: 'FeatureCollection', features: data.barangays } })
  map.addSource('mask', { ...src, data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [WORLD, ...data.city.geometry.coordinates] } } })
  map.addLayer({ id: 'mask-fill', type: 'fill', source: 'mask', paint: { 'fill-color': k.mask, 'fill-opacity': k.maskO } }, first)
  map.addLayer({ id: 'brgy-hl', type: 'fill', source: 'brgy', filter: ['==', ['get', 'psgc'], ''], paint: { 'fill-color': k.hl, 'fill-opacity': k.hlO } }, first)
  if (hasGlyphs) {
    map.addLayer({
      id: 'brgy-label', type: 'symbol', source: 'brgy', minzoom: 12.5,
      layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-max-width': 7 },
      paint: { 'text-color': k.label, 'text-halo-color': k.halo, 'text-halo-width': 1.6 },
    })
  }
}

export function setHighlight(map: MLMap, psgcs: string[]) {
  const f = psgcs.length ? (['in', ['get', 'psgc'], ['literal', psgcs]] as never) : (['==', ['get', 'psgc'], ''] as never)
  for (const id of ['brgy-hl', 'brgy-hl-line']) if (map.getLayer(id)) map.setFilter(id, f)
}

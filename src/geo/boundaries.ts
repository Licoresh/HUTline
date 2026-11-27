import type { FeatureCollection, Polygon } from 'geojson'
import type { BarangayFeature, BoundaryData } from '../types'

const base = import.meta.env.BASE_URL + 'data/'
let cache: Promise<BoundaryData> | null = null

async function getJson<T>(file: string): Promise<T> {
  const res = await fetch(base + file, { cache: 'no-cache' })
  if (!res.ok) throw new Error(`${file} could not be loaded (HTTP ${res.status}).`)
  if (!(res.headers.get('content-type') ?? '').includes('json')) throw new Error(`${file} is missing or not valid GeoJSON.`)
  return res.json() as Promise<T>
}

/** Loads city + barangay GeoJSON once. A failure is not cached so the resident can retry. */
export function loadBoundaries(): Promise<BoundaryData> {
  cache ??= (async () => {
    const [city, brgy, meta] = await Promise.all([
      getJson<FeatureCollection<Polygon>>('iligan-city.geojson'),
      getJson<FeatureCollection>('iligan-barangays.geojson'),
      getJson<{ datasetVersion: string; status: string; knownLimitations: string[] }>('boundary-metadata.json'),
    ])
    if (city.features.length !== 1 || !brgy.features.length) throw new Error('Boundary files are empty or malformed')
    return {
      city: city.features[0] as BoundaryData['city'],
      barangays: brgy.features as BarangayFeature[],
      datasetVersion: meta.datasetVersion,
      status: meta.status,
      limitations: meta.knownLimitations,
    }
  })().catch((e) => {
    cache = null
    throw e
  })
  return cache
}

export type BBox = [number, number, number, number]
const bboxCache = new WeakMap<object, BBox>()
export function bboxOf(f: { geometry: { coordinates: unknown } }): BBox {
  const hit = bboxCache.get(f)
  if (hit) return hit
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90
  const walk = (c: unknown): void => {
    if (typeof (c as number[])[0] === 'number') {
      const [x, y] = c as [number, number]
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    } else (c as unknown[]).forEach(walk)
  }
  walk(f.geometry.coordinates)
  const out: BBox = [x0, y0, x1, y1]
  bboxCache.set(f, out)
  return out
}
export const centerOf = (b: BBox): [number, number] => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]

/** Area-weighted centroid of the largest ring of a barangay polygon. */
export function ringCentroid(f: { geometry: { type: string; coordinates: unknown } }): [number, number] {
  const polys = (f.geometry.type === 'MultiPolygon' ? (f.geometry.coordinates as number[][][][]) : [f.geometry.coordinates as number[][][]])
  let best: number[][] = polys[0][0]
  let bestA = 0
  for (const p of polys) {
    const ring = p[0]
    let a2 = 0
    for (let i = 0; i < ring.length; i++) { const [x1, y1] = ring[i]; const [x2, y2] = ring[(i + 1) % ring.length]; a2 += x1 * y2 - x2 * y1 }
    if (Math.abs(a2) > bestA) { bestA = Math.abs(a2); best = ring }
  }
  let a = 0, cx = 0, cy = 0
  for (let i = 0; i < best.length; i++) {
    const [x1, y1] = best[i]; const [x2, y2] = best[(i + 1) % best.length]
    const c = x1 * y2 - x2 * y1
    a += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c
  }
  return Math.abs(a) < 1e-14 ? centerOf(bboxOf(f)) : [cx / (3 * a), cy / (3 * a)]
}

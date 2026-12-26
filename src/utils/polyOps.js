/**
 * União, diferença e intersecção de polígonos com os vértices postos numa
 * malha de 1e-9 graus (0,1 mm). As operações do turf (polyclip-ts) não
 * terminavam com arestas quase coincidentes a diferenças da ordem do erro da
 * vírgula flutuante, como as de uma célula e da sua margem: o separador do
 * browser ficava bloqueado (#158).
 */
import * as turf from '@turf/turf'
import { POLY_GRID_PER_DEG } from '../mission/limits/geometry.js'

const snapRing = (ring) => {
  const out = []
  for (const [x, y] of ring) {
    const p = [
      Math.round(x * POLY_GRID_PER_DEG) / POLY_GRID_PER_DEG,
      Math.round(y * POLY_GRID_PER_DEG) / POLY_GRID_PER_DEG,
    ]
    const last = out[out.length - 1]
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p)
  }
  return out
}

/** A feature na malha; os anéis que ficam sem área saem. */
function snapped(feature) {
  const g = feature?.geometry
  if (g?.type !== 'Polygon' && g?.type !== 'MultiPolygon') return feature
  const polys = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
    .map((p) => p.map(snapRing))
    .filter((p) => p[0].length >= 4)
    .map((p) => p.filter((r) => r.length >= 4))
  if (polys.length === 0) return null
  return polys.length === 1 ? turf.polygon(polys[0]) : turf.multiPolygon(polys)
}

const all = (features) => features.map(snapped).filter(Boolean)

/** @param {any[]} features @returns {any} */
export function polyUnion(features) {
  const list = all(features)
  return list.length > 1 ? turf.union(turf.featureCollection(list)) : (list[0] ?? null)
}

/** `a` sem `b`. @param {any} a @param {any} b @returns {any} null se não sobrar nada */
export function polyDifference(a, b) {
  const [p, q] = [snapped(a), snapped(b)]
  if (!p || !q) return p
  return turf.difference(turf.featureCollection([p, q]))
}

/** @param {any} a @param {any} b @returns {any} null se não se cruzam */
export function polyIntersect(a, b) {
  const [p, q] = [snapped(a), snapped(b)]
  return p && q ? turf.intersect(turf.featureCollection([p, q])) : null
}

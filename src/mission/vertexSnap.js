/**
 * Prender o cursor a vértices e lados que já existem (#274): o vértice mais próximo
 * dentro da tolerância e, sem nenhum, o ponto mais próximo de um lado. As distâncias
 * são as do ecrã, dadas por `project`. Lógica pura.
 */
import { VERTEX_SNAP_PX } from './limits/precision.js'

/** @typedef {{point: number[], kind: 'vertex'|'side'}} SnapHit */

/**
 * Os anéis a que se pode prender: a área, as zonas e as partes ou células à vista.
 * Um vértice que se arrasta nunca se prende ao próprio anel (a forma dobrava-se
 * sobre si), nem um da área a uma zona (a zona saía dela).
 * @param {{ring: number[][]|null, holes: number[][][]|null, cells: number[][][]|null}} o
 * @param {{zone: number|null}|null} [dragged] o anel do vértice que se arrasta
 * @returns {number[][][]}
 */
export function snapRings({ ring, holes, cells }, dragged = null) {
  const area = ring ? [ring] : []
  const zones = holes ?? []
  const parts = cells ?? []
  if (!dragged) return [...area, ...zones, ...parts]
  if (dragged.zone == null) return parts
  return [...area, ...zones.filter((_, i) => i !== dragged.zone), ...parts]
}

/**
 * @param {number[]} at [lon, lat] do cursor
 * @param {{rings: number[][][], project: (p: number[]) => {x: number, y: number}, tolPx?: number}} o
 * @returns {SnapHit|null}
 */
export function snapTo(at, { rings, project, tolPx = VERTEX_SNAP_PX }) {
  const c = project(at)
  let vertex = null
  let side = null
  for (const ring of rings) {
    const px = ring.map(project)
    ring.forEach((a, i) => {
      const j = (i + 1) % ring.length
      const [p, q] = [px[i], px[j]]
      const toVertex = Math.hypot(p.x - c.x, p.y - c.y)
      if (toVertex <= tolPx && !(vertex?.px <= toVertex)) vertex = { px: toVertex, point: a }
      const [dx, dy] = [q.x - p.x, q.y - p.y]
      const len2 = dx * dx + dy * dy
      if (len2 === 0) return
      const k = Math.min(1, Math.max(0, ((c.x - p.x) * dx + (c.y - p.y) * dy) / len2))
      const toSide = Math.hypot(p.x + k * dx - c.x, p.y + k * dy - c.y)
      if (toSide > tolPx || side?.px <= toSide) return
      const b = ring[j]
      side = { px: toSide, point: [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])] }
    })
  }
  if (vertex) return { point: [...vertex.point], kind: 'vertex' }
  return side && { point: side.point, kind: 'side' }
}

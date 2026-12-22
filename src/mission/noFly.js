/**
 * Zonas de exclusão a NÃO SOBREVOAR (#86). Um anel interior do polígono é,
 * por omissão, uma zona a não levantar: as linhas partem-se à volta dela e a
 * rota atravessa-a. Marcada como «não sobrevoar», a rota fica fora dela:
 *
 *  1. as linhas são geradas sobre a área a que se tirou a zona alargada de
 *     1,3 × a margem mais o prolongamento das linhas (noFlyStripM,
 *     planningArea): o prolongamento de cada troço acaba, no pior caso, a
 *     1,3 × a margem;
 *  2. a ligação entre duas linhas que passe a menos da margem contorna a
 *     zona pelo anel a 1,3 × a margem (detourFor), com os pontos a mais que
 *     isso pede;
 *  3. o que ainda assim a cruze é contado (routeCrossings) e bloqueia a
 *     exportação no preflight.
 *
 * Lógica pura, sem React. Os anéis são abertos, [[lon, lat], ...].
 */
import * as turf from '@turf/turf'
import { ringToPolygon } from '../utils/geo.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'

/** Margem por omissão entre a rota e uma zona a não sobrevoar (m). */
export const NO_FLY_DEFAULT_MARGIN_M = 10

/**
 * Por onde passam os extremos das linhas e o contorno, em múltiplos da
 * margem: a folga de 30 % deixa uma ligação ao longo da zona sem contorno
 * (não toca o anel da margem) e cobre o que o arco poligonal do alargamento
 * tira aos cantos.
 */
const OUTER_K = 1.3
/** O anel que nenhuma ligação cruza: a margem, mais 5 % pelos cantos em arco. */
const INNER_K = 1.05

/** Largura da faixa que fica por levantar à volta de uma zona a não sobrevoar (m). */
export const noFlyStripM = (marginM, overshootM = 0) =>
  OUTER_K * marginM + Math.max(0, overshootM || 0)

/** A margem em uso: a escrita, entre 1 e 500 m, ou a de omissão. */
export function noFlyMarginM(split) {
  const v = Number(split?.noFlyMarginM)
  return Number.isFinite(v) && v >= 1 ? Math.min(500, v) : NO_FLY_DEFAULT_MARGIN_M
}

/** Índices (válidos, sem repetições) dos buracos marcados como «não sobrevoar». */
export function noFlyIndices(split, holes) {
  const n = Array.isArray(holes) ? holes.length : 0
  const list = Array.isArray(split?.noFlyZones) ? split.noFlyZones : []
  return [...new Set(list.filter((i) => Number.isInteger(i) && i >= 0 && i < n))].sort(
    (a, b) => a - b,
  )
}

/** Anel exterior (aberto) do maior polígono de uma feature, ou null. */
function outerRing(feature) {
  const g = feature?.geometry
  if (!g) return null
  const polys =
    g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
  let best = null
  let bestArea = -1
  for (const p of polys) {
    const a = turf.area(turf.polygon(p))
    if (a > bestArea) {
      bestArea = a
      best = p
    }
  }
  return best ? best[0].slice(0, -1) : null
}

function grown(ring, distM) {
  try {
    return outerRing(turf.buffer(ringToPolygon(ring), distM, { units: 'meters', steps: 4 }))
  } catch {
    return null
  }
}

/**
 * A área sobre a qual se planeia: a desenhada menos cada zona a não
 * sobrevoar alargada de `inflateM` (noFlyStripM).
 * Uma zona alargada que chegue ao contorno recorta-o; se a área ficar em
 * pedaços, fica o maior e `lostHa` diz quanto ficou de fora. Sem zonas a não
 * sobrevoar devolve o anel e os buracos tal como vieram.
 * @param {number[][]|null} ring
 * @param {number[][][]|null} holes
 * @param {number[]} indices buracos a não sobrevoar (noFlyIndices)
 * @param {number} inflateM
 * @returns {{ring: number[][]|null, holes: number[][][], lostHa: number,
 *   strips?: number[][][]}} `strips`: as zonas alargadas, que a margem da
 *   área não pode voltar a cobrir (generateFlightLines `avoid`)
 */
export function planningArea(ring, holes, indices, inflateM) {
  const all = Array.isArray(holes) ? holes : []
  if (!ring || ring.length < 3 || !indices?.length) return { ring, holes: all, lostHa: 0 }
  const noFly = new Set(indices)
  const survey = all.filter((_, i) => !noFly.has(i))
  const strips = []
  try {
    let poly = /** @type {any} */ (ringToPolygon(ring, survey))
    for (const i of indices) {
      const big = turf.buffer(ringToPolygon(all[i]), Math.max(0, inflateM), {
        units: 'meters',
        steps: 4,
      })
      const bigRing = outerRing(big)
      if (bigRing) strips.push(bigRing)
      const cut = big ? turf.difference(turf.featureCollection([poly, big])) : poly
      if (!cut) return { ring: null, holes: [], lostHa: turf.area(poly) / 10000 }
      poly = cut
    }
    const g = poly.geometry
    const parts = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
    const areas = parts.map((p) => turf.area(turf.polygon(p)))
    const k = areas.indexOf(Math.max(...areas))
    const lostHa = areas.reduce((s, a, i) => (i === k ? s : s + a), 0) / 10000
    const [outer, ...inner] = parts[k]
    return { ring: outer.slice(0, -1), holes: inner.map((h) => h.slice(0, -1)), lostHa, strips }
  } catch {
    return { ring, holes: all, lostHa: 0 }
  }
}

/**
 * O que o plano precisa de saber das zonas a não sobrevoar de um projecto:
 * a área sem elas, as zonas para os contornos e as verificações, e as
 * alargadas que a margem não pode cobrir (`strips`). Um só sítio para a
 * aplicação e para planMissionFromProject: com duas cópias, a margem voltou
 * a cobrir as zonas só na aplicação, sem nenhum teste o ver (#152).
 * @param {number[][]|null} ring
 * @param {number[][][]} holes
 * @param {{noFlyZones?: number[], noFlyMarginM?: number}} split
 * @param {number} overshootM
 */
export function noFlyPlan(ring, holes, split, overshootM) {
  const indices = noFlyIndices(split, holes)
  if (!ring || indices.length === 0) return null
  const marginM = noFlyMarginM(split)
  const area = planningArea(ring, holes, indices, noFlyStripM(marginM, overshootM))
  return {
    indices,
    marginM,
    zones: noFlyZones(holes, indices, marginM),
    ring: area.ring,
    holes: area.holes,
    strips: area.strips ?? null,
    lostHa: area.lostHa,
  }
}

/* ------------------------- geometria plana -------------------------- */

const bboxOf = (ring) => {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const [x, y] of ring) {
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  return [x0, y0, x1, y1]
}

function pointInRing(p, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)
      inside = !inside
  }
  return inside
}

const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

/** O segmento p→q cruza o interior do anel (um toque na fronteira não conta). */
function segmentHitsRing(p, q, ring, box) {
  if (
    Math.max(p[0], q[0]) < box[0] ||
    Math.min(p[0], q[0]) > box[2] ||
    Math.max(p[1], q[1]) < box[1] ||
    Math.min(p[1], q[1]) > box[3]
  )
    return false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j]
    const b = ring[i]
    const d1 = orient(p, q, a)
    const d2 = orient(p, q, b)
    const d3 = orient(a, b, p)
    const d4 = orient(a, b, q)
    if (d1 * d2 < 0 && d3 * d4 < 0) return true
  }
  return pointInRing([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], ring)
}

/**
 * As zonas prontas para o contorno e para a verificação: de cada uma, o
 * anel de origem, o anel à margem (o que uma ligação não pode cruzar) e o
 * anel a 1,3 × a margem (por onde o contorno passa).
 * @param {number[][][]|null} holes
 * @param {number[]} indices
 * @param {number} marginM
 */
export function noFlyZones(holes, indices, marginM) {
  const out = []
  for (const i of indices ?? []) {
    const ring = holes?.[i]
    if (!Array.isArray(ring) || ring.length < 3) continue
    const inner = grown(ring, INNER_K * marginM) ?? ring
    const outer = grown(ring, OUTER_K * marginM) ?? ring
    out.push({
      index: i,
      ring,
      box: bboxOf(ring),
      inner,
      innerBox: bboxOf(inner),
      outer,
    })
  }
  return out
}

/**
 * Função `(p, q) => pontos` que dá os pontos intermédios para a ligação
 * recta p→q contornar as zonas, ou [] quando não as cruza. O contorno segue
 * os vértices do anel exterior, pelo lado mais curto, e fica só com os que
 * são precisos para nenhum troço cruzar o anel da margem.
 * @param {ReturnType<typeof noFlyZones>} zones
 * @returns {((p: number[], q: number[]) => number[][])|null}
 */
export function detourFor(zones) {
  if (!zones?.length) return null
  const kx = metersPerDegLon(zones[0].ring[0][1])
  const dist = (a, b) => Math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * M_PER_DEG_LAT)
  const nearest = (p, ring) => {
    let best = 0
    let bd = Infinity
    ring.forEach((v, i) => {
      const d = dist(p, v)
      if (d < bd) {
        bd = d
        best = i
      }
    })
    return best
  }
  const around = (a, b, z) => {
    const n = z.outer.length
    const ia = nearest(a, z.outer)
    const ib = nearest(b, z.outer)
    let best = null
    for (const step of [1, -1]) {
      const chain = [a]
      for (let i = ia, guard = 0; guard <= n; i = (i + step + n) % n, guard++) {
        chain.push(z.outer[i])
        if (i === ib) break
      }
      chain.push(b)
      // fica só com os vértices precisos: de cada ponto, o mais distante
      // que se vê sem cruzar o anel da margem
      const path = [a]
      let i = 0
      while (i < chain.length - 1) {
        let j = chain.length - 1
        while (j > i + 1 && segmentHitsRing(chain[i], chain[j], z.inner, z.innerBox)) j--
        path.push(chain[j])
        i = j
      }
      let len = 0
      let clear = true
      for (let k = 0; k + 1 < path.length; k++) {
        len += dist(path[k], path[k + 1])
        if (segmentHitsRing(path[k], path[k + 1], z.inner, z.innerBox)) clear = false
      }
      if (!best || (clear && !best.clear) || (clear === best.clear && len < best.len))
        best = { path, len, clear }
    }
    return best.path
  }
  return (p, q) => {
    let path = [p, q]
    for (let pass = 0; pass < 4; pass++) {
      let changed = false
      for (const z of zones) {
        const next = [path[0]]
        for (let k = 0; k + 1 < path.length; k++) {
          const a = path[k]
          const b = path[k + 1]
          if (segmentHitsRing(a, b, z.inner, z.innerBox)) {
            const via = around(a, b, z)
            if (via.length > 2) changed = true
            next.push(...via.slice(1))
          } else next.push(b)
        }
        path = next
      }
      if (!changed) break
    }
    return path.slice(1, -1).map((v) => [v[0], v[1]])
  }
}

/** Distância (m) entre dois segmentos que não se cruzam, no plano local. */
function segmentGapM(p, q, a, b, kx) {
  const toSeg = (pt, u, v) => {
    const ux = (v[0] - u[0]) * kx
    const uy = (v[1] - u[1]) * M_PER_DEG_LAT
    const wx = (pt[0] - u[0]) * kx
    const wy = (pt[1] - u[1]) * M_PER_DEG_LAT
    const L2 = ux * ux + uy * uy
    const t = L2 > 0 ? Math.max(0, Math.min(1, (wx * ux + wy * uy) / L2)) : 0
    return Math.hypot(wx - t * ux, wy - t * uy)
  }
  return Math.min(toSeg(p, a, b), toSeg(q, a, b), toSeg(a, p, q), toSeg(b, p, q))
}

/**
 * O troço de uma rota que passa mais perto de uma zona a não sobrevoar sem
 * a cruzar, quando fica a menos da distância pedida (#139): o cruzamento
 * conta-se à parte (routeCrossings), contra a zona sem margem.
 * @param {number[][]|null} waypoints [lon, lat, ...]
 * @param {ReturnType<typeof noFlyZones>} zones
 * @param {number} marginM distância pedida
 * @returns {{distM: number, at: number[], index: number}|null}
 */
export function routeTooClose(waypoints, zones, marginM) {
  if (!Array.isArray(waypoints) || !zones?.length || !(marginM > 0)) return null
  // o arredondamento do contorno em arco não é uma violação
  const limit = marginM * 0.98
  let best = null
  for (let k = 0; k + 1 < waypoints.length; k++) {
    const a = waypoints[k]
    const b = waypoints[k + 1]
    for (const z of zones) {
      const kx = metersPerDegLon(z.ring[0][1])
      const px = marginM / kx
      const py = marginM / M_PER_DEG_LAT
      if (
        Math.max(a[0], b[0]) < z.box[0] - px ||
        Math.min(a[0], b[0]) > z.box[2] + px ||
        Math.max(a[1], b[1]) < z.box[1] - py ||
        Math.min(a[1], b[1]) > z.box[3] + py
      )
        continue
      if (segmentHitsRing(a, b, z.ring, z.box)) continue
      for (let i = 0, j = z.ring.length - 1; i < z.ring.length; j = i++) {
        const distM = segmentGapM(a, b, z.ring[j], z.ring[i], kx)
        if (distM < limit && (!best || distM < best.distM))
          best = { distM, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], index: k }
      }
    }
  }
  return best
}

/**
 * Quantos troços de uma rota cruzam uma zona a não sobrevoar (o anel de
 * origem, sem margem), e o primeiro ponto em que isso acontece.
 * @param {number[][]|null} waypoints [lon, lat, ...]
 * @param {ReturnType<typeof noFlyZones>} zones
 * @returns {{n: number, at: number[]|null, index: number|null}}
 */
export function routeCrossings(waypoints, zones) {
  let n = 0
  let at = null
  let index = null
  if (!Array.isArray(waypoints) || !zones?.length) return { n, at, index }
  for (let k = 0; k + 1 < waypoints.length; k++) {
    const a = waypoints[k]
    const b = waypoints[k + 1]
    if (zones.some((z) => segmentHitsRing(a, b, z.ring, z.box))) {
      n++
      if (!at) {
        at = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        index = k
      }
    }
  }
  return { n, at, index }
}

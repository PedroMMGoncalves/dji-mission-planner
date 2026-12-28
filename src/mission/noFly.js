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
 *     isso pede; o trânsito entre a base e a rota também (transitDetour.js);
 *  3. o que ainda assim a cruze é contado (routeCrossings) e bloqueia a
 *     exportação no preflight.
 *
 * Uma zona fora da área, ou a atravessar o contorno, não é um buraco dela: vive em
 * `split.outsideZones` (#279) e é sempre «não sobrevoar». A rota trata-a como as outras.
 *
 * Lógica pura, sem React. Os anéis são abertos, [[lon, lat], ...].
 */
import * as turf from '@turf/turf'
import { ringToPolygon } from '../utils/geo.js'
import { farApart } from '../utils/geo/separate.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import {
  NO_FLY_DEFAULT_MARGIN_M,
  NO_FLY_MARGIN_LIMITS_M,
  OUTER_K,
  INNER_K,
  NO_FLY_NEAR_FRAC,
  NO_FLY_WITHIN_M,
  NO_FLY_JOIN_K,
  NO_FLY_LOST_HA,
} from './limits/controlLines.js'
import { MIN_WAYPOINT_DIST_M } from './limits/terrain.js'
import { ZONE_AREA_REACH_M } from './limits/zones.js'
import { zoneNumbersOf } from './zoneNumbers.js'

export { NO_FLY_DEFAULT_MARGIN_M } from './limits/controlLines.js'

/**
 * A que distância de uma zona passam os extremos das linhas e o contorno (m): OUTER_K
 * margens, e nunca menos de meia distância entre waypoints para lá da margem. É o que
 * uma linha pode entrar neste anel ao crescer, ou ao juntar dois pedaços, para não ter
 * waypoints perto de mais; com margens de 3,5 m para cima os 30 % já o cobrem.
 */
const contourM = (marginM) => Math.max(OUTER_K * marginM, marginM + MIN_WAYPOINT_DIST_M / 2)

/** Largura da faixa que fica por levantar à volta de uma zona a não sobrevoar (m). */
export const noFlyStripM = (marginM, overshootM = 0) =>
  contourM(marginM) + Math.max(0, overshootM || 0)

/** A margem em uso: a escrita, entre 1 e 500 m, ou a de omissão. */
export function noFlyMarginM(split) {
  const v = Number(split?.noFlyMarginM)
  return Number.isFinite(v) && v >= NO_FLY_MARGIN_LIMITS_M[0]
    ? Math.min(NO_FLY_MARGIN_LIMITS_M[1], v)
    : NO_FLY_DEFAULT_MARGIN_M
}

/** Índices (válidos, sem repetições) dos buracos marcados como «não sobrevoar». */
export function noFlyIndices(split, holes) {
  const n = Array.isArray(holes) ? holes.length : 0
  const list = Array.isArray(split?.noFlyZones) ? split.noFlyZones : []
  return [...new Set(list.filter((i) => Number.isInteger(i) && i >= 0 && i < n))].sort(
    (a, b) => a - b,
  )
}

/** @type {number[][][]} */
const NONE = []
/** As zonas que não são buracos da área: fora dela, ou a atravessar o contorno (#279). */
export const outsideZonesOf = (split) =>
  Array.isArray(split?.outsideZones) ? split.outsideZones : NONE

/** Os polígonos (os anéis de cada um) de uma feature. */
const polysOf = (feature) => {
  const g = feature?.geometry
  return g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []
}

/** Anel exterior (aberto) do maior polígono de uma feature, ou null. */
function outerRing(feature) {
  const polys = polysOf(feature)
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
 * Um pedaço da área que as zonas cortaram, e que o plano não voa: os anéis (o de fora e os
 * buracos), a área e um ponto dentro dele, para o rótulo.
 * @typedef {{rings: number[][][], ha: number, at: number[]}} LostPart
 */

/** Os pedaços que se veem no mapa; uma lasca de menos de NO_FLY_LOST_HA não conta. */
const lostParts = (/** @type {number[][][][]} */ parts) =>
  parts.flatMap((p) => {
    const poly = turf.polygon(p)
    const ha = turf.area(poly) / 10000
    return ha > NO_FLY_LOST_HA
      ? [{ rings: p, ha, at: turf.pointOnFeature(poly).geometry.coordinates }]
      : []
  })

/**
 * A área sobre a qual se planeia: a desenhada menos cada zona a não
 * sobrevoar alargada de `inflateM` (noFlyStripM).
 * Uma zona alargada que chegue ao contorno recorta-o; se a área ficar em
 * pedaços, fica o maior, `lostHa` diz quanto ficou de fora e `lost` onde. Sem zonas a não
 * sobrevoar devolve o anel e os buracos tal como vieram.
 * @param {number[][]|null} ring
 * @param {number[][][]|null} holes
 * @param {number[]} indices buracos a não sobrevoar (noFlyIndices)
 * @param {number} inflateM
 * @returns {{ring: number[][]|null, holes: number[][][], lostHa: number, lost?: LostPart[],
 *   strips?: number[][][], cuts?: number}} `strips`: as zonas alargadas, que a margem da
 *   área não pode voltar a cobrir (generateFlightLines `avoid`)
 */
export function planningArea(ring, holes, indices, inflateM) {
  const all = Array.isArray(holes) ? holes : []
  if (!ring || ring.length < 3 || !indices?.length) return { ring, holes: all, lostHa: 0 }
  const noFly = new Set(indices)
  const areaBox = bboxOf(ring)
  // os buracos das outras partes de um ficheiro ficam fora deste contorno: não
  // entram nas contas dele, e voltam no fim para as células das suas partes
  const outside = (h) => {
    const b = bboxOf(h)
    return b[0] > areaBox[2] || b[2] < areaBox[0] || b[1] > areaBox[3] || b[3] < areaBox[1]
  }
  const others = all.filter((h, i) => !noFly.has(i) && outside(h))
  const survey = all.filter((h, i) => !noFly.has(i) && !outside(h))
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
      if (!cut) {
        const lost = lostParts(polysOf(poly))
        return { ring: null, holes: [], lostHa: turf.area(poly) / 10000, lost }
      }
      poly = cut
    }
    const parts = polysOf(poly)
    const areas = parts.map((p) => turf.area(turf.polygon(p)))
    const k = areas.indexOf(Math.max(...areas))
    const lostHa = areas.reduce((s, a, i) => (i === k ? s : s + a), 0) / 10000
    const [outer, ...inner] = parts[k]
    return {
      ring: outer.slice(0, -1),
      holes: [...inner.map((h) => h.slice(0, -1)), ...others],
      lostHa,
      lost: lostParts(parts.filter((_, i) => i !== k)),
      strips,
    }
  } catch {
    return { ring, holes: all, lostHa: 0 }
  }
}

/**
 * A área de planningArea sem o que as zonas de fora, alargadas, lhe tiram. Uma que não
 * chegue a ela não lhe mexe em nada: nem a área nem as linhas mudam. As que ficam perto
 * entram em `strips`, por causa da margem, que sai do contorno.
 * @param {ReturnType<typeof planningArea>} area
 * @param {number[][][]} outside
 * @param {number} inflateM
 * @param {number[][][]} rings o contorno e as células: as partes de um ficheiro
 */
function cutByOutside(area, outside, inflateM, rings) {
  const boxes = rings.map((r) => reachBox(r, ZONE_AREA_REACH_M))
  const near = outside.flatMap((ring) => {
    const strip = grown(ring, inflateM) ?? ring
    const box = bboxOf(strip)
    return boxes.some((b) => boxesMeet(b, box)) ? [{ ring, strip }] : []
  })
  if (!near.length) return area
  const strips = [...(area.strips ?? []), ...near.map((z) => z.strip)]
  const whole = area.ring && ringToPolygon(area.ring)
  const cut = near.filter((z) => whole && turf.booleanIntersects(whole, ringToPolygon(z.strip)))
  if (!cut.length) return { ...area, strips }
  const own = area.holes.length
  const left = planningArea(
    area.ring,
    [...area.holes, ...cut.map((z) => z.ring)],
    cut.map((_, k) => own + k),
    inflateM,
  )
  return {
    ...left,
    strips,
    cuts: cut.length,
    lostHa: area.lostHa + left.lostHa,
    lost: [...(area.lost ?? []), ...(left.lost ?? [])],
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
 * @param {{noFlyZones?: number[], noFlyMarginM?: number, outsideZones?: number[][][],
 *   zoneNumbers?: any, cutZones?: import('./cutZones.js').CutZone[]}} split
 * @param {number} overshootM
 * @param {number[][][]|null} [cells] as células da grelha ou das partes de um ficheiro
 * @param {RouteTurns|null} [turns] as curvas que a rota leva, para o contorno contar com elas
 * @returns `indices` e o `index` de cada zona contam os buracos e, a seguir, as de fora;
 *   `cutUnknown`: os números das que o contorno pode ter cortado, sem se saber a forma
 *   inteira (cutZones.js): a distância ao obstáculo não se garante; `goneBy`: os das que, com
 *   a faixa à volta, tapam a área toda, e não há plano (`ring` null)
 */
export function noFlyPlan(ring, holes, split, overshootM, cells = null, turns = null) {
  const marked = noFlyIndices(split, holes)
  const outside = outsideZonesOf(split)
  if (!ring || marked.length + outside.length === 0) return null
  const marginM = noFlyMarginM(split)
  const stripM = noFlyStripM(marginM, overshootM)
  const inside = planningArea(ring, holes, marked, stripM)
  const area = outside.length
    ? cutByOutside(inside, outside, stripM, [ring, ...(cells ?? [])])
    : inside
  const first = holes?.length ?? 0
  const beyond = outside.map((_, k) => first + k)
  return {
    indices: [...marked, ...beyond],
    marginM,
    turns,
    zones: [
      ...noFlyZones(holes, marked, marginM),
      ...noFlyZones([...(holes ?? []), ...outside], beyond, marginM).map((z) => ({
        ...z,
        outside: true,
      })),
    ],
    ring: area.ring,
    holes: area.holes,
    strips: area.strips ?? null,
    lostHa: area.lostHa,
    lost: area.lost ?? [],
    // quantas tiram linhas à área: as longe dela só contam para o trânsito
    cuts: marked.length + (area.cuts ?? 0),
    cutUnknown: cutUnknown(split, marked, first, outside.length),
    goneBy: area.ring ? [] : goneBy(ring, holes, marked, outside, split, stripM),
  }
}

/** Os números das zonas cuja faixa chega à área. @returns {number[]} */
function goneBy(ring, holes, marked, outside, split, stripM) {
  const numbers = zoneNumbersOf(split.zoneNumbers, holes?.length ?? 0, outside.length)
  const area = ringToPolygon(ring)
  const reaches = (z) => turf.booleanIntersects(area, ringToPolygon(grown(z, stripM) ?? z))
  return [
    ...marked.filter((i) => reaches(holes[i])).map((i) => numbers.inside[i]),
    ...outside.flatMap((z, i) => (reaches(z) ? [numbers.outside[i]] : [])),
  ].sort((a, b) => a - b)
}

/** Os números das zonas marcadas cuja forma inteira não se sabe. @returns {number[]} */
function cutUnknown(split, marked, holes, outside) {
  const unknown = (split?.cutZones ?? []).flatMap((c) => (c.ring ? [] : c.zones))
  if (!unknown.length) return []
  const { inside } = zoneNumbersOf(split.zoneNumbers, holes, outside)
  return marked.map((i) => inside[i]).filter((n) => unknown.includes(n))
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

const boxesMeet = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]

/** A caixa de uns pontos, alargada de `reachM` metros. */
function reachBox(points, reachM) {
  const [x0, y0, x1, y1] = bboxOf(points)
  const dx = reachM / metersPerDegLon((y0 + y1) / 2)
  const dy = reachM / M_PER_DEG_LAT
  return [x0 - dx, y0 - dy, x1 + dx, y1 + dy]
}

/**
 * Alguma zona onde um voo por estes pontos possa chegar. Um buraco da área conta sempre;
 * uma zona de fora, só a `reachM` (o alcance visual) da rota ou menos: mais longe, nem o
 * trânsito de uma base à vista lhe toca.
 * @param {ReturnType<typeof noFlyZones>} zones
 * @param {number[][]} points
 * @param {number} reachM
 */
export function zonesInReach(zones, points, reachM) {
  if (!points.length) return false
  const box = reachBox(points, reachM > 0 ? reachM : Infinity)
  return zones.some((z) => !z.outside || boxesMeet(box, z.innerBox))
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
 * @returns {Array<{index: number, ring: number[][], box: number[], inner: number[][],
 *   innerBox: number[], outer: number[][], outside?: boolean}>} `outside`: não é um buraco
 */
export function noFlyZones(holes, indices, marginM) {
  const out = []
  for (const i of indices ?? []) {
    const ring = holes?.[i]
    if (!Array.isArray(ring) || ring.length < 3) continue
    const inner = grown(ring, INNER_K * marginM) ?? ring
    const outer = grown(ring, contourM(marginM)) ?? ring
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
 * Função `(p, q, within) => pontos` que dá os pontos intermédios para a ligação
 * recta p→q contornar as zonas, ou [] quando não as cruza. O contorno segue
 * os vértices do anel exterior, pelo lado mais curto, e fica só com os que
 * são precisos para nenhum troço cruzar o anel da margem. Com `within` (o anel
 * convexo que contém o voo), prefere o lado que fica dentro dele, mesmo mais
 * comprido; se os dois saem, fica o mais curto.
 *
 * Com `marginM`, um contorno que não respeite a margem (entre duas casas próximas ia de
 * uma para a outra) dá lugar ao das zonas juntas, se esse a respeitar. E um com
 * waypoints mais perto do que a DJI aceita (um canto ao lado da ponta de uma linha)
 * perde os que não fazem falta à margem; se não chega, segue o anel mais fora.
 *
 * Com `turns` (routeTurns), a distância vale também na curva: num waypoint de curva
 * coordenada a aeronave corta o canto, para o lado da zona. Um contorno em que isso a leve
 * a menos da margem dá lugar ao primeiro anel mais fora em que não leva.
 * @param {ReturnType<typeof noFlyZones>} zones
 * @param {number} [marginM]
 * @param {RouteTurns|null} [turns]
 * @returns {((p: number[], q: number[], within?: number[][]|null) => number[][])|null}
 */
export function detourFor(zones, marginM = 0, turns = null) {
  if (!zones?.length) return null
  if (marginM > 0) {
    const own = detourFor(zones)
    const wider = () => {
      const roomy = roomyTimes(turns).map((times) => roomyZones(zones, marginM, times))
      return roomy
        .flatMap((z) => [z, joinedZones(z, marginM)])
        .filter(Boolean)
        .map((z) => steppedVia(detourFor(z), z))
    }
    const held = (flight) => turnsClear(flight, { zones, marginM, turns })
    const joined = joinedZones(zones, marginM)
    const all = joined && detourFor(joined)
    let outside = null
    const usual = (p, q, within) => {
      const path = own(p, q, within)
      if (!all || pathClear([p, ...path, q], zones)) return path
      const whole = steppedVia(all, joined)(p, q, within)
      return endsClear([p, ...whole, q], zones) ? whole : path
    }
    return (p, q, within = null) => {
      const path = usual(p, q, within)
      if (!path.length) return path
      let best = null
      for (const pts of [path, spaced(p, path, q, zones)]) {
        const flown = [p, ...pts, q]
        if (!allApart(flown)) continue
        if (held(flown)) return pts
        best ??= pts
      }
      outside ??= wider()
      for (const via of outside) {
        const far = spaced(p, via(p, q, within), q, zones)
        const flown = [p, ...far, q]
        if (!allApart(flown) || !endsClear(flown, zones)) continue
        if (held(flown)) return far
        best ??= far
      }
      return best ?? path
    }
  }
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
  const leaves = (path, ring) =>
    path.some(
      (p) =>
        !pointInRing(p, ring) &&
        ring.every((v, i) => pointGapM(p, v, ring[(i + 1) % ring.length], kx) > NO_FLY_WITHIN_M),
    )
  /** O contorno melhor: o que não toca a margem, o que fica no voo, o mais curto. */
  const better = (x, y) => {
    if (x.clear !== y.clear) return x.clear
    if (x.out !== y.out) return !x.out
    return x.len < y.len
  }
  const around = (a, b, z, within) => {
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
      const side = { path, len, clear, out: Boolean(within) && leaves(path.slice(1, -1), within) }
      if (!best || better(side, best)) best = side
    }
    return best.path
  }
  return (p, q, within = null) => {
    const ring = within?.length >= 3 ? within : null
    let path = [p, q]
    for (let pass = 0; pass < 4; pass++) {
      let changed = false
      for (const z of zones) {
        const next = [path[0]]
        for (let k = 0; k + 1 < path.length; k++) {
          const a = path[k]
          const b = path[k + 1]
          if (segmentHitsRing(a, b, z.inner, z.innerBox)) {
            const via = around(a, b, z, ring)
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

/** Nenhum troço de um caminho passa a menos da distância pedida de uma zona. */
export const pathClear = (points, zones) =>
  points.every(
    (p, i) => i === 0 || !zones.some((z) => segmentHitsRing(points[i - 1], p, z.inner, z.innerBox)),
  )

/**
 * As zonas com o anel do contorno MIN_WAYPOINT_DIST_M mais fora: as linhas acabam no de 1,3
 * margens, e um canto dele fica às vezes perto de mais da ponta de uma. Uma ponta já fora
 * desse anel pode ainda ficar perto do novo canto, e pede o dobro (`times`).
 * @param {ReturnType<typeof noFlyZones>} zones
 * @param {number} marginM
 * @param {number} [times]
 */
export function roomyZones(zones, marginM, times = 1) {
  const outerM = contourM(marginM) + times * MIN_WAYPOINT_DIST_M
  return zones.map((z) => ({ ...z, outer: grown(z.ring, outerM) ?? z.outer }))
}

/**
 * Quantas vezes MIN_WAYPOINT_DIST_M mais fora se tenta o contorno (roomyZones): duas pelos
 * waypoints perto de mais, e as que cobrem o que uma curva pode cortar, que é menos do que o
 * seu amortecimento.
 * @param {RouteTurns|null} turns
 */
export const roomyTimes = (turns) =>
  Array.from(
    { length: Math.max(2, Math.ceil((turns?.maxM ?? 0) / MIN_WAYPOINT_DIST_M)) },
    (_, i) => i + 1,
  )

/** O ponto está dentro de uma zona, tal como está marcada. */
export const insideZone = (p, zones) => zones.some((z) => pointInRing(p, z.ring))

/** A distância (m) de um ponto à zona mais próxima, medida ao que está marcado. */
export function zoneGapM(p, zones) {
  const kx = metersPerDegLon(p[1])
  return Math.min(
    ...zones.map(({ ring }) =>
      pointInRing(p, ring)
        ? 0
        : Math.min(...ring.map((v, i) => pointGapM(p, v, ring[(i + 1) % ring.length], kx))),
    ),
  )
}

/**
 * A maior distância pedida (m, inteira) com que um ponto numa reentrância de uma zona ainda
 * tem saída: com mais, as duas margens fecham a boca. 0 se nenhuma serve, ou se o ponto não
 * está numa.
 * @param {number[]} p
 * @param {ReturnType<typeof noFlyZones>} zones
 * @param {number} marginM a pedida, com que não tem
 */
export function openMarginM(p, zones, marginM) {
  // dentro de um anel e mais longe da zona do que ele: está numa reentrância que ele fecha
  const around = zones.filter((z) => {
    const gapM = zoneGapM(p, [z])
    return (
      (gapM > INNER_K * marginM && pointInRing(p, z.inner)) ||
      (gapM > contourM(marginM) && pointInRing(p, z.outer))
    )
  })
  if (!around.length) return 0
  const open = (m) =>
    zoneGapM(p, around) >= m &&
    around.every((z) => !pointInRing(p, grown(z.ring, INNER_K * m) ?? z.ring))
  let [lo, hi] = [0, Math.ceil(marginM)]
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2)
    if (open(mid)) lo = mid
    else hi = mid
  }
  return lo
}

/**
 * O ponto está dentro do anel que o caminho não pode cruzar: a menos da distância pedida e
 * 5 %, ou numa reentrância da zona que essa distância fecha.
 */
export const insideMargin = (p, zones) => zones.some((z) => pointInRing(p, z.inner))

/**
 * O ponto do anel do contorno mais perto de `p`, quando `p` está dentro do anel que o
 * caminho não pode cruzar: a ponta de uma linha fica às vezes entre a margem e esse
 * anel, 5 % mais largo. A direito para fora só se afasta da zona, e vai pelo menos a
 * `MIN_WAYPOINT_DIST_M`. Senão, null.
 */
function stepOut(p, zones) {
  const z = zones.find((x) => pointInRing(p, x.inner))
  if (!z) return null
  const kx = metersPerDegLon(p[1])
  let best = null
  let bestM = Infinity
  z.outer.forEach((a, i) => {
    const b = z.outer[(i + 1) % z.outer.length]
    const [ux, uy] = [(b[0] - a[0]) * kx, (b[1] - a[1]) * M_PER_DEG_LAT]
    const [vx, vy] = [(p[0] - a[0]) * kx, (p[1] - a[1]) * M_PER_DEG_LAT]
    const t = Math.min(1, Math.max(0, (vx * ux + vy * uy) / (ux * ux + uy * uy || 1)))
    const m = Math.hypot(vx - t * ux, vy - t * uy)
    if (m < bestM) {
      bestM = m
      best = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
    }
  })
  const k = Math.max(1, MIN_WAYPOINT_DIST_M / bestM)
  return [p[0] + k * (best[0] - p[0]), p[1] + k * (best[1] - p[1])]
}

/**
 * O contorno `via` das zonas, a sair primeiro do anel delas (stepOut) quando um dos
 * extremos lá está dentro.
 * @param {(p: number[], q: number[], within?: number[][]|null) => number[][]} via
 * @param {ReturnType<typeof noFlyZones>} zones
 * @returns {(p: number[], q: number[], within?: number[][]|null) => number[][]}
 */
export function steppedVia(via, zones) {
  return (p, q, within = null) => {
    const a = stepOut(p, zones)
    const b = stepOut(q, zones)
    return [...(a ? [a] : []), ...via(a ?? p, b ?? q, within), ...(b ? [b] : [])]
  }
}

/**
 * pathClear, sem contar o troço que sai de um extremo já dentro do anel: quem mede a
 * linha é noFlyCheck. A recta entre os dois conta sempre.
 */
export function endsClear(points, zones) {
  if (points.length < 3) return pathClear(points, zones)
  const from = insideMargin(points[0], zones) ? 1 : 0
  const to = insideMargin(points[points.length - 1], zones) ? -1 : undefined
  return pathClear(points.slice(from, to), zones)
}

/** Os pontos seguidos de um caminho têm a distância que a DJI pede (farApart). */
export const allApart = (path) => path.every((p, i) => i === 0 || farApart(path[i - 1], p))

/**
 * Os pontos de um caminho sem os que ficam perto de mais do anterior ou do fim. Um que
 * faça falta para respeitar as zonas fica.
 * @param {number[]} from
 * @param {number[][]} points
 * @param {number[]} to
 * @param {ReturnType<typeof noFlyZones>} zones
 */
export function spaced(from, points, to, zones) {
  const out = []
  points.forEach((p, i) => {
    const close = !farApart(out[out.length - 1] ?? from, p) || !farApart(p, to)
    if (!close || !endsClear([from, ...out, ...points.slice(i + 1), to], zones)) out.push(p)
  })
  return out
}

/**
 * Um polígono convexo (anel aberto) toca uma zona, ou passa a menos da distância
 * pedida dela.
 */
export const hullMeets = (hull, zones) =>
  zones.some(
    (z) =>
      hull.some((p, i) => segmentHitsRing(p, hull[(i + 1) % hull.length], z.inner, z.innerBox)) ||
      (hull.length > 2 && z.inner.some((p) => pointInRing(p, hull))),
  )

/**
 * As zonas com as que se tocam juntas numa só, para o contorno passar por fora de
 * todas: uma a uma, o contorno de duas casas próximas ia de uma para a outra. Quem
 * chama confirma o caminho com as zonas de origem (pathClear).
 * @param {ReturnType<typeof noFlyZones>} zones
 * @param {number} marginM
 * @returns {ReturnType<typeof noFlyZones>|null} null se não há nenhumas que se toquem
 */
export function joinedZones(zones, marginM) {
  if (!(zones?.length > 1)) return null
  try {
    const all = turf.union(turf.featureCollection(zones.map((z) => ringToPolygon(z.outer))))
    const parts =
      all.geometry.type === 'Polygon' ? [all.geometry.coordinates] : all.geometry.coordinates
    if (parts.length === zones.length) return null
    return parts.map(([shell], index) => {
      const outer = /** @type {number[][]} */ (shell.slice(0, -1))
      const inner = grown(outer, -NO_FLY_JOIN_K * marginM) ?? outer
      return { index, ring: outer, box: bboxOf(outer), inner, innerBox: bboxOf(inner), outer }
    })
  } catch {
    return null
  }
}

/** Distância (m) de um ponto a um segmento, no plano local. */
function pointGapM(pt, u, v, kx) {
  const ux = (v[0] - u[0]) * kx
  const uy = (v[1] - u[1]) * M_PER_DEG_LAT
  const wx = (pt[0] - u[0]) * kx
  const wy = (pt[1] - u[1]) * M_PER_DEG_LAT
  const L2 = ux * ux + uy * uy
  const t = L2 > 0 ? Math.max(0, Math.min(1, (wx * ux + wy * uy) / L2)) : 0
  return Math.hypot(wx - t * ux, wy - t * uy)
}

/** Distância (m) entre dois segmentos que não se cruzam, no plano local. */
function segmentGapM(p, q, a, b, kx) {
  const toSeg = (pt, u, v) => pointGapM(pt, u, v, kx)
  return Math.min(toSeg(p, a, b), toSeg(q, a, b), toSeg(a, p, q), toSeg(b, p, q))
}

/**
 * O troço de uma rota que passa mais perto de uma zona a não sobrevoar sem
 * a cruzar, quando fica a menos da distância pedida (#139): o cruzamento
 * conta-se à parte (routeCrossings), contra a zona sem margem.
 * @param {number[][]|null} waypoints [lon, lat, ...]
 * @param {ReturnType<typeof noFlyZones>} zones
 * @param {number} marginM distância pedida
 * @param {number} [frac] a parte dela abaixo da qual está perto de mais
 * @param {((a: number[], b: number[], k: number) => boolean)|null} [only] só os troços em que é
 *   verdade; `k`: o ponto em que começam
 * @returns {{distM: number, at: number[], index: number}|null}
 */
export function routeTooClose(waypoints, zones, marginM, frac = NO_FLY_NEAR_FRAC, only = null) {
  if (!Array.isArray(waypoints) || !zones?.length || !(marginM > 0)) return null
  // o arredondamento do contorno em arco não é uma violação
  const limit = marginM * frac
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
        if (distM < limit && (!best || distM < best.distM) && (!only || only(a, b, k)))
          best = { distM, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], index: k }
      }
    }
  }
  return best
}

/**
 * A rota com as curvas que a aeronave faz: em cada waypoint com amortecimento
 * (`dampingAt`, m) começa a virar essa distância antes dele e acaba-a depois,
 * e corta o canto. A curva é o arco de círculo tangente aos dois troços: das formas que
 * começam e acabam ali, é das que mais cortam (uma parábola passa mais perto do canto), e
 * a DJI não diz qual a aeronave faz.
 * @param {number[][]} waypoints
 * @param {(i: number) => number} dampingAt
 * @returns {{points: number[][], from: number[]}} `from`: o waypoint de cada ponto
 */
export function curvedRoute(waypoints, dampingAt) {
  const points = []
  const from = []
  waypoints.forEach((p, i) => {
    const d = i > 0 && i < waypoints.length - 1 ? dampingAt(i) : 0
    if (!(d > 0)) {
      points.push(p)
      from.push(i)
      return
    }
    for (const c of cornerArc(waypoints[i - 1], p, waypoints[i + 1], d)) {
      points.push(c)
      from.push(i)
    }
  })
  return { points, from }
}

/** Os lados com que se desenha o arco de uma curva. */
const ARC_STEPS = 8

/** O arco com que a aeronave dobra o canto `p`, a começar e a acabar a `d` metros dele. */
function cornerArc(prev, p, next, d) {
  const kx = metersPerDegLon(p[1])
  const toward = (q) => {
    const [x, y] = [(q[0] - p[0]) * kx, (q[1] - p[1]) * M_PER_DEG_LAT]
    const len = Math.hypot(x, y)
    const f = len > 0 ? Math.min(1, d / len) : 0
    return { u: len > 0 ? [x / len, y / len] : [0, 0], at: [x * f, y * f] }
  }
  const [a, b] = [toward(prev), toward(next)]
  // o arco como cónica: o canto pesa o seno de metade do ângulo entre os dois troços
  const cos = Math.min(1, Math.max(-1, a.u[0] * b.u[0] + a.u[1] * b.u[1]))
  const weight = Math.sqrt((1 - cos) / 2)
  return Array.from({ length: ARC_STEPS + 1 }, (_, k) => {
    const t = k / ARC_STEPS
    const [w0, w2] = [(1 - t) ** 2, t * t]
    const sum = w0 + 2 * weight * t * (1 - t) + w2
    const [x, y] = [0, 1].map((c) => (w0 * a.at[c] + w2 * b.at[c]) / sum)
    return [p[0] + x / kx, p[1] + y / M_PER_DEG_LAT]
  })
}

/**
 * As curvas que a rota leva no KMZ (routeTurns, src/mission/routeTurns.js): o amortecimento
 * (m) em cada waypoint de um voo, e o maior num canto.
 * @typedef {{dampingAt: (flight: number[][], i: number) => number, maxM: number}} RouteTurns
 */

/**
 * Nenhuma curva de um troço de rota passa a menos da distância pedida de uma zona. Sem
 * curvas, sempre. As pontas do troço ficam por ver: a curva delas depende do resto.
 * @param {number[][]} flight
 * @param {{zones: ReturnType<typeof noFlyZones>, marginM: number, turns?: RouteTurns|null}} o
 */
export function turnsClear(flight, { zones, marginM, turns = null }) {
  if (!turns) return true
  return flight.every((p, i) => {
    if (i === 0 || i === flight.length - 1) return true
    const d = turns.dampingAt(flight, i)
    if (!(d > 0)) return true
    const arc = cornerArc(flight[i - 1], p, flight[i + 1], d)
    return routeCrossings(arc, zones).n === 0 && !routeTooClose(arc, zones, marginM, 1)
  })
}

/**
 * O que a rota exportada e os trânsitos ainda cruzam das zonas a não
 * sobrevoar, voo a voo, para o preflight (#86, #139, #154).
 * @param {{zones: ReturnType<typeof noFlyZones>, marginM: number}} z
 * @param {number[][]|null} waypoints a rota de verificação, os voos seguidos
 * @param {{breaks?: number[]|null, baseOf?: (k: number) => number[]|null,
 *   dampingAt?: ((flight: number[][], i: number) => number)|null, figure?: number[][]|null,
 *   skip?: Set<number>|null}} [o] `breaks`: onde
 *   começa cada voo; `baseOf`: a base do voo k; `dampingAt`: o amortecimento da
 *   curva em cada waypoint, com curvas coordenadas; `figure`: os pontos da figura de
 *   calibração, se a rota a leva; `skip`: os voos que não se vêem, por já se terem voado
 * @returns {{crossings: number, curves: number, at: number[]|null, index: number|null,
 *   transit: number, figure: {crosses: boolean, at: number[]|null,
 *   near: {distM: number, at: number[]}|null}, near: {distM: number, at: number[], index: number, curve: boolean}|null}}
 *   `curves`: voos em que só a curva entra numa zona; `near.curve`: os troços a direito
 *   respeitam a distância, e só uma curva é que não; `figure`: o mesmo na figura de
 *   calibração, que não conta nos outros (não se desvia, e resolve-se doutra maneira)
 */
export function noFlyCheck(
  z,
  waypoints,
  { breaks = null, baseOf = null, dampingAt = null, figure = null, skip = null } = {},
) {
  const starts = [0, ...(breaks ?? [])]
  let crossings = 0
  let curves = 0
  let transit = 0
  let at = null
  let index = null
  let near = null
  let straightNear = false
  const onFigure = figure?.length ? alongPath(figure) : null
  /** @type {{crosses: boolean, at: number[]|null, near: {distM: number, at: number[]}|null}} */
  const cal = { crosses: false, at: null, near: null }
  const checkFigure = (pts, ofFigure) => {
    if (!ofFigure) return
    const r = routeCrossings(pts, z.zones, ofFigure)
    if (r.n > 0 && !cal.crosses) Object.assign(cal, { crosses: true, at: r.at })
    const c = routeTooClose(pts, z.zones, z.marginM, NO_FLY_NEAR_FRAC, ofFigure)
    if (c && (!cal.near || c.distM < cal.near.distM)) cal.near = { distM: c.distM, at: c.at }
  }
  starts.forEach((start, k) => {
    if (skip?.has(k)) return
    const flight = waypoints ? waypoints.slice(start, starts[k + 1] ?? waypoints.length) : []
    // os troços da figura: os que vão por cima dela, e o que a rota faz entre a ponta em que
    // ela começa e a em que acaba (uma ligação que tenta contornar a zona também é dela)
    const span = onFigure && figureSpan(flight, figure, z.zones)
    const figureOn = (from) =>
      onFigure &&
      ((a, b, i) =>
        onFigure(a, b) || (Boolean(span) && at0(from, i) >= span[0] && at0(from, i + 1) <= span[1]))
    const others = (from) => {
      const its = figureOn(from)
      return its && ((a, b, i) => !its(a, b, i))
    }
    const r = routeCrossings(flight, z.zones, others(null))
    checkFigure(flight, figureOn(null))
    crossings += r.n
    if (r.at && !at) {
      at = r.at
      index = start + r.index
    }
    const closest = (pts, from) => {
      const c = routeTooClose(pts, z.zones, z.marginM, NO_FLY_NEAR_FRAC, others(from))
      if (c && !from) straightNear = true
      if (c && (!near || c.distM < near.distM))
        near = { ...c, index: start + (from ? from[c.index] : c.index) }
    }
    closest(flight, null)
    if (dampingAt) {
      const c = curvedRoute(flight, (i) => dampingAt(flight, i))
      checkFigure(c.points, figureOn(c.from))
      const rc = r.n > 0 ? null : routeCrossings(c.points, z.zones, others(c.from))
      if (rc?.n > 0) {
        curves += 1
        if (!at) {
          at = rc.at
          index = start + c.from[rc.index]
        }
      }
      closest(c.points, c.from)
    }
    const base = baseOf?.(k) ?? null
    if (base && flight.length > 0) {
      transit += routeCrossings([base, flight[0]], z.zones).n
      transit += routeCrossings([flight[flight.length - 1], base], z.zones).n
    }
  })
  return {
    crossings,
    curves,
    at,
    index,
    transit,
    figure: cal,
    near: near ? { ...near, curve: !straightNear } : null,
  }
}

/** [m] Um ponto a menos disto da figura de calibração é dela. */
const ON_FIGURE_M = 1

/** O waypoint de um ponto da rota, também na das curvas (curvedRoute: `from`). */
const at0 = (from, i) => (from ? from[i] : i)

/**
 * Os waypoints em que um voo começa e acaba a figura de calibração, com a chegada e a saída
 * de uma ponta que esteja dentro de uma zona; null se não a leva.
 */
function figureSpan(flight, figure, zones) {
  const kx = metersPerDegLon(figure[0][1])
  const where = (p) => flight.findIndex((q) => pointGapM(q, p, p, kx) < ON_FIGURE_M)
  const [i, j] = [where(figure[0]), where(figure[figure.length - 1])]
  if (i < 0 || j < 0) return null
  const within = (p) => zones.some((z) => segmentHitsRing(p, p, z.ring, z.box))
  let [from, to] = [Math.min(i, j), Math.max(i, j)]
  while (from > 0 && within(flight[from])) from -= 1
  while (to < flight.length - 1 && within(flight[to])) to += 1
  return [from, to]
}

/** Se um troço vai ao longo de um caminho: as duas pontas e o meio em cima dele. */
function alongPath(path) {
  const kx = metersPerDegLon(path[0][1])
  // (a curva de um canto da figura passa por dentro dele)
  const on = (p) => path.some((v, i) => i > 0 && pointGapM(p, path[i - 1], v, kx) < ON_FIGURE_M)
  return (a, b) => on(a) && on(b) && on([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
}

/**
 * Quantos troços de uma rota cruzam uma zona a não sobrevoar (o anel de
 * origem, sem margem), e o primeiro ponto em que isso acontece.
 * @param {number[][]|null} waypoints [lon, lat, ...]
 * @param {ReturnType<typeof noFlyZones>} zones
 * @param {((a: number[], b: number[], k: number) => boolean)|null} [only] só os troços em que é
 *   verdade; `k`: o ponto em que começam
 * @returns {{n: number, at: number[]|null, index: number|null}}
 */
export function routeCrossings(waypoints, zones, only = null) {
  let n = 0
  let at = null
  let index = null
  if (!Array.isArray(waypoints) || !zones?.length) return { n, at, index }
  for (let k = 0; k + 1 < waypoints.length; k++) {
    const a = waypoints[k]
    const b = waypoints[k + 1]
    if (zones.some((z) => segmentHitsRing(a, b, z.ring, z.box)) && (!only || only(a, b, k))) {
      n++
      if (!at) {
        at = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        index = k
      }
    }
  }
  return { n, at, index }
}

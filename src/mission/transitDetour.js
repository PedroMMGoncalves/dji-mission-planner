/**
 * O trânsito entre a base e a rota à volta das zonas a não sobrevoar (#279).
 *
 * O KMZ não traz o trânsito: com `flyToWaylineMode` «safely» a aeronave sobe na
 * descolagem e voa a direito até ao primeiro waypoint, e no fim regressa a direito do
 * último (RTH). Para contornar uma zona, o contorno tem de ir na rota: pontos antes
 * da primeira linha e depois da última, de modo que o que ela voa sozinha — da base ao
 * primeiro ponto, do último à base — já não passe a menos da distância pedida.
 *
 *  - O caminho é o das ligações entre linhas (detourFor), com os mesmos anéis; entre
 *    os dois lados, o que se vê da base. Confirma-se contra as zonas: sem caminho que
 *    as respeite não se inventa nenhum, e o preflight bloqueia.
 *  - Só se escreve com o seguimento de terreno, que dá as alturas dos pontos.
 *  - Um regresso a meio do voo (sinal perdido, bateria baixa, o botão) não é da rota:
 *    vai a direito de onde estiver. `returnCrosses` diz quando atravessa uma zona.
 *
 * Os pontos da ida são a ligação da primeira linha (`perLink[0]`); os da volta ficam
 * depois da última, fora de `perLine`. `transit` diz quantos são. Lógica pura.
 */
import { DEFAULT_TAKEOFF_SECURITY_HEIGHT_M } from './limits/exporting.js'
import {
  INNER_K,
  TAKEOFF_RADIUS_TOL_M,
  TAKEOFF_ROOM_M,
  TRANSIT_CIRCLE_SIDES,
} from './limits/controlLines.js'
import { MERGE_VERTEX_M, TERRAIN_TOLERANCE_M } from './limits/terrain.js'
import { routeLengthM } from '../utils/geo.js'
import { farApart } from '../utils/geo/separate.js'
import { terrainFollowLines } from '../utils/terrain.js'
import { M_PER_DEG_LAT, metersPerDegLonSafe } from '../utils/units.js'
import { convexHull } from './baseLayout.js'
import {
  allApart,
  detourFor,
  endsClear,
  hullMeets,
  insideMargin,
  insideZone,
  joinedZones,
  openMarginM,
  pathClear,
  roomyTimes,
  roomyZones,
  routeCrossings,
  routeTooClose,
  spaced,
  steppedVia,
  turnsClear,
  zoneGapM,
  zonesInReach,
} from './noFly.js'
import { DEFAULT_SAFETY } from './safety.js'
import { blockWorstTransitM, distanceM } from './takeoffZones.js'

/** @typedef {{zones: any[], marginM: number, turns?: import('./noFly.js').RouteTurns|null}} Zones as zonas de noFlyPlan */
/** @typedef {{point: number[], radiusM: number, label?: string|null}} Takeoff de onde o voo descola */
/** @typedef {(base: Takeoff, p: number[]) => number} TransitLength metros da base a um ponto */

/**
 * O trânsito de um voo.
 * @typedef {object} FlightTransit
 * @property {number[][]} entry os pontos entre a base e o primeiro waypoint
 * @property {number[][]} exit e depois do último
 * @property {number} [maxM] com 'closed', a maior distância pedida com que há saída
 * @property {'inside'|'base'|'closed'|'path'|null} problem 'inside': descola-se dentro de uma
 *   zona; 'base': fora dela, a menos da distância pedida; 'closed': numa reentrância de
 *   uma zona que essa distância fecha; 'path': nenhum contorno a respeita
 */

/** Um círculo como polígono: por dentro dele, ou, com `around`, por fora. */
function circle(center, radiusM, around = false) {
  const [lon, lat] = center
  const r = around ? radiusM / Math.cos(Math.PI / TRANSIT_CIRCLE_SIDES) : radiusM
  const kx = metersPerDegLonSafe(lat)
  return Array.from({ length: TRANSIT_CIRCLE_SIDES }, (_, k) => {
    const a = (2 * Math.PI * k) / TRANSIT_CIRCLE_SIDES
    return [lon + (r * Math.cos(a)) / kx, lat + (r * Math.sin(a)) / M_PER_DEG_LAT]
  })
}

/**
 * A função que dá o caminho entre a base e um ponto da rota (ou o inverso).
 * @param {Zones} noFly
 * @param {number} vlosM
 * @returns {(base: Takeoff, from: number[], to: number[], flight?: (pts: number[][]) =>
 *   number[][]) => number[][]|null} os pontos intermédios, [] se a recta serve; null sem
 *   caminho. `flight`: o troço da rota com eles, para as curvas; por omissão, uma ida
 */
function pathsAround({ zones, marginM, turns = null }, vlosM) {
  // os anéis mais fora só servem quando com o outro os pontos ficam perto de mais, uma
  // curva corta o canto para dentro da distância pedida, ou só se pode descolar da marca
  const viasOf = (set) =>
    [set, joinedZones(set, marginM)].filter(Boolean).map((z) => steppedVia(detourFor(z), z))
  const times = [0, ...roomyTimes(turns)]
  const rings = []
  const viasAt = (k) =>
    (rings[k] ??= viasOf(times[k] ? roomyZones(zones, marginM, times[k]) : zones))
  const better = (a, b) => {
    const [x, y] = [a, b].map((o) => Number(o.held) + Number(o.apart))
    if (x !== y) return x > y
    if (a.apart !== b.apart) return a.apart
    if (a.out !== b.out) return b.out
    return a.room === b.room ? a.lengthM < b.lengthM : a.room
  }
  return (base, from, to, flight = (pts) => [...pts, to]) => {
    if (pathClear([from, to], zones)) return []
    const reachM = vlosM - base.radiusM
    const reach = reachM > 0 ? circle(base.point, reachM) : null
    // o ponto que se vê da base: com ele em cima do anel, só se podia descolar da marca
    const roomM = Math.min(TAKEOFF_ROOM_M, base.radiusM)
    const start = roomM > 0 ? circle(base.point, roomM, true) : null
    const roomFor = (pts) => {
      const p = from === base.point ? pts[0] : pts[pts.length - 1]
      return !start || !p || !hullMeets(convexHull([...start, p]), zones)
    }
    let best = null
    for (let k = 0; k < times.length; k++) {
      for (const via of viasAt(k))
        for (const within of reach ? [reach, null] : [null]) {
          const pts = spaced(from, via(from, to, within), to, zones)
          const path = [from, ...pts, to]
          if (!endsClear(path, zones) || !stepsClear(path, zones, marginM)) continue
          const one = {
            pts,
            apart: allApart(path),
            held: turnsClear(flight(pts), { zones, marginM, turns }),
            out: pts.some((p) => distanceM(base.point, p) > reachM),
            room: from !== base.point && to !== base.point ? true : roomFor(pts),
            lengthM: routeLengthM(path),
          }
          if (!best || better(one, best)) best = one
        }
      if (best?.apart && best.held && best.room) break
    }
    return best?.pts ?? null
  }
}

/**
 * O primeiro troço e o último, medidos à zona quando saem de dentro do anel (endsClear não
 * os vê): numa reentrância, a direito para fora pode ser através dela. Uma ponta da rota ja
 * a menos da distância pedida só não a pode atravessar, e uma já dentro da zona não conta:
 * a rota mede-a noFlyCheck, que a diz.
 */
const stepsClear = (path, zones, marginM) =>
  [path.slice(0, 2), path.slice(-2)].every((leg) => {
    if (!leg.some((p) => insideMargin(p, zones))) return true
    const gapM = Math.min(...leg.map((p) => zoneGapM(p, zones)))
    if (gapM === 0) return true
    if (routeCrossings(leg, zones).n > 0) return false
    return gapM < marginM || !routeTooClose(leg, zones, marginM)
  })

/**
 * O caminho de um trânsito (m), com o contorno das zonas, para o corte em voos o
 * contar antes de haver rota. Sem caminho, a recta: o preflight bloqueia.
 * @param {Zones|null} noFly
 * @param {number} vlosM
 * @returns {TransitLength|null} null sem zonas
 */
export function transitLength(noFly, vlosM) {
  if (!noFly?.zones?.length) return null
  const around = pathsAround(noFly, vlosM)
  return (base, p) => {
    const via = around(base, base.point, p) ?? []
    return via.length ? routeLengthM([base.point, ...via, p]) : distanceM(base.point, p)
  }
}

/**
 * O raio (m) à volta da marca de onde se pode descolar sem que a ida ao primeiro ponto
 * e a volta do último passem a menos da distância pedida de uma zona. A aeronave vai a
 * direito de onde descola, e não da marca.
 */
function clearRadiusM(base, ends, zones) {
  const clear = (r) =>
    ends.every((p) => !hullMeets(convexHull([...circle(base.point, r, true), p]), zones))
  if (!(base.radiusM > 0) || clear(base.radiusM)) return base.radiusM
  let [lo, hi] = [0, base.radiusM]
  while (hi - lo > TAKEOFF_RADIUS_TOL_M / 2) {
    const mid = (lo + hi) / 2
    if (clear(mid)) lo = mid
    else hi = mid
  }
  return lo
}

/** De algum ponto da rota, a recta até à base passa a menos da distância pedida de uma zona. */
export const returnCrosses = (point, waypoints, zones) =>
  waypoints.some((p, i) => i > 0 && hullMeets(convexHull([waypoints[i - 1], p, point]), zones))

/**
 * O trânsito de um voo: por onde vai da base à primeira linha e, conforme a acção no
 * fim da missão, da última de volta à base ou ao primeiro waypoint. Quem aterra no
 * local não volta.
 * @param {ReturnType<typeof pathsAround>} around
 * @param {Zones} noFly
 * @param {{base: Takeoff, first: number[], last: number[], second?: number[],
 *   beforeLast?: number[], finishAction: string}} o `second` e `beforeLast`: os waypoints da
 *   rota ao lado do primeiro e do último, para as curvas neles
 * @returns {FlightTransit}
 */
function flightTransit(
  around,
  { zones, marginM },
  { base, first, last, second = null, beforeLast = null, finishAction },
) {
  const none = { entry: [], exit: [] }
  if (insideZone(base.point, zones)) return { ...none, problem: 'inside' }
  const gapM = zoneGapM(base.point, zones)
  if (gapM < marginM) return { ...none, problem: 'base' }
  // sem caminho: numa reentrância que esta distância fecha, diz-se a maior que não a fecha
  /** @returns {FlightTransit} */
  const stuck = () => {
    const maxM = openMarginM(base.point, zones, marginM)
    return maxM > 0 ? { ...none, problem: 'closed', maxM } : { ...none, problem: 'path' }
  }
  // (até 5 % acima da distância pedida, sai-se a direito para fora: stepOut)
  if (insideMargin(base.point, zones) && gapM > INNER_K * marginM) return stuck()
  // a rota pára no primeiro ponto e no último: as curvas são nos outros
  const entry = around(base, base.point, first, (pts) => [
    ...pts,
    first,
    ...(second ? [second] : []),
  ])
  if (!entry) return stuck()
  if (finishAction === 'autoLand') return { entry, exit: [], problem: null }
  const back = finishAction === 'gotoFirstWaypoint' ? (entry[0] ?? first) : base.point
  const exit = around(base, last, back, (pts) => [
    ...(beforeLast ? [beforeLast] : []),
    last,
    ...pts,
  ])
  if (!exit) return stuck()
  return { entry, exit, problem: null }
}

/**
 * As alturas de um lado do contorno, da linha para fora: as do seguimento de terreno,
 * e nunca abaixo da altura a que a aeronave faria a recta (a de segurança da
 * descolagem), com uma rampa que ela consegue voar a partir da linha. Um ponto a menos
 * de MIN_WAYPOINT_DIST_M do anterior junta-se a ele, pelo mais alto dos dois.
 * @param {number[]} end o extremo da linha, com a sua altura
 * @param {number[][]} points o contorno, a partir dele
 * @param {{terrain: any, follow: any, refElev: number, floorM: number}} o
 */
function withHeights(end, points, { terrain, follow, refElev, floorM }) {
  const { agl, toleranceM, disc = false, descentPerM } = follow
  const { waypoints } = terrainFollowLines(terrain, /** @type {any} */ ([[end, ...points]]), {
    agl,
    refElev,
    toleranceM: Math.max(1, toleranceM ?? TERRAIN_TOLERANCE_M),
    disc,
  })
  const slope = descentPerM > 0 ? descentPerM : Infinity
  const gapM = floorM - end[2]
  const ramp = (d) => floorM - Math.sign(gapM) * Math.max(0, Math.abs(gapM) - slope * d)
  const rampM = Math.abs(gapM) / slope
  /** @type {number[][]} */
  const out = []
  const corners = points.map((p) => `${p[0]},${p[1]}`)
  const add = (lon, lat, height, d) => {
    const h = Math.ceil(Math.max(height, d > 0 ? ramp(d) : height) * 10 - 1e-6) / 10
    const corner = corners.includes(`${lon},${lat}`)
    const last = out[out.length - 1]
    if (farApart(last ?? end, [lon, lat]) || (corner && !last)) out.push([lon, lat, h])
    else if (last) {
      last[2] = Math.max(last[2], h)
      if (corner) [last[0], last[1]] = [lon, lat]
    }
  }
  let prev = [end[0], end[1], Math.max(waypoints[0][2], end[2])]
  let at = 0
  for (const p of waypoints.slice(1)) {
    const legM = distanceM(prev, p)
    // o fim da rampa, se cai a meio do troço
    const k = rampM - at
    if (k > MERGE_VERTEX_M && k < legM - MERGE_VERTEX_M) {
      const [lon, lat, h] = prev.map((v, i) => v + ((p[i] - v) * k) / legM)
      add(lon, lat, h, rampM)
    }
    at += legM
    add(p[0], p[1], p[2], at)
    prev = p
  }
  return out
}

/** A rota de um voo com o contorno: os pontos novos, e os índices que eles empurram. */
function withPoints(route, { entry, exit }, o) {
  const { waypoints: own } = route
  const before = entry.length ? withHeights(own[0], [...entry].reverse(), o).reverse() : []
  const after = exit.length ? withHeights(own[own.length - 1], exit, o) : []
  const n = before.length
  /** @type {any[]|null} */
  const perWaypoint = route.perWaypoint ? [] : null
  route.perWaypoint?.forEach((a, i) => {
    perWaypoint[i + n] = a
  })
  const first = (list, i) => list.map((v, k) => (k === i ? v + n : v))
  // (uma linha que não se voa fica com 0 pontos)
  const line = route.perLine.findIndex((k) => k > 0)
  return {
    ...route,
    waypoints: [...before, ...own, ...after],
    perLine: first(route.perLine, line),
    perLink: first(route.perLink ?? route.perLine.map(() => 0), line),
    perWaypoint,
    ...(route.vertexIndex
      ? { vertexIndex: route.vertexIndex.map((v) => v.map((i) => i + n)) }
      : {}),
    ...(route.nadirMarkerAt != null ? { nadirMarkerAt: route.nadirMarkerAt + n } : {}),
    transit: { entry: n, exit: after.length },
  }
}

/** A deslocação que fica fora da rota: a da base ao primeiro ponto, e a do último de volta. */
function offRouteM(base, waypoints, finishAction) {
  const first = waypoints[0]
  const last = waypoints[waypoints.length - 1]
  return finishAction === 'gotoFirstWaypoint'
    ? distanceM(last, first) + blockWorstTransitM(base, first, first)
    : blockWorstTransitM(base, first, last)
}

/**
 * O que o preflight e o mapa lêem do trânsito de um voo.
 * @typedef {object} TransitReport
 * @property {number|null} id o bloco; null na rota única
 * @property {'no-base'|'inside'|'base'|'closed'|'path'|'flat'|null} problem os de FlightTransit;
 *   'no-base': não há base marcada, e não se sabe por onde vai; 'flat': a recta
 *   atravessa uma zona, e sem o seguimento de terreno não se contorna
 * @property {number} [maxM] com 'closed', a maior distância pedida com que há saída
 * @property {number[]|null} base
 * @property {string|null} baseLabel null no ponto de calibração
 * @property {boolean} returns regressa a direito do último ponto
 * @property {number} radiusM o da zona de descolagem
 * @property {number} clearM e o raio de onde se pode descolar (clearRadiusM)
 * @property {boolean} returnCrosses um regresso a meio do voo atravessa uma zona
 * @property {number[][]|null} way o caminho da ida, com a base e a primeira linha
 * @property {number[][]|null} back e o da volta; null se vai a direito
 */

/**
 * As alturas da missão com o contorno do trânsito, e o que se soube dele voo a voo.
 * @param {any} terrainResult planTerrainFollow, ou null sem seguimento de terreno
 * @param {object} o
 * @param {Zones|null|undefined} o.noFly
 * @param {any} o.terrain
 * @param {any} o.plan
 * @param {any[]|null} o.blocks
 * @param {any} o.layout layoutBlocks
 * @param {Takeoff|null} o.single a base da rota única (measuredBases)
 * @param {any} o.follow terrainFollowOptions
 * @param {number} o.speed
 * @param {number} o.vlosM
 * @param {any} [o.safety] src/mission/safety.js
 * @returns {{terrainResult: any, transits: TransitReport[]|null}} o mesmo resultado, se
 *   nenhum voo contorna nada; `transits` null sem zonas
 */
export function withTransits(
  terrainResult,
  { noFly, terrain, plan, blocks, layout, single, follow, speed, vlosM, safety = null },
) {
  if (!noFly?.zones?.length || !plan?.waypoints?.length) return { terrainResult, transits: null }
  const { zones } = noFly
  const followed = Boolean(terrainResult && !terrainResult.error)
  const finishAction = safety?.finishAction ?? DEFAULT_SAFETY.finishAction
  const floorM = safety?.takeOffSecurityHeightM ?? DEFAULT_TAKEOFF_SECURITY_HEIGHT_M
  const around = pathsAround(noFly, vlosM)
  // sem base marcada, só se pede uma se alguma zona puder estar no caminho
  const reached = zonesInReach(zones, plan.waypoints, vlosM)
  const bases = new Map((layout?.bases ?? []).map((b) => [b.id, b]))
  const takeoffOf = (id) => {
    const info = layout?.byBlock?.[id]
    if (info?.takeoff) return { point: info.takeoff, radiusM: 0 }
    const b = bases.get(info?.baseId)
    return b ? { point: b.point, radiusM: b.radiusM, label: b.label } : null
  }
  /** @returns {{route: any, report: TransitReport}} */
  const one = (route, base, id) => {
    const pts = route.waypoints
    if (!pts?.length) return { route, report: null }
    const back = finishAction === 'goHome' || finishAction === 'noAction'
    if (!base) {
      if (!reached) return { route, report: null }
      const none = { base: null, baseLabel: null, radiusM: 0, clearM: 0, returnCrosses: false }
      const report = { id, problem: /** @type {const} */ ('no-base'), returns: back }
      return { route, report: { ...none, ...report, way: null, back: null } }
    }
    const [first, last] = [pts[0], pts[pts.length - 1]]
    const t = flightTransit(around, noFly, {
      base,
      first,
      last,
      second: pts[1],
      beforeLast: pts[pts.length - 2],
      finishAction,
    })
    const bends = t.entry.length + t.exit.length > 0
    const problem = t.problem ?? (bends && !followed ? 'flat' : null)
    let out = route
    if (bends && followed) {
      const refElev = route.refElev ?? terrainResult.refElev
      out = withPoints(route, t, { terrain, follow, refElev, floorM })
      const transitM = offRouteM(base, out.waypoints, finishAction)
      Object.assign(out.transit, { transitM, transitS: speed > 0 ? transitM / speed : 0 })
    }
    const flown = out.waypoints
    const ends = [flown[0], ...(back ? [flown[flown.length - 1]] : [])]
    return {
      route: out,
      report: {
        id,
        problem,
        ...(t.maxM ? { maxM: t.maxM } : {}),
        base: base.point,
        baseLabel: base.label ?? null,
        returns: back,
        radiusM: base.radiusM,
        clearM: problem ? base.radiusM : clearRadiusM(base, ends, zones),
        returnCrosses: returnCrosses(base.point, flown, zones),
        way: t.entry.length && !problem ? [base.point, ...t.entry, first] : null,
        back:
          t.exit.length && !problem
            ? [last, ...t.exit, back ? base.point : (t.entry[0] ?? first)]
            : null,
      },
    }
  }
  if (!blocks?.length) {
    const { route, report } = one(followed ? terrainResult : plan, single, null)
    return { terrainResult: followed ? route : terrainResult, transits: report ? [report] : null }
  }
  const flown = blocks.map((b, i) =>
    one((followed && terrainResult.blocks3?.[i]) || b, takeoffOf(b.id), b.id),
  )
  const transits = flown.map((f) => f.report).filter(Boolean)
  if (!followed || !flown.some((f) => f.route.transit)) return { terrainResult, transits }
  // com um só voo o KMZ sai da rota inteira (buildAreaExport), que leva o mesmo contorno
  const whole =
    blocks.length === 1 ? one(terrainResult, takeoffOf(blocks[0].id), null).route : terrainResult
  return { terrainResult: { ...whole, blocks3: flown.map((f) => f.route) }, transits }
}

/**
 * Blocos e bases: que base serve cada bloco, a cota de referência das
 * alturas de cada bloco, o trânsito no pior caso, a numeração dos voos e a
 * proposta de bases. Lógica pura que liga src/mission/takeoffZones.js aos
 * blocos do plano de área; o App e os hooks só lhe passam estado.
 *
 *  - Cada bloco tem uma base: a escolhida à mão (`blockBase`), senão a de
 *    menor alcance visual no pior caso (assignBlocksToBases).
 *  - As alturas do bloco referem-se à cota MÍNIMA da zona da sua base
 *    (computeTakeoffZone): descolando em qualquer ponto da zona voa-se entre
 *    0 e +ganho metros acima do planeado, nunca abaixo. Uma base fora do
 *    relevo carregado cai na mínima do relevo debaixo do próprio bloco, e o
 *    preflight bloqueia.
 *  - Trânsito: ida da zona ao primeiro waypoint e volta do último, cada
 *    perna do pior ponto da zona (blockWorstTransitM).
 *  - Voos numerados base a base (rótulos por ordem), dentro de cada base
 *    pela ordem do mosaico (ids dos blocos, em serpentina): A-1, A-2, B-3.
 *    Os ids numéricos dos blocos não mudam (são os das exportações).
 *  - O voo só com a figura de calibração é o primeiro. Descola da base que melhor a
 *    vê (calibrationBase, #268), como os outros voos dela (A-1), e não se atribui à
 *    mão; sem bases, ou com `fromPoint` no bloco, não é de nenhuma: descola do ponto
 *    de calibração, com o chão dali por zero das alturas (CAL-1).
 */
import { cellTimeCoeffs, squareSideForBattery } from '../utils/geo.js'
import { M_PER_DEG_LAT, metersPerDegLonSafe } from '../utils/units.js'
import {
  CELLS_FIGURE_ID,
  CALIBRATION_COLOR,
  CALIBRATION_LABEL,
  calibrationBase,
  calibrationGround,
  calibrationPoint,
  calibrationReachM,
} from './calibrationFlight.js'
import { terrainRangeAlong } from './clearance.js'
import { routeCrossings } from './noFly.js'
import { addBase, baseColor, sortedBases } from './bases.js'
import {
  DEFAULT_ZONE_RADIUS_M,
  assignBlocksToBases,
  blockWorstTransitM,
  blockWorstVlosM,
  computeTakeoffZone,
  distanceM,
  enclosingRadius,
  proposeBases,
} from './takeoffZones.js'
import { MIN_SIDE_M, SIDE_STEP_M } from './limits/division.js'
import { ZONE_EPS_M } from './limits/sight.js'

/**
 * Factor do trânsito de dimensionamento do quadrado: com a base num canto
 * do bloco, a soma das distâncias ao primeiro e ao último waypoint da
 * serpentina é no máximo (1 + √2)·L (um canto adjacente e o oposto).
 */
export const CORNER_TRANSIT_FACTOR = 1 + Math.SQRT2

const isPoint = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])

/**
 * Invólucro convexo (cadeia monótona) de pontos [lon, lat], num plano local
 * em metros; devolve o anel aberto em [lon, lat], sem pontos colineares.
 */
export function convexHull(points) {
  const pts = (points ?? []).filter(isPoint)
  if (pts.length < 3) return pts.map((p) => [p[0], p[1]])
  const lat0 = pts.reduce((s, p) => s + p[1], 0) / pts.length
  const mLon = metersPerDegLonSafe(lat0)
  const loc = pts.map((p) => ({ x: p[0] * mLon, y: p[1] * M_PER_DEG_LAT, p }))
  loc.sort((a, b) => a.x - b.x || a.y - b.y)
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const half = (list) => {
    const h = []
    for (const q of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 1e-6) h.pop()
      h.push(q)
    }
    h.pop()
    return h
  }
  const hull = [...half(loc), ...half([...loc].reverse())]
  return hull.map((q) => [q.p[0], q.p[1]])
}

/**
 * Anel de um bloco para o alcance visual e a proposta de bases: o invólucro
 * da célula (quando o bloco vem de uma) e dos waypoints — é a rota que se
 * voa, com o buffer e os prolongamentos das faixas.
 */
export function blockRing(block) {
  const pts = [...(block?.cellRing ?? []), ...(block?.waypoints ?? [])]
  return convexHull(pts)
}

/** Coordenada a 1e-6 grau (0,1 m): os extremos das linhas gravam-se no projecto. */
const round6 = (p) => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6]

/**
 * Os voos de um corte por linhas como células da disposição (splitChoices.js):
 * o contorno e os extremos das linhas, por onde as atribuições passam de um
 * corte para outro (#202).
 * @param {any[]|null|undefined} blocks
 * @returns {Array<import('./cellCarryOver.js').Cell>|null}
 */
export function blockCells(blocks) {
  if (!Array.isArray(blocks) || blocks.length === 0) return null
  return blocks.map((b) => ({
    id: b.id,
    ring: blockRing(b),
    ...(b.lines?.length
      ? { lines: b.lines.map((l) => [round6(l[0]), round6(l[l.length - 1])]) }
      : {}),
    ...(b.lines?.length && Number.isInteger(b.nadirLineLocal)
      ? { nadirFrom: b.nadirLineLocal }
      : {}),
    // as linhas de controlo não contam para saber que voo é este (matchLines)
    ...(b.lines?.length && Number.isInteger(b.controlFrom) ? { controlFrom: b.controlFrom } : {}),
  }))
}

/**
 * Zonas de descolagem das bases, por id (computeTakeoffZone): raio pedido
 * da base ou o do equipamento, desnível máximo do equipamento. Sem relevo
 * devolve {}; uma base fora do relevo fica com `{ error: 'no-terrain' }`.
 * @param {Array<{id: string, point: number[], radiusM?: number|null}>} bases
 * @param {{elevationAt?: ((lon: number, lat: number) => number|null)|null,
 *   radiusM?: number, maxReliefM?: number}} opts
 * @returns {Record<string, any>}
 */
export function computeZones(bases, { elevationAt, radiusM = DEFAULT_ZONE_RADIUS_M, maxReliefM }) {
  /** @type {Record<string, any>} */
  const out = {}
  if (typeof elevationAt !== 'function') return out
  for (const b of bases ?? []) {
    out[b.id] = computeTakeoffZone(b.point, {
      elevationAt,
      radiusM: Number.isFinite(b.radiusM) ? b.radiusM : radiusM,
      maxReliefM,
    })
  }
  return out
}

/**
 * O raio usado nas distâncias no pior caso: o efectivo da zona (reduzido
 * junto a uma corta), senão o pedido.
 */
function effectiveRadiusM(base, zones, defaultRadiusM) {
  const z = zones?.[base.id]
  if (z && !z.error) return z.radiusM
  return Number.isFinite(base.radiusM) ? base.radiusM : defaultRadiusM
}

/**
 * As bases como layoutBlocks as mede, pela ordem dos rótulos, para o corte
 * por linhas contar o mesmo trânsito (lineFlights.js). As zonas não dependem
 * dos blocos, pelo que o corte também não depende da disposição.
 * @param {Array<{id: string, label: string, point: number[], radiusM?: number|null}>|null} bases
 * @param {Record<string, any>|null} [zones] computeZones
 * @param {number} [defaultRadiusM]
 * @returns {Array<{point: number[], radiusM: number}>}
 */
export function measuredBases(bases, zones = {}, defaultRadiusM = DEFAULT_ZONE_RADIUS_M) {
  return sortedBases(bases ?? [])
    .filter((b) => isPoint(b.point))
    .map((b) => ({ point: b.point, radiusM: effectiveRadiusM(b, zones, defaultRadiusM) }))
}

/**
 * A deslocação de uma célula à sua base, pelo primeiro e pelo último waypoint:
 * o tempo (s); e quantos troços da deslocação, e da rota toda da célula,
 * atravessam uma zona a não sobrevoar. `startS`: só o tempo da base ao primeiro.
 * @typedef {{seconds: (ends: number[][]) => number, crossings: (ends: number[][]) => number,
 *   routeCrossings: (waypoints: number[][]) => number,
 *   startS: (ends: number[][]) => number, flight?: number}} CellTransit `flight`: o número do
 *   voo na missão (layoutBlocks)
 */

/**
 * A deslocação de um voo a uma base.
 * @param {{point: number[]}} base
 * @param {{zones?: Record<string, any>|null, defaultRadiusM?: number, speed: number,
 *   noFlyZones?: any[]|null, wayM?: import('./transitDetour.js').TransitLength|null}} o
 *   `wayM`: o caminho com o contorno das zonas a não sobrevoar, quando se voa
 * @returns {CellTransit}
 */
export function baseTransit(
  base,
  { zones = {}, defaultRadiusM = DEFAULT_ZONE_RADIUS_M, speed, noFlyZones = null, wayM = null },
) {
  const { point } = base
  const zone = { point, radiusM: effectiveRadiusM(base, zones, defaultRadiusM) }
  const aroundM = (p) => (wayM ? wayM(zone, p) - distanceM(point, p) : 0)
  return {
    seconds: ([first, last]) =>
      (blockWorstTransitM(zone, first, last) + aroundM(first) + aroundM(last)) / speed,
    crossings: ([first, last]) =>
      routeCrossings([point, first], noFlyZones ?? []).n +
      routeCrossings([last, point], noFlyZones ?? []).n,
    routeCrossings: (waypoints) => routeCrossings(waypoints, noFlyZones ?? []).n,
    startS: ([first]) => (distanceM(point, first) + aroundM(first)) / speed,
  }
}

/**
 * A deslocação de cada voo de uma divisão à base que lhe cabe (layoutBlocks). null sem bases.
 * @param {{blocks: any[], bases: any[]|null|undefined, zones?: Record<string, any>|null,
 *   manual?: Record<string, string>, vlosM: number, defaultRadiusM?: number, speed: number,
 *   noFlyZones?: any[]|null, wayM?: import('./transitDetour.js').TransitLength|null}} o
 * @returns {Array<CellTransit|null>|null}
 */
export function blockTransits({ blocks, bases, manual = {}, vlosM, ...o }) {
  if (!bases?.length || !(o.speed > 0)) return null
  const byId = new Map(bases.map((b) => [b.id, b]))
  const { speed, defaultRadiusM, zones } = o
  const layout = layoutBlocks({
    ...{ blocks, bases, manual, vlosM, speed, defaultRadiusM },
    zones: zones ?? {},
  })
  return blocks.map((b) => {
    const own = layout?.byBlock[b.id]
    const base = byId.get(own?.baseId)
    return base ? { ...baseTransit(base, o), flight: own.flight } : null
  })
}

/**
 * A deslocação de cada célula à base que lhe cabe (layoutBlocks), para planArea
 * escolher por que lado a voar (#184). A base de uma célula não depende do
 * sentido: o contorno do bloco é o mesmo. null sem bases.
 * @param {{bases: any[]|null|undefined, zones?: Record<string, any>|null, manual?: Record<string, string>,
 *   vlosM: number, defaultRadiusM?: number, speed: number, cells: number[][][]|null,
 *   cellIds?: number[]|null, noFlyZones?: any[]|null}} o
 * @returns {((plans: any[], figure?: {legs: number[][][], fromPoint?: boolean}|null) =>
 *   Array<CellTransit|null>)|null} `figure`: a de calibração (calibrationFor), que muda a
 *   ordem dos voos
 */
export function cellTransits({
  bases,
  zones = {},
  manual = {},
  vlosM,
  defaultRadiusM = DEFAULT_ZONE_RADIUS_M,
  speed,
  cells,
  cellIds = null,
  noFlyZones = null,
}) {
  if (!bases?.length || !cells?.length || !(speed > 0)) return null
  const idOf = (i) => cellIds?.[i] ?? i + 1
  return (plans, figure = null) => {
    if (plans.some((p) => !p || p.error)) return plans.map(() => null)
    const blocks = plans.map((p, i) => ({
      id: idOf(i),
      waypoints: p.waypoints,
      cellRing: cells[i],
    }))
    const o = { bases, zones, manual, vlosM, defaultRadiusM, speed, noFlyZones }
    const own = figure && {
      ...{ id: CELLS_FIGURE_ID, waypoints: figure.legs.flat(), fromPoint: figure.fromPoint },
      ...{ calibration: true, calibrationOnly: true },
    }
    const all = blockTransits({ blocks: own ? [...blocks, own] : blocks, ...o })
    return all?.slice(0, plans.length) ?? plans.map(() => null)
  }
}

/**
 * @typedef {object} BlockBaseInfo
 * @property {number} id
 * @property {string|null} baseId
 * @property {string|null} baseLabel
 * @property {number} baseIndex   posição da base na ordem dos rótulos (-1 sem base)
 * @property {string|null} color
 * @property {boolean} manual
 * @property {number|null} worstVlosM do pior ponto da zona da base; no voo só com a
 *   figura de calibração, do centro dela
 * @property {boolean} withinVlos
 * @property {boolean} [detourOnly] as linhas estão ao alcance: o que o passa é o contorno de
 *   uma zona a não sobrevoar (withFlownSight)
 * @property {number|null} transitM  ida e volta, do pior ponto da zona
 * @property {number} transitS
 * @property {number|null} refElev   cota de referência das alturas do bloco
 * @property {'zone'|'calibration'|'block-min'|null} refSource
 * @property {boolean} baseNoTerrain a base (ou o ponto de calibração) está fora do
 *   relevo carregado
 * @property {number} flight         número do voo (1..n), base a base
 * @property {string} flightLabel    "A-1" (ou "1" sem bases)
 * @property {boolean} [calibrationOnly] o voo só leva a figura de calibração
 * @property {boolean} [fromPoint] e descola do ponto de calibração
 * @property {number[]} [takeoff] de onde descola um voo que não é de nenhuma base:
 *   o ponto de calibração
 */

/**
 * O voo só com a figura de calibração que descola do ponto de calibração (#229): sem
 * bases, ou por escolha do operador (#268). O chão dali é o zero das alturas, a deslocação é a do ponto à
 * figura e volta, e o alcance mede-se dali, sem zona. Sem relevo no ponto, a mínima
 * debaixo da figura, como numa base sem relevo, e o preflight bloqueia.
 * @returns {Partial<BlockBaseInfo>}
 */
function calibrationTakeoff(b, { vlosM, v, elevationAt }) {
  const point = calibrationPoint(b)
  if (!point) return { calibrationOnly: true, fromPoint: true }
  const reachM = calibrationReachM(b)
  const wps = b.waypoints
  const transitM = blockWorstTransitM({ point, radiusM: 0 }, wps[0], wps[wps.length - 1])
  /** @type {Partial<BlockBaseInfo>} */
  const out = {
    calibrationOnly: true,
    fromPoint: true,
    takeoff: point,
    worstVlosM: reachM,
    withinVlos: !(reachM > vlosM),
    transitM,
    transitS: transitM / v,
  }
  if (typeof elevationAt !== 'function') return out
  const ground = calibrationGround(b, elevationAt)
  if (ground != null) return { ...out, refElev: ground, refSource: 'calibration' }
  const r = terrainRangeAlong(wps, { elevationAt })
  return {
    ...out,
    baseNoTerrain: true,
    ...(r ? { refElev: r.minM, refSource: 'block-min' } : {}),
  }
}

/**
 * Bases, blocos e voos.
 * @param {object} args
 * @param {any[]|null} args.blocks blocos do plano (id, waypoints, cellRing?)
 * @param {Array<{id: string, label: string, point: number[], radiusM?: number|null}>} [args.bases]
 * @param {Record<string, any>} [args.zones] computeZones
 * @param {Record<string, string>} [args.manual] atribuições manuais (id do bloco → id da base)
 * @param {number} args.vlosM
 * @param {number} [args.defaultRadiusM] raio da zona do equipamento
 * @param {number} [args.speed] m/s, para o tempo de trânsito
 * @param {((lon: number, lat: number) => number|null)|null} [args.elevationAt]
 * @returns {{byBlock: Record<string, BlockBaseInfo>, bases: any[], order: number[],
 *   hasBases: boolean}|null}
 */
export function layoutBlocks({
  blocks,
  bases = [],
  zones = {},
  manual = {},
  vlosM,
  defaultRadiusM = DEFAULT_ZONE_RADIUS_M,
  speed = 10,
  elevationAt = null,
}) {
  if (!Array.isArray(blocks) || blocks.length === 0) return null
  const order = sortedBases(bases)
  const v = speed > 0 ? speed : 10
  const radiusOf = (b) => effectiveRadiusM(b, zones, defaultRadiusM)
  const rings = new Map(blocks.map((b) => [b.id, blockRing(b)]))
  const measured = order.map((b) => ({ id: b.id, point: b.point, radiusM: radiusOf(b) }))
  // os voos fixos (fixedFlights.js) ficam na base de onde se voaram, enquanto a houver
  const pinned = Object.fromEntries(
    blocks
      .filter((b) => b.fixed && measured.some((m) => m.id === b.fixed.base))
      .map((b) => [b.id, b.fixed.base]),
  )
  const free = Object.fromEntries(
    Object.entries(manual ?? {}).filter(([id]) => !blocks.some((b) => b.fixed && `${b.id}` === id)),
  )
  /** @type {Record<string, ReturnType<typeof assignBlocksToBases>[string]>} */
  const assign = order.length
    ? assignBlocksToBases(
        blocks.filter((b) => !b.calibrationOnly).map((b) => ({ id: b.id, ring: rings.get(b.id) })),
        measured,
        { vlosM, radiusM: defaultRadiusM, manual: { ...free, ...pinned } },
      )
    : {}
  // o de calibração vai para a mais próxima, sem contar as atribuições à mão
  const fromPoint = (b) => Boolean(b.calibrationOnly && (b.fromPoint || !order.length))
  for (const b of blocks) {
    if (!b.calibrationOnly || fromPoint(b)) continue
    const own = measured.filter((m) => m.id === pinned[b.id])
    const near = calibrationBase(b.waypoints, own.length ? own : measured, vlosM)
    if (near) assign[b.id] = { ...near, manual: false }
  }

  /** @type {Record<string, BlockBaseInfo>} */
  const byBlock = {}
  for (const b of blocks) {
    const a = assign[b.id]
    const bi = a ? order.findIndex((x) => x.id === a.baseId) : -1
    const base = bi >= 0 ? order[bi] : null
    const info = {
      id: b.id,
      baseId: base?.id ?? null,
      baseLabel: base?.label ?? null,
      baseIndex: bi,
      color: base ? baseColor(bi) : null,
      manual: Boolean(a?.manual) && !b.fixed,
      worstVlosM: a ? a.worstVlosM : null,
      withinVlos: a ? a.withinVlos : true,
      transitM: null,
      // sem base, o trânsito que a divisão estimou (selfTransitS)
      transitS: Number.isFinite(b.selfTransitS) ? b.selfTransitS : 0,
      refElev: null,
      refSource: null,
      baseNoTerrain: false,
      flight: 0,
      flightLabel: '',
      ...(b.calibrationOnly ? { calibrationOnly: true } : {}),
      ...(fromPoint(b) ? calibrationTakeoff(b, { vlosM, v, elevationAt }) : {}),
    }
    // (a cor distingue os voos por base: sem bases, cada um tem a sua no mapa)
    if (fromPoint(b) && order.length) info.color = CALIBRATION_COLOR
    if (base) {
      const wps = b.waypoints ?? []
      if (wps.length > 0) {
        info.transitM = blockWorstTransitM(
          { point: base.point, radiusM: radiusOf(base) },
          wps[0],
          wps[wps.length - 1],
        )
        info.transitS = info.transitM / v
      }
      const z = zones?.[base.id]
      if (z && !z.error) {
        info.refElev = z.refElev
        info.refSource = 'zone'
      } else if (z?.error && typeof elevationAt === 'function') {
        // base fora do relevo: a mínima debaixo do próprio bloco (o lado
        // seguro para o bloco), e o preflight bloqueia
        info.baseNoTerrain = true
        const r = terrainRangeAlong(wps, { elevationAt })
        if (r) {
          info.refElev = r.minM
          info.refSource = 'block-min'
        }
      }
    }
    byBlock[b.id] = info
  }

  // numeração: base a base pela ordem dos rótulos, dentro de cada uma pela
  // ordem do mosaico (ids); os sem base (não acontece com bases) no fim. O voo só
  // com a figura de calibração que não é de nenhuma é o primeiro
  const ids = blocks.map((b) => b.id).sort((x, y) => x - y)
  const flightOrder = []
  // um voo fixo tem o seu número e o seu rótulo, que os outros saltam
  const fixed = new Map(blocks.filter((b) => b.fixed).map((b) => [b.id, b.fixed]))
  const taken = new Set([...fixed.values()].map((f) => f.n))
  let last = 0
  /** @param {number} id @param {string} prefix */
  const number = (id, prefix) => {
    const own = fixed.get(id)
    if (!own)
      do last += 1
      while (taken.has(last))
    byBlock[id].flight = own?.n ?? last
    byBlock[id].flightLabel = own?.label ?? `${prefix}${last}`
    flightOrder.push(id)
  }
  for (const id of order.length ? ids.filter((x) => byBlock[x].fromPoint) : [])
    number(id, `${CALIBRATION_LABEL}-`)
  // #105: a base do voo que leva a manobra de calibração é a primeira, para
  // a manobra ficar à cabeça do primeiro voo que se voa
  const calBaseId = byBlock[blocks.find((b) => b.calibration)?.id]?.baseId ?? null
  const numbering = [...order].sort(
    (a, b) => Number(b.id === calBaseId) - Number(a.id === calBaseId),
  )
  for (const base of numbering) {
    for (const id of ids.filter((x) => byBlock[x].baseId === base.id)) number(id, `${base.label}-`)
  }
  const summaries = order.map((base, i) => {
    const mine = ids.filter((id) => byBlock[id].baseId === base.id)
    const z = zones?.[base.id] ?? null
    return {
      id: base.id,
      label: base.label,
      index: i,
      color: baseColor(i),
      point: base.point,
      zone: z && !z.error ? z : null,
      noTerrain: Boolean(z?.error),
      requestedRadiusM: Number.isFinite(base.radiusM) ? base.radiusM : defaultRadiusM,
      radiusM: radiusOf(base),
      blockIds: mine,
      flights: mine.map((id) => byBlock[id].flightLabel),
    }
  })
  for (const id of ids) {
    if (byBlock[id].flight > 0) continue
    number(id, order.length ? '?-' : '')
  }
  if (fixed.size) flightOrder.sort((a, b) => byBlock[a].flight - byBlock[b].flight)
  return { byBlock, bases: summaries, order: flightOrder, hasBases: order.length > 0 }
}

/**
 * A disposição com o alcance visual medido também na rota que se exporta
 * (flownRoutes): o contorno de uma zona a não sobrevoar afasta o voo da sua base, e a
 * disposição faz-se antes de haver alturas (#264). Com o contorno do trânsito na rota
 * (transitDetour.js), a deslocação é só a que fica fora dela. A base de cada voo não muda.
 * @template {ReturnType<typeof layoutBlocks>} T
 * @param {T} layout
 * @param {Array<{id: number, waypoints: number[][],
 *   transit?: {transitM: number, transitS: number}|null}>|null|undefined} flights
 * @param {number} vlosM
 * @returns {T} a mesma, se nenhum voo sai do que já se tinha medido
 */
export function withFlownSight(layout, flights, vlosM) {
  if (!layout || !flights) return layout
  const zones = new Map(layout.bases.map((b) => [b.id, { point: b.point, radiusM: b.radiusM }]))
  /** @type {Record<string, BlockBaseInfo>} */
  const wider = {}
  for (const { id, waypoints, transit } of flights) {
    let info = layout.byBlock[id]
    // (o de calibração que descola do seu ponto só muda com o contorno do trânsito)
    const own = transit && info?.takeoff ? { point: info.takeoff, radiusM: 0 } : null
    const zone = zones.get(info?.baseId) ?? own
    if (!zone) continue
    if (transit) {
      info = { ...info, transitM: transit.transitM, transitS: transit.transitS }
      wider[id] = info
    }
    const worstVlosM = blockWorstVlosM(zone, waypoints)
    if (worstVlosM > info.worstVlosM + ZONE_EPS_M)
      wider[id] = {
        ...info,
        worstVlosM,
        withinVlos: worstVlosM <= vlosM + ZONE_EPS_M,
        // as linhas viam-se inteiras: é o contorno que sai do alcance
        detourOnly: info.withinVlos,
      }
  }
  if (!Object.keys(wider).length) return layout
  return { ...layout, byBlock: { ...layout.byBlock, ...wider } }
}

/**
 * Lista das bases para o painel e o mapa, pela ordem dos rótulos: zona
 * (raio efectivo e pedido, reduzida e porquê, cota de referência, ganho
 * máximo "voo entre 0 e +ganho m acima do planeado") e os voos de cada uma
 * (de layoutBlocks, quando há blocos). `leaves`: os voos do separador aberto que saem
 * dela (`takeoffs`, takeoffBases.js), também os de uma rota só.
 */
export function summarizeBases({
  bases,
  zones = {},
  layout = null,
  defaultRadiusM = DEFAULT_ZONE_RADIUS_M,
  takeoffs = [],
}) {
  return sortedBases(bases).map((b, i) => {
    const z = zones?.[b.id]
    const ok = z && !z.error ? z : null
    const fromLayout = layout?.bases?.find((x) => x.id === b.id)
    const requested = Number.isFinite(b.radiusM) ? b.radiusM : defaultRadiusM
    return {
      id: b.id,
      label: b.label,
      index: i,
      color: baseColor(i),
      point: b.point,
      customRadius: Number.isFinite(b.radiusM),
      requestedRadiusM: requested,
      radiusM: ok ? ok.radiusM : requested,
      reduced: Boolean(ok?.reduced),
      cause: ok?.cause ?? null,
      refElev: ok ? ok.refElev : null,
      gainM: ok ? ok.gainM : null,
      noTerrain: Boolean(z?.error),
      blockIds: fromLayout?.blockIds ?? [],
      flights: fromLayout?.flights ?? [],
      leaves: takeoffs.filter((f) => f.baseId === b.id).map((f) => f.label),
    }
  })
}

/**
 * Cotas de referência por bloco (pela ordem de `blocks`) e a comum, para o
 * seguimento de terreno, o 3D, o perfil e a folga ao solo. Sem bases, ou
 * sem relevo, devolve null (fica a referência única de sempre). Sem bases, um voo
 * só com a figura de calibração tem na mesma a sua: os outros ficam a null e a
 * comum também, que é então a de referência da área (areaReference).
 * @returns {{refs: (number|null)[], common: number|null}|null}
 */
export function blockReferences(blocks, layout) {
  if (!layout || !Array.isArray(blocks) || blocks.length === 0) return null
  const refs = blocks.map((b) => {
    const r = layout.byBlock[b.id]?.refElev
    return Number.isFinite(r) ? r : null
  })
  const finite = refs.filter((r) => r !== null)
  if (finite.length === 0) return null
  return { refs, common: layout.hasBases ? Math.min(...finite) : null }
}

/**
 * Rota de visualização e verificação dos blocos com cotas de referência
 * próprias: os waypoints de todos os blocos com a altura exprimida na cota
 * comum (`h + refBloco − comum`, a mesma altitude absoluta), e `breaks`, os
 * índices onde começa um bloco — o troço que lá chega não se voa (cada bloco
 * descola da sua base), e a folga, a subida e os segmentos não o contam.
 * @param {any[]} blocks blocos (ou blocks3 do seguimento de terreno)
 * @param {{refs: (number|null)[], common: number}} refs blockReferences
 * @param {number} altitude altura dos waypoints sem altura própria
 * @returns {{waypoints: number[][], breaks: number[], perWaypoint: any[]|null}}
 */
export function blocksViewRoute(blocks, refs, altitude) {
  const waypoints = []
  const breaks = []
  // acções por waypoint de cada bloco (foto por waypoint), nos índices da rota
  const perWaypoint = []
  let anyAction = false
  blocks.forEach((b, i) => {
    const r = refs.refs[i]
    const dh = Number.isFinite(r) ? r - refs.common : 0
    if (waypoints.length > 0) breaks.push(waypoints.length)
    const offset = waypoints.length
    ;(b.waypoints ?? []).forEach((w, k) => {
      const h = Number.isFinite(w[2]) ? w[2] : altitude
      waypoints.push([w[0], w[1], h + dh])
      const pw = b.perWaypoint?.[k]
      if (pw) {
        perWaypoint[offset + k] = pw
        anyAction = true
      }
    })
  })
  return { waypoints, breaks, perWaypoint: anyAction ? perWaypoint : null }
}

/** Há um sítio de onde o voo se vê inteiro, com a zona de descolagem à volta? */
const fitsInSight = (block, vlosM, radiusM) =>
  enclosingRadius(blockRing(block)) + radiusM <= vlosM + ZONE_EPS_M

/**
 * Blocos para a proposta de bases: os que ainda não têm uma base que os
 * veja inteiros (as bases do operador não se mexem, e um bloco atribuído à
 * mão fica com a sua). Um bloco que uma proposta anterior deu a uma base que já não o
 * vê, porque os blocos mudaram entretanto, conta como os que não têm nenhuma, se de
 * algum sítio se vir inteiro (#262). O voo só com a figura de calibração não conta:
 * vai da base que houver, e o preflight avisa se nenhuma o vê.
 * @param {{blocks: any[]|null, bases?: any[], zones?: Record<string, any>,
 *   manual?: Record<string, string>, vlosM: number, defaultRadiusM?: number}} args
 * @returns {any[]}
 */
export function proposalTargets({
  blocks,
  bases = [],
  zones = {},
  manual = {},
  vlosM,
  defaultRadiusM = DEFAULT_ZONE_RADIUS_M,
}) {
  if (!Array.isArray(blocks) || blocks.length === 0 || !(vlosM > 0)) return []
  const current = layoutBlocks({ blocks, bases, zones, manual, vlosM, defaultRadiusM })
  const proposed = new Set((bases ?? []).filter((b) => b.proposed).map((b) => b.id))
  const visible = (b) => fitsInSight(b, vlosM, defaultRadiusM)
  return blocks.filter((b) => {
    const e = current?.byBlock[b.id]
    if (b.calibrationOnly) return false
    if (!e?.baseId) return true
    if (e.withinVlos) return false
    return !e.manual || (proposed.has(e.baseId) && visible(b))
  })
}

/**
 * @typedef {object} ProposalOutcome
 * @property {any[]} bases            as do operador, mais as propostas
 * @property {Record<string, string>} blockBase atribuições (as manuais e as das propostas)
 * @property {number} added           bases propostas
 * @property {number} outOfVlos       voos maiores do que a distância VLOS: nenhuma base os vê
 *   inteiros, e não se criam bases para eles (é a divisão que se muda)
 * @property {number} assignedFar     voos que cabem, mas atribuídos à mão a uma base que não os vê
 * @property {number} poorSites       das bases novas, as que ficam num sítio que algum dos seus blocos não aceita
 *   (rádio livre em menos de SITE_RADIO_OK_FRAC do bloco): o melhor que havia
 * @property {{max: number, labels: string[]}|null} overLimit bases que ficam com mais voos do
 *   que o máximo: as do operador que já os tinham, porque a proposta não lhes tira blocos
 * @property {ReturnType<typeof proposalNotes>['idle']} idle rótulos das bases do operador que
 *   ficam sem voos: as novas vêem-nos de mais perto, e as dele não se tiram sem ele
 * @property {ReturnType<typeof proposalNotes>['near']} near pares de bases perto uma da outra
 * @property {number} [reassigned]    com relevo e bases (baseSites.js): voos com aviso de vista
 *   ou de rádio que passaram para outra base já marcada, que os vê sem ele (#269)
 * @property {number} [stillWarned]   idem: voos que continuam com esse aviso
 * @property {number} [replaced]      bases da proposta anterior que se largaram (baseProposal.js)
 */

/**
 * As bases com mais voos do que o máximo por base, ou null (também sem máximo).
 * @param {{bases: any[]}|null} layout layoutBlocks
 * @param {number} max 0 = sem limite
 */
export function basesOverLimit(layout, max) {
  if (!(max > 0)) return null
  const labels = (layout?.bases ?? []).filter((b) => b.blockIds.length > max).map((b) => b.label)
  return labels.length ? { max, labels } : null
}

/**
 * As bases propostas, com cada bloco na que o vê de mais perto (o pior caso da zona, a
 * medida da atribuição automática), das que o podem servir; a que ficar sem nenhum sai.
 * @param {import('./takeoffZones.js').ProposedBase[]} proposal
 * @param {Map<any, any>} blockOf
 * @param {(point: number[]) => number} radiusOf raio efectivo da zona de cada sítio
 */
function nearestProposal(proposal, blockOf, radiusOf) {
  const sites = proposal.map((p) => ({
    p,
    base: { point: p.point, radiusM: radiusOf(p.point) },
    sees: new Set(p.sees ?? []),
    /** @type {any[]} */
    blockIds: [],
  }))
  for (const own of sites)
    for (const id of own.p.blockIds) {
      const block = blockOf.get(id)
      let best = own
      if (block) {
        const ring = blockRing(block)
        const far = (s) => blockWorstVlosM(s.base, ring)
        for (const s of sites) if (s.sees.has(id) && far(s) < far(best)) best = s
      }
      best.blockIds.push(id)
    }
  return sites.filter((s) => s.blockIds.length).map((s) => ({ ...s.p, blockIds: s.blockIds }))
}

/** Duas bases a menos disto do alcance visual estão perto: a proposta diz porque são duas. */
const NEAR_BASES_FRAC = 0.35

/**
 * O que dizer das bases com a proposta feita: as do operador que ficam sem voos (`idle`), e
 * os pares perto um do outro com uma base nova (`near`), com `alone`, a base do par que
 * alcança sozinha os voos das duas, pela distância.
 * @param {{layout: any, blocks: any[], had: Set<string>, vlosM: number}} o `had`: as que já
 *   estavam marcadas
 * @returns {{idle: string[], near: Array<{a: string, b: string, m: number, alone: string|null,
 *   had: boolean}>}} `had`: a que `alone` dispensa já estava marcada
 */
export function proposalNotes({ layout, blocks, had, vlosM }) {
  const bases = layout?.bases ?? []
  if (!bases.some((b) => !had.has(b.id))) return { idle: [], near: [] }
  const ringOf = new Map((blocks ?? []).map((b) => [b.id, blockRing(b)]))
  const sees = (b, ids) =>
    ids.every((id) => blockWorstVlosM(b, ringOf.get(id)) <= vlosM + ZONE_EPS_M)
  const near = []
  bases.forEach((a, i) => {
    for (const b of bases.slice(i + 1)) {
      if ((had.has(a.id) && had.has(b.id)) || !a.blockIds.length || !b.blockIds.length) continue
      const m = distanceM(a.point, b.point)
      if (m > NEAR_BASES_FRAC * vlosM) continue
      // a nova, se puder ser: é a que dispensa a que já lá estava
      const pair = had.has(a.id) ? [b, a] : [a, b]
      const alone = pair.find((x) => sees(x, x === a ? b.blockIds : a.blockIds)) ?? null
      const spare = alone && (alone === a ? b : a)
      near.push({
        a: a.label,
        b: b.label,
        m,
        alone: alone?.label ?? null,
        had: Boolean(spare && had.has(spare.id)),
      })
    }
  })
  return {
    idle: bases.filter((b) => had.has(b.id) && !b.blockIds.length).map((b) => b.label),
    near,
  }
}

/**
 * As bases propostas (proposeBases) juntas às do operador: recebem os
 * primeiros rótulos livres pela ordem do mosaico (a do primeiro bloco que
 * servem), e os seus blocos ficam com elas.
 *
 * Sem máximo, cada bloco vai para a que o vê de mais perto, das que o podem servir
 * (nearestProposal): a gulosa escolhe os sítios, e dava os blocos ao primeiro que os
 * cobria, mais longe do que outro escolhido depois. Só fica atribuído à mão o que a
 * atribuição automática daria a outra base; os outros continuam automáticos, e seguem
 * as bases quando o operador as arrasta.
 *
 * Com um máximo de voos por base, os blocos que uma base do operador já via
 * ficam nela (#202): os mais perto de uma base nova passavam para ela, por
 * cima do máximo. Só se atribuem à mão os que mudariam; os outros continuam
 * automáticos.
 * @param {{bases?: any[], manual?: Record<string, string>,
 *   proposal: import('./takeoffZones.js').ProposedBase[], blocks?: any[]|null,
 *   zones?: Record<string, any>, vlosM?: number, defaultRadiusM?: number,
 *   maxBlocksPerBase?: number, elevationAt?: ((lon: number, lat: number) => number|null)|null,
 *   maxReliefM?: number}} args `elevationAt`, `maxReliefM`: para as zonas das bases novas
 * @returns {ProposalOutcome}
 */
export function applyProposal({
  bases = [],
  manual = {},
  proposal,
  blocks = null,
  zones = {},
  vlosM = 0,
  defaultRadiusM = DEFAULT_ZONE_RADIUS_M,
  maxBlocksPerBase = 0,
  elevationAt = null,
  maxReliefM,
}) {
  const capped = maxBlocksPerBase > 0
  // para um voo que de nenhum sítio se vê inteiro, uma base no centro não resolvia nada
  const useful = (proposal ?? []).filter((p) => !p.outOfVlos)
  const zoneRadiusOf = (point) => {
    const z = elevationAt
      ? computeZones([{ id: 'p', point }], { elevationAt, radiusM: defaultRadiusM, maxReliefM }).p
      : null
    return z && !z.error ? z.radiusM : defaultRadiusM
  }
  const list = capped
    ? useful
    : nearestProposal(useful, new Map((blocks ?? []).map((b) => [b.id, b])), zoneRadiusOf)
  list.sort((a, b) => Math.min(...a.blockIds) - Math.min(...b.blockIds))
  let next = bases ?? []
  const map = { ...(manual ?? {}) }
  for (const p of list) {
    const res = addBase(next, p.point)
    if (!res.base) continue
    next = res.bases.map((b) => (b === res.base ? { ...b, proposed: true } : b))
    for (const id of p.blockIds) map[String(id)] = res.base.id
  }
  let overLimit = null
  const mine = new Set((bases ?? []).map((b) => b.id))
  const added = next.filter((b) => !mine.has(b.id))
  const at = (list, own, zoneOf) =>
    layoutBlocks({
      blocks,
      bases: list,
      zones: zoneOf,
      manual: own,
      vlosM,
      defaultRadiusM,
    })
  const all = {
    ...zones,
    ...computeZones(added, { elevationAt, radiusM: defaultRadiusM, maxReliefM }),
  }
  // o que a atribuição automática já dá não se atribui à mão
  if (!capped && blocks?.length && added.length) {
    const auto = at(next, manual ?? {}, all)
    for (const { id } of blocks)
      if (manual?.[String(id)] == null && map[String(id)] === auto?.byBlock[id]?.baseId)
        delete map[String(id)]
  }
  if (capped && blocks?.length) {
    const before = at(bases ?? [], manual ?? {}, zones)
    const after = at(next, map, all)
    for (const { id, calibrationOnly } of blocks) {
      // (o de calibração não se atribui à mão)
      if (calibrationOnly) continue
      const was = before?.byBlock[id]
      if (!was?.baseId || !was.withinVlos || map[String(id)] != null) continue
      if (after?.byBlock[id].baseId !== was.baseId) map[String(id)] = was.baseId
    }
    overLimit = basesOverLimit(at(next, map, all), maxBlocksPerBase)
  }
  const layout = blocks?.length ? at(next, map, all) : null
  const unseen = (blocks ?? []).filter((b) => {
    const e = layout?.byBlock[b.id]
    return !b.calibrationOnly && !(e?.baseId && e.withinVlos)
  })
  const tooBig = unseen.filter((b) => !fitsInSight(b, vlosM, defaultRadiusM)).length
  return {
    overLimit,
    ...proposalNotes({ layout, blocks, had: mine, vlosM }),
    bases: next,
    blockBase: map,
    added: list.length,
    outOfVlos: tooBig,
    assignedFar: next.length ? unseen.length - tooBig : 0,
    poorSites: list.filter((p) => !p.siteOk).length,
  }
}

/**
 * Proposta de bases para os blocos que ainda não têm uma base que os veja
 * inteiros (proposalTargets), num só passo e sem relevo: a cobertura de
 * proposeBases e applyProposal. Com relevo a aplicação usa a corrida em
 * fatias de baseSites.js (createBaseProposalRun), que acrescenta os altos do
 * relevo aos candidatos e escolhe pelo rádio, pela vista, pela cota e pelo
 * desnível; `site` e `extraPoints` passam a proposeBases tal como vêm.
 * @returns {ProposalOutcome}
 */
export function proposeMoreBases({
  blocks,
  bases = [],
  zones = {},
  manual = {},
  vlosM,
  defaultRadiusM = DEFAULT_ZONE_RADIUS_M,
  maxBlocksPerBase = 0,
  site = null,
  extraPoints = [],
  elevationAt = null,
  maxReliefM,
}) {
  const apply = (proposal) =>
    applyProposal({
      bases,
      manual,
      proposal,
      blocks,
      zones,
      vlosM,
      defaultRadiusM,
      maxBlocksPerBase,
      elevationAt,
      maxReliefM,
    })
  const targets = proposalTargets({ blocks, bases, zones, manual, vlosM, defaultRadiusM })
  if (targets.length === 0) return apply([])
  const proposal = proposeBases(
    targets.map((b) => ({ id: b.id, ring: blockRing(b) })),
    {
      vlosM,
      radiusM: defaultRadiusM,
      maxBlocksPerBase: maxBlocksPerBase > 0 ? maxBlocksPerBase : Infinity,
      site,
      extraPoints,
    },
  )
  return apply(proposal)
}

/**
 * Lado do quadrado por bateria com bases por bloco. O lado não pode depender
 * de onde estão as bases (mover uma base refazia o mosaico e perdia as
 * células desactivadas e as atribuições): dimensiona-se para uma base num
 * CANTO do bloco, com a zona: trânsito (2·raio + (1+√2)·L)/v, a soma das
 * distâncias do pior canto ao primeiro e ao último waypoint. Uma base no
 * bordo ou dentro do bloco cabe sempre; com uma mais longe, a «Bateria» deixa mais
 * folga em cada voo (withAutoSlack), e o que ainda não couber vai ao preflight, bloco
 * a bloco, com o trânsito real (blockWorstTransitM).
 *
 * É o maior L, à dezena, com L ≤ squareSideForBattery(trânsito(L)).
 * @param {Parameters<typeof squareSideForBattery>[0]} opts os de squareSideForBattery, sem transitS
 * @param {{zoneRadiusM?: number}} [zone]
 * @returns {{side: number, transitS: number}}
 */
export function squareSideWithBaseTransit(opts, { zoneRadiusM = DEFAULT_ZONE_RADIUS_M } = {}) {
  const v = opts.speed > 0 ? opts.speed : 10
  const r = Number.isFinite(zoneRadiusM) && zoneRadiusM > 0 ? zoneRadiusM : 0
  const allowance = (L) => (2 * r + CORNER_TRANSIT_FACTOR * L) / v
  let L = squareSideForBattery({ ...opts, transitS: 0 })
  while (L > MIN_SIDE_M && squareSideForBattery({ ...opts, transitS: allowance(L) }) < L)
    L -= SIDE_STEP_M
  return { side: L, transitS: allowance(L) }
}

/**
 * Teste "cabe numa bateria" para as tiras que o mosaico funde num vizinho
 * (buildSquareMosaic, `fits`): o mesmo modelo de squareSideForBattery, para
 * uma célula de área A e extensão W (a maior das duas, ao longo e através
 * das faixas): passagens·(A·a + W·b + viragem) + trânsito(W) ≤ útil.
 * @returns {(ring: number[][], areaM2: number) => boolean}
 */
export function cellFitsBattery({
  usableS,
  spacingM,
  speed,
  passes = 1,
  stopEveryM = 0,
  lineAngleDeg = 0,
  zoneRadiusM = DEFAULT_ZONE_RADIUS_M,
  // o que a célula voa além do seu contorno (squareSideForBattery)
  overshootM = 0,
  tieLine = false,
  bufferPct = 0,
  bufferM = null,
  // magnetómetro: linhas de controlo, mudança de linha medida e tempo fixo
  tieEveryM = null,
  lineChangeS = null,
  fixedS = 0,
  // a célula com a margem só do lado do contorno (cellWithMargin), em vez da
  // margem igual à volta de um quadrado
  grown = null,
}) {
  const v = speed > 0 ? speed : 10
  const q = cellTimeCoeffs({
    speed,
    spacingM,
    stopEveryM,
    overshootM,
    tieLine,
    tieEveryM,
    lineChangeS,
  })
  const fixed = Number.isFinite(fixedS) && fixedS > 0 ? fixedS : 0
  const bM = Number.isFinite(bufferM) && bufferM > 0 ? bufferM : null
  const f = 1 + (Number.isFinite(bufferPct) && bufferPct > 0 ? bufferPct : 0) / 100
  const th = (lineAngleDeg * Math.PI) / 180
  const r = Number.isFinite(zoneRadiusM) && zoneRadiusM > 0 ? zoneRadiusM : 0
  const k = Math.max(1, passes)
  return (ring, areaM2) => {
    if (!(usableS > 0)) return true
    if (!Array.isArray(ring) || ring.length < 3) return false
    const lat0 = ring[0][1]
    const mLon = metersPerDegLonSafe(lat0)
    // com `grown`, a célula com a margem que leva de facto
    const own = grown?.(ring, areaM2) ?? null
    let [minU, maxU, minV, maxV] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const p of own?.points ?? ring) {
      const x = p[0] * mLon
      const y = p[1] * M_PER_DEG_LAT
      // u ao longo das faixas (azimute th), w através delas
      const u = x * Math.sin(th) + y * Math.cos(th)
      const w = x * Math.cos(th) - y * Math.sin(th)
      minU = Math.min(minU, u)
      maxU = Math.max(maxU, u)
      minV = Math.min(minV, w)
      maxV = Math.max(maxV, w)
    }
    const time = (A, W) =>
      k * (A * q.a + W * q.b + q.c) +
      (A * q.ta + W * q.tb + q.tc) +
      (2 * r + CORNER_TRANSIT_FACTOR * W) / v +
      fixed
    const W0 = Math.max(maxU - minU, maxV - minV)
    if (own) return time(own.areaM2, W0) <= usableS
    // com margem, a célula voada é a alargada
    const W = bM != null ? W0 + 2 * bM : W0 * f
    const A = bM != null ? (Math.sqrt(areaM2) + 2 * bM) ** 2 : areaM2 * f * f
    return time(A, W) <= usableS
  }
}

/**
 * Chave da disposição dos blocos: muda quando o mosaico, a grelha ou o corte
 * mudam (as atribuições manuais deixam de valer), e não muda ao desactivar
 * uma célula. Mover uma base só a muda quando muda a folga automática da «Bateria».
 * O voo só com a figura leva um «c»: com ela a passar a um voo seu, os números dos
 * outros mudam, e podiam começar todos nos mesmos pontos de antes (#268).
 * @param {{tiles?: number[][][]|null, gridCells?: number[][][]|null, blocks?: any[]|null}} src
 */
export function blockLayoutKey({ tiles = null, gridCells = null, blocks = null }) {
  const pt = (p) => (isPoint(p) ? `${p[0].toFixed(5)},${p[1].toFixed(5)}` : '-')
  if (Array.isArray(tiles) && tiles.length)
    return `t${tiles.length}:${tiles.map((r) => pt(r[0])).join(';')}`
  if (Array.isArray(gridCells) && gridCells.length)
    return `g${gridCells.length}:${gridCells.map((r) => pt(r[0])).join(';')}`
  if (Array.isArray(blocks) && blocks.length)
    return `s${blocks.length}:${blocks.map((b) => pt(b.lines?.[0]?.[0]) + (b.calibrationOnly ? 'c' : '')).join(';')}`
  return ''
}

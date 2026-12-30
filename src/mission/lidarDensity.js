/**
 * A densidade de pontos de uma missão de LiDAR, com as linhas que o plano tem: a mesma conta
 * para o painel, o relatório, o motor (planMissionFromProject), a densidade pretendida e o
 * corredor. As fórmulas estão em utils/geo/sensor.js. Lógica pura, sem React.
 */
import {
  lidarDensityOverTerrain,
  lidarPasses,
  lidarPointDensity,
  workingPrr,
} from '../utils/geo.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import { insideAt } from './lidarCoverage.js'
import { EDGE_LEFT_WARN_FRAC, FEWEST_LINES_FRAC, GAP_MIN_WIDTH_M } from './limits/lidar.js'

/** @typedef {import('../utils/geo/sensor.js').Swept} Swept */
/** @typedef {{w: number, from: number, to: number}} Row */

/** Cortes em que se mede o que as faixas varrem dentro da área. */
const STATIONS = 400

/** Uma grelha nos seus cortes: o chão varrido, o da área, e o que tem cada número de linhas. */
function sweptGrid(rows, areas, halfM, spacingM) {
  const us = areas.flatMap(({ ring }) => ring.map((p) => p[0]))
  const uMin = Math.min(...us)
  const du = (Math.max(...us) - uMin) / STATIONS
  /** @type {Array<Array<{w: number, part: number}>>} */
  const cuts = Array.from({ length: STATIONS }, () => [])
  for (const r of [...rows].sort((a, b) => a.w - b.w)) {
    const [from, to] = [(r.from - uMin) / du, (r.to - uMin) / du]
    for (let k = Math.max(0, Math.floor(from)); k < Math.min(STATIONS, to); k++)
      cuts[k].push({ w: r.w, part: Math.min(to, k + 1) - Math.max(from, k) })
  }
  let areaM2 = 0
  let sweptM2 = 0
  let bareM2 = 0
  /** @type {Map<number, number>} */
  const ground = new Map()
  cuts.forEach((lines, k) => {
    for (const [a, b] of insideAt(areas, uMin + (k + 0.5) * du)) {
      areaM2 += (b - a) * du
      for (const { w, part } of lines)
        sweptM2 += Math.max(0, Math.min(b, w + halfM) - Math.max(a, w - halfM)) * part * du
      const ws = lines.filter((r) => r.part >= 0.5).map((r) => r.w)
      bareM2 += bareM(ws, [a, b], halfM) * du
      const n = abreast(ws, [a, b], halfM, spacingM)
      if (n > 0) ground.set(n, (ground.get(n) ?? 0) + (b - a) * du)
    }
  })
  // com tanto por varrer como o que o preflight avisa, há sítios sem uma única faixa
  const bare = bareM2 >= EDGE_LEFT_WARN_FRAC * areaM2
  return { areaM2, sweptM2, lines: bare ? 0 : fewestAbreast(ground) }
}

/** O que nenhuma das linhas `ws`, por ordem, varre de um corte de `a` a `b` (m). */
function bareM(ws, [a, b], halfM) {
  let left = 0
  let at = a
  for (const w of ws) {
    left += Math.max(0, Math.min(b, w - halfM) - at)
    at = Math.max(at, w + halfM)
  }
  return left + Math.max(0, b - at)
}

/**
 * As linhas lado a lado num corte da área, de `a` a `b`. Mais estreito do que a faixa, não tem
 * chão longe da orla: contam-se as que lá passam em todo o lado. A menos de meio espaçamento é a
 * mesma passagem: a nadir, a fiada de amarração, os blocos que se sobrepõem na margem.
 * @param {number[]} ws por ordem
 */
function abreast(ws, [a, b], halfM, spacingM) {
  const rows = []
  for (const w of ws) if (!rows.length || w - rows[rows.length - 1] > spacingM / 2) rows.push(w)
  const own = rows.filter((w) => w >= a && w <= b).length
  if (own === 0 || b - a > 2 * halfM) return own
  return passesEverywhere(rows, [a, b], halfM)
}

/** Quantas das linhas `rows` varrem todo o corte de `a` a `b`: as do sítio que menos tem. */
function passesEverywhere(rows, [a, b], halfM) {
  const reachM = halfM + GAP_MIN_WIDTH_M / 2
  const at = [a, b, ...rows.flatMap((w) => [w - reachM - 1e-6, w + reachM + 1e-6])]
  const passes = at
    .filter((x) => x >= a && x <= b)
    .map((x) => rows.filter((w) => Math.abs(w - x) <= reachM).length)
  return Math.max(1, Math.min(...passes))
}

/**
 * As linhas que vão lado a lado no sítio que menos tem: um braço ou uma tira de viés com uma só
 * linha contam, o bico onde a área acaba (FEWEST_LINES_FRAC) não.
 */
function fewestAbreast(ground) {
  const counts = [...ground.keys()].sort((a, b) => a - b)
  let left = FEWEST_LINES_FRAC * [...ground.values()].reduce((s, m2) => s + m2, 0)
  return counts.find((n) => (left -= ground.get(n)) < 0) ?? 1
}

/**
 * O que as linhas de um plano varrem da área: quantas faixas passam em média em cada ponto dela
 * (a soma de faixa ∩ área, a dividir pela área) e, por grelha, as linhas lado a lado onde são
 * menos, pela ordem das passagens (lidarPasses): a primeira, a cruzada e a nadir, igual à
 * primeira. Só conta o troço gravado (recordedTrimM). null sem linhas ou sem área.
 * @param {{lines?: number[][][]}|null|undefined} plan
 * @param {{params: any, spacingM: number, acrossM: number|null, trimM?: number,
 *   areas?: Array<{ring: number[][], holes?: number[][][]|null}>|null}} o
 * @returns {Swept|null}
 */
export function sweptByPlan(plan, { params, spacingM, acrossM, areas, trimM = 0 }) {
  if (!plan?.lines?.length || !areas?.length || !(spacingM > 0) || !(acrossM > 0)) return null
  const [lon0, lat0] = plan.lines[0][0]
  const kx = metersPerDegLon(lat0)
  const rad = ((params.angle ?? 0) * Math.PI) / 180
  const [sin, cos] = [Math.sin(rad), Math.cos(rad)]
  // ao longo das linhas da primeira grelha, e na perpendicular
  /** @param {number[]} p */
  const toUW = ([lon, lat]) => {
    const [x, y] = [(lon - lon0) * kx, (lat - lat0) * M_PER_DEG_LAT]
    return [x * sin + y * cos, x * cos - y * sin]
  }
  /** @type {Row[][]} */
  const grids = [[], []]
  for (const line of plan.lines) {
    const [a, b] = [toUW(line[0]), toUW(line[line.length - 1])]
    const cross = Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1]) ? 1 : 0
    const [u, w] = cross ? [1, 0] : [0, 1]
    const [from, to] = [Math.min(a[u], b[u]) + trimM, Math.max(a[u], b[u]) - trimM]
    if (to > from) grids[cross].push({ w: (a[w] + b[w]) / 2, from, to })
  }
  const measured = grids.map((rows, cross) => {
    if (!rows.length) return null
    const own = (r) => r.map((p) => (cross ? toUW(p).reverse() : toUW(p)))
    const zones = areas.map(({ ring, holes }) => ({
      ring: own(ring),
      holes: (holes ?? []).map(own),
    }))
    return sweptGrid(rows, zones, acrossM / 2, spacingM)
  })
  const [first, second] = measured
  if (!first?.areaM2) return null
  return {
    mean: measured.reduce((s, g) => s + (g?.areaM2 ? g.sweptM2 / g.areaM2 : 0), 0),
    lines: [first, second ?? first, first].slice(0, lidarPasses(params)).map((g) => g.lines),
  }
}

/**
 * A densidade de uma missão de área; null sem LiDAR de taxa conhecida.
 * @param {{payload: any, speed: number, acrossM: number|null, spacingM: number, params: any,
 *   plan?: any, areas?: any[]|null, trimM?: number, swathM?: number[]|null}} o `plan`: o que se
 *   voa, sobre `areas` e sem os `trimM` das pontas (sem eles, linhas de sobra); `swathM`: as
 *   faixas medidas no relevo (lidarCoverage)
 */
export function areaDensity({
  payload,
  speed,
  acrossM,
  spacingM,
  params,
  plan = null,
  areas = null,
  trimM = 0,
  swathM = null,
}) {
  const o = {
    prr: workingPrr(payload),
    speed,
    spacingM,
    passes: lidarPasses(params),
    minimumShare: payload?.minimumShare,
    swept: sweptByPlan(plan, { params, spacingM, acrossM, areas, trimM }),
  }
  const nominal = lidarPointDensity({ ...o, swathM: acrossM })
  return nominal && lidarDensityOverTerrain(nominal, { ...o, swathM })
}

/**
 * O mesmo num corredor: as passagens voadas (sem as que a curvatura tirou), cada uma com a parte
 * da faixa que cai na largura do corredor.
 */
function sweptByCorridor({ offsets, droppedOffsets = [], coveredWidthM }, acrossM) {
  const flown = offsets.filter((o) => !droppedOffsets.includes(o))
  const [half, edge] = [acrossM / 2, coveredWidthM / 2]
  const inside = (o) => Math.max(0, Math.min(edge, o + half) - Math.max(-edge, o - half))
  return {
    mean: flown.reduce((s, o) => s + inside(o), 0) / coveredWidthM,
    // a berma conta: em toda a extensão do corredor, as tiras de fora levam menos faixas
    lines: [passesEverywhere(flown, [-edge, edge], half)],
  }
}

/**
 * A densidade de um corredor, com as passagens que ele tem (sem plano, passagens de sobra).
 * @param {{payload: any, speed: number|null, acrossM: number|null, spacingM: number,
 *   stats?: {offsets: number[], droppedOffsets?: number[], coveredWidthM: number}|null}} o
 *   `stats`: as do plano (generateCorridorPlan)
 */
export const corridorDensity = ({ payload, speed, acrossM, spacingM, stats = null }) =>
  lidarPointDensity({
    prr: workingPrr(payload),
    speed,
    swathM: acrossM,
    spacingM,
    minimumShare: payload?.minimumShare,
    swept: stats?.offsets?.length ? sweptByCorridor(stats, acrossM ?? 0) : null,
  })

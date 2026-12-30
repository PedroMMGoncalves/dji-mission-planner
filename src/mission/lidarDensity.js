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

/** @typedef {import('../utils/geo/sensor.js').LineRun} LineRun */
/** @typedef {{w: number, from: number, to: number}} Row */

/** Cortes em que se contam as linhas lado a lado de um grupo. */
const STATIONS = 48

/**
 * Os grupos de linhas vizinhas de uma grelha, com quantas vão lado a lado: as que distam até
 * um espaçamento e meio e correm ao lado, ou no seguimento, uma da outra. Duas áreas
 * afastadas são dois grupos. A menos de meio espaçamento é a mesma passagem (a nadir, a fiada
 * de amarração, os blocos que se sobrepõem na margem).
 * @param {Row[]} rows
 * @param {number} spacingM
 * @returns {LineRun[]}
 */
function runsOf(rows, spacingM) {
  rows.sort((a, b) => a.w - b.w)
  const parent = rows.map((_, i) => i)
  const root = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length && rows[j].w - rows[i].w <= 1.5 * spacingM; j++)
      if (rows[j].from <= rows[i].to + spacingM && rows[i].from <= rows[j].to + spacingM)
        parent[root(j)] = root(i)
  /** @type {Map<number, Row[]>} */
  const groups = new Map()
  rows.forEach((r, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), r]))
  return [...groups.values()].map((group) => ({
    lines: abreast(group, spacingM),
    lengthM: group.reduce((s, r) => s + r.to - r.from, 0),
  }))
}

/** As linhas lado a lado na maior parte do chão do grupo: a mediana, pesada pelas próprias. */
function abreast(group, spacingM) {
  const from = Math.min(...group.map((r) => r.from))
  const step = (Math.max(...group.map((r) => r.to)) - from) / STATIONS
  const counts = []
  for (let k = 0; k < STATIONS; k++) {
    const u = from + (k + 0.5) * step
    let n = 0
    let last = -Infinity
    for (const r of group)
      if (u >= r.from && u <= r.to && r.w - last > spacingM / 2) {
        n += 1
        last = r.w
      }
    if (n > 0) counts.push(n)
  }
  counts.sort((a, b) => a - b)
  const half = counts.reduce((s, n) => s + n, 0) / 2
  let sum = 0
  return counts.find((n) => (sum += n) >= half) ?? 1
}

/**
 * Os grupos de linhas de cada grelha de um plano de área, pela ordem das passagens
 * (lidarPasses): a primeira, a cruzada e a nadir, igual à primeira. null sem linhas.
 * @param {{lines?: number[][][]}|null|undefined} plan
 * @param {{params: any, spacingM: number}} o
 * @returns {LineRun[][]|null}
 */
export function lineRuns(plan, { params, spacingM }) {
  if (!plan?.lines?.length || !(spacingM > 0)) return null
  const [lon0, lat0] = plan.lines[0][0]
  const kx = metersPerDegLon(lat0)
  const rad = ((params.angle ?? 0) * Math.PI) / 180
  const [sin, cos] = [Math.sin(rad), Math.cos(rad)]
  /** @type {Row[][]} */
  const grids = [[], []]
  for (const line of plan.lines) {
    const [a, b] = [line[0], line[line.length - 1]].map(([lon, lat]) => {
      const [x, y] = [(lon - lon0) * kx, (lat - lat0) * M_PER_DEG_LAT]
      return [x * sin + y * cos, x * cos - y * sin]
    })
    const cross = Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1]) ? 1 : 0
    const [u, w] = cross ? [1, 0] : [0, 1]
    grids[cross].push({
      w: (a[w] + b[w]) / 2,
      from: Math.min(a[u], b[u]),
      to: Math.max(a[u], b[u]),
    })
  }
  const [first, second] = grids.map((rows) => (rows.length ? runsOf(rows, spacingM) : null))
  if (!first) return null
  return [first, second ?? first, first].slice(0, lidarPasses(params))
}

/**
 * A densidade de uma missão de área; null sem LiDAR de taxa conhecida.
 * @param {{payload: any, speed: number, acrossM: number|null, spacingM: number, params: any,
 *   plan?: any, swathM?: number[]|null}} o `plan`: o que se voa (sem ele, linhas de sobra);
 *   `swathM`: as faixas medidas no relevo (lidarCoverage)
 */
export function areaDensity({
  payload,
  speed,
  acrossM,
  spacingM,
  params,
  plan = null,
  swathM = null,
}) {
  const o = {
    prr: workingPrr(payload),
    speed,
    spacingM,
    passes: lidarPasses(params),
    minimumShare: payload?.minimumShare,
    runs: lineRuns(plan, { params, spacingM }),
  }
  const nominal = lidarPointDensity({ ...o, swathM: acrossM })
  return nominal && lidarDensityOverTerrain(nominal, { ...o, swathM })
}

/**
 * A densidade de um corredor, com as passagens que ele tem (sem plano, passagens de sobra).
 * @param {{payload: any, speed: number|null, acrossM: number|null, spacingM: number,
 *   passCount?: number|null}} o
 */
export const corridorDensity = ({ payload, speed, acrossM, spacingM, passCount = null }) =>
  lidarPointDensity({
    prr: workingPrr(payload),
    speed,
    swathM: acrossM,
    spacingM,
    minimumShare: payload?.minimumShare,
    runs: passCount > 0 ? [[{ lines: passCount, lengthM: 1 }]] : null,
  })

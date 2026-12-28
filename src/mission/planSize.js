/**
 * O tamanho de um plano de área antes de o calcular: quantos voos e quantas linhas dá esta
 * área com este espaçamento, por alto e sem geometria. Serve para perguntar antes de um plano
 * que deixa a página parada muitos segundos, e não para mostrar em mais lado nenhum. Lógica pura.
 */
import { ringAreaM2 } from './cellCarryOver.js'
import { distanceM } from './takeoffZones.js'
import { MAX_CELLS } from './limits/division.js'
import {
  DENSE_AGREED_FACTOR,
  DENSE_PLAN_FLIGHTS,
  DENSE_PLAN_LINES,
  PLAN_TURN_S,
} from './limits/planSize.js'

/** @typedef {{flights: number, lines: number, km: number}} PlanSize `km`: só as linhas de voo */

/**
 * @param {object} o
 * @param {number} o.areaM2
 * @param {import('./areaPipeline/options.js').PlanOptions & {passes?: number}} o.options
 * @param {{mode: string, tileSize?: number, maxAreaHa?: number}} o.split
 * @param {number} o.usefulS o tempo de um voo que sobra para as linhas (s)
 * @param {number[]} [o.transitS] ida e volta à base (s), em pontos espalhados pela área
 * @param {number|null} o.stripM comprimento dos blocos do magnetómetro (m)
 * @param {number} o.maxSideM o maior lado de um bloco por bateria (m)
 * @returns {PlanSize}
 */
export function planSize({ transitS = [], usefulS, ...o }) {
  if (transitS.length === 0) return sizeAt({ ...o, usefulS })
  // cada parte da área com o que a viagem até à base deixa da bateria
  const parts = transitS.map((s) => sizeAt({ ...o, usefulS: usefulS - s }))
  const mean = (/** @type {'flights'|'lines'|'km'} */ k) =>
    parts.reduce((a, p) => a + p[k], 0) / parts.length
  return { flights: Math.ceil(mean('flights')), lines: Math.round(mean('lines')), km: mean('km') }
}

/** @param {any} o @returns {PlanSize} */
function sizeAt({ areaM2, options, split, usefulS, stripM, maxSideM }) {
  const { spacingM, speed, tieLine, tieEveryM } = options
  const passes = options.crosshatch ? (options.includeNadir ? 3 : 2) : 1
  const turnS = options.lineChangeS ?? PLAN_TURN_S
  const wide = Math.sqrt(areaM2)
  const useful = Math.max(1, usefulS)
  /** Um rectângulo `along` × `across`: as linhas dele, os metros delas e os segundos. */
  const piece = (/** @type {number} */ along, /** @type {number} */ across) => {
    const main = Math.max(1, across / spacingM) * passes
    const ties = tieLine ? (tieEveryM ? along / tieEveryM + 1 : 1) : 0
    const m = main * along + ties * across
    return { lines: main + ties, m, s: m / speed + (main + ties) * turnS }
  }
  /** A área em rectângulos desses. */
  const cut = (/** @type {number} */ along, /** @type {number} */ across) => {
    const one = piece(along, across)
    const n = Math.max(1, areaM2 / (along * across))
    return { flights: Math.ceil(n), lines: Math.round(n * one.lines), km: (n * one.m) / 1000 }
  }
  if (split.mode === 'tiles') return cut(split.tileSize, split.tileSize)
  if (split.mode === 'blocks' || split.mode === 'battery') {
    const long = Math.min(wide, stripM ?? maxSideM)
    let across = Math.min(wide, maxSideM)
    let along = long
    while (across > spacingM && piece(along, across).s > useful) {
      across *= 0.9
      if (split.mode === 'battery') along = Math.min(long, across)
    }
    return cut(along, Math.max(spacingM, across))
  }
  // sem células: as linhas atravessam a área, e o corte faz-se depois
  const whole = piece(wide, wide)
  const flights =
    split.mode === 'none'
      ? 1
      : split.mode === 'area'
        ? areaM2 / (split.maxAreaHa * 10000)
        : // com quase nenhum tempo útil, cada voo leva ainda assim uma linha
          Math.min(whole.lines, whole.s / useful)
  return {
    flights: Math.max(1, Math.ceil(flights)),
    lines: Math.round(whole.lines),
    km: whole.m / 1000,
  }
}

/** Um plano destes deixa a página parada: pergunta-se antes. @param {PlanSize} size */
export const isDense = ({ flights, lines }) =>
  flights > DENSE_PLAN_FLIGHTS || lines > DENSE_PLAN_LINES

/**
 * O plano que não se calcula sem se confirmar, ou null. `upTo`: o maior que já se confirmou;
 * mudar um pouco esse não volta a perguntar.
 * @param {{ring: number[][]|null, holes: number[][][]|null,
 *   options: import('./areaPipeline/options.js').AreaOptions, split: any, usefulS: number,
 *   stripM: number|null, maxSideM: number, bases?: any[]|null, upTo?: PlanSize|null}} o
 * @returns {{error: 'dense-plan', size: PlanSize}|null}
 */
export function denseHold({
  ring,
  holes,
  options,
  split,
  usefulS,
  stripM,
  maxSideM,
  bases = null,
  upTo = null,
}) {
  if (!ring || ring.length < 3) return null
  const areaM2 = holed(ring, holes)
  if (!(areaM2 > 0)) return null
  // as células por bateria e os quadrados não mudam com a distância à base
  const byTime = split.mode === 'blocks' || split.mode === 'lines'
  const transitS = byTime ? transitTimes(ring, bases ?? [], options.plan.speed) : []
  const size = planSize({
    areaM2,
    options: options.plan,
    split,
    usefulS,
    transitS,
    stripM,
    maxSideM,
  })
  if (!isDense(size)) return null
  // com células a mais, a divisão recusa-se sozinha, e depressa (MAX_CELLS)
  const cells = split.mode === 'tiles' || split.mode === 'battery'
  if (cells && size.flights > MAX_CELLS) return null
  const agreed = (/** @type {'flights'|'lines'} */ k) =>
    size[k] <= (upTo?.[k] ?? 0) * DENSE_AGREED_FACTOR
  if (agreed('flights') && agreed('lines')) return null
  return { error: 'dense-plan', size }
}

/** A ida e volta (s) de cinco por cinco pontos da caixa da área à base mais próxima de cada um. */
function transitTimes(
  /** @type {number[][]} */ ring,
  /** @type {any[]} */ bases,
  /** @type {number} */ speed,
) {
  if (bases.length === 0) return []
  const [lon, lat] = [0, 1].map((k) => {
    const v = ring.map((p) => p[k])
    const [min, max] = [Math.min(...v), Math.max(...v)]
    return [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => min + f * (max - min))
  })
  return lon.flatMap((x) =>
    lat.map(
      (y) => (2 * Math.min(...bases.map((b) => distanceM([x, y], b.point)))) / Math.max(0.1, speed),
    ),
  )
}

/** A área de um contorno sem os seus buracos (m²). */
const holed = (/** @type {number[][]} */ ring, /** @type {number[][][]|null} */ holes) =>
  (holes ?? []).reduce((a, h) => a - ringAreaM2(h), ringAreaM2(ring))

/** Um número por alto, com dois algarismos: 2 148 são «2 100». */
export const roughly = (/** @type {number} */ n) => {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1)
  return String(Math.round(n / step) * step).replace(/\B(?=(\d{3})+$)/g, '\u202f')
}

/**
 * Etapa 2 da missão de área: a divisão — as zonas a não sobrevoar nas opções do
 * plano, o mosaico ou a divisão por bateria, o comprimento das faixas dos blocos
 * do magnetómetro, as células que se voam e a disposição a que se referem as
 * escolhas do operador. As mesmas funções no painel (useAreaGeometry e
 * useAreaMission, um memo por função) e em planFromProject.js. Lógica pura.
 */
import { blockLayoutKey, squareSideWithBaseTransit } from '../baseLayout.js'
import { slackPctOf } from '../batteryBlocks.js'
import { cellDivision } from '../cellDivision.js'
import { maxSideFor } from '../defaults.js'
import { blockLengthFor } from '../magBlocks.js'
import { mosaicOrientationForLines } from '../squareMosaic.js'
import { KEPT_DIVISIONS } from '../limits/battery.js'

/** @typedef {ReturnType<typeof import('../noFly.js').noFlyPlan>} NoFlyPlan */

/**
 * O que as zonas a não sobrevoar (noFlyPlan) põem nas opções de planArea.
 * @param {NoFlyPlan} noFly
 */
export const noFlyOptions = (noFly) =>
  noFly ? { keepOut: noFly.zones.map((z) => z.inner), avoid: noFly.strips } : {}

/**
 * O que da divisão decide as células: o resto (a área máxima, a forma dos
 * blocos, as zonas) não as refaz.
 * @param {any} split
 * @returns {{mode: string, tileSize: number, tileOrientationAuto: boolean,
 *   slackPct: number}}
 */
export const cellSplit = (split) => ({
  mode: split.mode,
  tileSize: split.tileSize,
  tileOrientationAuto: split.tileOrientationAuto,
  slackPct: slackPctOf(split),
})

/**
 * Orientação dos quadrados: arestas paralelas às faixas (o ângulo das linhas que
 * o plano usa), ou a manual do mosaico.
 * @param {{tileOrientationAuto?: boolean, tileOrientation?: number}} split
 * @param {number} lineAngleDeg
 * @returns {number}
 */
export const tileOrientationFor = (split, lineAngleDeg) =>
  split.tileOrientationAuto === false
    ? split.tileOrientation
    : mosaicOrientationForLines(lineAngleDeg)

/**
 * As últimas divisões por bateria, pelo que as decide. A procura da folga, a comparação
 * das divisões e o botão do preflight pedem as mesmas, e cada uma pode custar um segundo.
 * Ninguém muda uma divisão feita.
 * @type {Map<string, ReturnType<typeof cellDivision>>}
 */
const lately = new Map()

/**
 * O mosaico de quadrados ('tiles') ou com o lado dimensionado pela bateria
 * ('battery'), ou null nas outras divisões, numa área inválida e numa área que já
 * vem em células. Não depende de onde estão as bases: só a folga automática da
 * «Bateria» (withAutoSlack) depende.
 * @param {{valid: boolean, planRing: number[][]|null, planHoles: number[][][]|null,
 *   gridCells: number[][][]|null, noFly: NoFlyPlan,
 *   split: ReturnType<typeof cellSplit>, orientationDeg: number,
 *   options: import('./options.js').DivisionOptions, batteryMin: number, reservePct: number,
 *   maxSideM: number, zoneRadiusM: number, flightRadiusM: number|null, squared?: any}} args
 *   `squared`: o da mesma divisão com outra folga (cellDivision)
 * @returns {ReturnType<typeof cellDivision>|null}
 */
export function areaCells(args) {
  const { squared = null, ...rest } = args
  if (args.split.mode !== 'battery') return divided(rest, squared)
  const key = JSON.stringify(rest)
  const known = lately.get(key)
  const division = known ?? divided(rest, squared)
  // a mais antiga sai primeiro
  lately.delete(key)
  if (division) lately.set(key, division)
  if (lately.size > KEPT_DIVISIONS) lately.delete(lately.keys().next().value)
  return division
}

/**
 * @param {Omit<Parameters<typeof areaCells>[0], 'squared'>} o
 * @param {any} squared
 * @returns {ReturnType<typeof cellDivision>|null}
 */
function divided(
  {
    valid,
    planRing,
    planHoles,
    gridCells,
    noFly,
    split,
    orientationDeg,
    options,
    batteryMin,
    reservePct,
    maxSideM,
    zoneRadiusM,
    flightRadiusM,
  },
  squared,
) {
  if (!planRing || !valid || gridCells) return null
  if (split.mode !== 'tiles' && split.mode !== 'battery') return null
  const { planOpts, ...timing } = options
  return cellDivision(planRing, {
    ...timing,
    split,
    holes: planHoles,
    orientationDeg,
    batteryMin,
    reservePct,
    maxSideM,
    zoneRadiusM,
    flightRadiusM,
    planOpts: { ...planOpts, ...noFlyOptions(noFly) },
    squared,
  })
}

/**
 * Divisão em blocos (magnetómetro, #134): o comprimento das faixas ao longo das
 * linhas, a partir do lado do quadrado que cabe numa bateria (o mesmo cálculo do
 * mosaico por bateria), ou o escrito à mão. null nas outras divisões.
 * @param {{split: any, square: import('./options.js').SquareOptions, batteryMin: number,
 *   reservePct: number, vlosM: number, zoneRadiusM: number}} o
 * @returns {number|null}
 */
export function areaStripM({ split, square, batteryMin, reservePct, vlosM, zoneRadiusM }) {
  if (split.mode !== 'blocks') return null
  const { side } = squareSideWithBaseTransit(
    { ...square, batteryMin, reservePct, maxSideM: maxSideFor(split, vlosM) },
    { zoneRadiusM },
  )
  const { tieEveryM, overshootM } = square
  return blockLengthFor(split, side, tieEveryM, vlosM, { zoneRadiusM, overshootM })
}

/**
 * As células do mosaico, ou null sem mosaico.
 * @param {ReturnType<typeof areaCells>} division
 * @returns {any[]|null}
 */
export const mosaicCellsOf = (division) =>
  Array.isArray(division?.mosaic?.cells) ? division.mosaic.cells : null

/**
 * A disposição a que as escolhas se referem (splitChoices.js): as células do
 * mosaico, também as desligadas, ou as da grelha, com o id do bloco de cada uma.
 * As células desligadas contam-se do zero (`firstId`).
 * @param {{tiles: number[][][]|null, gridCells: number[][][]|null}} rings
 * @param {{firstId?: number}} [opts]
 * @returns {{key: string, cells: Array<{id: number, ring: number[][]}>|null}} sem
 *   células, a chave vazia e null
 */
export function cellLayoutOf({ tiles, gridCells }, { firstId = 1 } = {}) {
  const rings = tiles?.length ? tiles : gridCells?.length ? gridCells : null
  return {
    key: blockLayoutKey({ tiles, gridCells }),
    cells: rings ? rings.map((ring, i) => ({ id: i + firstId, ring })) : null,
  }
}

/**
 * As células que se voam: as da grelha, ou as do mosaico sem as desligadas, com o
 * id estável de cada uma (o do mosaico: desligar uma célula não muda o número das
 * outras nem o nome dos ficheiros) e os seus buracos. null sem nenhuma.
 * @typedef {{cells: number[][][], ids: number[]|null, holes: number[][][][]|null}} ActiveCells
 */

/**
 * @param {{gridCells: number[][][]|null, mosaicCells: any[]|null, disabled: Set<number>}} o
 * @returns {ActiveCells|null}
 */
export function activeCellsOf({ gridCells, mosaicCells, disabled }) {
  if (gridCells) return { cells: gridCells, ids: null, holes: null }
  const kept = (mosaicCells ?? []).map((c, i) => ({ c, i })).filter(({ i }) => !disabled.has(i))
  if (kept.length === 0) return null
  return {
    cells: kept.map(({ c }) => c.ring),
    ids: kept.map(({ i }) => i + 1),
    holes: kept.map(({ c }) => c.holes ?? []),
  }
}

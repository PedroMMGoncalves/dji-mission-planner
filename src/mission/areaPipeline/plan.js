/**
 * Etapa 3 da missão de área: o plano — as linhas da área ou de cada célula, o voo
 * de calibração à cabeça, o corte em faixas dos blocos do magnetómetro e as
 * linhas repetidas ao contrário. As mesmas funções no painel (useAreaMission) e em
 * planFromProject.js. Lógica pura.
 */
import { planArea } from '../areaPlan.js'
import { referenceBase } from '../bases.js'
import { baseTransit, cellTransits } from '../baseLayout.js'
import { nothingLeft } from '../fixedFlights.js'
import { inPieces } from '../flownPieces.js'
import { cutIntoStrips } from '../magBlocks.js'
import { withCalibration, withReciprocal } from '../magnetometer.js'
import { usableBatteryMin } from '../preflight.js'
import { noFlyOptions } from './division.js'

/** @typedef {import('./division.js').ActiveCells} ActiveCells */

/**
 * O tempo útil de um voo (s), já sem o tempo fixo.
 * @param {number} batteryMin
 * @param {number} reservePct
 * @param {number} overheadS
 */
export const usefulFlightS = (batteryMin, reservePct, overheadS) =>
  (usableBatteryMin(batteryMin, reservePct) ?? 0) * 60 - overheadS

/**
 * De que lado começa cada célula: no sentido que dá menos tempo com a deslocação
 * à sua base (#184). No magnetómetro só se conta a deslocação, que no sentido das
 * linhas vai o erro de rumo (planArea, #228).
 *
 * Sem divisão, a rota inteira com a base de referência, a mais próxima dela; a do
 * magnetómetro e os voos de um corte por linhas viram-se depois (areaFlightsTurned).
 * @param {{active: ActiveCells|null, splitMode: string, bases: any[],
 *   zones: Record<string, any>, manual: Record<string, string>, vlosM: number,
 *   zoneRadiusM: number, speed: number,
 *   noFly: import('./division.js').NoFlyPlan}} o `manual`: as atribuições à mão
 *   nas células de agora (manualFor)
 * @returns {ReturnType<typeof cellTransits>}
 */
export function cellsTowardsBases({
  active,
  splitMode,
  bases,
  zones,
  manual,
  vlosM,
  zoneRadiusM,
  speed,
  noFly,
}) {
  if (!active) {
    if (splitMode !== 'none' || !bases.length || !(speed > 0)) return null
    const o = { zones, defaultRadiusM: zoneRadiusM, speed, noFlyZones: noFly?.zones ?? null }
    return ([plan]) => {
      const base = referenceBase(bases, plan, null)
      return [base ? baseTransit(base, o) : null]
    }
  }
  return cellTransits({
    bases,
    zones,
    manual,
    vlosM,
    defaultRadiusM: zoneRadiusM,
    speed,
    cells: active.cells,
    cellIds: active.ids,
    noFlyZones: noFly?.zones ?? null,
  })
}

/**
 * O plano da área, ou `{error}`, ou null sem área. Uma área inválida (o contorno
 * cruza-se, ou tem menos de três vértices) é `invalid-ring`, ou `small-area` sem tamanho
 * para se levantar (`small`). Uma divisão em células sem nenhuma para voar não se troca pela área inteira, num só voo
 * (`cellsError`, #194).
 * @param {{valid: boolean, small?: boolean, planRing: number[][]|null, planHoles: number[][][]|null,
 *   cellsError: any, active: ActiveCells|null, tileSideM: number|null,
 *   options: import('./options.js').PlanOptions, noFly: import('./division.js').NoFlyPlan,
 *   usefulS: number, towards: ReturnType<typeof cellsTowardsBases>,
 *   calibration: ReturnType<typeof import('../magnetometer.js').calibrationFor>,
 *   stripM: number|null, maxStripM: number|null, flightRadiusM: number|null,
 *   reciprocal: boolean, kept?: boolean, figureApart?: boolean,
 *   fixed?: import('../fixedFlights.js').ActiveFixed|null}} o `fixed`: os voos fixos, e o
 *   plano é o do que falta; `figureApart`: há bases marcadas, e
 *   a figura de calibração é um voo só seu (#268); `kept`: as células ficam como uma versão
 *   anterior as voou (split.keptCells), sem a figura nem as linhas nos dois sentidos; `tileSideM`: o lado do mosaico (a margem de cada
 *   célula é a do quadrado, cellBuffersM); `stripM`: o comprimento das faixas,
 *   null fora dos blocos do magnetómetro; `maxStripM`: o maior que se vê inteiro
 * @returns {any}
 */
export function areaPlan({
  valid,
  small = false,
  planRing,
  planHoles,
  cellsError,
  active,
  tileSideM,
  options,
  noFly,
  usefulS,
  towards,
  calibration,
  stripM,
  maxStripM,
  flightRadiusM,
  reciprocal,
  kept = false,
  figureApart = false,
  fixed = null,
}) {
  if (!planRing) return null
  if (!valid) return { error: small ? 'small-area' : 'invalid-ring' }
  if (cellsError) return cellsError
  const { speed, lineChangeS } = options
  const time = { speed, lineChangeS }
  const zones = noFlyOptions(noFly)
  const flown = fixed?.flown ?? null
  const whole = planArea(planRing, active?.cells ?? null, {
    ...options,
    ...zones,
    ...(flown ? { flown } : {}),
    holes: planHoles,
    // buracos de cada célula do mosaico, já recortados (buildSquareMosaic)
    cellHoles: active?.holes ?? null,
    cellSideM: tileSideM,
    usefulS,
    // (uma rota só do magnetómetro vira-se com o controlo e a figura, flightSide.js)
    towards: active || !Number.isFinite(lineChangeS) ? towards : null,
  })
  const area = whole ?? (flown ? nothingLeft(planRing, planHoles, options) : null)
  // um voo fixo que já levou a figura com as linhas não a volta a pedir
  const asFlown = kept && Boolean(active)
  const figure = fixed?.figure || asFlown ? null : calibration
  // a figura num voo só seu não mexe nas linhas: junta-se ao plano no fim
  const planned = figureApart ? area : withCalibration(area, figure, time)
  // divisão em blocos (magnetómetro, #134): as linhas partidas em faixas
  const cut =
    stripM == null
      ? planned
      : cutIntoStrips(planned, {
          ...time,
          stripM,
          maxM: maxStripM,
          flightRadiusM,
          overshootM: options.overshootM,
          tieEveryM: options.tieEveryM,
          tieCorners: options.tieCorners !== false,
          waypointStops: options.waypointStops,
          keepOut: zones.keepOut ?? null,
          cuts: flown?.frame.cuts ?? null,
        })
  // e, à cabeça, duas linhas também ao contrário (#147)
  // (com voos fixos, por pedaços: nenhum voo atravessa o chão já voado)
  const apart = inPieces(cut, flown, options)
  const back = reciprocal && !fixed?.back && !asFlown
  const lines = withReciprocal(apart, back, time, {
    // (com a figura, que põe a base dela à frente das outras)
    transits: back && apart?.cellPlans ? towards?.(apart.cellPlans, figure) : null,
  })
  const all = figureApart ? withCalibration(lines, figure, time, { apart: true }) : lines
  return asFlown && all && !all.error ? { ...all, asFlown } : all
}

/**
 * Etapa 3 da missão de área: o plano — as linhas da área ou de cada célula, o voo
 * de calibração à cabeça, o corte em faixas dos blocos do magnetómetro e as
 * linhas repetidas ao contrário. As mesmas funções no painel (useAreaMission) e em
 * planFromProject.js. Lógica pura.
 */
import { planArea } from '../areaPlan.js'
import { cellTransits } from '../baseLayout.js'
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
 * à sua base (#184). O magnetómetro não, que no sentido das linhas vai o erro de
 * rumo.
 * @param {{lineSurvey: boolean, active: ActiveCells|null, bases: any[],
 *   zones: Record<string, any>, manual: Record<string, string>, vlosM: number,
 *   zoneRadiusM: number, speed: number,
 *   noFly: import('./division.js').NoFlyPlan}} o `manual`: as atribuições à mão
 *   nas células de agora (manualFor)
 */
export function cellsTowardsBases({
  lineSurvey,
  active,
  bases,
  zones,
  manual,
  vlosM,
  zoneRadiusM,
  speed,
  noFly,
}) {
  if (lineSurvey || !active) return null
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
 * O plano da área, ou `{error}`, ou null com a área inválida. Uma divisão em
 * células sem nenhuma para voar não se troca pela área inteira, num só voo
 * (`cellsError`, #194).
 * @param {{valid: boolean, planRing: number[][]|null, planHoles: number[][][]|null,
 *   cellsError: any, active: ActiveCells|null, tileSideM: number|null,
 *   options: import('./options.js').PlanOptions, noFly: import('./division.js').NoFlyPlan,
 *   usefulS: number, towards: ReturnType<typeof cellsTowardsBases>,
 *   calibration: ReturnType<typeof import('../magnetometer.js').calibrationFor>,
 *   stripM: number|null, maxStripM: number|null, flightRadiusM: number|null,
 *   reciprocal: boolean}} o `tileSideM`: o lado do mosaico (a margem de cada
 *   célula é a do quadrado, cellBuffersM); `stripM`: o comprimento das faixas,
 *   null fora dos blocos do magnetómetro; `maxStripM`: o maior que se vê inteiro
 * @returns {any}
 */
export function areaPlan({
  valid,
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
}) {
  if (!planRing || !valid) return null
  if (cellsError) return cellsError
  const { speed, lineChangeS } = options
  const time = { speed, lineChangeS }
  const zones = noFlyOptions(noFly)
  const planned = withCalibration(
    planArea(planRing, active?.cells ?? null, {
      ...options,
      ...zones,
      holes: planHoles,
      // buracos de cada célula do mosaico, já recortados (buildSquareMosaic)
      cellHoles: active?.holes ?? null,
      cellSideM: tileSideM,
      usefulS,
      towards,
    }),
    calibration,
    time,
  )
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
        })
  // e, à cabeça, duas linhas também ao contrário (#147)
  return withReciprocal(cut, reciprocal, time)
}

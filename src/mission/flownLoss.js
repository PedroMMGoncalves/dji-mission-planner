/**
 * Quantos voos marcados feitos uma mudança da missão põe por voar (#279), antes de
 * se fazer: da geometria, dos parâmetros, da divisão, das bases ou do equipamento. A marca não está no plano: está no registo de voos, com o bloco voado, e
 * um voo conta como feito enquanto o plano tiver esse bloco (flownBlock.js). Aqui
 * calcula-se o plano com a mudança feita, pelo mesmo motor do painel
 * (planFromProject.js), e compara-se o registo com ele. Lógica pura.
 */
import { anchorArea } from '../utils/geo.js'
import { matchFlightLog, planFlights, withFlownMission } from './flownBlock.js'
import { resolveMissionBattery, vlosFor } from './equipment.js'
import { planMissionFromProject } from './planFromProject.js'

/**
 * O que uma acção muda; o que falta fica como está. `anchor`: a âncora nova, que
 * refaz o contorno e as células. `params`: só os que mudam.
 * @typedef {{ring?: number[][]|null, holes?: number[][][], gridCells?: number[][][]|null,
 *   noFlyZones?: number[], outsideZones?: number[][][], zoneNumbers?: any, cutZones?: any, anchor?: Record<string, any>,
 *   params?: Record<string, any>, split?: Record<string, any>, terrainFollow?: Record<string, any>,
 *   safety?: any, drone?: any, custom?: any, payloadTuning?: any, missionBattery?: any,
 *   equipment?: any, bases?: any[], blockBaseState?: any, tileSel?: any, missionName?: string}} AreaChange
 *   `split`: só os campos que mudam; `tileSel` e `blockBaseState`: as células desligadas e as
 *   atribuições manuais, com a disposição a que se referem; `missionName`: o registo passa a
 *   ser o dessa missão
 */

/**
 * O que a aeronave e o equipamento dão ao plano: o tempo útil, o alcance visual e a zona de
 * descolagem.
 * @param {{equipment: any, drone: {aircraftId: string}, missionBattery: any}} hw
 */
export const flightLimits = ({ equipment, drone, missionBattery }) => ({
  usefulMin: resolveMissionBattery(equipment, drone.aircraftId, missionBattery).usefulMin,
  vlosM: vlosFor(equipment, drone.aircraftId),
  zoneRadiusM: equipment.zoneRadiusM,
  zoneMaxReliefM: equipment.zoneMaxReliefM,
})

/** O que uma mudança tem do equipamento da missão. */
const HARDWARE = ['drone', 'missionBattery', 'equipment']

/**
 * O projecto com a mudança feita, na forma de planMissionFromProject.
 * @param {Record<string, any>} now o de agora (`cells`: as células da grelha)
 * @param {AreaChange} change
 */
export function changedProject(now, change) {
  const { anchor, noFlyZones, outsideZones, params, gridCells, split, ...others } = change
  // o nome, e os números e as formas de origem das zonas, não mudam o plano
  const {
    tileSel,
    blockBaseState,
    missionName: _name,
    zoneNumbers: _numbers,
    cutZones: _cuts,
    ...rest
  } = others
  const out = /** @type {Record<string, any>} */ ({ ...now, ...rest })
  if (gridCells !== undefined) out.cells = gridCells
  if (anchor) {
    const area = anchorArea(anchor)
    Object.assign(out, { ring: area?.ring ?? null, holes: [], cells: area?.cells ?? null })
  }
  if (split) out.split = { ...now.split, ...split }
  if (noFlyZones) out.split = { ...out.split, noFlyZones }
  if (outsideZones) out.split = { ...out.split, outsideZones }
  if (params) out.params = { ...now.params, ...params }
  if (tileSel) {
    out.disabledTiles = [...tileSel.disabled]
    out.disabledTilesLayout = tileSel
  }
  if (blockBaseState) {
    out.blockBase = blockBaseState.map
    out.blockBaseLayout = blockBaseState
  }
  if (HARDWARE.some((k) => k in change))
    out.battery = { usefulMin: flightLimits(/** @type {any} */ (out)).usefulMin }
  return out
}

/**
 * Os voos do plano de um projecto, como o registo os compara.
 * @param {Record<string, any>} project
 * @param {Parameters<typeof planMissionFromProject>[1]} opts
 */
function flightsOf(project, opts) {
  if (!project.ring) return []
  const m = planMissionFromProject(project, opts)
  return planFlights(
    withFlownMission(m.blocks, {
      altitudeM: m.params.altitude,
      spacingM: m.spacingM,
      payloadId: m.drone.payloadId,
      sensor: m.sensor,
      payload: m.payload,
      tuning: m.tuning,
    }),
  )
}

/**
 * Os voos feitos de agora, e quais deixam de o estar com os voos `next`.
 * @param {any[]|null|undefined} rows o registo de voos
 * @param {import('./flownBlock.js').PlanFlight[]} plan os voos do plano de agora
 * @param {() => import('./flownBlock.js').PlanFlight[]} next os do plano mudado; só se
 *   pedem havendo voos feitos
 * @returns {{total: number, lost: number, labels: string[]}} `labels`: os que se perdem,
 *   pela ordem do registo
 */
export function flightsLost(rows, plan, next) {
  const { done, flightOf } = matchFlightLog(rows, plan)
  if (done.size === 0) return { total: 0, lost: 0, labels: [] }
  const after = matchFlightLog(rows, next()).flightOf
  // um voo com duas linhas fica feito se uma delas o continuar a dizer
  const kept = new Set()
  for (const [row, flight] of flightOf) if (after.has(row)) kept.add(flight.label)
  return lossOf(done, kept)
}

/** @param {Set<string>} done @param {Set<string>} kept */
function lossOf(done, kept) {
  const labels = [...done].filter((label) => !kept.has(label))
  return { total: done.size, lost: labels.length, labels }
}

/**
 * O mesmo, a partir da mudança.
 * @param {{rows: any[]|null|undefined, plan: import('./flownBlock.js').PlanFlight[],
 *   project: Record<string, any>, optsFor: (ring: number[][]|null, project: any) => any,
 *   rowsOf?: (missionName: string) => any[]|null|undefined}} now
 *   `optsFor`: as opções do motor (relevo, zonas, alcance) para um projecto; `rowsOf`: o
 *   registo de voos de outra missão
 * @param {AreaChange} change
 */
export function flownLoss({ rows, plan, project, optsFor, rowsOf }, change) {
  if (change.missionName != null) {
    // o plano é o mesmo: ficam feitos os que o outro registo também tem
    const { done } = matchFlightLog(rows, plan)
    const there = matchFlightLog(rowsOf?.(change.missionName), plan).done
    return lossOf(done, there)
  }
  return flightsLost(rows, plan, () => {
    const next = changedProject(project, change)
    return flightsOf(next, optsFor(next.ring, next))
  })
}

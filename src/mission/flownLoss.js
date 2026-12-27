/**
 * Quantos voos marcados feitos uma mudança da geometria põe por voar (#279), antes de
 * se fazer. A marca não está no plano: está no registo de voos, com o bloco voado, e
 * um voo conta como feito enquanto o plano tiver esse bloco (flownBlock.js). Aqui
 * calcula-se o plano com a geometria nova, pelo mesmo motor do painel
 * (planFromProject.js), e compara-se o registo com ele. Lógica pura.
 */
import { anchorArea } from '../utils/geo.js'
import { matchFlightLog, planFlights, withFlownMission } from './flownBlock.js'
import { planMissionFromProject } from './planFromProject.js'

/**
 * O que uma acção muda; o que falta fica como está. `anchor`: a âncora nova, que
 * refaz o contorno e as células. `params`: só os que mudam.
 * @typedef {{ring?: number[][]|null, holes?: number[][][], gridCells?: number[][][]|null,
 *   noFlyZones?: number[], outsideZones?: number[][][], anchor?: Record<string, any>, params?: Record<string, any>}} AreaChange
 */

/**
 * O projecto com a mudança feita, na forma de planMissionFromProject.
 * @param {Record<string, any>} now o de agora (`cells`: as células da grelha)
 * @param {AreaChange} change
 */
export function changedProject(now, change) {
  const { anchor, noFlyZones, outsideZones, params, gridCells, ...rest } = change
  const out = /** @type {Record<string, any>} */ ({ ...now, ...rest })
  if (gridCells !== undefined) out.cells = gridCells
  if (anchor) {
    const area = anchorArea(anchor)
    Object.assign(out, { ring: area?.ring ?? null, holes: [], cells: area?.cells ?? null })
  }
  if (noFlyZones) out.split = { ...now.split, noFlyZones }
  if (outsideZones) out.split = { ...out.split, outsideZones }
  if (params) out.params = { ...now.params, ...params }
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
    }),
  )
}

/**
 * Os voos feitos de agora, e quantos deixam de o estar com os voos `next`.
 * @param {any[]|null|undefined} rows o registo de voos
 * @param {import('./flownBlock.js').PlanFlight[]} plan os voos do plano de agora
 * @param {() => import('./flownBlock.js').PlanFlight[]} next os do plano mudado; só se
 *   pedem havendo voos feitos
 * @returns {{total: number, lost: number}}
 */
export function flightsLost(rows, plan, next) {
  const { done, flightOf } = matchFlightLog(rows, plan)
  if (done.size === 0) return { total: 0, lost: 0 }
  const after = matchFlightLog(rows, next()).flightOf
  // um voo com duas linhas fica feito se uma delas o continuar a dizer
  const kept = new Set()
  for (const [row, flight] of flightOf) if (after.has(row)) kept.add(flight.label)
  return { total: done.size, lost: done.size - kept.size }
}

/**
 * O mesmo, a partir da mudança.
 * @param {{rows: any[]|null|undefined, plan: import('./flownBlock.js').PlanFlight[],
 *   project: Record<string, any>, optsFor: (ring: number[][]|null, project: any) => any}} now
 *   `optsFor`: as opções do motor (relevo, zonas, alcance) para um projecto
 * @param {AreaChange} change
 */
export function flownLoss({ rows, plan, project, optsFor }, change) {
  return flightsLost(rows, plan, () => {
    const next = changedProject(project, change)
    return flightsOf(next, optsFor(next.ring, next))
  })
}

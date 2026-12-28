import * as turf from '@turf/turf'

/** Diferença, em ha, abaixo da qual a margem não se distingue com duas casas. */
const SAME_HA = 0.005

/**
 * A área que se voa com a margem, em ha: o que as linhas cobrem, e não o que se
 * desenhou (`stats.areaHa`). Com células, a margem de cada uma entra na vizinha, e a
 * reunião conta esse chão uma vez. Null sem margem.
 * @param {any} plan plano de generateFlightPlan ou composeCellPlans
 * @returns {number|null}
 */
export function marginAreaHa(plan) {
  const s = plan?.stats
  if (!(s?.bufferedAreaHa > s?.areaHa + SAME_HA)) return null
  const areas = (plan.cellPlans ?? [plan]).map((/** @type {any} */ p) => p.area)
  if (areas.length < 2) return s.bufferedAreaHa
  try {
    const all = turf.area(/** @type {any} */ (turf.union(turf.featureCollection(areas)))) / 10000
    return all > s.areaHa + SAME_HA ? all : null
  } catch {
    // células de um contorno degenerado: sem a reunião, não se inventa um número
    return null
  }
}

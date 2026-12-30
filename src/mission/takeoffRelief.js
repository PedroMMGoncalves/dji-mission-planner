/**
 * Sem base marcada, o desnível do terreno onde se pode descolar, para o aviso da cota assumida
 * (`no-base-relief`). A cota de referência é a mais baixa debaixo dos voos; quem descola num
 * vale entre eles, que nenhum sobrevoa, voa mais baixo do que o planeado. Lógica pura.
 *
 * Até onde se procura: dentro do contorno convexo dos voos. É o terreno que os separa, onde o
 * piloto fica para os ver de perto, e contém qualquer ligação entre dois voos. Numa área sem
 * reentrâncias é a própria área, e o aviso é o que sempre foi; por fora dela qualquer encosta
 * daria um aviso sem que a escolha de um sítio de descolagem o pedisse.
 */
import { insideTester, ringToPolygon } from '../utils/geo/polygon.js'
import { M_PER_DEG_LAT, metersPerDegLonSafe } from '../utils/units.js'
import { convexHull } from './baseLayout.js'
import { terrainRangeAlong } from './clearance.js'
import { TAKEOFF_GRID_MAX, TERRAIN_STEP_M } from './limits/terrain.js'

/**
 * A cota de referência da área com o desnível onde se pode descolar (`takeoffReliefM`, nunca
 * menor do que o de debaixo dos voos).
 * @template {{source?: string|null, terrainMin?: number|null, terrainMax?: number|null}|null} T
 * @param {T} reference areaReference
 * @param {{elevationAt?: ((lon: number, lat: number) => number|null)|null,
 *   waypoints?: number[][]|null}} o `waypoints`: a rota inteira, com as ligações entre voos
 * @returns {T & {takeoffReliefM?: number}}
 */
export function withTakeoffRelief(reference, { elevationAt, waypoints }) {
  if (reference?.source !== 'area-min' || typeof elevationAt !== 'function' || !waypoints?.length)
    return reference
  const along = terrainRangeAlong(waypoints, { elevationAt })
  let lo = Math.min(reference.terrainMin ?? Infinity, along?.minM ?? Infinity)
  let hi = Math.max(reference.terrainMax ?? -Infinity, along?.maxM ?? -Infinity)
  const hull = convexHull(waypoints)
  if (hull.length >= 3) {
    const xs = hull.map((p) => p[0])
    const ys = hull.map((p) => p[1])
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const kx = metersPerDegLonSafe((y0 + y1) / 2)
    const [w, h] = [(x1 - x0) * kx, (y1 - y0) * M_PER_DEG_LAT]
    const stepM = Math.max(TERRAIN_STEP_M, Math.sqrt((w * h) / TAKEOFF_GRID_MAX))
    const inside = insideTester(ringToPolygon(hull))
    for (let y = y0; y <= y1; y += stepM / M_PER_DEG_LAT)
      for (let x = x0; x <= x1; x += stepM / kx) {
        if (!inside(x, y)) continue
        const g = elevationAt(x, y)
        if (!Number.isFinite(g)) continue
        if (g < lo) lo = g
        if (g > hi) hi = g
      }
  }
  return hi >= lo ? { ...reference, takeoffReliefM: hi - lo } : reference
}

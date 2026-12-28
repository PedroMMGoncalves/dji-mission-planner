/**
 * As curvas coordenadas com que uma rota se exporta (coordinatedTurnAt), na forma que as
 * zonas a não sobrevoar usam: o contorno e a verificação têm de contar com o mesmo
 * amortecimento que o KMZ leva. Lógica pura.
 */
import { coordinatedTurnAt } from '../utils/exporters.js'

/**
 * @param {{coordinatedTurnM?: number|null, coordinatedCornerM?: number|null}} o os da exportação
 * @returns {import('./noFly.js').RouteTurns|null} null quando a rota pára nos cantos
 */
export function routeTurns({ coordinatedTurnM = null, coordinatedCornerM = null }) {
  if (!(coordinatedTurnM > 0)) return null
  const cornerM = coordinatedCornerM > 0 ? coordinatedCornerM : null
  return {
    dampingAt: (flight, i) => coordinatedTurnAt(flight, i, coordinatedTurnM, cornerM)?.damping ?? 0,
    maxM: Math.min(coordinatedTurnM, cornerM ?? coordinatedTurnM),
  }
}

// Distâncias e rumos curtos, no plano local.
import { M_PER_DEG_LAT, metersPerDegLon } from '../units.js'

export { SAME_POINT_M } from '../../mission/limits/geometry.js'

/**
 * Distância (m) entre dois pontos a poucos quilómetros, no plano local à
 * latitude média: a menos de 1 ppm da esfera, e dez vezes mais rápida do que
 * o turf — a divisão em voos mede centenas de milhares de ligações (#146).
 */
export function shortDistM(p, q) {
  const kx = metersPerDegLon((p[1] + q[1]) / 2)
  return Math.hypot((q[0] - p[0]) * kx, (q[1] - p[1]) * M_PER_DEG_LAT)
}

/** Rumo (graus) de uma linha curta, no mesmo plano local. */
export function shortBearingDeg(p, q) {
  const kx = metersPerDegLon((p[1] + q[1]) / 2)
  return (Math.atan2((q[0] - p[0]) * kx, (q[1] - p[1]) * M_PER_DEG_LAT) * 180) / Math.PI
}

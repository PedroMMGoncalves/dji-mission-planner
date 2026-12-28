/**
 * O tamanho de uma área: três pontos em linha, ou uma tira de centímetros, têm contorno e
 * passavam por uma área (0,00 ha, «pode exportar»). Recusa-se onde se desenha, edita e
 * importa; num projecto aberto com uma assim, é o plano que a recusa (areaPipeline/plan.js).
 */
import * as turf from '@turf/turf'
import { AREA_MIN_M2, AREA_MIN_WIDTH_M } from './limits/geometry.js'

/**
 * A área (m²) e a largura média (m): a de uma tira comprida é a dela, a de um quadrado
 * metade do lado (duas vezes a área pelo perímetro).
 * @param {import('geojson').Feature<any>} polygon
 */
function sizeOf(polygon) {
  const perimeterM = turf.length(turf.polygonToLine(polygon), { units: 'meters' })
  const m2 = turf.area(polygon)
  return { m2, widthM: perimeterM > 0 ? (2 * m2) / perimeterM : 0 }
}

/**
 * Se um contorno é pequeno ou estreito de mais para ser uma área a levantar. Num que se
 * cruza as partes descontam-se umas às outras: aí conta o contorno à volta de tudo.
 * @param {number[][]} ring anel aberto
 * @param {boolean} [crosses]
 */
export function areaTooSmall(ring, crosses = false) {
  const hull = turf.convex(turf.points(ring))
  // todos os pontos em linha
  if (!hull) return true
  const { m2, widthM } = sizeOf(crosses ? hull : turf.polygon([[...ring, ring[0]]]))
  return m2 < AREA_MIN_M2 || widthM < AREA_MIN_WIDTH_M
}

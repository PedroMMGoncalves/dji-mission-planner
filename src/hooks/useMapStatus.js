/**
 * O que o leitor de ecrã ouve do que se faz no mapa pelo teclado: a área acabada e o sítio
 * a que as setas levam um vértice ou a área. A região está sempre montada (MapPane) e o texto
 * escreve-se-lhe directamente, depois de a geometria nova existir; setas seguidas dizem só o
 * sítio em que se pára.
 */
import { useEffect, useRef } from 'react'
import { areaPivot, areaSide } from '../mission/areaTransform.js'
import { coordTexts } from '../mission/coordinates.js'
import { azimuthText, draftTotals } from '../mission/drawMeasure.js'

/** Quanto se espera pela última de várias setas (ms). */
const PAUSE_MS = 400

/**
 * @typedef {{kind: 'done'|'vertex'|'move'|'turn'}} MapEdit um objecto novo a cada edição
 * @param {{
 *   edit: MapEdit|null, ring: number[][]|null,
 *   selected: {zone: number|null, index: number, point: number[]}|null, zoneNumber: number|null,
 *   system: import('../mission/coordinates.js').CoordSystem,
 *   t: (key: string, vars?: Record<string, any>) => string,
 * }} o
 * @returns {{current: HTMLParagraphElement|null}} a região
 */
export function useMapStatus(o) {
  const ref = useRef(/** @type {HTMLParagraphElement|null} */ (null))
  const now = useRef(o)
  useEffect(() => {
    now.current = o
  })
  const { edit } = o
  useEffect(() => {
    if (!edit) return
    const wait = setTimeout(() => {
      if (ref.current) ref.current.textContent = mapStatus(edit.kind, now.current)
    }, PAUSE_MS)
    return () => clearTimeout(wait)
  }, [edit])
  return ref
}

/** O texto de uma edição, com a geometria que ficou. */
export function mapStatus(kind, { ring, selected, zoneNumber, system, t }) {
  const at = (point) => {
    const [x, y] = coordTexts(point, system)
    return t(system === 'pttm06' ? 'map.said.atTm06' : 'map.said.atWgs84', { x, y })
  }
  if (kind === 'vertex') {
    if (!selected) return ''
    const i = selected.index + 1
    const name =
      selected.zone == null
        ? t('map.vertexArea', { i })
        : t('map.vertexZone', { i, n: zoneNumber ?? selected.zone + 1 })
    return `${name}: ${at(selected.point)}`
  }
  if (!ring?.length) return ''
  if (kind === 'done')
    return t('map.said.done', {
      n: ring.length,
      ha: ((draftTotals(ring, true).areaM2 ?? 0) / 10000).toFixed(2),
    })
  if (kind === 'turn') return t('map.said.turn', { deg: azimuthText(areaSide(ring, 0).deg) })
  return t('map.said.move', { at: at(areaPivot(ring)) })
}

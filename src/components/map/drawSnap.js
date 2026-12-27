// Mapa: a prisão do cursor a vértices e lados existentes (#274), ao desenhar, ao medir
// e ao arrastar um vértice. As contas estão em mission/vertexSnap.js.
import L from 'leaflet'
import { nearbyLines } from '../../mission/referenceLayer.js'
import { VERTEX_SNAP_PX } from '../../mission/limits/precision.js'
import { snapRings, snapTo } from '../../mission/vertexSnap.js'
import { toLatLng } from './leaflet.js'

/**
 * Diz ao estado do desenho a que se prende um ponto, com o mapa como está.
 * @param {{mapRef: any, store: any, ring: any, holes: any, cells: any, reference?: any[]}} o
 *   `reference`: as camadas de referência à vista, a que tudo se prende
 */
export function offerSnap({ mapRef, store, ring, holes, cells, reference = [] }) {
  const map = mapRef.current
  if (!map) return
  const project = (p) => map.latLngToContainerPoint(toLatLng(p))
  store.set({
    catchAt: (at, dragged = null) =>
      snapTo(at, {
        rings: snapRings({ ring, holes, cells }, dragged),
        lines: nearbyLines(reference, at, { project, tolPx: VERTEX_SNAP_PX }),
        project,
      }),
  })
  return () => store.set({ catchAt: null })
}

/** O anel a âmbar no vértice (maior) ou no lado a que se está preso. */
export const snapMark = ({ point, kind }) =>
  L.circleMarker(toLatLng(point), {
    radius: kind === 'vertex' ? 13 : 9,
    color: '#fbbf24',
    weight: 3,
    fill: false,
    interactive: false,
    className: `snap-mark snap-${kind}`,
  })

/** Põe no estado o cursor e as teclas de cada movimento do rato; devolve a limpeza. */
export function followCursor(map, store) {
  const onMove = (e) =>
    store.set({
      cursor: [e.latlng.lng, e.latlng.lat],
      shift: e.originalEvent.shiftKey,
      alt: e.originalEvent.altKey,
    })
  const onOut = () => store.set({ cursor: null })
  map.on('mousemove', onMove)
  // o do contentor: o «mouseout» do Leaflet nem sempre chega ao mapa quando o rato sai
  const box = map.getContainer()
  box.addEventListener('mouseleave', onOut)
  return () => {
    map.off('mousemove', onMove)
    box.removeEventListener('mouseleave', onOut)
  }
}

/** Um vértice ou ponto intermédio que se prende enquanto se arrasta (menos com Alt). */
export function snapWhileDragging({ marker, map, zone, stateRef }) {
  let mark = null
  const clear = () => {
    mark?.remove()
    mark = null
  }
  // o Alt a meio do arrasto não abre o menu do browser
  const keepAlt = (e) => {
    if (e.key === 'Alt') e.preventDefault()
  }
  const end = () => {
    clear()
    window.removeEventListener('keydown', keepAlt, true)
    window.removeEventListener('keyup', keepAlt, true)
  }
  marker.on('dragstart', () => {
    window.addEventListener('keydown', keepAlt, true)
    window.addEventListener('keyup', keepAlt, true)
  })
  marker.on('drag', (e) => {
    clear()
    const { catchAt } = stateRef.current.draftStore.get()
    if (!catchAt || e.originalEvent?.altKey) return
    const { lng, lat } = marker.getLatLng()
    const hit = catchAt([lng, lat], { zone })
    if (!hit) return
    marker.setLatLng(toLatLng(hit.point))
    mark = snapMark(hit).addTo(map)
  })
  marker.on('dragend remove', end)
}

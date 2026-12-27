// Mapa: as medidas de um desenho por acabar (#274): o comprimento de cada lado, o
// lado que se está a desenhar com o rótulo junto do cursor, e o alcance visual das bases.
import L from 'leaflet'
import { nextOf } from '../../hooks/useDraftEntry.js'
import { azimuthText, draftSides, nearestBase } from '../../mission/drawMeasure.js'
import { DRAFT_LABEL_MIN_PX } from '../../mission/limits/interface.js'
import { toLatLng } from './leaflet.js'

const SKY = '#38bdf8'
const AMBER = '#fbbf24'

/** Um elemento com uma classe e texto (ou filhos). */
function el(className, ...content) {
  const node = document.createElement('span')
  node.className = className
  node.append(...content)
  return node
}

const label = (at, className, node) =>
  L.marker(toLatLng(at), {
    icon: L.divIcon({ className, html: node, iconSize: null }),
    interactive: false,
    keyboard: false,
    zIndexOffset: 900,
  })

/**
 * Desenha as medidas e segue o rato; devolve a limpeza. Os lados e os círculos
 * refazem-se com os vértices (o efeito do MapView corre de novo); o lado em curso
 * e o rótulo dele, a cada mudança do estado das medidas, sem passar pelo React.
 * @param {{
 *   mapRef: any,
 *   entry: any,
 *   drawing: boolean,
 *   draftVertices: number[][],
 *   bases: Array<{label: string, color: string, point: number[], reachM: number|null}>,
 *   t: (key: string, vars?: Record<string, any>) => string,
 * }} o
 */
export function addDraftMeasures({ mapRef, entry, drawing, draftVertices, bases, t }) {
  const map = mapRef.current
  if (!map || !drawing) return
  const { store } = entry
  const sides = L.layerGroup().addTo(map)
  const live = L.layerGroup().addTo(map)

  for (const b of bases) {
    if (!(b.reachM > 0)) continue
    L.circle(toLatLng(b.point), {
      radius: b.reachM,
      color: b.color,
      weight: 2,
      dashArray: '10 6',
      fill: false,
      interactive: false,
      className: 'draft-reach',
    }).addTo(sides)
    const top = L.latLng(toLatLng(b.point))
      .toBounds(2 * b.reachM)
      .getNorth()
    label(
      [b.point[0], top],
      'draft-side-label',
      el('', t('draw.reach', { label: b.label, m: Math.round(b.reachM) })),
    ).addTo(sides)
  }

  // um lado curto no ecrã fica sem rótulo: tapava-o a ele e aos vizinhos
  const sideLabels = L.layerGroup().addTo(sides)
  const drawSides = () => {
    sideLabels.clearLayers()
    draftSides(draftVertices).forEach((s, i) => {
      const [p, q] = [draftVertices[i], draftVertices[i + 1]].map((v) =>
        map.latLngToLayerPoint(toLatLng(v)),
      )
      if (p.distanceTo(q) < DRAFT_LABEL_MIN_PX) return
      label(s.mid, 'draft-side-label', el('', `${s.m.toFixed(1)} m`)).addTo(sideLabels)
    })
  }
  drawSides()

  const drawLive = () => {
    live.clearLayers()
    const s = store.get()
    const next = nextOf(s)
    const { vertices } = s
    const last = vertices[vertices.length - 1]
    // no círculo a medida é o raio, que está no rótulo dele (drawZones.js)
    if (!next || (s.shape?.circle && last)) return
    const held = next.lockD || next.lockA || next.snapped
    const color = held ? AMBER : SKY
    const line = (points, style) =>
      L.polyline(points.map(toLatLng), { color, interactive: false, ...style }).addTo(live)
    if (last) {
      line([last, next.point], { weight: 3, dashArray: '8 6', className: 'draft-live' })
      if (s.shape?.closed && vertices.length > 1)
        line([next.point, vertices[0]], { weight: 1.5, dashArray: '3 6', opacity: 0.7 })
      if (held)
        L.circleMarker(toLatLng(next.point), {
          radius: 5,
          color,
          fillColor: color,
          fillOpacity: 1,
          interactive: false,
        }).addTo(live)
    }
    const near = nearestBase(next.point, bases)
    if (!last && !near) return
    const box = el('draft-tag')
    if (last) {
      const m = el(next.lockD ? 'held' : '', `${next.m.toFixed(1)} m`)
      const deg = el(next.lockA || next.snapped ? 'held' : '', `${azimuthText(next.deg)}°`)
      const row = el('draft-tag-row', m, ' · ', deg)
      if (next.snapped) row.append(' · ', el('held', t('draw.snapped')))
      box.append(row)
    }
    if (near)
      box.append(
        el(
          `draft-tag-row small${near.beyond ? ' beyond' : ''}`,
          t(near.beyond ? 'draw.baseBeyond' : 'draw.base', {
            label: near.base.label,
            m: Math.round(near.m),
          }),
        ),
      )
    // ao lado do cursor, do lado em que cabe no mapa
    const at = s.cursor ?? next.point
    const p = map.latLngToContainerPoint(toLatLng(at))
    const size = map.getSize()
    const tag = label(at, 'draft-tag-anchor', box).addTo(live)
    const w = box.offsetWidth
    const h = box.offsetHeight
    const x = p.x + 18 + w > size.x ? -18 - w : 18
    const y = p.y + 18 + h > size.y ? -18 - h : 18
    tag.getElement().firstElementChild.style.transform = `translate(${x}px, ${y}px)`
  }
  drawLive()
  const stop = store.subscribe(drawLive)

  const onMove = (e) =>
    store.set({ cursor: [e.latlng.lng, e.latlng.lat], shift: e.originalEvent.shiftKey })
  const onOut = () => store.set({ cursor: null })
  const onZoom = () => {
    drawSides()
    drawLive()
  }
  map.on('mousemove', onMove)
  // o do contentor: o «mouseout» do Leaflet nem sempre chega ao mapa quando o rato sai
  const box = map.getContainer()
  box.addEventListener('mouseleave', onOut)
  map.on('zoomend', onZoom)
  // o Shift é dos ângulos: arrastar com ele não aproxima o mapa
  map.boxZoom.disable()
  return () => {
    stop()
    map.off('mousemove', onMove)
    box.removeEventListener('mouseleave', onOut)
    map.off('zoomend', onZoom)
    map.boxZoom.enable()
    sides.remove()
    live.remove()
  }
}

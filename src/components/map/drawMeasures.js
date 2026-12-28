// Mapa: as medidas de um desenho por acabar (#274): o comprimento de cada lado, o
// lado que se está a desenhar com o rótulo junto do cursor, e o alcance visual das bases.
import L from 'leaflet'
import { nextOf, pulling, rectOf } from '../../hooks/useDraftEntry.js'
import {
  areaText,
  azimuthText,
  draftSides,
  draftTotals,
  nearestBase,
  worstBase,
} from '../../mission/drawMeasure.js'
import { DRAFT_LABEL_MIN_PX } from '../../mission/limits/interface.js'
import { followCursor, snapMark } from './drawSnap.js'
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

  /** A distância a uma base, por baixo das medidas. */
  const baseRow = (near) =>
    el(
      `draft-tag-row small${near.beyond ? ' beyond' : ''}`,
      t(near.beyond ? 'draw.baseBeyond' : 'draw.base', {
        label: near.base.label,
        m: Math.round(near.m),
      }),
    )
  const caughtText = (on) => el('held', t(on === 'vertex' ? 'draw.onVertex' : 'draw.onSide'))
  /** O rótulo ao lado de `at`, do lado em que cabe no mapa; de preferência, longe de `from`. */
  const putTag = (at, box, from = null) => {
    const p = map.latLngToContainerPoint(toLatLng(at))
    const size = map.getSize()
    const tag = label(at, 'draft-tag-anchor', box).addTo(live)
    const w = box.offsetWidth
    const h = box.offsetHeight
    const back = from ? map.latLngToContainerPoint(toLatLng(from)) : p
    const side = (v, b, len, max) => {
      const [after, before] = [v + 18 + len <= max, v - 18 - len >= 0]
      return (v < b ? before : !after) ? -18 - len : 18
    }
    const x = side(p.x, back.x, w, size.x)
    const y = side(p.y, back.y, h, size.y)
    tag.getElement().firstElementChild.style.transform = `translate(${x}px, ${y}px)`
  }

  /** O rectângulo a ser puxado da linha de base. */
  const drawRect = (s) => {
    const rect = rectOf(s)
    if (!rect) return
    const { lock, on, m, ring, far } = rect
    if (on) snapMark({ point: rect.point, kind: on }).addTo(live)
    const color = lock || on ? AMBER : SKY
    L.polygon(ring.map(toLatLng), {
      color,
      weight: 2,
      dashArray: '8 6',
      fillColor: color,
      fillOpacity: 0.1,
      interactive: false,
      className: 'rect-preview',
    }).addTo(live)
    const box = el('draft-tag')
    const row = el(
      'draft-tag-row',
      t('draw.depthShort'),
      ' ',
      el(lock ? 'held' : '', `${m.toFixed(1)} m`),
      ` · ${areaText(draftTotals(ring, true).areaM2)}`,
    )
    if (on) row.append(' · ', caughtText(on))
    box.append(row)
    const near = worstBase(far, bases)
    if (near) box.append(baseRow(near))
    // sem o rato no mapa, ao lado do lado de lá, e não por cima do comprimento da linha de base
    const mid = (/** @type {number[][]} */ [p, q]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    putTag(s.cursor ?? mid(far), box, s.cursor ? null : mid(s.vertices))
  }

  const drawLive = () => {
    live.clearLayers()
    const s = store.get()
    if (pulling(s)) {
      drawRect(s)
      return
    }
    const next = nextOf(s)
    const { vertices } = s
    const last = vertices[vertices.length - 1]
    if (next?.on) snapMark({ point: next.point, kind: next.on }).addTo(live)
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
      if (next.on) row.append(' · ', caughtText(next.on))
      box.append(row)
    }
    if (near) box.append(baseRow(near))
    putTag(s.cursor ?? next.point, box)
  }
  drawLive()
  const stop = store.subscribe(drawLive)

  const onZoom = () => {
    drawSides()
    drawLive()
  }
  const unfollow = followCursor(map, store)
  map.on('zoomend', onZoom)
  // o Shift é dos ângulos: arrastar com ele não aproxima o mapa
  map.boxZoom.disable()
  return () => {
    stop()
    unfollow()
    map.off('zoomend', onZoom)
    map.boxZoom.enable()
    sides.remove()
    live.remove()
  }
}

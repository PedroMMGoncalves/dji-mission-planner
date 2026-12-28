// Mapa: a operação do dia (o voo em foco e os vistos dos feitos).
import L from 'leaflet'
import { blockRing } from '../../mission/baseLayout.js'
import { toLatLng } from './leaflet.js'

/**
 * Os voos feitos: as linhas de cada bloco esbatidas por um véu escuro, e um visto ao lado do
 * rótulo do voo — a forma, e não só a cor, em cima do fundo escuro ou das imagens.
 * @param {{layersRef: any, blocks: any, dayDone: any}} o
 */
export function drawDone({ layersRef, blocks, dayDone }) {
  const g = layersRef.current?.done
  if (!g) return
  g.clearLayers()
  const byId = new Map((blocks ?? []).map((b) => [b.id, b]))
  for (const id of dayDone ?? []) {
    const block = byId.get(id)
    const first = block?.lines?.[0]
    if (!first) continue
    const ring = blockRing(block)
    if (ring.length >= 3)
      L.polygon(ring.map(toLatLng), {
        stroke: false,
        fillColor: '#0A0F1C',
        fillOpacity: 0.6,
        interactive: false,
        className: 'day-done-veil',
      }).addTo(g)
    // no sítio do rótulo do voo (o meio da primeira faixa), ao canto dele
    const mid = [(first[0][0] + first[1][0]) / 2, (first[0][1] + first[1][1]) / 2]
    L.marker(toLatLng(mid), {
      icon: L.divIcon({
        className: 'day-done-mark',
        html: `<span data-block-id="${id}"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></span>`,
        iconSize: null,
      }),
      interactive: false,
      zIndexOffset: 800,
    }).addTo(g)
  }
}

/**
 * O contorno do bloco, o anel de onde descola e o rótulo do voo em foco; devolve a limpeza.
 * @param {{
 *   layersRef: any,
 *   blocks: any,
 *   dayFocus: any,
 *   mapRef: any,
 * }} o
 */
export function drawDay({ layersRef, blocks, dayFocus, mapRef }) {
  const g = layersRef.current?.day
  if (!g) return
  g.clearLayers()
  const byId = new Map((blocks ?? []).map((b) => [b.id, b]))
  if (!dayFocus) return
  for (const id of dayFocus.blockIds ?? []) {
    const ring = blockRing(byId.get(id))
    if (ring.length < 3) continue
    const ll = ring.map(toLatLng)
    L.polygon(ll, {
      color: '#0A0F1C',
      weight: 5,
      opacity: 0.75,
      fill: false,
      interactive: false,
    }).addTo(g)
    L.polygon(ll, { color: '#E0F2FE', weight: 2, fill: false, interactive: false }).addTo(g)
  }
  if (!dayFocus.point) return
  const at = toLatLng(dayFocus.point)
  L.circleMarker(at, {
    radius: 25,
    color: '#38BDF8',
    weight: 5,
    opacity: 0.45,
    fill: false,
    interactive: false,
  }).addTo(g)
  L.circleMarker(at, {
    radius: 21,
    color: '#E0F2FE',
    weight: 3,
    fill: false,
    interactive: false,
  }).addTo(g)
  const label = L.marker(at, {
    icon: L.divIcon({
      className: 'day-focus-label',
      html: `<span>${String(dayFocus.label ?? '').replace(/[<>&]/g, '')}</span>`,
      iconSize: null,
    }),
    interactive: false,
    zIndexOffset: 900,
  }).addTo(g)
  // o rótulo, centrado por cima do anel, não sai pelos lados do mapa: uma
  // base junto ao bordo leva-o para dentro
  const map = mapRef.current
  const place = () => {
    const el = /** @type {HTMLElement|null|undefined} */ (label.getElement()?.firstElementChild)
    if (!map || !el) return
    const half = el.offsetWidth / 2
    const x = map.latLngToContainerPoint(at).x
    const room = map.getSize().x
    const dx = x - half < 8 ? 8 - (x - half) : x + half > room - 8 ? room - 8 - (x + half) : 0
    el.style.marginLeft = `${Math.round(dx)}px`
  }
  place()
  map?.on('move zoom resize', place)
  return () => {
    map?.off('move zoom resize', place)
  }
}

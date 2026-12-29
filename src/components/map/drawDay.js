// Mapa: a operação do dia (o voo em foco e os vistos dos feitos).
import L from 'leaflet'
import { blockRing } from '../../mission/baseLayout.js'
import { toLatLng } from './leaflet.js'

/**
 * Os voos feitos: as linhas de cada bloco esbatidas por um véu escuro, e um visto ao lado do
 * rótulo do voo — a forma, e não só a cor, em cima do fundo escuro ou das imagens.
 * @param {{layersRef: any, blocks: any, dayDone: any, labels: Map<any, number[]>}} o `labels`: o
 *   sítio do rótulo de cada voo (flightStyle.js)
 */
export function drawDone({ layersRef, blocks, dayDone, labels }) {
  const g = layersRef.current?.done
  if (!g) return
  g.clearLayers()
  const byId = new Map((blocks ?? []).map((b) => [b.id, b]))
  for (const id of dayDone ?? []) {
    const block = byId.get(id)
    const at = labels.get(id)
    if (!block || !at) continue
    const ring = blockRing(block)
    if (ring.length >= 3)
      L.polygon(ring.map(toLatLng), {
        stroke: false,
        fillColor: '#0A0F1C',
        fillOpacity: 0.6,
        interactive: false,
        className: 'day-done-veil',
      }).addTo(g)
    // no sítio do rótulo do voo, ao canto dele
    L.marker(toLatLng(at), {
      icon: L.divIcon({
        // o da calibração por baixo do ponto: por cima está o nome dela
        className: `day-done-mark${block.calibrationOnly ? ' below' : ''}`,
        html: `<span data-block-id="${id}"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></span>`,
        iconSize: null,
      }),
      interactive: false,
      zIndexOffset: 800,
    }).addTo(g)
  }
}

/** O padrão das riscas do chão já voado (MapView). */
export const FLOWN_HATCH = 'ja-voado'

const plain = (/** @type {any} */ s) => String(s ?? '').replace(/[<>&"]/g, '')

/**
 * O chão já voado com outro plano: o contorno de cada voo do registo, às riscas, com o
 * rótulo que tinha; e, ao pé do rótulo de cada voo novo que lhe fica por cima, quanto dele
 * já se voou.
 * @param {{layersRef: any, flown: {ground: import('../../mission/flownGround.js').FlownGround[],
 *   over: Map<number, import('../../mission/flownGround.js').FlownUnder>}|null,
 *   labels: Map<any, number[]>, t: (key: string, vars?: Record<string, any>) => string}} o
 *   `labels`: o sítio do rótulo de cada voo do plano (flightStyle.js)
 */
export function drawFlown({ layersRef, flown, labels, t }) {
  const g = layersRef.current?.flown
  if (!g) return
  g.clearLayers()
  for (const f of flown?.ground ?? []) {
    const style = { color: '#34d399', weight: 2, dashArray: '2 5', interactive: false }
    const line = f.shape.line
    if (line) L.polyline([line.p, line.q].map(toLatLng), style).addTo(g)
    else
      L.polygon(
        [f.ring, ...f.holes].map((r) => r.map(toLatLng)),
        { ...style, fillColor: `url(#${FLOWN_HATCH})`, fillOpacity: 1, className: 'flown-ground' },
      ).addTo(g)
    // ao canto de cima, para não ficar por baixo dos rótulos do plano
    const top = f.ring.reduce((a, p) => (p[1] - p[0] > a[1] - a[0] ? p : a))
    L.marker(toLatLng(top), {
      icon: L.divIcon({
        className: 'flown-label',
        html: `<span data-flown="${plain(f.label)}">${plain(t('legend.flownTag', { flight: f.label }))}</span>`,
        iconSize: null,
      }),
      interactive: false,
    }).addTo(g)
  }
  for (const [id, o] of flown?.over ?? []) {
    const at = labels.get(id)
    if (!at) continue
    L.marker(toLatLng(at), {
      icon: L.divIcon({
        className: 'flown-over-label',
        html: `<span data-block-id="${id}">${plain(t('day.flownShare', { p: Math.round(o.fraction * 100) }))}</span>`,
        iconSize: null,
      }),
      interactive: false,
      zIndexOffset: 700,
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

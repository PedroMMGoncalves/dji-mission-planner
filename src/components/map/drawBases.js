// Mapa: as bases de descolagem e as bacias de visão.
import L from 'leaflet'
import { hiddenStrips, radioStrips, ringLabelPoint } from '../../mission/viewshedPlan.js'
import { toLatLng } from './leaflet.js'

/**
 * Os pinos das bases, e a zona da seleccionada.
 * @param {{
 *   layersRef: any,
 *   bases: any,
 *   selectedBaseId: any,
 *   baseTitle: (base: any) => string,
 *   idle: (base: any) => boolean,
 *   stateRef: any,
 * }} o `idle`: nenhum voo do separador aberto sai desta base, e há outra de onde saem
 */
export function drawBases({ layersRef, bases, selectedBaseId, baseTitle, idle, stateRef }) {
  const g = layersRef.current?.bases
  if (!g) return
  g.clearLayers()
  for (const b of bases ?? []) {
    const sel = b.id === selectedBaseId
    if (sel) {
      if (b.reduced && b.requestedRadiusM > 0)
        L.circle(toLatLng(b.point), {
          radius: b.requestedRadiusM,
          color: b.color,
          weight: 1.5,
          dashArray: '6 6',
          fill: false,
          interactive: false,
        }).addTo(g)
      if (b.radiusM > 0)
        L.circle(toLatLng(b.point), {
          radius: b.radiusM,
          color: b.color,
          weight: 2,
          fillColor: b.color,
          fillOpacity: 0.12,
          interactive: false,
        }).addTo(g)
    }
    const icon = L.divIcon({
      className: 'base-marker-multi',
      html: `<div class="base-pin${sel ? ' selected' : ''}${idle(b) ? ' idle' : ''}" data-base-label="${b.label}" style="background:${b.color}">${b.label}</div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    })
    const marker = L.marker(toLatLng(b.point), {
      icon,
      draggable: true,
      zIndexOffset: sel ? 700 : 500,
      title: baseTitle(b),
      bubblingMouseEvents: false,
    }).addTo(g)
    marker.on('click', () => stateRef.current.onBaseSelect?.(b.id))
    marker.on('dragend', () => {
      const p = marker.getLatLng()
      stateRef.current.onBaseDrag?.(b.id, [p.lng, p.lat])
    })
  }
}

/**
 * As faixas tapadas e em risco de rádio, e a percentagem de cada bloco.
 * @param {{
 *   layersRef: any,
 *   viewshedLayerOn: boolean,
 *   viewsheds: any,
 *   radioLabel: string,
 * }} o
 */
export function drawViewsheds({ layersRef, viewshedLayerOn, viewsheds, radioLabel }) {
  const g = layersRef.current?.viewshed
  if (!g) return
  g.clearLayers()
  if (!viewshedLayerOn || !viewsheds) return
  for (const v of Object.values(viewsheds)) {
    const res = v.result && !v.result.error ? v.result : null
    if (res) {
      for (const bounds of hiddenStrips(res))
        L.rectangle(bounds, {
          stroke: false,
          fillColor: '#f97316',
          fillOpacity: 0.45,
          interactive: false,
          className: 'viewshed-hidden',
        }).addTo(g)
      // à vista, mas com o rádio em risco: mais claro e tracejado
      for (const bounds of radioStrips(res))
        L.rectangle(bounds, {
          color: '#facc15',
          weight: 1,
          dashArray: '3 3',
          fillColor: '#fde047',
          fillOpacity: 0.2,
          interactive: false,
          className: 'viewshed-radio',
        }).addTo(g)
    }
    const at = ringLabelPoint(v.ring)
    if (!at) continue
    const s = v.summary
    const text =
      s?.status === 'ok'
        ? s.radioOnly > 0
          ? radioLabel
              .replace('{vis}', String(s.visiblePct))
              .replace('{pct}', String(s.radioOnlyPct))
          : `${s.visiblePct} %`
        : s
          ? '?'
          : '…'
    L.marker(toLatLng(at), {
      icon: L.divIcon({
        className: `viewshed-label${s?.hidden > 0 || s?.radioOnly > 0 ? ' some-hidden' : ''}`,
        html: `<span data-block-id="${v.blockId}">${text}</span>`,
        iconSize: null,
      }),
      interactive: false,
      zIndexOffset: 300,
    }).addTo(g)
  }
}

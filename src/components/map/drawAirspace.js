// Mapa: as zonas da ANAC e as áreas das capitanias, no mapa da missão e no nacional.
import L from 'leaflet'
import { CAPITANIAS } from '../../data/capitanias.js'
import { zoneCounts } from '../../mission/airspace/check.js'
import { toLatLng } from './leaflet.js'

/** Três cores: o proibido, o proibido salvo autorização, e o que pede autorização ou tem condições. */
export const ZONE_COLORS = {
  prohibited: '#f87171',
  restricted: '#fb923c',
  authorization: '#fbbf24',
  conditional: '#fbbf24',
}
export const COAST_COLOR = '#67e8f9'
export const MISSION_COLOR = '#f8fafc'

const PANE = 'airspace'

/** O cheio de cada uma no mapa nacional: mais forte no que é proibido. */
export const ZONE_FILL = { prohibited: 0.24, restricted: 0.2 }

/** As que se desenham: em vigor ou por começar, com restrição. */
export const drawnZones = (zones, now, day = '') =>
  zones.filter((z) => z.type !== 'info' && !z.national && zoneCounts(z, now, day))

const rings = (areas) => areas.map((poly) => poly.map((ring) => ring.map(toLatLng)))

/** O desenho de uma zona. @param {import('../../mission/airspace/anac.js').Zone} z @param {any} opts */
export function zoneShape(z, opts) {
  const style = { color: ZONE_COLORS[z.type], weight: 1.5, ...opts }
  return z.circle
    ? L.circle(toLatLng(z.circle.center), { ...style, radius: z.circle.radiusM })
    : L.polygon(/** @type {any} */ (rings(z.areas)), style)
}

/** As áreas das capitanias: o mar a tracejado, os rios pelo eixo, e a faixa de terra que conta. */
export function coastShapes(coast, opts) {
  const style = { color: COAST_COLOR, interactive: false, ...opts }
  return CAPITANIAS.filter((c) => coast[c.id]).flatMap((c) => {
    const { areas, rios, orla } = coast[c.id]
    return [
      ...(orla?.length
        ? [
            L.polygon(/** @type {any} */ (rings(orla)), {
              weight: 1,
              opacity: 0.6,
              fillOpacity: 0.28,
              ...style,
            }),
          ]
        : []),
      L.polygon(/** @type {any} */ (rings(areas)), {
        weight: 1,
        opacity: 0.75,
        dashArray: '4 4',
        fillOpacity: 0.05,
        ...style,
      }),
      ...(rios.length
        ? [
            L.polyline(
              rios.map((l) => l.map(toLatLng)),
              { weight: 2.5, opacity: 0.8, ...style },
            ),
          ]
        : []),
    ]
  })
}

/**
 * A camada no mapa da missão: por baixo do que se planeia e transparente aos cliques.
 * @param {{mapRef: any, layersRef: any, on: boolean, zones: any[], coast: any, now: number}} o
 */
export function drawAirspace({ mapRef, layersRef, on, zones, coast, now }) {
  const map = mapRef.current
  const refs = layersRef.current
  const group = refs?.airspace
  if (!map || !group) return
  group.clearLayers()
  if (on !== map.hasLayer(group)) on ? group.addTo(map) : group.remove()
  if (!on) return
  if (!map.getPane(PANE)) map.createPane(PANE)
  refs.airspaceCanvas ??= L.canvas({ padding: 0.2, pane: PANE })
  const base = { renderer: refs.airspaceCanvas, pane: PANE, interactive: false }
  const shapes = [
    ...(coast ? coastShapes(coast, base) : []),
    ...drawnZones(zones, now).map((z) =>
      zoneShape(z, { ...base, fillOpacity: ZONE_FILL[z.type] ? ZONE_FILL[z.type] / 2 : 0.05 }),
    ),
  ]
  shapes.forEach((s) => s.addTo(group))
}

/**
 * O mapa nacional do espaço aéreo: as zonas da ANAC, as capitanias e a missão aberta,
 * sobre o satélite escurecido. À escala do país uma zona pequena é um ponto; de perto,
 * a área real. Um toque escolhe um ponto.
 */
import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { useLang, useT } from '../../i18n.jsx'
import { zoneName } from '../../i18n/airspace.js'
import { CAPITANIAS } from '../../data/capitanias.js'
import { DOT_PX } from '../../mission/limits/airspace.js'
import {
  MISSION_COLOR,
  ZONE_COLORS,
  ZONE_FILL,
  coastShapes,
  drawnZones,
  zoneShape,
} from '../map/drawAirspace.js'
import { toLatLng } from '../map/leaflet.js'
import { labelPoint, placeLabels } from './labels.js'

const label = (text, kind) =>
  L.divIcon({
    className: `air-label air-label-${kind}`,
    html: Object.assign(document.createElement('span'), { textContent: text }),
    iconSize: [0, 0],
  })

const PICK_PANE = 'air-pick'
const MARK_PANE = 'air-mark'
/** A escolhida: as mesmas cores, e cinzento para o que é só para saber. */
const PICK_COLORS = { ...ZONE_COLORS, info: '#cbd5e1' }

const LABEL_KIND = { prohibited: 'red', restricted: 'orange' }

/** Os nomes com mais proveito primeiro: as capitanias, a natureza e os aeroportos, e os militares. */
const LABEL_ORDER = { nature: 0, air: 1, notam: 1, military: 2 }

/**
 * @param {{zones: any[], coast: any, groups: Set<string>, now: number, point: number[]|null,
 *   day: string, picked: string|null, mission: any, view: {key: number, box: number[], maxZoom?: number}|null,
 *   onPoint: (p: number[]) => void}} props
 */
export default function AirspaceMap({
  zones,
  coast,
  groups,
  now,
  day,
  picked,
  point,
  mission,
  view,
  onPoint,
}) {
  const t = useT()
  const lang = /** @type {'pt'|'en'} */ (useLang())
  const boxRef = useRef(/** @type {HTMLDivElement|null} */ (null))
  const [map, setMap] = useState(/** @type {L.Map|null} */ (null))
  const [zoom, setZoom] = useState(0)
  const pick = useRef(onPoint)
  useEffect(() => {
    pick.current = onPoint
  })

  useEffect(() => {
    const m = L.map(/** @type {HTMLDivElement} */ (boxRef.current), {
      center: [39.6, -8.2],
      zoom: 7,
      zoomControl: false,
      // o país enche o mapa, em vez de ficar a meio de dois níveis
      zoomSnap: 0.25,
      preferCanvas: true,
    })
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19, className: 'air-imagery' },
    ).addTo(m)
    L.control.scale({ position: 'bottomright', imperial: false, maxWidth: 90 }).addTo(m)
    m.on('click', (e) => pick.current([e.latlng.lng, e.latlng.lat]))
    m.on('zoomend', () => setZoom(m.getZoom()))
    setZoom(m.getZoom())
    setMap(m)
    const resize = new ResizeObserver(() => m.invalidateSize())
    resize.observe(/** @type {HTMLDivElement} */ (boxRef.current))
    return () => {
      resize.disconnect()
      m.remove()
    }
  }, [])

  // os nomes do zoom e os créditos, na língua activa
  useEffect(() => {
    if (!map) return
    const control = L.control
      .zoom({ position: 'topright', zoomInTitle: t('map.zoomIn'), zoomOutTitle: t('map.zoomOut') })
      .addTo(map)
    const credits = [
      t('map.creditImagery'),
      'ANAC',
      'AMN',
      'CAOP © DGT',
      '© OpenStreetMap contributors',
    ]
    credits.forEach((c) => map.attributionControl.addAttribution(c))
    return () => {
      control.remove()
      credits.forEach((c) => map.attributionControl.removeAttribution(c))
    }
  }, [map, t])

  useEffect(() => {
    if (!map || !view) return
    const [w, s, e, n] = view.box
    map.fitBounds(
      [
        [s, w],
        [n, e],
      ],
      { padding: [16, 16], maxZoom: view.maxZoom ?? 14, animate: false },
    )
  }, [map, view])

  // as capitanias por baixo, depois as zonas, as proibidas por cima
  useEffect(() => {
    if (!map || !zoom) return
    const group = L.layerGroup()
    if (coast && groups.has('coast')) coastShapes(coast, {}).forEach((s) => s.addTo(group))
    const shown = drawnZones(zones, now, day)
      .filter((z) => groups.has(z.group))
      .sort((a, b) => (ZONE_FILL[a.type] ?? 0) - (ZONE_FILL[b.type] ?? 0))
    /** @type {{text: string, kind: string, at: number[], order: number, size: number}[]} */
    const names = []
    for (const z of shown) {
      const shape = zoneShape(z, {
        interactive: false,
        fillOpacity: ZONE_FILL[z.type] ?? 0.06,
      })
      const at = z.circle ? z.circle.center : labelPoint(z.areas)
      const box = z.circle
        ? L.latLng(at[1], at[0]).toBounds(z.circle.radiusM * 2)
        : /** @type {L.Polygon} */ (shape).getBounds()
      const [a, b] = [map.project(box.getSouthWest(), zoom), map.project(box.getNorthEast(), zoom)]
      const size = Math.max(b.x - a.x, a.y - b.y)
      if (size < DOT_PX)
        L.circleMarker(toLatLng(at), {
          radius: 4,
          color: '#020617',
          weight: 1,
          fillColor: ZONE_COLORS[z.type],
          fillOpacity: 1,
          interactive: false,
        }).addTo(group)
      else shape.addTo(group)
      if (size > 44)
        names.push({
          text: zoneName(z, lang),
          kind: LABEL_KIND[z.type] ?? 'amber',
          at,
          order: LABEL_ORDER[z.group],
          size,
        })
    }
    group.addTo(map)

    const coastNames =
      coast && groups.has('coast')
        ? CAPITANIAS.filter((c) => coast[c.id]).map((c) => ({
            text: c.name,
            kind: 'coast',
            at: coast[c.id].at,
            order: -1,
            size: 0,
          }))
        : []
    const wanted = [
      ...coastNames,
      ...names.sort((a, b) => a.order - b.order || b.size - a.size),
    ].map((n) => {
      const p = map.project(toLatLng(n.at), zoom)
      return { ...n, x: p.x, y: p.y }
    })
    for (const n of placeLabels(wanted))
      L.marker(toLatLng(n.at), {
        icon: label(n.text, n.kind),
        interactive: false,
        keyboard: false,
      }).addTo(group)
    return () => {
      group.remove()
    }
  }, [map, zoom, zones, coast, groups, now, day, lang])

  // a escolhida na lista desenha-se por cima, inteira, e o resto fica esbatido (airspace.css)
  useEffect(() => {
    if (!map || !picked) return
    const zone = zones.find((z) => z.id === picked)
    if (!zone && !coast?.[picked]) return
    if (!map.getPane(PICK_PANE)) map.createPane(PICK_PANE)
    const renderer = L.svg({ pane: PICK_PANE, padding: 0.5 })
    const style = { renderer, pane: PICK_PANE, interactive: false, weight: 3, opacity: 1 }
    const group = L.layerGroup(
      zone
        ? [zoneShape(zone, { ...style, color: PICK_COLORS[zone.type], fillOpacity: 0.3 })]
        : coastShapes({ [picked]: coast[picked] }, { ...style, fillOpacity: 0.2 }),
    ).addTo(map)
    // só o nome dela: noutra por cima, com o centro no mesmo sítio, o nome enganava
    const [at, name] = zone
      ? [zone.circle ? zone.circle.center : labelPoint(zone.areas), zoneName(zone, lang)]
      : [coast[picked].at, CAPITANIAS.find((c) => c.id === picked)?.name ?? '']
    L.marker(toLatLng(at), {
      icon: label(name, 'picked'),
      interactive: false,
      keyboard: false,
    }).addTo(group)
    const box = map.getContainer()
    box.classList.add('air-picked')
    return () => {
      box.classList.remove('air-picked')
      group.remove()
      renderer.remove()
    }
  }, [map, picked, zones, coast, lang])

  useEffect(() => {
    if (!map || !mission) return
    const style = { color: MISSION_COLOR, weight: 2, interactive: false }
    const group = L.layerGroup([
      ...mission.rings.map((r) => L.polygon(r.map(toLatLng), { ...style, fillOpacity: 0.1 })),
      ...(mission.rings.length
        ? []
        : mission.lines.map((l) =>
            l.length > 1
              ? L.polyline(l.map(toLatLng), style)
              : L.circleMarker(toLatLng(l[0]), { ...style, radius: 4 }),
          )),
    ]).addTo(map)
    return () => {
      group.remove()
    }
  }, [map, mission])

  useEffect(() => {
    if (!map || !point) return
    const at = toLatLng(point)
    // num painel seu: uma zona realçada esbate as outras, e não o ponto
    if (!map.getPane(MARK_PANE)) map.createPane(MARK_PANE)
    const renderer = L.svg({ pane: MARK_PANE })
    const mark = L.layerGroup([
      L.circleMarker(at, {
        radius: 13,
        color: '#fff',
        weight: 2,
        fillOpacity: 0,
        interactive: false,
        pane: MARK_PANE,
        renderer,
      }),
      L.circleMarker(at, {
        radius: 4,
        color: '#0f172a',
        weight: 1.5,
        fillColor: '#fff',
        fillOpacity: 1,
        interactive: false,
        pane: MARK_PANE,
        renderer,
      }),
    ]).addTo(map)
    // um ponto escolhido na lista fica à vista
    if (!map.getBounds().contains(at)) map.panTo(at, { animate: false })
    return () => {
      mark.remove()
      renderer.remove()
    }
  }, [map, point])

  return (
    <div
      ref={boxRef}
      role="application"
      aria-label={t('air.title')}
      data-testid="airspace-map"
      className="air-map h-full w-full"
    />
  )
}

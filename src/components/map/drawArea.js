// Mapa: a área (rascunho, contorno, zonas, vértices e células).
import L from 'leaflet'
import { draftShapeOf } from '../../mission/drawMeasure.js'
import { SECOND_CLICK_MS } from '../../mission/limits/interface.js'
import { drawVertices } from './drawVertices.js'
import { MAP_CLICK_MODES } from '../../mission/mapModes.js'
import { BACK, ZONE_DRAFT_COLOR, toLatLng } from './leaflet.js'

/** Uma zona a não sobrevoar. */
const NO_FLY_STYLE = {
  color: '#f87171',
  weight: 2,
  fillColor: '#ef4444',
  fillOpacity: 0.25,
  interactive: false,
}
/** E uma que fica fora da área, ou sai dela (#279): a mesma cor, com o traço partido. */
/** O padrão às riscas (MapView.jsx) do que fica fora do plano. */
export const LOST_HATCH = 'fora-do-plano'
const OUTSIDE_STYLE = { ...NO_FLY_STYLE, dashArray: '10 4', className: 'zone-outside' }

/**
 * Os vértices e a linha do desenho por acabar.
 * @param {{
 *   layersRef: any,
 *   mode: string,
 *   draftVertices: any,
 *   closeHint: string,
 *   stateRef: any,
 *   zoneShape?: string|null,
 * }} o `zoneShape`: a forma da zona que se está a desenhar, ou null (a área)
 */
export function drawDraft({
  layersRef,
  mode,
  draftVertices,
  closeHint,
  stateRef,
  zoneShape = null,
}) {
  const g = layersRef.current?.draft
  if (!g) return
  g.clearLayers()
  if (!draftShapeOf(mode) || draftVertices.length === 0) return

  const color = zoneShape ? ZONE_DRAFT_COLOR : '#38bdf8'
  if (draftVertices.length > 1) {
    L.polyline(draftVertices.map(toLatLng), {
      color,
      weight: 2,
      dashArray: '6 4',
    }).addTo(g)
  }
  // com 3 ou mais vértices o primeiro do polígono fecha-o (como o duplo
  // clique); a linha de base e o eixo do corredor não fecham. O clique nos
  // outros vértices não faz nada (não acrescenta um ponto em cima de outro):
  // o último ponto anula-se com Backspace, Ctrl+Z ou «Anular último»
  const closable =
    mode === 'draw' && (zoneShape ?? 'polygon') === 'polygon' && draftVertices.length >= 3
  const put = performance.now()
  draftVertices.forEach((v, i) => {
    const closer = closable && i === 0
    const m = L.circleMarker(toLatLng(v), {
      radius: closer ? 9 : 6,
      color: '#0f172a',
      weight: 2,
      fillColor: closer ? '#f8fafc' : color,
      fillOpacity: 1,
      className: closer ? 'draft-vertex draft-close' : 'draft-vertex',
      bubblingMouseEvents: false, // o clique no vértice não chega ao mapa
    }).addTo(g)
    if (closer) m.bindTooltip(closeHint, { direction: 'top', offset: [0, -10] })
    // sem um ouvinte de clique o Leaflet passaria o clique ao mapa. No círculo e na faixa o
    // clique é do mapa: um raio pequeno, ou a ponta ao pé do começo; menos o segundo de um
    // duplo clique, no vértice acabado de pôr
    const passes =
      mode === 'draw' &&
      (zoneShape === 'circle' || (zoneShape === 'strip' && i < draftVertices.length - 1))
    m.on('click', (e) => {
      const s = stateRef.current
      if (closer) s.onFinishDraw()
      else if (
        passes &&
        !(e.originalEvent?.detail > 1) &&
        performance.now() - put > SECOND_CLICK_MS
      ) {
        // o `latlng` do evento é o do centro da marca, e aqui conta o do rato
        const at = m._map.mouseEventToLatLng(e.originalEvent)
        s.onMapClick([at.lng, at.lat])
      }
    })
  })
}

/**
 * O contorno, as zonas de exclusão, os vértices, as células e as auto-intersecções.
 * @param {{
 *   layersRef: any,
 *   ring: any,
 *   valid: boolean,
 *   areaBack: boolean,
 *   cellsBack: boolean,
 *   holes: any,
 *   outsideZones?: number[][][],
 *   zoneNumbers?: number[],
 *   noFly: any,
 *   editable: boolean,
 *   dragEndRef: any,
 *   stateRef: any,
 *   gridCells: any,
 *   assignMode: boolean,
 *   tiles: any,
 *   disabledTiles: any,
 *   baseLayout: any,
 *   kinks: any,
 *   vertices: any,
 * }} o `vertices`: o que é só dos vértices (drawVertices)
 */
export function drawArea({
  layersRef,
  ring,
  valid,
  areaBack,
  cellsBack,
  holes,
  outsideZones = [],
  zoneNumbers = [],
  noFly,
  editable,
  dragEndRef,
  stateRef,
  gridCells,
  assignMode,
  tiles,
  disabledTiles,
  baseLayout,
  kinks,
  vertices,
}) {
  const g = layersRef.current?.polygon
  if (!g) return
  g.clearLayers()
  if (!ring) {
    // a redesenhar a área: as zonas de fora continuam lá, e vêem-se
    for (const z of outsideZones) L.polygon(z.map(toLatLng), OUTSIDE_STYLE).addTo(g)
    return
  }

  const color = valid ? '#38bdf8' : '#ef4444'
  const back = areaBack ? BACK : null
  const cellBack = cellsBack ? BACK : null
  const rings = [ring.map(toLatLng), ...(holes ?? []).map((h) => h.map(toLatLng))]
  // a classe é a âncora dos cliques do E2E: situa os pontos pela área no
  // ecrã, qualquer que seja o enquadramento ou o zoom
  L.polygon(rings, {
    color,
    weight: 2,
    fillColor: color,
    fillOpacity: 0.08,
    className: 'area-ring',
    ...back,
  }).addTo(g)
  // zonas de exclusão: o número de cada uma (o do painel) e, nas que não
  // se sobrevoam, o enchimento e o anel à distância da margem. Essas valem
  // para todos os modos: nunca passam a segundo plano
  const noFlySet = new Set(noFly?.indices ?? [])
  // o que elas cortaram da área e o plano não voa: às riscas, com o que lá falta
  for (const part of noFly?.lost ?? []) {
    L.polygon(
      part.rings.map((r) => r.map(toLatLng)),
      {
        color: '#cbd5e1',
        weight: 1.5,
        dashArray: '3 4',
        fillColor: `url(#${LOST_HATCH})`,
        fillOpacity: 1,
        interactive: false,
        className: 'area-lost',
        ...back,
      },
    ).addTo(g)
    L.marker(toLatLng(part.at), {
      icon: L.divIcon({
        className: 'area-lost-label',
        html: `<span>${part.text}</span>`,
        iconSize: null,
      }),
      interactive: false,
      ...back,
    }).addTo(g)
  }
  // as de fora da área (#279) seguem-se aos buracos: a mesma cor, com o traço partido
  const own = holes?.length ?? 0
  const zones = [...(holes ?? []), ...outsideZones]
  zones.forEach((h, i) => {
    const n = zoneNumbers[i] ?? i + 1
    const no = noFlySet.has(i)
    if (no) {
      L.polygon(h.map(toLatLng), i >= own ? OUTSIDE_STYLE : NO_FLY_STYLE).addTo(g)
      const z = noFly.zones?.find((q) => q.index === i)
      if (z?.outer)
        L.polygon(z.outer.map(toLatLng), {
          color: '#f87171',
          weight: 1,
          dashArray: '4 5',
          fill: false,
          interactive: false,
        }).addTo(g)
    }
    const c = h.reduce((s, p) => [s[0] + p[0] / h.length, s[1] + p[1] / h.length], [0, 0])
    L.marker(toLatLng(c), {
      icon: L.divIcon({
        className: 'block-label',
        html: `<span data-zone-id="${n}" style="border-color:${no ? '#f87171' : '#94a3b8'}">Z${n}</span>`,
        iconSize: null,
      }),
      interactive: false,
      ...(no ? null : back),
    }).addTo(g)
  })

  drawVertices({
    group: g,
    ring,
    holes: zones,
    zoneNumbers,
    noFlySet,
    editable,
    dragEndRef,
    stateRef,
    ...vertices,
  })

  // Nos modos de marcar ou desenhar («Marcar base», pontos de inspecção,
  // POI da órbita, eixo do corredor, pé da fachada...) a célula apanha o
  // clique, que tem de chegar ao mapa: senão desactivava a célula em vez
  // de fazer a acção do modo
  const toMapClick = (e) => {
    const s = stateRef.current
    if (!MAP_CLICK_MODES.has(s.mode)) return false
    s.onMapClick([e.latlng.lng, e.latlng.lat])
    return true
  }

  // Contornos das células da grelha de blocos; com uma base seleccionada,
  // clicar na célula passa o bloco para ela (o pino da base pode estar em
  // cima do rótulo)
  if (gridCells) {
    gridCells.forEach((cell, i) => {
      const p = L.polygon(cell.map(toLatLng), {
        color: '#f59e0b',
        weight: 1,
        dashArray: '3 4',
        fill: assignMode,
        fillOpacity: 0,
        opacity: 0.8,
        interactive: assignMode,
        bubblingMouseEvents: !assignMode,
        className: `block-cell block-cell-${i + 1}`,
        ...cellBack,
      }).addTo(g)
      if (assignMode && !cellsBack)
        p.on('click', (e) => {
          if (!toMapClick(e)) stateRef.current.onBlockClick?.(i + 1)
        })
    })
  }

  // Células do mosaico: clicar ativa/desativa cada quadrado (ou atribui a
  // base, conforme o painel); com bases, cada célula na cor da sua base
  if (tiles) {
    tiles.forEach((cell, i) => {
      const off = disabledTiles?.has(i)
      const tint = !off ? baseLayout?.byBlock?.[i + 1]?.color : null
      const on = tint ?? '#f59e0b'
      const p = L.polygon(cell.map(toLatLng), {
        color: off ? '#64748b' : on,
        weight: off ? 1 : 1.5,
        dashArray: off ? '2 5' : tint ? null : '3 4',
        fillColor: off ? '#64748b' : on,
        fillOpacity: off ? 0.04 : tint ? 0.16 : 0.08,
        opacity: off ? 0.5 : 0.9,
        bubblingMouseEvents: false,
        className: `block-cell block-cell-${i + 1}`,
        ...cellBack,
      }).addTo(g)
      p.on('click', (e) => {
        if (!toMapClick(e)) stateRef.current.onTileToggle(i)
      })
      if (off) {
        let c = [0, 0]
        for (const v of cell) c = [c[0] + v[0] / cell.length, c[1] + v[1] / cell.length]
        L.marker(toLatLng(c), {
          icon: L.divIcon({ className: 'tile-off-label', html: '✕', iconSize: null }),
          interactive: false,
          ...cellBack,
        }).addTo(g)
      }
    })
  }

  kinks.forEach((k) => {
    L.circleMarker(toLatLng(k), {
      radius: 8,
      color: '#ef4444',
      weight: 3,
      fill: false,
      ...back,
    }).addTo(g)
  })
}

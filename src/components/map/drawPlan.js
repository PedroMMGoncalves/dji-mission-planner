// Mapa: o plano de voo (margem, rota, faixas, rótulos e waypoints).
import L from 'leaflet'
import { blockRing } from '../../mission/baseLayout.js'
import { FLIGHT_DASHES } from '../../mission/flightStyle.js'
import { BACK, BLOCK_COLORS, toLatLng } from './leaflet.js'
import { LINE_W, StripedLine } from './stripedLine.js'

/** As cores das riscas: dois voos da mesma base têm a mesma, e a segunda fica clara. */
const stripeColors = (colors) =>
  new Set(colors).size > 1 ? colors : colors.map((c, i) => (i % 2 ? '#f8fafc' : c))

/**
 * A margem, a rota, as faixas de cada bloco com o rótulo, e os waypoints.
 * @param {{
 *   layersRef: any,
 *   containerRef: any,
 *   plan: any,
 *   areaBack: boolean,
 *   bufferOn: boolean,
 *   noFly: any,
 *   blocks: any,
 *   assignMode: boolean,
 *   baseLayout: any,
 *   tiles: any,
 *   gridCells: any,
 *   stretches: any,
 *   stateRef: any,
 *   flightStyle: {patterns: Map<any, number>, labels: Map<any, number[]>},
 *   only?: {label: string, color: string, at: number[]|undefined}|null,
 * }} o `only`: o voo de uma rota só com várias bases marcadas; `flightStyle`: o traço e o sítio do rótulo de cada voo (flightStyle.js)
 */
export function drawPlan({
  layersRef,
  containerRef,
  plan,
  areaBack,
  bufferOn,
  noFly,
  blocks,
  assignMode,
  baseLayout,
  tiles,
  gridCells,
  stretches,
  stateRef,
  flightStyle,
  only = null,
}) {
  const layers = layersRef.current
  if (!layers) return
  layers.buffer.clearLayers()
  layers.lines.clearLayers()
  // quantos troços às riscas o mapa desenha (os testes lêem-no)
  containerRef.current?.setAttribute('data-overlap-stretches', '0')
  containerRef.current?.setAttribute('data-transit-detours', '0')
  if (!plan || plan.error) return

  const back = areaBack ? BACK : null
  const renderer = areaBack ? layers.canvasBack : layers.canvas
  // Contorno da área expandida (buffer), só com margem
  if (bufferOn) {
    const bufferRing = plan.area.geometry.coordinates[0]
    L.polyline(bufferRing.map(toLatLng), {
      color: '#f59e0b',
      weight: 1.5,
      dashArray: '4 6',
      opacity: 0.9,
      interactive: false,
      ...back,
    }).addTo(layers.buffer)
  }

  // Caminho completo em serpentina (faixas + viragens)
  // com zonas a não sobrevoar e seguimento de terreno, as ligações levam
  // o contorno que a exportação lhes dá
  const detour = noFly?.detour ?? null
  // um voo só com o controlo cortado: desenha-se o que o KMZ voa
  const flown = blocks?.length === 1 && blocks[0].clipped ? blocks[0] : plan
  const flat = detour
    ? flown.lines.flatMap((seg, i) => [
        ...(i > 0 ? detour(flown.lines[i - 1][flown.lines[i - 1].length - 1], seg[0]) : []),
        ...seg,
      ])
    : flown.waypoints
  const path = flat.map(toLatLng)
  L.polyline(path, {
    color: '#22d3ee',
    weight: 1,
    dashArray: '2 4',
    opacity: 0.7,
    interactive: false,
    renderer,
  }).addTo(layers.lines)

  // Faixas de voo: uma cor por bloco (quando há divisão) ou ciano único
  const assign = assignMode && !areaBack && Boolean(baseLayout?.hasBases)
  // há células clicáveis (mosaico ou grelha)? senão, o contorno de cada bloco
  const hasCells = Boolean(tiles?.length || gridCells?.length)
  if (blocks && (blocks.length > 1 || baseLayout?.hasBases)) {
    // com bases: a cor da base do bloco; sem elas, uma cor por bloco
    const colorOf = new Map(
      blocks.map((b, i) => [
        b.id,
        baseLayout?.byBlock?.[b.id]?.color ?? BLOCK_COLORS[i % BLOCK_COLORS.length],
      ]),
    )
    blocks.forEach((block) => {
      const info = baseLayout?.byBlock?.[block.id]
      const color = colorOf.get(block.id)
      // as faixas, ou os troços delas, que só este bloco voa: cheias; sem
      // eventos: o clique tem de chegar à célula do bloco por baixo
      const dash = FLIGHT_DASHES[flightStyle.patterns.get(block.id) ?? 0]
      for (const points of stretches.solid.get(block.id) ?? block.lines)
        L.polyline(points.map(toLatLng), {
          color,
          weight: LINE_W,
          dashArray: dash.length ? dash.join(' ') : undefined,
          lineCap: dash.length ? 'butt' : 'round',
          interactive: false,
          renderer,
        }).addTo(layers.lines)
      // etiqueta com o número do voo ("A-1"; sem bases, 1, 2, ...), nas linhas dele, longe
      // dos vértices e das bases
      const at = flightStyle.labels.get(block.id)
      // (o da figura de calibração vai com ela: drawCalibration.js)
      if (!at || block.calibrationOnly) return
      const label = String(info?.flightLabel || block.id).replace(/[<>&]/g, '')
      const m = L.marker(toLatLng(at), {
        icon: L.divIcon({
          className: `block-label${assign ? ' clickable' : ''}`,
          html: `<span data-block-id="${block.id}" style="border-color:${color}">${label}</span>`,
          iconSize: null,
        }),
        interactive: assign,
        bubblingMouseEvents: false,
        // com uma base seleccionada, os rótulos ficam por cima dos pinos
        // das outras bases (abaixo do seleccionado)
        zIndexOffset: assign ? 650 : 0,
        ...back,
      }).addTo(layers.lines)
      if (assign) m.on('click', () => stateRef.current.onBlockClick?.(block.id))
      // blocos sem célula (divisão por faixas): o contorno do bloco é o
      // alvo do clique, invisível, para «clicar na área do bloco» servir
      if (assign && !hasCells) {
        const ring = blockRing(block)
        if (ring.length >= 3) {
          const area = L.polygon(ring.map(toLatLng), {
            stroke: false,
            fillOpacity: 0,
            bubblingMouseEvents: false,
            className: `block-cell block-cell-${block.id}`,
          }).addTo(layers.lines)
          area.on('click', () => stateRef.current.onBlockClick?.(block.id))
        }
      }
    })
    // onde dois ou mais blocos voam a mesma faixa (a margem e os
    // prolongamentos): uma só linha às riscas, nas cores deles (com a mesma base, a cor
    // dela e um tom claro)
    for (const { points, ids } of stretches.shared)
      new StripedLine(points.map(toLatLng), {
        colors: stripeColors(ids.map((id) => colorOf.get(id))),
        renderer,
      }).addTo(layers.lines)
    containerRef.current?.setAttribute('data-overlap-stretches', String(stretches.shared.length))
  } else {
    flown.lines.forEach((seg) => {
      L.polyline(seg.map(toLatLng), {
        color: only?.color ?? '#22d3ee',
        weight: 2.5,
        interactive: false,
        renderer,
      }).addTo(layers.lines)
    })
    if (only?.at)
      L.marker(toLatLng(only.at), {
        icon: L.divIcon({
          className: 'block-label',
          html: `<span data-only-flight style="border-color:${only.color}">${only.label.replace(/[<>&]/g, '')}</span>`,
          iconSize: null,
        }),
        interactive: false,
        keyboard: false,
        ...back,
      }).addTo(layers.lines)
  }

  // O trânsito que contorna uma zona: da base à primeira linha e da última de volta,
  // como vai no KMZ. O que vai a direito não se desenha
  const detours = (noFly?.transits ?? []).filter((t) => t.way || t.back)
  containerRef.current?.setAttribute('data-transit-detours', String(detours.length))
  for (const t of detours)
    for (const points of [t.way, t.back])
      if (points)
        L.polyline(points.map(toLatLng), {
          color: baseLayout?.byBlock?.[t.id]?.color ?? only?.color ?? '#22d3ee',
          weight: 2,
          dashArray: '6 5',
          opacity: 0.9,
          interactive: false,
          renderer,
        }).addTo(layers.lines)

  // Waypoints + início (verde) / fim (vermelho)
  flown.waypoints.forEach((w, i) => {
    const isFirst = i === 0
    const isLast = i === flown.waypoints.length - 1
    L.circleMarker(toLatLng(w), {
      radius: isFirst || isLast ? 7 : 2.5,
      color: '#0f172a',
      weight: 1,
      fillColor: isFirst ? '#4ade80' : isLast ? '#ef4444' : '#22d3ee',
      fillOpacity: 1,
      interactive: false,
      renderer,
    }).addTo(layers.lines)
  })
}

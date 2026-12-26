// Mapa: a área (rascunho, contorno, zonas, vértices, células e a pega que a move).
import L from 'leaflet'
import { BACK, MAP_CLICK_MODES, toLatLng } from './leaflet.js'

/**
 * Os vértices e a linha do desenho por acabar.
 * @param {{
 *   layersRef: any,
 *   mode: string,
 *   draftVertices: any,
 *   closeHint: string,
 *   stateRef: any,
 * }} o
 */
export function drawDraft({ layersRef, mode, draftVertices, closeHint, stateRef }) {
  const g = layersRef.current?.draft
  if (!g) return
  g.clearLayers()
  if ((mode !== 'draw' && mode !== 'face' && mode !== 'corridor') || draftVertices.length === 0)
    return

  if (draftVertices.length > 1) {
    L.polyline(draftVertices.map(toLatLng), {
      color: '#38bdf8',
      weight: 2,
      dashArray: '6 4',
    }).addTo(g)
  }
  // com 3 ou mais vértices o primeiro do polígono fecha-o (como o duplo
  // clique); a linha de base e o eixo do corredor não fecham. O clique nos
  // outros vértices não faz nada (não acrescenta um ponto em cima de outro):
  // o último ponto anula-se com Backspace, Ctrl+Z ou «Anular último»
  const closable = mode === 'draw' && draftVertices.length >= 3
  draftVertices.forEach((v, i) => {
    const closer = closable && i === 0
    const m = L.circleMarker(toLatLng(v), {
      radius: closer ? 9 : 6,
      color: '#0f172a',
      weight: 2,
      fillColor: closer ? '#f8fafc' : '#38bdf8',
      fillOpacity: 1,
      className: closer ? 'draft-vertex draft-close' : 'draft-vertex',
      bubblingMouseEvents: false, // o clique no vértice não chega ao mapa
    }).addTo(g)
    if (closer) m.bindTooltip(closeHint, { direction: 'top', offset: [0, -10] })
    // sem um ouvinte de clique o Leaflet passaria o clique ao mapa
    m.on('click', () => {
      if (closer) stateRef.current.onFinishDraw()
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
 * }} o
 */
export function drawArea({
  layersRef,
  ring,
  valid,
  areaBack,
  cellsBack,
  holes,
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
}) {
  const g = layersRef.current?.polygon
  if (!g) return
  g.clearLayers()
  if (!ring) return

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
  ;(holes ?? []).forEach((h, i) => {
    const no = noFlySet.has(i)
    if (no) {
      L.polygon(h.map(toLatLng), {
        color: '#f87171',
        weight: 2,
        fillColor: '#ef4444',
        fillOpacity: 0.25,
        interactive: false,
      }).addTo(g)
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
        html: `<span data-zone-id="${i + 1}" style="border-color:${no ? '#f87171' : '#94a3b8'}">Z${i + 1}</span>`,
        iconSize: null,
      }),
      interactive: false,
      ...(no ? null : back),
    }).addTo(g)
  })

  if (editable) {
    const icon = L.divIcon({ className: 'vertex-handle', iconSize: [12, 12] })
    ring.forEach((v, i) => {
      const m = L.marker(toLatLng(v), { icon, draggable: true }).addTo(g)
      m.on('dragend', () => {
        dragEndRef.current = performance.now()
        const p = m.getLatLng()
        stateRef.current.onVertexDrag(i, [p.lng, p.lat])
      })
      // toque longo (600 ms, sem arrastar) remove o vértice: a alternativa
      // táctil ao clique direito (M3-U23)
      const el = m.getElement()
      if (el) {
        let timer = null
        const cancel = () => {
          if (timer) clearTimeout(timer)
          timer = null
        }
        L.DomEvent.on(el, 'touchstart', () => {
          cancel()
          timer = setTimeout(() => {
            timer = null
            stateRef.current.onVertexDelete?.(i)
          }, 600)
        })
        L.DomEvent.on(el, 'touchend', cancel)
        L.DomEvent.on(el, 'touchmove', cancel)
        L.DomEvent.on(el, 'touchcancel', cancel)
      }
      // clique direito remove o vértice (mínimo 3)
      m.on('contextmenu', (e) => {
        e.originalEvent?.preventDefault()
        stateRef.current.onVertexDelete(i)
      })
    })

    // Pontos intermédios: arrastar insere um novo vértice nessa aresta
    const midIcon = L.divIcon({ className: 'midpoint-handle', iconSize: [10, 10] })
    ring.forEach((v, i) => {
      const next = ring[(i + 1) % ring.length]
      const mid = [(v[0] + next[0]) / 2, (v[1] + next[1]) / 2]
      const mm = L.marker(toLatLng(mid), { icon: midIcon, draggable: true }).addTo(g)
      mm.on('dragend', () => {
        dragEndRef.current = performance.now()
        const p = mm.getLatLng()
        stateRef.current.onVertexInsert(i + 1, [p.lng, p.lat])
      })
    })
  }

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

/**
 * A pega que move a área inteira; devolve a limpeza.
 * @param {{
 *   mapRef: any,
 *   areaMovable: boolean,
 *   anchorCenter: any,
 *   ring: any,
 *   moveHint: string,
 *   stateRef: any,
 * }} o
 */
export function addAreaHandle({ mapRef, areaMovable, anchorCenter, ring, moveHint, stateRef }) {
  const map = mapRef.current
  if (!map) return
  // só no modo de área: nos outros modos a pega ficaria no meio do mapa a
  // apanhar os cliques que marcam o corredor, a fachada ou a órbita
  if (!areaMovable) return
  const at = anchorCenter
    ? toLatLng(anchorCenter)
    : ring && ring.length >= 3
      ? L.latLngBounds(ring.map(toLatLng)).getCenter()
      : null
  if (!at) return
  const icon = L.divIcon({ className: 'anchor-handle', iconSize: [16, 16] })
  const marker = L.marker(at, { icon, draggable: true, zIndexOffset: 400 }).addTo(map)
  marker.bindTooltip(moveHint, { direction: 'top', offset: [0, -10] })
  // a pega fica no centro da área: num modo de marcar (base, ponto de
  // inspecção, POI) o clique nela é um clique no mapa nesse ponto
  marker.on('click', (e) => {
    const s = stateRef.current
    if (MAP_CLICK_MODES.has(s.mode)) s.onMapClick([e.latlng.lng, e.latlng.lat])
  })
  const origin = L.latLng(at)
  marker.on('dragend', () => {
    const p = marker.getLatLng()
    stateRef.current.onAreaMove([p.lng - origin.lng, p.lat - origin.lat])
  })
  return () => marker.remove()
}

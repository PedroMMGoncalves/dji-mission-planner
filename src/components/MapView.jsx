import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import { useLang, useT } from '../i18n.jsx'
import { tCount } from '../i18n/format.js'
import LayerLegend from './LayerLegend.jsx'
import { hiddenStrips, radioStrips, ringLabelPoint } from '../mission/viewshedPlan.js'
import { blockRing } from '../mission/baseLayout.js'
import { sharedStretches } from '../mission/blockOverlap.js'
import { stripePolygons } from '../utils/stripes.js'
import { fitPadding } from '../utils/mapFit.js'
import './MapView.css'

/** Espessura das faixas dos blocos no mapa (px), cheias ou às riscas. */
const LINE_W = 2.5
/** Comprimento de cada risca da sobreposição entre blocos (px). */
const STRIPE_PX = 12

/**
 * Uma faixa voada por dois ou mais blocos (sharedStretches): uma só linha,
 * com a espessura das cheias, às riscas nas cores dos blocos, à vez, com
 * cortes a 45° e sem falhas (stripePolygons). Desenha-se no canvas das
 * faixas; sem recorte à janela, para as riscas não mudarem de sítio ao
 * arrastar o mapa.
 */
const StripedLine = L.Polyline.extend({
  options: {
    colors: ['#22d3ee'],
    stripe: STRIPE_PX,
    weight: LINE_W,
    interactive: false,
    noClip: true,
    smoothFactor: 0,
  },
  _updatePath() {
    const ctx = this._renderer?._ctx
    const part = this._parts?.[0]
    if (!ctx || !part || part.length < 2) return
    const { colors, stripe, weight } = this.options
    // opacas: o canvas guarda a opacidade da última linha pintada (a
    // serpentina vai a 0,7)
    ctx.globalAlpha = 1
    for (let k = 1; k < part.length; k += 1) {
      const p0 = [part[k - 1].x, part[k - 1].y]
      const p1 = [part[k].x, part[k].y]
      for (const { points, index } of stripePolygons(p0, p1, { width: weight, stripe })) {
        ctx.beginPath()
        points.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.closePath()
        ctx.fillStyle = colors[((index % colors.length) + colors.length) % colors.length]
        ctx.fill()
      }
    }
  },
})

/**
 * Mapa Leaflet com camadas imperativas sincronizadas com o estado React:
 *  - desenho livre de polígonos (clique adiciona vértice, duplo-clique conclui)
 *  - vértices editáveis por arrasto após concluir
 *  - modo âncora (clique define o centro do retângulo, marcador arrastável)
 *  - área com buffer, linhas de voo em serpentina e waypoints
 *  - bases de descolagem (A, B, ...) arrastáveis, a zona da seleccionada, e
 *    os blocos na cor da sua base com o número do voo
 *  - bacias de visão (camada do controlo, desligada por omissão): as partes
 *    de cada bloco atrás do relevo vistas da base, a laranja; as à vista mas
 *    com o rádio em risco (zona de Fresnel), a amarelo tracejado; e a
 *    percentagem visível de cada bloco
 */

/** @type {(p: number[]) => [number, number]} */
const toLatLng = ([lon, lat]) => [lat, lon]

/**
 * O plano da área nos outros modos (#171): num painel do Leaflet só dele, por
 * baixo do que se está a planear, esbatido e transparente aos cliques
 * (MapView.css). Nada nele se arrasta nem se carrega.
 */
const BACK_PANE = 'area-back'
const BACK = { pane: BACK_PANE, interactive: false }

/** Modos em que um clique no mapa marca ou desenha (vértice, base, ponto, POI). */
const MAP_CLICK_MODES = new Set([
  'draw',
  'anchor',
  'base',
  'inspect',
  'face',
  'orbit',
  'corridor',
  'magcal',
  'takeoff',
])

/**
 * Camadas da missão na legenda do mapa: o grupo Leaflet de cada uma, o
 * texto e o símbolo, com as cores com que esta página as desenha. A
 * legenda só mostra as que têm conteúdo.
 */
const LEGEND_LAYERS = [
  { key: 'polygon', label: 'legend.area', kind: 'area', color: '#38bdf8' },
  { key: 'buffer', label: 'legend.buffer', kind: 'dashed', color: '#f59e0b' },
  { key: 'lines', label: 'legend.lines', kind: 'lines', color: '#22d3ee' },
  { key: 'photos', label: 'legend.photos', kind: 'photos', color: '#fde68a' },
  { key: 'gcps', label: 'legend.gcps', kind: 'gcp', color: '#fde047' },
  { key: 'bases', label: 'legend.bases', kind: 'base', color: '#38bdf8' },
  { key: 'inspect', label: 'legend.inspect', kind: 'inspect', color: '#f97316' },
  { key: 'corridor', label: 'legend.corridor', kind: 'corridor', color: '#f97316' },
  { key: 'face', label: 'legend.face', kind: 'face', color: '#f97316' },
  { key: 'orbit', label: 'legend.orbit', kind: 'orbit', color: '#38bdf8' },
  { key: 'circular', label: 'legend.circular', kind: 'circular', color: '#fde047' },
]

/** As camadas do plano da área, que nos outros modos ficam em segundo plano. */
const AREA_LAYERS = new Set(['polygon', 'buffer', 'lines', 'gcps', 'inspect'])

// Faixas de voo com divisão e sem bases: uma cor por bloco
const BLOCK_COLORS = [
  '#22d3ee',
  '#a3e635',
  '#f472b6',
  '#fbbf24',
  '#c084fc',
  '#34d399',
  '#fb923c',
  '#60a5fa',
]

/** Ícones do zoom e das camadas (traço, na cor do texto), em HTML para o Leaflet. */
const svgIcon = (size, sw, body) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
const ICON_ZOOM_IN = svgIcon(18, 2, '<path d="M12 5v14M5 12h14"/>')
const ICON_ZOOM_OUT = svgIcon(18, 2, '<path d="M5 12h14"/>')
const ICON_LAYERS = svgIcon(
  20,
  1.8,
  '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
)

export default function MapView({
  mode,
  draftVertices,
  ring,
  holes = null,
  // zonas a não sobrevoar (#86): { indices, zones, detour } (MapPane)
  noFly = null,
  valid,
  kinks,
  anchorCenter,
  bases = null,
  selectedBaseId = null,
  onBaseSelect,
  baseLayout = null,
  // com uma base seleccionada, o clique num bloco passa-o para ela
  assignMode = false,
  onBlockClick,
  plan,
  blocks,
  gridCells,
  tiles,
  disabledTiles,
  onTileToggle,
  gcps,
  onGcpDrag,
  photoPoints = null,
  inspectPoints,
  onInspectDrag,
  facePreview,
  corridorPreview,
  orbitPreview,
  circularPreview,
  onOrbitPoiDrag,
  fitKey,
  // a linha acabada de importar no Corredor ou na Face (useLineEdits)
  lineFit = null,
  missionMode = 'area',
  // o que flutua por cima do mapa e o enquadramento evita: { top, right },
  // refs da barra de desenho e do cartão das métricas aberto
  fitAvoid = null,
  editable,
  // o plano da área (contorno, faixas, GCP, pontos de inspecção) e as células da
  // divisão em segundo plano: o separador aberto é o de outra missão
  areaBack = false,
  cellsBack = false,
  areaMovable = false,
  onMapClick,
  onVertexDrag,
  onVertexInsert,
  onVertexDelete,
  onAreaMove,
  onBaseDrag,
  onFinishDraw,
  viewsheds = null,
  viewshedLayerOn = false,
  onViewshedLayer,
  // a margem só se desenha quando existe: a 0 % a linha tracejada caía
  // por cima do contorno da área
  bufferOn = true,
  // a operação do dia aberta (useDayOperation): o voo em foco ({blockIds,
  // baseId, label, key}: o contorno do bloco, o anel na base e o rótulo;
  // `key` muda em «Ver no mapa», que o enquadra) e os blocos dos voos feitos
  day = null,
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const layersRef = useRef(null)
  // os troços onde dois ou mais blocos voam a mesma faixa (a sobreposição
  // entre blocos), para os desenhar numa só linha às riscas, e o resto de
  // cada linha, cheio; e se há algum, para a legenda o dizer
  const stretches = useMemo(() => sharedStretches(blocks), [blocks])
  const hasOverlap = stretches.shared.length > 0

  // As callbacks/modo vivem num ref para os handlers Leaflet (registados uma
  // única vez) lerem sempre a versão atual sem re-registos.
  const stateRef = useRef(/** @type {any} */ ({}))
  // instante do fim do último arrasto de um marcador (vértice, ponto
  // intermédio, base): o «click» que o browser dispara a seguir ao mouseup
  // cai no mapa, porque o marcador foi redesenhado entretanto, e num modo de
  // clique (âncora, base, pontos) era tratado como um clique do operador — a
  // âncora voltava a centrar o rectângulo no sítio do vértice arrastado.
  // Começa em -Infinity: a zero, performance.now() nos primeiros 400 ms da
  // página ficava «logo a seguir a um arrasto» e o primeiro clique do
  // desenho perdia-se numa máquina rápida.
  const dragEndRef = useRef(-Infinity)
  // Escrito num efeito e não durante o render: mutar um ref no corpo do
  // componente é inseguro com renderização concorrente (React pode repetir
  // ou descartar o render). Os handlers imperativos abaixo só disparam por
  // acção do utilizador, sempre depois de o efeito ter corrido, pelo que
  // continuam a ler a versão mais recente.
  useEffect(() => {
    stateRef.current = {
      mode,
      onMapClick,
      onFinishDraw,
      onVertexDrag,
      onVertexInsert,
      onVertexDelete,
      onAreaMove,
      onBaseDrag,
      onBaseSelect,
      onBlockClick,
      onTileToggle,
      onInspectDrag,
      onGcpDrag,
      onOrbitPoiDrag,
      onViewshedLayer,
    }
  })

  // Inicialização única do mapa
  useEffect(() => {
    const map = L.map(containerRef.current, {
      center: [39.5, -8.0],
      zoom: 7,
      doubleClickZoom: false,
      // o zoom é criado no efeito de idioma, com os nomes traduzidos
      zoomControl: false,
    })

    const esriImagery = () =>
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 19, attribution: 'Imagens © Esri' },
      )
    const esriLabels = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19, maxNativeZoom: 18, zIndex: 3, attribution: 'Etiquetas © Esri' },
    )
    const hybrid = L.layerGroup([esriImagery(), esriLabels]).addTo(map)
    const sat = esriImagery()
    const topo = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19, maxNativeZoom: 19, attribution: 'Topográfico © Esri' },
    )
    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap contributors',
    })

    // Municípios (CAOP) — vetor local simplificado: linhas verde+branco e
    // etiquetas dependentes da escala (nomes visíveis a partir do zoom 9)
    const municipios = L.layerGroup()
    const caopLabels = L.layerGroup()
    let caopLoaded = false
    const syncCaopLabels = () => {
      const show = map.getZoom() >= 9 && map.hasLayer(municipios)
      if (show && !map.hasLayer(caopLabels)) caopLabels.addTo(map)
      if (!show && map.hasLayer(caopLabels)) caopLabels.remove()
    }
    const loadCaop = async () => {
      if (caopLoaded) return
      caopLoaded = true
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}caop-municipios.json`)
        const gj = await res.json()
        L.geoJSON(gj, {
          style: { color: '#16a34a', weight: 1.5, fill: false },
          interactive: false,
        }).addTo(municipios)
        L.geoJSON(gj, {
          style: { color: '#ffffff', weight: 0.75, fill: false },
          interactive: false,
        }).addTo(municipios)
        gj.features.forEach((f) => {
          const [lon, lat] = f.properties.lp
          L.marker([lat, lon], {
            icon: L.divIcon({
              className: 'caop-label',
              html: f.properties.n,
              iconSize: null,
            }),
            interactive: false,
          }).addTo(caopLabels)
        })
        syncCaopLabels()
      } catch {
        caopLoaded = false
      }
    }
    map.on('zoomend', syncCaopLabels)
    map.on('overlayadd', (e) => {
      if (e.layer === municipios) {
        loadCaop()
        syncCaopLabels()
      }
    })
    map.on('overlayremove', (e) => {
      if (e.layer === municipios) syncCaopLabels()
    })

    // Freguesias (CAOP) — WMS oficial da DGT
    const freguesias = L.tileLayer.wms('https://geo2.dgterritorio.gov.pt/geoserver/ows', {
      layers:
        'caop_continente:cont_freguesias,caop_raa:raa_cen_ori_freguesias,caop_raa:raa_oci_freguesias,caop_ram:ram_freguesias',
      format: 'image/png',
      transparent: true,
      maxZoom: 19,
      zIndex: 5,
      attribution: 'CAOP © DGT',
    })

    // Geologia (LNEG): as cartas geológicas e a carta da anomalia magnética
    // do sul de Portugal, dos serviços públicos de sig.lneg.pt, por cima do
    // mapa de base e semitransparentes — para ler a direcção das estruturas
    // e orientar as linhas de um levantamento geofísico. As cartas são
    // mosaicos em cache (Web Mercator), com o zoom nativo máximo de cada
    // serviço; a 1:50 000 só existe onde há folha publicada.
    const lneg = (service, maxNativeZoom) =>
      L.tileLayer(
        `https://sig.lneg.pt/server/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`,
        {
          maxZoom: 19,
          maxNativeZoom,
          opacity: 0.65,
          zIndex: 4,
          attribution: '© LNEG',
        },
      )
    const geologia = {
      geo50k: lneg('CGP50k', 15),
      geo200k: lneg('CGP200k', 16),
      geo500k: lneg('CGP500k', 16),
      geo1m: lneg('CGP1M', 15),
      magnetic: L.tileLayer.wms(
        'https://sig.lneg.pt/server/services/CartaMagnetica/MapServer/WMSServer',
        {
          layers: '0',
          format: 'image/png',
          transparent: true,
          maxZoom: 19,
          opacity: 0.65,
          zIndex: 4,
          attribution: '© LNEG',
        },
      ),
    }

    // o zoom e o controlo de camadas são criados no efeito de idioma (labels traduzidas)
    layersRef.current = {
      ...(layersRef.current ?? {}),
      baseLayers: { hybrid, sat, topo, osm },
      caopOverlays: { municipios, freguesias },
      geologia,
      layersControl: null,
      zoomControl: null,
    }

    map.createPane(BACK_PANE)

    layersRef.current = {
      ...(layersRef.current ?? {}),
      draft: L.layerGroup().addTo(map),
      polygon: L.layerGroup().addTo(map),
      buffer: L.layerGroup().addTo(map),
      lines: L.layerGroup().addTo(map),
      gcps: L.layerGroup().addTo(map),
      photos: L.layerGroup().addTo(map),
      inspect: L.layerGroup().addTo(map),
      face: L.layerGroup().addTo(map),
      corridor: L.layerGroup().addTo(map),
      orbit: L.layerGroup().addTo(map),
      circular: L.layerGroup().addTo(map),
      bases: L.layerGroup().addTo(map),
      // bacias de visão: só no mapa quando ligada (controlo de camadas ou painel)
      viewshed: L.layerGroup(),
      // a operação do dia: o voo em foco e os vistos dos feitos, por cima de tudo
      day: L.layerGroup().addTo(map),
      canvas: L.canvas({ padding: 0.3 }),
      canvasBack: L.canvas({ padding: 0.3, pane: BACK_PANE }),
    }
    const viewshedLayer = layersRef.current.viewshed
    map.on('overlayadd', (e) => {
      if (e.layer === viewshedLayer) stateRef.current.onViewshedLayer?.(true)
    })
    map.on('overlayremove', (e) => {
      if (e.layer === viewshedLayer) stateRef.current.onViewshedLayer?.(false)
    })

    map.on('click', (e) => {
      const s = stateRef.current
      if (performance.now() - dragEndRef.current < 400) return
      if (MAP_CLICK_MODES.has(s.mode)) s.onMapClick([e.latlng.lng, e.latlng.lat])
    })
    map.on('dblclick', () => {
      const s = stateRef.current
      if (s.mode === 'draw' || s.mode === 'face' || s.mode === 'corridor') s.onFinishDraw()
    })
    // Duplo clique DIREITO fecha o polígono; o menu do browser fica suprimido
    // durante o desenho (evita cliques fantasma ao dispensá-lo)
    let lastContextMenu = 0
    map.on('contextmenu', (e) => {
      const s = stateRef.current
      if (s.mode !== 'draw') return
      e.originalEvent?.preventDefault()
      const now = Date.now()
      if (now - lastContextMenu < 500) s.onFinishDraw()
      lastContextMenu = now
    })

    mapRef.current = map
    // o contentor muda de tamanho sem a janela mudar (o painel de parâmetros
    // recolhido, a operação do dia aberta): o Leaflet volta a medir-se, com o
    // mesmo centro
    const resize =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => map.invalidateSize())
    resize?.observe(containerRef.current)
    return () => {
      resize?.disconnect()
      map.remove()
    }
  }, [])

  // Zoom e controlo de camadas com labels na língua activa, um por baixo do
  // outro no canto de cima à esquerda (à direita fica o cartão das
  // métricas); reconstruídos ao mudar de língua, e os estados ligado/
  // desligado preservam-se porque as camadas são as mesmas
  const t = useT()
  const lang = useLang()
  const moveHint = t('map.moveArea')
  const closeHint = t('map.closePolygon')
  useEffect(() => {
    const map = mapRef.current
    const refs = layersRef.current
    if (!map || !refs?.baseLayers) return
    if (refs.zoomControl) map.removeControl(refs.zoomControl)
    if (refs.layersControl) map.removeControl(refs.layersControl)
    refs.zoomControl = L.control
      .zoom({
        position: 'topleft',
        zoomInText: ICON_ZOOM_IN,
        zoomInTitle: t('map.zoomIn'),
        zoomOutText: ICON_ZOOM_OUT,
        zoomOutTitle: t('map.zoomOut'),
      })
      .addTo(map)
    refs.layersControl = L.control
      .layers(
        {
          [t('map.hybrid')]: refs.baseLayers.hybrid,
          [t('map.satellite')]: refs.baseLayers.sat,
          [t('map.topo')]: refs.baseLayers.topo,
          OpenStreetMap: refs.baseLayers.osm,
        },
        {
          [t('map.municipalities')]: refs.caopOverlays.municipios,
          [t('map.parishes')]: refs.caopOverlays.freguesias,
          [t('map.geo50k')]: refs.geologia.geo50k,
          [t('map.geo200k')]: refs.geologia.geo200k,
          [t('map.geo500k')]: refs.geologia.geo500k,
          [t('map.geo1m')]: refs.geologia.geo1m,
          [t('map.magnetic')]: refs.geologia.magnetic,
          [t('map.viewsheds')]: refs.viewshed,
        },
        { position: 'topleft' },
      )
      .addTo(map)
    // o botão que abre a lista: o ícone em traço e o nome na língua activa
    const toggle = refs.layersControl
      .getContainer()
      ?.querySelector('.leaflet-control-layers-toggle')
    if (toggle) {
      toggle.innerHTML = ICON_LAYERS
      toggle.title = t('map.layers')
      toggle.setAttribute('aria-label', t('map.layers'))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang])

  // Cursor de mira nos modos interativos
  useEffect(() => {
    const el = mapRef.current?.getContainer()
    if (el)
      el.classList.toggle(
        'cursor-crosshair',
        mode === 'draw' ||
          mode === 'anchor' ||
          mode === 'base' ||
          mode === 'takeoff' ||
          mode === 'inspect' ||
          mode === 'face' ||
          mode === 'orbit' ||
          mode === 'corridor' ||
          mode === 'magcal',
      )
  }, [mode])

  // Enquadrar o mapa na área (após importação ou abertura de projecto): por
  // baixo da barra de desenho e à esquerda do cartão das métricas aberto,
  // medidos agora (src/utils/mapFit.js); o resto fica com a margem de 60 px
  const fitTo = (points) => {
    const map = mapRef.current
    if (!map) return
    const rect = (r) => r?.current?.getBoundingClientRect() ?? null
    const padding = fitPadding(containerRef.current.getBoundingClientRect(), {
      top: rect(fitAvoid?.top),
      right: rect(fitAvoid?.right),
      corner: rect(fitAvoid?.corner),
    })
    map.fitBounds(L.latLngBounds(points.map(toLatLng)), padding)
  }
  useEffect(() => {
    if (fitKey && ring?.length >= 3) fitTo(ring)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey])
  // só no separador dela: ao voltar da checklist na Área, o mapa é o da área
  useEffect(() => {
    if (lineFit && lineFit.mode === missionMode) fitTo(lineFit.line)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineFit])

  // Bases de descolagem: rótulo na cor da base, arrastável (só o operador
  // as move); a seleccionada mostra a zona, com o raio pedido a tracejado
  // quando foi reduzido junto a um desnível
  const baseTitle = t('bases.markerTitle', { label: '{label}' })
  useEffect(() => {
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
        html: `<div class="base-pin${sel ? ' selected' : ''}" data-base-label="${b.label}" style="background:${b.color}">${b.label}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      })
      const marker = L.marker(toLatLng(b.point), {
        icon,
        draggable: true,
        zIndexOffset: sel ? 700 : 500,
        title: baseTitle.replace('{label}', b.label),
        bubblingMouseEvents: false,
      }).addTo(g)
      marker.on('click', () => stateRef.current.onBaseSelect?.(b.id))
      marker.on('dragend', () => {
        const p = marker.getLatLng()
        stateRef.current.onBaseDrag?.(b.id, [p.lng, p.lat])
      })
    }
  }, [bases, selectedBaseId, baseTitle])

  // Bacias de visão: a camada segue o estado (painel ou controlo de camadas)
  useEffect(() => {
    const map = mapRef.current
    const g = layersRef.current?.viewshed
    if (!map || !g) return
    if (viewshedLayerOn && !map.hasLayer(g)) g.addTo(map)
    if (!viewshedLayerOn && map.hasLayer(g)) g.remove()
  }, [viewshedLayerOn])

  const radioLabel = t('map.viewshedRadio', { vis: '{vis}', pct: '{pct}' })
  // Bacias de visão: faixas de quadrados tapados (gridStepM de lado) e a
  // percentagem visível de cada bloco no seu centro; só com a camada ligada
  useEffect(() => {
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
  }, [viewsheds, viewshedLayerOn, radioLabel])

  // Rascunho durante o desenho livre
  useEffect(() => {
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
  }, [draftVertices, mode, closeHint])

  // Polígono da área + vértices editáveis + auto-intersecções (kinks)
  useEffect(() => {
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
  }, [
    ring,
    holes,
    noFly,
    valid,
    kinks,
    editable,
    gridCells,
    tiles,
    disabledTiles,
    baseLayout,
    assignMode,
    areaBack,
    cellsBack,
  ])

  // Pega central: move a ÁREA INTEIRA (anel, buracos e células). Existe
  // sempre que há área — não só no modo âncora, como antes, e deliberadamente
  // também quando `editable` é falso: a edição de vértices está desligada nos
  // modos de mosaico e de blocos por bateria, mas é justamente aí que faz
  // falta arrastar o conjunto todo para o lado. Reporta o deslocamento, não o
  // destino, para a origem da área (âncora, ou anel desenhado/importado)
  // decidir o que fazer com ele.
  useEffect(() => {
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
  }, [anchorCenter, ring, areaMovable, moveHint])

  // Plano de voo: área com buffer, linhas, ligações e waypoints
  useEffect(() => {
    const layers = layersRef.current
    if (!layers) return
    layers.buffer.clearLayers()
    layers.lines.clearLayers()
    // quantos troços às riscas o mapa desenha (os testes lêem-no)
    containerRef.current?.setAttribute('data-overlap-stretches', '0')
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
        for (const points of stretches.solid.get(block.id) ?? block.lines)
          L.polyline(points.map(toLatLng), {
            color,
            weight: LINE_W,
            interactive: false,
            renderer,
          }).addTo(layers.lines)
        // etiqueta com o número do voo no início do bloco ("A-1"; sem bases, 1, 2, ...)
        const first = block.lines[0]
        const mid = [(first[0][0] + first[1][0]) / 2, (first[0][1] + first[1][1]) / 2]
        const label = String(info?.flightLabel || block.id).replace(/[<>&]/g, '')
        const m = L.marker(toLatLng(mid), {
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
      // prolongamentos): uma só linha às riscas, nas cores deles
      for (const { points, ids } of stretches.shared)
        new StripedLine(points.map(toLatLng), {
          colors: ids.map((id) => colorOf.get(id)),
          renderer,
        }).addTo(layers.lines)
      containerRef.current?.setAttribute('data-overlap-stretches', String(stretches.shared.length))
    } else {
      flown.lines.forEach((seg) => {
        L.polyline(seg.map(toLatLng), {
          color: '#22d3ee',
          weight: 2.5,
          interactive: false,
          renderer,
        }).addTo(layers.lines)
      })
    }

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
  }, [plan, blocks, stretches, baseLayout, assignMode, tiles, gridCells, bufferOn, noFly, areaBack])

  // Alvos GCP planeados (xadrez amarelo, com etiqueta)
  useEffect(() => {
    const g = layersRef.current?.gcps
    if (!g) return
    g.clearLayers()
    if (!gcps) return
    const draggable = Boolean(stateRef.current.onGcpDrag) && !areaBack
    gcps.forEach(({ id, point, manual }) => {
      const m = L.marker(toLatLng(point), {
        icon: L.divIcon({
          className: `gcp-marker${manual ? ' gcp-manual' : ''}`,
          html: `<div class="gcp-target"></div><div class="gcp-label">${id}</div>`,
          iconSize: null,
        }),
        // arrastável: o operador afina o alvo (um caminho, um afloramento)
        interactive: draggable,
        draggable,
        bubblingMouseEvents: false,
        zIndexOffset: 400,
        ...(areaBack ? BACK : null),
      }).addTo(g)
      if (draggable) {
        m.on('dragstart', () => {
          dragEndRef.current = Infinity
        })
        m.on('dragend', () => {
          dragEndRef.current = performance.now()
          const q = m.getLatLng()
          stateRef.current.onGcpDrag?.(id, [q.lng, q.lat])
        })
      }
    })
  }, [gcps, areaBack])

  // Fotos por distância ou por tempo: onde o comando dispara dentro de cada
  // grupo (com foto por waypoint, cada foto já é um ponto da rota)
  useEffect(() => {
    const g = layersRef.current?.photos
    if (!g) return
    g.clearLayers()
    if (!photoPoints?.length) return
    for (const p of photoPoints) {
      L.circleMarker(toLatLng(p), {
        radius: 1.8,
        stroke: false,
        fillColor: '#fde68a',
        fillOpacity: 0.95,
        interactive: false,
        renderer: layersRef.current.canvas,
      }).addTo(g)
    }
  }, [photoPoints])

  // Pré-visualização do modo fachada (E1.1): baseline (pé da face), linha
  // afastada ao standoff e traços de rumo da primeira passagem
  useEffect(() => {
    const g = layersRef.current?.face
    if (!g) return
    g.clearLayers()
    if (!facePreview) return
    if (facePreview.baseline?.length >= 2) {
      L.polyline(facePreview.baseline.map(toLatLng), {
        color: '#f97316',
        weight: 3,
      }).addTo(g)
    }
    if (facePreview.offsetLine?.length >= 2) {
      L.polyline(facePreview.offsetLine.map(toLatLng), {
        color: '#38bdf8',
        weight: 2,
        dashArray: '6 4',
      }).addTo(g)
    }
    if (facePreview.ticks) {
      facePreview.ticks.forEach(([a, b]) => {
        L.polyline([toLatLng(a), toLatLng(b)], {
          color: '#fde047',
          weight: 1.5,
          opacity: 0.9,
        }).addTo(g)
      })
    }
  }, [facePreview])

  // Pré-visualização do modo corredor (E5.1): eixo, faixa coberta e
  // passagens geradas. Onde a curvatura parte uma passagem em troços, cada
  // troço é desenhado por si, para o corte ser visível antes do voo.
  useEffect(() => {
    const g = layersRef.current?.corridor
    if (!g) return
    g.clearLayers()
    if (!corridorPreview) return
    if (corridorPreview.buffer?.length >= 3) {
      L.polygon(corridorPreview.buffer.map(toLatLng), {
        color: '#f97316',
        weight: 1,
        opacity: 0.5,
        fillColor: '#f97316',
        fillOpacity: 0.08,
        interactive: false,
      }).addTo(g)
    }
    if (corridorPreview.centreline?.length >= 2) {
      L.polyline(corridorPreview.centreline.map(toLatLng), {
        color: '#f97316',
        weight: 3,
      }).addTo(g)
    }
    corridorPreview.passes?.forEach((seg) => {
      if (seg.length < 2) return
      L.polyline(seg.map(toLatLng), {
        color: '#fde047',
        weight: 2,
        opacity: 0.95,
      }).addTo(g)
    })
    // vários voos: as passagens de cada um na sua cor, e o rótulo no início
    corridorPreview.pieces?.forEach((piece) => {
      piece.passes?.forEach((seg) => {
        if (seg.length < 2) return
        L.polyline(seg.map(toLatLng), {
          color: piece.color,
          weight: 2,
          opacity: 0.95,
        }).addTo(g)
      })
      if (piece.start) {
        L.marker(toLatLng(piece.start), {
          icon: L.divIcon({
            className: 'corridor-flight-label',
            html: `<span style="background:${piece.color}">${String(piece.label).replace(/[<>&]/g, '')}</span>`,
            iconSize: null,
          }),
          interactive: false,
          keyboard: false,
        }).addTo(g)
      }
    })
    // as fotos do corredor vão na camada das fotos (photoPoints), para a
    // legenda as mostrar e esconder com as dos outros modos
  }, [corridorPreview])

  // Pré-visualização do modo órbita (E1.2): POI arrastável, anel do 1.º
  // nível e traços de rumo a apontar ao alvo
  useEffect(() => {
    const g = layersRef.current?.orbit
    if (!g) return
    g.clearLayers()
    if (!orbitPreview) return
    if (orbitPreview.ring?.length >= 2) {
      L.polyline(orbitPreview.ring.map(toLatLng), {
        color: '#38bdf8',
        weight: 2,
        dashArray: '6 4',
      }).addTo(g)
    }
    if (orbitPreview.ticks) {
      orbitPreview.ticks.forEach(([a, b]) => {
        L.polyline([toLatLng(a), toLatLng(b)], {
          color: '#fde047',
          weight: 1.5,
          opacity: 0.9,
        }).addTo(g)
      })
    }
    if (orbitPreview.poi) {
      const icon = L.divIcon({ className: 'anchor-handle', iconSize: [16, 16] })
      const m = L.marker(toLatLng(orbitPreview.poi), {
        icon,
        draggable: true,
        zIndexOffset: 550,
      }).addTo(g)
      m.on('dragend', () => {
        const p = m.getLatLng()
        stateRef.current.onOrbitPoiDrag?.([p.lng, p.lat])
      })
    }
  }, [orbitPreview])

  // Pré-visualização do modo circular: os círculos da grelha e a rota que
  // os liga, pela ordem de voo
  useEffect(() => {
    const g = layersRef.current?.circular
    if (!g) return
    g.clearLayers()
    if (!circularPreview) return
    const renderer = layersRef.current?.canvas
    circularPreview.circles?.forEach((c) => {
      L.circle(toLatLng(c.centre), {
        radius: circularPreview.radiusM,
        color: c.clockwise ? '#38bdf8' : '#a78bfa',
        weight: 1,
        opacity: 0.7,
        fill: false,
        dashArray: '4 4',
        interactive: false,
        renderer,
      }).addTo(g)
    })
    if (circularPreview.path?.length >= 2) {
      L.polyline(circularPreview.path.map(toLatLng), {
        color: '#fde047',
        weight: 1.5,
        opacity: 0.9,
        interactive: false,
        renderer,
      }).addTo(g)
    }
  }, [circularPreview])

  // Pontos de inspeção (R2.9): marcadores numerados e arrastáveis
  useEffect(() => {
    const g = layersRef.current?.inspect
    if (!g) return
    g.clearLayers()
    if (!inspectPoints || inspectPoints.length === 0) return
    inspectPoints.forEach((p, i) => {
      const m = L.marker(toLatLng(p.point), {
        icon: L.divIcon({
          className: 'inspect-marker',
          html: `<div class="inspect-dot">${i + 1}</div><div class="inspect-label">${String(p.label ?? '').replace(/[<>&]/g, '')}</div>`,
          iconSize: null,
        }),
        draggable: !areaBack,
        zIndexOffset: 600,
        ...(areaBack ? BACK : null),
      }).addTo(g)
      m.on('dragend', () => {
        const q = m.getLatLng()
        stateRef.current.onInspectDrag?.(p.id, [q.lng, q.lat])
      })
    })
  }, [inspectPoints, areaBack])

  // Legenda: as camadas com conteúdo (depois dos efeitos que as desenham,
  // que correm antes deste) e as que o piloto escondeu
  const [legendOpen, setLegendOpen] = useState(false)
  const [hiddenLayers, setHiddenLayers] = useState(() => new Set())
  const [presentLayers, setPresentLayers] = useState(/** @type {string[]} */ ([]))
  useEffect(() => {
    const refs = layersRef.current
    if (!refs) return
    const now = LEGEND_LAYERS.filter((l) => refs[l.key]?.getLayers?.().length > 0).map((l) => l.key)
    setPresentLayers((prev) =>
      prev.length === now.length && prev.every((k, i) => k === now[i]) ? prev : now,
    )
    // as props que enchem cada camada (os efeitos que as desenham correm antes)
  }, [
    ring,
    holes,
    plan,
    bufferOn,
    blocks,
    tiles,
    gridCells,
    gcps,
    photoPoints,
    bases,
    baseLayout,
    inspectPoints,
    facePreview,
    corridorPreview,
    orbitPreview,
    circularPreview,
  ])
  // A operação do dia: o voo em foco (o contorno do bloco, um anel à volta
  // do pino da base e o rótulo por cima) e um visto ao lado do rótulo de
  // cada voo feito; «Ver no mapa» (uma `key` nova) enquadra o bloco e a base
  const dayFocus = day?.focus ?? null
  const dayDone = day?.done ?? null
  useEffect(() => {
    const g = layersRef.current?.day
    if (!g) return
    g.clearLayers()
    const byId = new Map((blocks ?? []).map((b) => [b.id, b]))
    for (const id of dayDone ?? []) {
      const first = byId.get(id)?.lines?.[0]
      if (!first) continue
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
    const base = (bases ?? []).find((b) => b.id === dayFocus.baseId)
    if (!base?.point) return
    const at = toLatLng(base.point)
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
  }, [dayFocus, dayDone, blocks, bases])
  const dayKey = dayFocus?.key ?? 0
  useEffect(() => {
    const map = mapRef.current
    if (!map || !dayKey || !dayFocus) return
    const byId = new Map((blocks ?? []).map((b) => [b.id, b]))
    const pts = (dayFocus.blockIds ?? []).flatMap((id) => blockRing(byId.get(id)))
    const base = (bases ?? []).find((b) => b.id === dayFocus.baseId)
    if (base?.point) pts.push(base.point)
    if (pts.length === 0) return
    const rect = (r) => r?.current?.getBoundingClientRect() ?? null
    const padding = fitPadding(containerRef.current.getBoundingClientRect(), {
      top: rect(fitAvoid?.top),
      right: rect(fitAvoid?.right),
      corner: rect(fitAvoid?.corner),
    })
    // com folga à volta, para se ver também o que está ao lado do bloco
    map.fitBounds(L.latLngBounds(pts.map(toLatLng)).pad(0.25), { ...padding, maxZoom: 17 })
    // só quando se pede («Ver no mapa»), não a cada mudança do plano
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayKey])

  useEffect(() => {
    const map = mapRef.current
    const refs = layersRef.current
    if (!map || !refs) return
    for (const l of LEGEND_LAYERS) {
      const g = refs[l.key]
      if (!g) continue
      const show = !hiddenLayers.has(l.key)
      if (show && !map.hasLayer(g)) g.addTo(map)
      else if (!show && map.hasLayer(g)) map.removeLayer(g)
    }
  }, [hiddenLayers])
  // o símbolo e a linha de cada camada dizem o que o mapa desenha: os
  // blocos e as faixas na cor da base (ou uma cor por bloco), o início e o
  // fim da rota, o pino da primeira base
  const tinted = Boolean(baseLayout?.hasBases)
  const hasCells = Boolean(tiles?.length || gridCells?.length)
  // as células do mosaico na cor da base; sem bases (e as da grelha), a tracejado
  const cellColours =
    tinted && tiles?.length
      ? [...new Set(tiles.map((_, i) => baseLayout?.byBlock?.[i + 1]?.color).filter(Boolean))]
      : []
  const perBlock = Boolean(blocks && (blocks.length > 1 || tinted))
  const blockColours = perBlock
    ? [
        ...new Set(
          blocks.map(
            (b, i) => baseLayout?.byBlock?.[b.id]?.color ?? BLOCK_COLORS[i % BLOCK_COLORS.length],
          ),
        ),
      ]
    : null
  const startEnd = (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className="h-2 w-2 rounded-full bg-[#4ade80] ring-1 ring-slate-950"
      />
      {t('legend.start')}
      <span
        aria-hidden="true"
        className="h-2 w-2 rounded-full bg-[#ef4444] ring-1 ring-slate-950"
      />
      {t('legend.end')}
    </span>
  )
  const extra = {
    polygon: hasCells
      ? {
          label: t('legend.areaBlocks'),
          colors: cellColours.length ? cellColours : ['#f59e0b', '#f59e0b'],
          cellsDashed: cellColours.length === 0,
          desc: cellColours.length ? t('legend.blocksBase') : null,
        }
      : {},
    lines: {
      colors: blockColours ?? ['#22d3ee'],
      desc: (
        <>
          {tinted ? `${t('legend.linesBase')} · ` : perBlock ? `${t('legend.linesBlock')} · ` : ''}
          {perBlock && hasOverlap && `${t('legend.linesOverlap')} · `}
          {startEnd}
        </>
      ),
    },
    photos: { desc: t('legend.photosDesc') },
    bases: {
      color: bases?.[0]?.color,
      letter: bases?.[0]?.label,
      desc: tCount(t, 'legend.basesDesc', bases?.length ?? 0, { n: bases?.length ?? 0 }),
    },
  }
  const legendItems = LEGEND_LAYERS.filter((l) => presentLayers.includes(l.key)).map((l) => ({
    ...l,
    label: t(l.label),
    group: 'mission',
    ...extra[l.key],
    ...(areaBack && AREA_LAYERS.has(l.key) ? { desc: t('legend.areaBack') } : null),
  }))
  // as bacias de visão (área com bases): a camada de análise, que fica
  // lembrada neste aparelho, com as três marcas que pinta
  if (viewsheds && Object.keys(viewsheds).length > 0)
    legendItems.push({
      key: 'viewshed',
      label: t('map.viewsheds'),
      kind: 'viewshed',
      group: 'analysis',
      checked: viewshedLayerOn,
      onToggle: () => onViewshedLayer?.(!viewshedLayerOn),
      desc: t(viewshedLayerOn ? 'legend.viewshedOn' : 'legend.viewshedOff'),
      details: [
        { kind: 'hidden', text: t('legend.viewshedHidden') },
        { kind: 'radio', text: t('legend.viewshedRadio') },
        { kind: 'pct', text: t('legend.viewshedPct') },
      ],
    })
  const toggleLayer = (key) =>
    setHiddenLayers((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  return (
    <div className="relative h-full w-full">
      {/* .mapa: os controlos do Leaflet com o aspecto dos outros (MapView.css) */}
      <div ref={containerRef} className="mapa h-full w-full" />
      <LayerLegend
        items={legendItems}
        hidden={hiddenLayers}
        onToggle={toggleLayer}
        open={legendOpen}
        onOpenChange={setLegendOpen}
        className="absolute bottom-4 left-4 z-1010 max-h-[calc(100%-32px)] max-w-[calc(100%-32px)]"
        testId="map-legend"
        hint={t('legend.hint')}
        note={t('legend.note')}
        opensUp
      />
    </div>
  )
}

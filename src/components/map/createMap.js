// Mapa: a criação do mapa Leaflet, das camadas de base e dos ouvintes.
import L from 'leaflet'
import { draftShapeOf } from '../../mission/drawMeasure.js'
import { SECOND_CLICK_MS, SECOND_CLICK_PX } from '../../mission/limits/interface.js'
import { pulling } from '../../hooks/useDraftEntry.js'
import { MAP_CLICK_MODES } from '../../mission/mapModes.js'
import { BACK_PANE, CALIBRATION_PANE } from './leaflet.js'

// para o Leaflet o «6» é uma tecla de afastar (é a do «-» num teclado francês):
// aqui os algarismos são medidas, ou nada
const { keyCodes } = L.Map['Keyboard'].prototype
keyCodes.zoomOut = keyCodes.zoomOut.filter((code) => code !== '6'.charCodeAt(0))

/**
 * Cria o mapa em `containerRef`, guarda-o em `mapRef` e as camadas em `layersRef`; devolve a limpeza.
 * @param {{
 *   containerRef: any,
 *   layersRef: any,
 *   stateRef: any,
 *   dragEndRef: any,
 *   mapRef: any,
 * }} o
 */
export function createMap({ containerRef, layersRef, stateRef, dragEndRef, mapRef }) {
  const map = L.map(containerRef.current, {
    center: [39.5, -8.0],
    zoom: 7,
    doubleClickZoom: false,
    // o zoom é criado no efeito de idioma, com os nomes traduzidos
    zoomControl: false,
  })

  // as atribuições da Esri põem-se no efeito de idioma (addControls), traduzidas
  const esriImagery = () =>
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19 },
    )
  const esriLabels = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 19, maxNativeZoom: 18, zIndex: 3 },
  )
  const hybridImagery = esriImagery()
  const hybrid = L.layerGroup([hybridImagery, esriLabels]).addTo(map)
  const sat = esriImagery()
  const topo = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 19, maxNativeZoom: 19 },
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
    L.tileLayer(`https://sig.lneg.pt/server/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`, {
      maxZoom: 19,
      maxNativeZoom,
      opacity: 0.65,
      zIndex: 4,
      attribution: '© LNEG',
    })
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
    credits: [
      [hybridImagery, 'map.creditImagery'],
      [sat, 'map.creditImagery'],
      [esriLabels, 'map.creditLabels'],
      [topo, 'map.creditTopo'],
    ],
    caopOverlays: { municipios, freguesias },
    geologia,
    layersControl: null,
    zoomControl: null,
  }

  // a escala, na linha da atribuição (MapView.css): só em metros e quilómetros
  L.control.scale({ position: 'bottomright', imperial: false, maxWidth: 90 }).addTo(map)

  // um clique num controlo é dele: na escala, que o Leaflet deixa passar, punha um vértice
  const controls = map.getContainer().querySelector('.leaflet-control-container')
  if (controls instanceof HTMLElement) L.DomEvent.disableClickPropagation(controls)

  map.createPane(BACK_PANE)
  map.createPane(CALIBRATION_PANE)

  layersRef.current = {
    ...(layersRef.current ?? {}),
    draft: L.layerGroup().addTo(map),
    zoneDraft: L.layerGroup().addTo(map),
    polygon: L.layerGroup().addTo(map),
    buffer: L.layerGroup().addTo(map),
    lines: L.layerGroup().addTo(map),
    calibration: L.layerGroup().addTo(map),
    imu: L.layerGroup().addTo(map),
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
    // as zonas da ANAC e as capitanias (drawAirspace.js)
    airspace: L.layerGroup(),
    // o chão já voado com outro plano
    flown: L.layerGroup().addTo(map),
    // a operação do dia: o voo em foco e os vistos dos feitos, por cima de tudo
    done: L.layerGroup().addTo(map),
    day: L.layerGroup().addTo(map),
    canvas: L.canvas({ padding: 0.3 }),
    canvasBack: L.canvas({ padding: 0.3, pane: BACK_PANE }),
  }
  const { viewshed: viewshedLayer, airspace: airspaceLayer } = layersRef.current
  map.on('overlayadd', (e) => {
    if (e.layer === viewshedLayer) stateRef.current.onViewshedLayer?.(true)
    if (e.layer === airspaceLayer) stateRef.current.air?.setLayerOn(true)
  })
  map.on('overlayremove', (e) => {
    if (e.layer === viewshedLayer) stateRef.current.onViewshedLayer?.(false)
    if (e.layer === airspaceLayer) stateRef.current.air?.setLayerOn(false)
  })

  // o segundo clique de um duplo clique conclui e não põe outro vértice: com a
  // distância presa, o primeiro já o pôs longe do rato (#274). O `detail` é o do
  // sistema; o tempo e o afastamento servem o toque, em que ele fica em 1
  let lastClick = { at: -Infinity, p: L.point(0, 0) }
  const secondClick = (e) => {
    const { at, p } = lastClick
    lastClick = { at: performance.now(), p: e.containerPoint }
    const near = p.distanceTo(e.containerPoint) <= SECOND_CLICK_PX
    return near && (e.originalEvent?.detail > 1 || lastClick.at - at < SECOND_CLICK_MS)
  }
  map.on('click', (e) => {
    const s = stateRef.current
    if (performance.now() - dragEndRef.current < 400) return
    if (draftShapeOf(s.mode) && secondClick(e)) return
    // este clique conclui o rectângulo: o segundo de um duplo clique já não é do desenho,
    // e escolhia um lado da área acabada de fazer
    if (s.mode === 'rect' && pulling(s.draftStore.get())) dragEndRef.current = performance.now()
    if (MAP_CLICK_MODES.has(s.mode)) s.onMapClick([e.latlng.lng, e.latlng.lat])
    // um clique no mapa larga o vértice seleccionado
    else s.onVertexSelect?.(null)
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
}

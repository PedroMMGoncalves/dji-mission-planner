import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import { useLang, useT } from '../i18n.jsx'
import { tCount } from '../i18n/format.js'
import { blockRing } from '../mission/baseLayout.js'
import { flightLabelPoints, flightPatterns } from '../mission/flightStyle.js'
import { sharedStretches } from '../mission/blockOverlap.js'
import { draftShapeOf } from '../mission/drawMeasure.js'
import { MAP_CLICK_MODES } from '../mission/mapModes.js'
import { fitPadding } from '../utils/mapFit.js'
import LayerLegend from './LayerLegend.jsx'
import { ringClear } from './map/clearView.js'
import { addControls } from './map/controls.js'
import { createMap } from './map/createMap.js'
import { LOST_HATCH, drawArea, drawDraft } from './map/drawArea.js'
import { addAreaHandles, drawSide, listenSides } from './map/drawAreaHandles.js'
import { drawBases, drawViewsheds } from './map/drawBases.js'
import { FLOWN_HATCH, drawDay, drawDone, drawFlown } from './map/drawDay.js'
import { addDraftMeasures } from './map/drawMeasures.js'
import { addRuler } from './map/drawRuler.js'
import { offerSnap } from './map/drawSnap.js'
import { calibrationName } from '../mission/calibrationMark.js'
import { imuDesc } from '../mission/imuMarks.js'
import { drawCalibration } from './map/drawCalibration.js'
import { drawImu } from './map/drawImu.js'
import { drawPlan } from './map/drawPlan.js'
import { drawZoneDraft } from './map/drawZones.js'
import { drawGcps, drawInspect, drawPhotos } from './map/drawPoints.js'
import { drawAirspace } from './map/drawAirspace.js'
import { drawReference, REFERENCE_COLOR } from './map/drawReference.js'
import { drawCircular, drawCorridor, drawFace, drawOrbit } from './map/drawPreviews.js'
import { BLOCK_COLORS, toLatLng } from './map/leaflet.js'
import { AREA_LAYERS, LEGEND_LAYERS } from './map/legendLayers.js'
import './MapView.css'

/** @type {number[][][]} */
const NO_ZONES = []
/** @type {number[]} */
const NO_NUMBERS = []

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

export default function MapView({
  // recebe o mapa Leaflet, de que a caixa do vértice também precisa (MapPane)
  onMap = null,
  mode,
  draftVertices,
  // as medidas do desenho (useDraftEntry) e as bases com o alcance visual de cada uma
  draftEntry,
  draftBases,
  // a régua ({active, a, b}, useRuler), ou null fora do modo Área
  ruler = null,
  // as camadas de referência (useReferenceLayers)
  reference,
  ring,
  holes = null,
  outsideZones = NO_ZONES,
  // o número de cada zona, os buracos e as de fora (zoneNumbers.js)
  zoneNumbers = NO_NUMBERS,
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
  // conta as áreas acabadas de desenhar
  doneKey = 0,
  // a linha acabada de importar no Corredor ou na Face (useLineEdits)
  lineFit = null,
  missionMode = 'area',
  // o que flutua por cima do mapa e o enquadramento evita: { top, right },
  // refs da barra de desenho e do cartão das métricas aberto
  fitAvoid = null,
  editable,
  // os vértices das zonas; o seleccionado, da área ou de uma zona; e uma
  // contagem das edições recusadas, para o marcador largado voltar ao sítio
  zonesEditable = false,
  selectedVertex = null,
  refusedEdits = 0,
  // a zona que se está a desenhar ({shape, radiusM, widthM}), ou null
  zoneDraft = null,
  // o plano da área (contorno, faixas, GCP, pontos de inspecção) e as células da
  // divisão em segundo plano: o separador aberto é o de outra missão
  areaBack = false,
  cellsBack = false,
  areaMovable = false,
  onMapClick,
  onVertexSelect,
  onVertexEdit,
  onVertexDrag,
  onVertexInsert,
  onVertexDelete,
  onAreaMove,
  // as setas nas pegas da área, e o ângulo da de rodar
  onAreaNudge,
  onAreaRotate,
  onAreaTurn,
  // o clique num lado da área escolhe-o (`sidesOn`); e o lado a âmbar, {a, b}
  sidesOn = false,
  markedSide = null,
  onSidePick,
  onBaseDrag,
  onFinishDraw,
  viewsheds = null,
  viewshedLayerOn = false,
  onViewshedLayer,
  // as zonas da ANAC e as capitanias (useAirspace)
  air,
  // a margem só se desenha quando existe: a 0 % a linha tracejada caía
  // por cima do contorno da área
  bufferOn = true,
  // a operação do dia aberta (useDayOperation): o voo em foco ({blockIds,
  // point, label, key}: o contorno do bloco, o anel onde descola e o rótulo;
  // `key` muda em «Ver no mapa», que o enquadra) e os blocos dos voos feitos
  day = null,
  // a figura de calibração do magnetómetro (calibrationMark), ou null
  calibration = null,
  // onde os voos com LiDAR calibram o IMU (imuMarks.js)
  imu = null,
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const layersRef = useRef(null)
  // os troços onde dois ou mais blocos voam a mesma faixa (a sobreposição
  // entre blocos), para os desenhar numa só linha às riscas, e o resto de
  // cada linha, cheio; e se há algum, para a legenda o dizer
  const stretches = useMemo(() => sharedStretches(blocks), [blocks])
  const hasOverlap = stretches.shared.length > 0
  // uma rota só com várias bases marcadas: o voo e a cor da base de onde sai
  const only = useMemo(() => {
    const base = !blocks?.length && bases?.length > 1 && bases.find((b) => b.leaves?.length)
    const lines = plan && !plan.error ? plan.lines : null
    if (!base || !lines?.length || missionMode !== 'area') return null
    // (e do centro, onde está a pega de mover a área)
    const [xs, ys] = [0, 1].map((k) => (ring ?? []).map((p) => p[k]))
    const centre = [xs, ys].map((v) => (Math.min(...v) + Math.max(...v)) / 2)
    const avoid = [
      ...(ring ?? []),
      ...(holes ?? []).flat(),
      ...bases.map((b) => b.point),
      ...(ring?.length ? [centre] : []),
    ]
    const at = flightLabelPoints([{ id: 0, lines }], avoid).get(0)
    return { label: base.leaves[0], color: base.color, at }
  }, [blocks, bases, plan, missionMode, ring, holes])
  // o traço de cada voo, que os distingue com a mesma cor, e o sítio do rótulo dele
  const flightStyle = useMemo(
    () => ({
      patterns: flightPatterns(blocks, baseLayout?.byBlock),
      labels: flightLabelPoints(blocks, [
        ...(ring ?? []),
        ...(holes ?? []).flat(),
        ...(bases ?? []).map((b) => b.point),
        ...(calibration ? [calibration.center, calibration.top] : []),
      ]),
    }),
    [blocks, baseLayout, ring, holes, bases, calibration],
  )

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
      onVertexSelect,
      onVertexEdit,
      draftStore: draftEntry.store,
      onVertexDrag,
      onVertexInsert,
      onVertexDelete,
      onAreaMove,
      onAreaNudge,
      onAreaRotate,
      onAreaTurn,
      onSidePick,
      onBaseDrag,
      onBaseSelect,
      onBlockClick,
      onTileToggle,
      onInspectDrag,
      onGcpDrag,
      onOrbitPoiDrag,
      onViewshedLayer,
      air,
    }
  })

  // Inicialização única do mapa
  useEffect(() => createMap({ containerRef, layersRef, stateRef, dragEndRef, mapRef }), [])
  useEffect(() => onMap?.(mapRef.current), [onMap])

  // Zoom e controlo de camadas com labels na língua activa, um por baixo do
  // outro no canto de cima à esquerda (à direita fica o cartão das
  // métricas); reconstruídos ao mudar de língua, e os estados ligado/
  // desligado preservam-se porque as camadas são as mesmas
  const t = useT()
  const lang = useLang()
  const closeHint = t('map.closePolygon')
  useEffect(
    () => addControls({ mapRef, layersRef, t }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang],
  )

  // Cursor de mira nos modos interativos
  useEffect(() => {
    const el = mapRef.current?.getContainer()
    if (el) el.classList.toggle('cursor-crosshair', MAP_CLICK_MODES.has(mode))
  }, [mode])

  // Enquadrar o mapa na área (após importação ou abertura de projecto): por
  // baixo da barra de desenho e à esquerda do cartão das métricas aberto,
  // medidos agora (src/utils/mapFit.js); o resto fica com a margem de 60 px
  const fitTo = (points, opts = undefined, more = {}) => {
    const map = mapRef.current
    if (!map) return
    const rect = (r) => r?.current?.getBoundingClientRect() ?? null
    const padding = fitPadding(
      containerRef.current.getBoundingClientRect(),
      {
        top: rect(fitAvoid?.top),
        right: rect(fitAvoid?.right),
        corner: rect(fitAvoid?.corner),
        bottom: rect({ current: containerRef.current.parentElement.querySelector('.map-legend') }),
      },
      opts,
    )
    map.fitBounds(L.latLngBounds(points.map(toLatLng)), { ...padding, ...more })
  }
  useEffect(() => {
    if (fitKey && ring?.length >= 3) fitTo(ring)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey])
  // acabada de desenhar (ou escrita), só se não se vê toda: num mapa que já a mostra, não
  // se mexe
  useEffect(() => {
    if (!doneKey || !(ring?.length >= 3)) return
    // depois de a legenda e as métricas da área nova estarem no sítio
    const later = setTimeout(() => {
      const map = mapRef.current
      if (!map || ringClear(map, ring)) return
      fitTo(ring, undefined, { animate: false })
      // num ecrã baixo os cartões chegam a meio do mapa: mais junto às margens
      if (!ringClear(map, ring)) fitTo(ring, { margin: 30, keep: 0.35 }, { animate: false })
    }, 60)
    return () => clearTimeout(later)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneKey])
  // «Ver no mapa» numa camada de referência; ao carregá-la, só sem área, para não
  // tirar da vista o que se está a planear
  const { visible: referenceOn, fit: referenceFit } = reference
  // ao voltar da checklist o mapa monta-se de novo, e sem área volta à camada; com
  // área, um pedido já cumprido não lhe tira a vista
  const fitted = useRef(referenceFit)
  useEffect(() => {
    if (!referenceFit) return
    const asked = referenceFit.asked && fitted.current !== referenceFit
    fitted.current = referenceFit
    if (ring && !asked) return
    const [w, s, e, n] = referenceFit.box
    fitTo([
      [w, s],
      [e, n],
    ])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [referenceFit])
  useEffect(() => drawReference({ mapRef, layersRef, layers: referenceOn }), [referenceOn])
  // só no separador dela: ao voltar da checklist na Área, o mapa é o da área
  useEffect(() => {
    if (lineFit && lineFit.mode === missionMode) fitTo(lineFit.line)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineFit])

  // Bases de descolagem: rótulo na cor da base, arrastável (só o operador
  // as move); a seleccionada mostra a zona, com o raio pedido a tracejado
  // quando foi reduzido junto a um desnível
  useEffect(
    () => {
      // com várias bases, o pino diz os voos que saem dela, e as que não têm nenhum ficam
      // esbatidas
      const several = bases?.length > 1 && bases.some((b) => b.leaves?.length)
      const said = (b) =>
        b.leaves.length
          ? tCount(t, 'bases.flights', b.leaves.length, { list: b.leaves.join(', ') })
          : t('bases.noFlights')
      drawBases({
        layersRef,
        bases,
        selectedBaseId,
        baseTitle: (b) =>
          t('bases.markerTitle', { label: b.label }) + (several ? ` (${said(b)})` : ''),
        idle: (b) => several && !b.leaves.length,
        stateRef,
      })
    },
    // `refusedEdits`: cancelada a mudança, a base largada volta ao sítio
    [bases, selectedBaseId, refusedEdits, t],
  )

  // Bacias de visão: a camada segue o estado (painel ou controlo de camadas)
  useEffect(() => {
    const map = mapRef.current
    const g = layersRef.current?.viewshed
    if (!map || !g) return
    if (viewshedLayerOn && !map.hasLayer(g)) g.addTo(map)
    if (!viewshedLayerOn && map.hasLayer(g)) g.remove()
  }, [viewshedLayerOn])

  // O espaço aéreo, por baixo do plano
  const { copy: airCopy, coast, now: airNow, layerOn: airOn, setLayerOn: onAirLayer } = air
  useEffect(
    () =>
      drawAirspace({
        mapRef,
        layersRef,
        on: airOn,
        zones: airCopy?.zones ?? [],
        coast,
        now: airNow,
      }),
    [airOn, airCopy, coast, airNow],
  )

  const radioLabel = t('map.viewshedRadio', { vis: '{vis}', pct: '{pct}' })
  // Bacias de visão: faixas de quadrados tapados (gridStepM de lado) e a
  // percentagem visível de cada bloco no seu centro; só com a camada ligada
  useEffect(
    () => drawViewsheds({ layersRef, viewshedLayerOn, viewsheds, radioLabel }),
    [viewsheds, viewshedLayerOn, radioLabel],
  )

  // Rascunho durante o desenho livre
  const zoneShape = zoneDraft?.shape ?? null
  useEffect(
    () => drawDraft({ layersRef, mode, draftVertices, closeHint, stateRef, zoneShape }),
    [draftVertices, mode, closeHint, zoneShape],
  )
  // e o círculo ou a faixa da zona que se está a desenhar
  const radiusLabel = t('map.zoneRadius', { r: '{r}' })
  useEffect(
    () => drawZoneDraft({ layersRef, store: draftEntry.store, shape: zoneShape, radiusLabel }),
    [draftEntry, zoneShape, radiusLabel],
  )

  // os vértices das zonas mostram-se conforme o espaço que têm no ecrã
  const [zoom, setZoom] = useState(0)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const onZoom = () => setZoom(map.getZoom())
    map.on('zoomend', onZoom)
    return () => map.off('zoomend', onZoom)
  }, [])
  const zoneZoom = (holes?.length || outsideZones.length) && zonesEditable ? zoom : 0
  const areaVertex = t('map.vertexArea', { i: '{i}' })
  const zoneVertex = t('map.vertexZone', { i: '{i}', n: '{n}' })

  // As medidas do desenho: os lados, o rótulo junto do cursor, o alcance das bases
  const drawing = draftShapeOf(mode, zoneShape) != null
  useEffect(
    () =>
      addDraftMeasures({
        mapRef,
        entry: draftEntry,
        drawing,
        draftVertices,
        bases: draftBases,
        t,
      }),
    [draftEntry, drawing, draftVertices, draftBases, t],
  )

  // a que o cursor se prende (vértices e lados à vista), e a régua
  useEffect(
    () =>
      offerSnap({
        mapRef,
        store: draftEntry.store,
        ring,
        holes: [...(holes ?? []), ...outsideZones],
        cells: gridCells,
        reference: referenceOn,
      }),
    [draftEntry, ring, holes, outsideZones, gridCells, referenceOn],
  )
  const { active: ruling = false, a: rulerA = null, b: rulerB = null } = ruler ?? {}
  useEffect(
    () => addRuler({ mapRef, store: draftEntry.store, active: ruling, a: rulerA, b: rulerB }),
    [draftEntry, ruling, rulerA, rulerB],
  )

  // Polígono da área + vértices editáveis + auto-intersecções (kinks)
  useEffect(
    () =>
      drawArea({
        layersRef,
        ring,
        valid,
        areaBack,
        cellsBack,
        holes,
        outsideZones,
        zoneNumbers,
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
        vertices: {
          map: mapRef.current,
          zonesEditable,
          selected: selectedVertex,
          refocus: Boolean(document.activeElement?.matches('.vertex-handle, .zone-vertex-handle')),
          titles: { area: areaVertex, zone: zoneVertex },
        },
      }),
    [
      ring,
      holes,
      outsideZones,
      zoneNumbers,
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
      zonesEditable,
      selectedVertex,
      refusedEdits,
      zoneZoom,
      areaVertex,
      zoneVertex,
    ],
  )

  // Pega central: move a ÁREA INTEIRA (anel, buracos e células). Existe
  // sempre que há área — não só no modo âncora, como antes, e deliberadamente
  // também quando `editable` é falso: a edição de vértices está desligada nos
  // modos de mosaico e de blocos por bateria, mas é justamente aí que faz
  // falta arrastar o conjunto todo para o lado. Reporta o deslocamento, não o
  // destino, para a origem da área (âncora, ou anel desenhado/importado)
  // decidir o que fazer com ele. A de rodar, por cima da área, não num modo de
  // marcar: tapava o mapa (o de pôr a âncora acaba com a forma já posta).
  const areaFocusRef = useRef(/** @type {string|null} */ (null))
  const rotatable = mode === 'idle' || mode === 'anchor'
  // as linhas das bases refazem-se com o relevo; as pegas, só se um pino mudar de sítio
  const pinsAt = JSON.stringify((bases ?? []).map((b) => b.point))
  const pins = useMemo(() => JSON.parse(pinsAt), [pinsAt])
  useEffect(
    () =>
      addAreaHandles({
        map: mapRef.current,
        movable: areaMovable,
        rotatable,
        anchorCenter,
        ring,
        holes,
        labels: {
          move: t('map.moveAreaName'),
          moveTip: t('map.moveArea'),
          turn: t('map.turnAreaName'),
          turnTip: t('map.turnArea'),
        },
        stateRef,
        dragEndRef,
        focusRef: areaFocusRef,
        pins,
        column: fitAvoid?.column?.current ?? null,
      }),
    // `refusedEdits`: largada, e cancelada a mudança, a pega volta ao sítio
    [anchorCenter, ring, holes, areaMovable, rotatable, refusedEdits, t, pins, fitAvoid],
  )

  // o clique num lado da área escolhe-o; e o lado a âmbar
  useEffect(
    () => listenSides({ map: mapRef.current, ring, active: sidesOn, stateRef, dragEndRef }),
    [ring, sidesOn],
  )
  useEffect(() => drawSide({ map: mapRef.current, side: markedSide }), [markedSide])

  // Plano de voo: área com buffer, linhas, ligações e waypoints
  useEffect(
    () =>
      drawPlan({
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
        only,
      }),
    [
      plan,
      blocks,
      stretches,
      flightStyle,
      only,
      baseLayout,
      assignMode,
      tiles,
      gridCells,
      bufferOn,
      noFly,
      areaBack,
    ],
  )

  // a figura de calibração, por cima do plano, também quando não vai nele
  const calName = calibration ? calibrationName(t, calibration) : ''
  useEffect(
    () => drawCalibration({ layersRef, mapRef, mark: calibration, name: calName, areaBack }),
    [calibration, calName, areaBack],
  )

  // onde cada voo com LiDAR calibra o IMU
  useEffect(
    () =>
      drawImu({
        ...{ layersRef, mapRef, stateRef, marks: imu, t, areaBack },
        routes: (blocks?.length ? blocks : [plan]).map((r) => r?.waypoints ?? []),
      }),
    [imu, blocks, plan, t, areaBack],
  )

  // Alvos GCP planeados (xadrez amarelo, com etiqueta)
  useEffect(() => drawGcps({ layersRef, gcps, stateRef, areaBack, dragEndRef }), [gcps, areaBack])

  // Fotos por distância ou por tempo: onde o comando dispara dentro de cada
  // grupo (com foto por waypoint, cada foto já é um ponto da rota)
  useEffect(() => drawPhotos({ layersRef, photoPoints }), [photoPoints])

  // Pré-visualização do modo fachada (E1.1): baseline (pé da face), linha
  // afastada ao standoff e traços de rumo da primeira passagem
  useEffect(() => drawFace({ layersRef, facePreview }), [facePreview])

  // Pré-visualização do modo corredor (E5.1): eixo, faixa coberta e
  // passagens geradas. Onde a curvatura parte uma passagem em troços, cada
  // troço é desenhado por si, para o corte ser visível antes do voo.
  useEffect(() => drawCorridor({ layersRef, corridorPreview }), [corridorPreview])

  // Pré-visualização do modo órbita (E1.2): POI arrastável, anel do 1.º
  // nível e traços de rumo a apontar ao alvo
  useEffect(
    () => drawOrbit({ layersRef, orbitPreview, stateRef }),
    // `refusedEdits`: cancelada a mudança, o POI largado volta ao sítio
    [orbitPreview, refusedEdits],
  )

  // Pré-visualização do modo circular: os círculos da grelha e a rota que
  // os liga, pela ordem de voo
  useEffect(() => drawCircular({ layersRef, circularPreview }), [circularPreview])

  // Pontos de inspeção (R2.9): marcadores numerados e arrastáveis
  useEffect(
    () => drawInspect({ layersRef, inspectPoints, areaBack, stateRef }),
    [inspectPoints, areaBack],
  )

  // os voos feitos: um visto ao lado do rótulo de cada um, e as linhas esbatidas
  const dayDone = day?.done ?? null
  useEffect(
    () => drawDone({ layersRef, blocks, dayDone, labels: flightStyle.labels }),
    [dayDone, blocks, flightStyle],
  )
  // e o chão já voado com outro plano, que uma mudança não tira do mapa
  const flown = day?.flown ?? null
  useEffect(
    () => drawFlown({ layersRef, flown, labels: flightStyle.labels, t }),
    [flown, flightStyle, t],
  )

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
    dayDone,
    flown,
    calibration,
    imu,
  ])
  // A operação do dia: o voo em foco (o contorno do bloco, um anel à volta
  // do pino da base e o rótulo por cima); «Ver no mapa» (uma `key` nova)
  // enquadra o bloco e a base
  const dayFocus = day?.focus ?? null
  useEffect(() => drawDay({ layersRef, blocks, dayFocus, mapRef }), [dayFocus, blocks])
  const dayKey = dayFocus?.key ?? 0
  // O painel do dia tira meio mapa num ecrã de 1366 px: ao abrir, a missão que deixou de
  // caber volta a caber; depois, só o voo seguinte que caia fora da vista é trazido para
  // dentro. Nunca aproxima: o zoom é o de quem está a ver.
  const daySeen = useRef(false)
  const dayTarget = dayFocus ? `${dayFocus.blockIds?.join()}|${dayFocus.point?.join() ?? ''}` : null
  useEffect(() => {
    const map = mapRef.current
    const opening = !daySeen.current
    daySeen.current = Boolean(dayTarget)
    if (!map || !dayTarget) return
    const shown = new Set(dayFocus.blockIds)
    const pts = (blocks ?? []).filter((b) => opening || shown.has(b.id)).flatMap(blockRing)
    if (opening) pts.push(...(bases ?? []).map((b) => b.point).filter(Boolean))
    if (dayFocus.point) pts.push(dayFocus.point)
    if (pts.length === 0) return
    // o painel acabou de mudar a largura, e o Leaflet ainda não a mediu
    map.invalidateSize({ animate: false })
    const box = L.latLngBounds(pts.map(toLatLng))
    if (map.getBounds().contains(box)) return
    map.fitBounds(box, {
      ...fitPadding(containerRef.current.getBoundingClientRect()),
      maxZoom: map.getZoom(),
    })
    // quando o voo em foco muda, não a cada mudança do plano
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayTarget])
  useEffect(() => {
    const map = mapRef.current
    if (!map || !dayKey || !dayFocus) return
    const byId = new Map((blocks ?? []).map((b) => [b.id, b]))
    const pts = (dayFocus.blockIds ?? []).flatMap((id) => blockRing(byId.get(id)))
    if (dayFocus.point) pts.push(dayFocus.point)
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
      dashed: perBlock,
      desc: (
        <>
          {tinted ? `${t('legend.linesBase')} · ` : perBlock ? `${t('legend.linesBlock')} · ` : ''}
          {perBlock && `${t('legend.linesDash')} · `}
          {perBlock && hasOverlap && `${t('legend.linesOverlap')} · `}
          {startEnd}
        </>
      ),
    },
    calibration: {
      out: calibration?.out,
      desc: calibration
        ? calibration.out
          ? t('legend.calibrationOut')
          : calibration.flight
            ? t('legend.calibrationFlight', { flight: calibration.flight })
            : t('legend.calibrationLines')
        : null,
    },
    imu: { desc: imuDesc(t, imu) },
    done: { desc: t('legend.doneDesc') },
    flown: { desc: t('legend.flownDesc') },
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
  if (airCopy || coast)
    legendItems.push({
      key: 'airspace',
      label: t('legend.airspace'),
      kind: 'airspace',
      group: 'analysis',
      checked: airOn,
      onToggle: () => onAirLayer(!airOn),
      desc: t('legend.airspaceDesc'),
    })
  for (const l of reference.layers)
    legendItems.push({
      key: l.id,
      label: l.name,
      kind: 'dashed',
      color: REFERENCE_COLOR,
      group: 'reference',
      checked: l.visible,
      onToggle: () => reference.toggle(l.id),
      desc: t('legend.referenceDesc'),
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
      {/* as riscas do que as zonas deixam fora do plano (drawArea.js): lêem-se no fundo
          escuro e nas imagens, sem depender da cor */}
      <svg aria-hidden="true" width="0" height="0" className="absolute">
        <pattern
          id={LOST_HATCH}
          width="9"
          height="9"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="9" height="9" fill="#0a0f1c" fillOpacity="0.45" />
          <path d="M0 0v9" stroke="#cbd5e1" strokeWidth="2.5" strokeOpacity="0.75" />
        </pattern>
        {/* o chão já voado: riscas para o outro lado, mais finas */}
        <pattern
          id={FLOWN_HATCH}
          width="12"
          height="12"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-45)"
        >
          <rect width="12" height="12" fill="#0a0f1c" fillOpacity="0.3" />
          <path d="M0 0v12" stroke="#34d399" strokeWidth="2" strokeOpacity="0.8" />
        </pattern>
      </svg>
      <LayerLegend
        items={legendItems}
        hidden={hiddenLayers}
        onToggle={toggleLayer}
        open={legendOpen}
        onOpenChange={setLegendOpen}
        className={`map-legend absolute left-4 z-1010 max-w-[calc(100%-32px)] ${
          // aberta, entre os botões e os cartões de cima (até 216 px) e a barra que lhe
          // chegue em baixo (MapBar, `--bar-top`)
          legendOpen
            ? 'bottom-[max(16px,var(--bar-top,0px))] max-h-[calc(100%-216px-max(16px,var(--bar-top,0px)))]'
            : 'bottom-4 max-h-[calc(100%-32px)]'
        }`}
        testId="map-legend"
        hint={t('legend.hint')}
        note={t('legend.note')}
        opensUp
      />
    </div>
  )
}

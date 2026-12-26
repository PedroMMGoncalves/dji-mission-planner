import { useCallback, useEffect, useMemo, useState } from 'react'
import { PAYLOADS, isGeophysical } from './data/drones.js'
import { switchKind } from './mission/modeMemory.js'
import ControlPanel from './components/ControlPanel.jsx'
import CorridorPanel from './components/CorridorPanel.jsx'
import CircularPanel from './components/CircularPanel.jsx'
import MissionModeSelector from './components/MissionModeSelector.jsx'
import FacePanel from './components/FacePanel.jsx'
import OrbitPanel from './components/OrbitPanel.jsx'
import ChecklistPage from './components/ChecklistPage.jsx'
import AppOverlays from './components/AppOverlays.jsx'
import MapPane from './components/MapPane.jsx'
import AppHeader from './components/AppHeader.jsx'
import DayPanel from './components/DayPanel.jsx'
import { useMedia, useToggleFocus } from './components/MapOverlay.jsx'
import { PanelCollapseContext } from './components/ui/PanelCollapse.jsx'
import { RevealContext } from './components/ui/reveal.js'
import { acceptDisclaimer, disclaimerAccepted } from './components/DisclaimerModal.jsx'
import { nearestBase } from './mission/bases.js'
import { routeCrossings } from './mission/noFly.js'
import { MissionExportError } from './utils/exporters.js'
import { useHardware } from './hooks/useHardware.js'
import { useAreaParams } from './hooks/useAreaParams.js'
import { useBaseActions, useBasesState } from './hooks/useBases.js'
import { useAreaTools } from './hooks/useAreaTools.js'
import { useMapInteractions } from './hooks/useMapInteractions.js'
import { useBaseViewsheds } from './hooks/useBaseViewsheds.js'
import { useFieldSheets } from './hooks/useFieldSheets.js'
import { useDayOperation } from './hooks/useDayOperation.js'
import { useMissionOps } from './hooks/useMissionOps.js'
import { useRouteChecks } from './hooks/useRouteChecks.js'
import { usePreflight } from './hooks/usePreflight.js'
import { useLidarPlanning } from './hooks/useLidarPlanning.js'
import { useBlockSlack } from './hooks/useBlockSlack.js'
import { usePreflightActions } from './hooks/usePreflightActions.js'
import { useActiveRoute } from './hooks/useActiveRoute.js'
import { useAreaGeometry } from './hooks/useAreaGeometry.js'
import { useAreaMission } from './hooks/useAreaMission.js'
import { useCorridorMission, useCorridorRoute } from './hooks/useCorridorMission.js'
import { bboxCovers, bboxOfPoints, terrainTargetBbox } from './mission/corridorTerrain.js'
import { useCircularMission } from './hooks/useCircularMission.js'
import { useOrbitMission } from './hooks/useOrbitMission.js'
import { useFaceMission } from './hooks/useFaceMission.js'
import { useEditHistory, useLineEdits } from './hooks/useLineEdits.js'
import { useInspection } from './hooks/useInspection.js'
import { useTerrain } from './hooks/useTerrain.js'
import { useProjectSession } from './hooks/useProjectSession.js'
import { useProjectReset } from './hooks/useProjectReset.js'
import { useMissionTemplates } from './hooks/useMissionTemplates.js'
import { DEFAULT_MISSION_NAME } from './mission/defaults.js'
import { flightsArchiveName } from './mission/flightFiles.js'
import { checkFaceClearance } from './utils/faceMode.js'
import { M_PER_DEG_LAT, metersPerDegLonSafe } from './utils/units.js'
import { DEFAULT_SAFETY } from './mission/safety.js'
import { batteryLabel } from './mission/equipment.js'

/** Camada «Bacias de visão» ligada neste aparelho ('1') ou não. */
const VIEWSHED_LAYER_KEY = 'dji-mission-planner:viewshedLayer'

import { browserStorage } from './utils/browserStorage.js'
import { LANGS, LangContext, useT } from './i18n.jsx'
import { missionExportLabel } from './i18n/format.js'

/** As ferramentas do mapa de cada modo: as outras desligam-se ao voltar a ele. */
const MODE_TOOLS = {
  area: ['draw', 'anchor', 'base', 'inspect', 'magcal'],
  face: ['face'],
  orbit: ['orbit'],
  corridor: ['corridor', 'base'],
  circular: ['draw'],
}

/** Bases a menos de ~3 km da caixa da área: entram na caixa do relevo (a cota da zona). */
function basePointsNear(bases, ring) {
  if (!Array.isArray(ring) || ring.length < 3) return []
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of ring) {
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
  }
  const dLat = 3000 / M_PER_DEG_LAT
  const dLon = 3000 / metersPerDegLonSafe((y0 + y1) / 2)
  // a zona (até 500 m) também tem de ficar dentro do relevo
  const r = 500 / M_PER_DEG_LAT
  const out = []
  for (const b of bases ?? []) {
    const [x, y] = b.point
    if (x < x0 - dLon || x > x1 + dLon || y < y0 - dLat || y > y1 + dLat) continue
    out.push([x - r * 1.3, y - r], [x + r * 1.3, y + r])
  }
  return out
}

export default function App() {
  // a língua gravada, lida com guarda (M3-C6): com o armazenamento recusado
  // o getter lança e a página ficava em branco; um valor desconhecido cai em pt
  const [lang, setLang] = useState(() => {
    try {
      const v = window.localStorage.getItem('dji-mission-planner:lang')
      return LANGS.some((l) => l.code === v) ? v : 'pt'
    } catch {
      return 'pt'
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('dji-mission-planner:lang', lang)
    } catch {
      /* ignora */
    }
  }, [lang])

  // o painel de parâmetros à vista ou recolhido: «Painel», na barra dos
  // modos, e, no ecrã estreito do tablet (até 1179 px), o botão que o
  // recolhe no cabeçalho dele (PanelCollapseContext); o foco passa então
  // para o «Painel», porque o botão desaparece com o painel
  const [panelOpen, setPanelOpen] = useState(true)
  const compact = useMedia('(max-width: 1179px)')
  // o cartão do painel a abrir de fora (um botão do preflight, uma ligação)
  const [reveal, setReveal] = useState(
    /** @type {import('./components/ui/reveal.js').Reveal|null} */ (null),
  )
  const collapsePanel = useCallback(() => {
    setPanelOpen(false)
    document.getElementById('panel-toggle')?.focus()
  }, [])

  return (
    <LangContext.Provider value={lang}>
      <PanelCollapseContext.Provider value={compact ? collapsePanel : null}>
        <RevealContext.Provider value={reveal}>
          <AppInner
            lang={lang}
            setLang={setLang}
            panelOpen={panelOpen}
            setPanelOpen={setPanelOpen}
            reveal={reveal}
            setReveal={setReveal}
          />
        </RevealContext.Provider>
      </PanelCollapseContext.Provider>
    </LangContext.Provider>
  )
}

function AppInner({ lang, setLang, panelOpen, setPanelOpen, reveal, setReveal }) {
  const t = useT()
  /* ----------------------------- Estado ----------------------------- */
  // 'planner' | 'checklist' — o hash #checklist permite ligação direta
  const [view, setView] = useState(() =>
    window.location.hash === '#checklist' ? 'checklist' : 'planner',
  )
  useEffect(() => {
    const hash = view === 'checklist' ? '#checklist' : ''
    if (window.location.hash !== hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search + hash)
    }
  }, [view])
  const [missionName, setMissionName] = useState(DEFAULT_MISSION_NAME)
  // acções de segurança (fim da missão, sinal perdido) de todos os modos
  const [safety, setSafety] = useState(() => ({ ...DEFAULT_SAFETY }))
  // aeronave, payload, equipamento e bateria da missão (src/hooks/useHardware.js)
  const hw = useHardware({ t })
  const {
    drone,
    setDrone,
    custom,
    setCustom,
    payloadTuning,
    setPayloadTuning,
    equipment,
    setMissionBattery,
    aircraftRef,
    vlosM,
    speedRange,
    hardwareLabel,
    activePayload,
    sensor,
    missionBatteryType,
    batteryMin,
    wpmlVersion,
    setWpmlVersion,
  } = hw
  const [showSettings, setShowSettings] = useState(false)
  // a pergunta de «Repor tudo»
  const [showReset, setShowReset] = useState(false)
  // bacias de visão: vegetação e obstáculos a somar a um MDT (por missão,
  // no projecto: dependem do sítio)
  const [obstacleM, setObstacleM] = useState(0)
  // ficheiro de relevo do projecto aberto (nome e MDT/MDS): o ficheiro não
  // vai no projecto, mas a escolha volta quando for reimportado
  const [demMemory, setDemMemory] = useState(
    /** @type {{label: string, surface: 'dtm'|'dsm'}|null} */ (null),
  )
  // camada das bacias de visão: desligada por omissão, lembrada neste aparelho
  const [viewshedLayerOn, setViewshedLayerOn] = useState(
    () => browserStorage()?.getItem(VIEWSHED_LAYER_KEY) === '1',
  )
  useEffect(() => {
    try {
      browserStorage()?.setItem(VIEWSHED_LAYER_KEY, viewshedLayerOn ? '1' : '0')
    } catch {
      /* ignora */
    }
  }, [viewshedLayerOn])
  const [mode, setMode] = useState('idle') // 'idle' | 'draw' | 'anchor' | 'base' | 'inspect' | 'face'
  // tipo de missão activo (E1.0, modelo A): troca a ferramenta e o painel
  const [missionMode, setMissionMode] = useState('area') // 'area' | 'face' | 'orbit' | 'corridor'
  // pontos de inspeção (R2.9): waypoints avulsos com rumo/pitch/foto próprios
  const [draftVertices, setDraftVertices] = useState([])
  // bases de descolagem: estado, Ctrl+Z e a última proposta (src/hooks/useBases.js)
  const basesState = useBasesState()
  const {
    bases,
    setBases,
    blockBaseState,
    setBlockBaseState,
    selectedBaseId,
    setSelectedBaseId,
    baseProposal,
    setBaseProposal,
  } = basesState
  const [exportError, setExportError] = useState(null)
  // o que o outro lado (a Geofísica, ou os outros modos) tinha quando se saiu dele
  const [modeMemory, setModeMemory] = useState(
    /** @type {import('./mission/modeMemory.js').KindMemory|null} */ (null),
  )
  // a versão que gravou o projecto aberto (M3-U17): o cartão 1 diz o que mudou
  // desde então; null depois de lido ou quando é a actual

  /**
   * E4.1: nenhuma exportação escreve um ficheiro com valores inválidos. O
   * exportador valida na fronteira e lança MissionExportError; aqui a falha
   * vira uma mensagem no cabeçalho, em vez de uma promessa rejeitada sem
   * dono e de um KMZ que só falha no comando, no campo. Devolve se correu bem.
   */
  const runExport = useCallback(async (fn) => {
    setExportError(null)
    try {
      await fn()
      return true
    } catch (err) {
      // o código e o detalhe (M3-C10): um erro que não é da validação chega
      // ao operador com a mensagem, não com a chave `export.err.unknown` crua
      setExportError(
        err instanceof MissionExportError
          ? { code: err.code, detail: err.detail ?? '' }
          : { code: 'unknown', detail: String(err?.message ?? err ?? '') },
      )
      if (!(err instanceof MissionExportError)) console.error(err)
      return false
    }
  }, [])
  const [showHelp, setShowHelp] = useState(false)
  // aviso antes de usar: uma vez por aparelho (e de novo quando o texto
  // muda); reaberto da ajuda, só para reler
  const [disclaimer, setDisclaimer] = useState(() => (disclaimerAccepted() ? null : 'first'))
  const closeDisclaimer = useCallback(() => {
    acceptDisclaimer()
    setDisclaimer(null)
  }, [])
  const [show3d, setShow3d] = useState(false)
  const [showReport, setShowReport] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const [showPreflight, setShowPreflight] = useState(false)

  /* ------------------- Pipeline de cálculo (memo) -------------------- */
  // parâmetros de voo da área: pegada, espaçamento, intervalo, GSD e avisos
  // do obturador (src/hooks/useAreaParams.js)
  const areaParams = useAreaParams({
    aircraftRef,
    speedRange,
    sensor,
    // com a afinação do projecto (a taxa de impulsos de um LiDAR com modos)
    payload: activePayload,
    aircraftId: drone.aircraftId,
    missionName,
    setMissionName,
  })
  const { params, rawParams, setParams, speed, trigger } = areaParams

  /* ------------------------- Modo corredor ---------------------------- */
  // o eixo e o pé da face no Ctrl+Z e no enquadramento (src/hooks/useLineEdits.js)
  const { edits: lineEdits, connect: connectHistory, lineFit } = useLineEdits()
  const corridor = useCorridorMission({
    hw,
    lineEdits,
    areaParams,
    draftVertices,
    // a altura e as sobreposições da área valem quando o corredor não tem as
    // suas; o intervalo do corredor é sempre o automático (o manual é da área)
    altitude: params.altitude,
    frontOverlap: params.frontOverlap,
    sideOverlap: params.sideOverlap,
    missionMode,
    setMode,
    setDraftVertices,
  })
  const {
    corridorConfig,
    openCorridorConfig,
    corridorSpeed,
    corridorFlight,
    corridorPlan: corridorPlanFlat,
    corridorBbox,
  } = corridor

  /* ------------------------ Modo órbita (E1.2) ------------------------ */
  const orbit = useOrbitMission({
    hw,
    missionMode,
    missionName,
    safety,
    bases,
    setMode,
    runExport,
  })
  const {
    orbitConfig,
    setOrbitConfig,
    orbitPlan,
    handleExportOrbitSingle,
    handleExportOrbitPerLevel,
  } = orbit

  /* ----------------------- Modo fachada (E1.1) ------------------------ */
  const face = useFaceMission({
    hw,
    lineEdits,
    draftVertices,
    missionMode,
    missionName,
    safety,
    setMode,
    setDraftVertices,
    runExport,
  })
  const { faceConfig, openFaceConfig, facePlan, handleExportFace } = face

  /* --------------------- Pontos de inspeção (R2.9) -------------------- */
  const inspect = useInspection({
    hw,
    bases,
    altitude: params.altitude,
    speed,
    gimbalPitch: params.gimbalPitch,
    sensorType: sensor.type,
    missionName,
    safety,
    setMode,
    runExport,
  })
  const { inspectPoints, setInspectPoints, inspectSeqRef, handleExportInspection } = inspect

  /* ------------------ Modo área, parte 1: geometria ------------------- */
  const editHistory = useEditHistory({ basesHistory: basesState.basesHistory, corridor, face })
  const geom = useAreaGeometry({
    areaParams,
    history: editHistory,
    draftVertices,
    mode,
    setMode,
    setDraftVertices,
    zoneRadiusM: equipment.zoneRadiusM,
    batteryMin,
    vlosM,
    t,
  })
  const {
    ring,
    holes,
    areaOrigin,
    anchor,
    gridCells,
    split,
    tileSel,
    validation,
    tiles,
    tileOrientation,
    setFitKey,
    applyProjectGeometry,
    pushHistory,
  } = geom
  useEffect(() => connectHistory(pushHistory), [connectHistory, pushHistory])

  /* ------------------------------ Terreno ----------------------------- */
  // Caixa da rota exportada do separador aberto, calculada mais abaixo (a
  // rota vem depois do relevo) e trazida para aqui no render seguinte;
  // arredondada a ~10 m para não mudar com as alturas do terreno
  const [routeBox, setRouteBox] = useState(
    /** @type {{mode: string|null, box: number[]|null}} */ ({ mode: null, box: null }),
  )
  // Todas as geometrias do projecto juntas (um só MDT para todas), ou a do
  // separador aberto quando ficam a mais de 20 km. Chave estável: uma caixa
  // nova a cada render reiniciava a espera da descarga automática.
  const terrainTargetKey = useMemo(() => {
    const ok = (p) => (p && !p.error ? bboxOfPoints(p.waypoints) : null)
    // a área com as células (partes de um MultiPolygon podem ficar fora do
    // contorno) e os pontos de inspecção, missão do mesmo separador
    const areaPts = [
      ...(ring && validation.valid ? ring : []),
      ...(ring && validation.valid && Array.isArray(gridCells) ? gridCells.flat() : []),
      ...(inspectPoints ?? []).map((p) => p.point),
      // as zonas das bases junto da área: a cota de referência de cada bloco
      ...(ring && validation.valid ? basePointsNear(bases, ring) : []),
    ]
    const boxes = {
      areaBbox: bboxOfPoints(areaPts),
      corridorBbox,
      faceBbox: ok(facePlan),
      orbitBbox: ok(orbitPlan),
    }
    const active = {
      area: 'areaBbox',
      circular: 'areaBbox',
      corridor: 'corridorBbox',
      face: 'faceBbox',
      orbit: 'orbitBbox',
    }[missionMode]
    // e a rota do separador aberto, que sai da geometria (círculos que
    // passam o contorno, margem da área): é ela que tem de ficar coberta
    const withRoute = (b) => {
      if (!b || routeBox.mode !== missionMode || !routeBox.box) return b
      const r = routeBox.box
      return [
        Math.min(b[0], r[0]),
        Math.min(b[1], r[1]),
        Math.max(b[2], r[2]),
        Math.max(b[3], r[3]),
      ]
    }
    const key = (b) => (b ? b.map((v) => v.toFixed(6)).join(',') : '')
    // todas as geometrias juntas (relevo global) | só o separador aberto
    // (recorte do MDT importado, sem perder resolução com a união)
    return [
      key(withRoute(terrainTargetBbox({ ...boxes, missionMode }))),
      key(withRoute(active ? boxes[active] : null)),
    ].join('|')
  }, [
    routeBox,
    ring,
    validation.valid,
    gridCells,
    inspectPoints,
    bases,
    corridorBbox,
    facePlan,
    orbitPlan,
    missionMode,
  ])
  const [terrainTarget, terrainActive] = useMemo(
    () => terrainTargetKey.split('|').map((k) => (k ? k.split(',').map(Number) : null)),
    [terrainTargetKey],
  )
  const terrainState = useTerrain({
    geom,
    ringValid: validation.valid,
    targetBbox: terrainTarget,
    activeBbox: terrainActive,
    rememberedDem: demMemory,
  })
  const { terrain, terrainFollow, setTerrainFollow, demSurface, demFileLabel } = terrainState
  // o local da missão aberta, a um centésimo de grau, para a janela de sol (#187)
  const sunAt = useMemo(() => {
    const b = routeBox.mode === missionMode ? routeBox.box : null
    if (!b) return null
    const mid = (lo, hi) => Math.round(((lo + hi) / 2) * 100) / 100
    return [mid(b[0], b[2]), mid(b[1], b[3])]
  }, [routeBox, missionMode])

  // Pontos de inspecção: missão própria, fora do preflight da área, mas com a
  // mesma regra, sem relevo sobre os pontos não se exporta
  const inspectTerrainOk = useMemo(() => {
    const box = bboxOfPoints((inspectPoints ?? []).map((p) => p.point))
    return terrain.status === 'ready' && Boolean(box) && bboxCovers(terrain.data?.bbox, box)
  }, [inspectPoints, terrain])
  // e com a das zonas a não sobrevoar (#154)
  const inspectCrossesZone = useMemo(
    () =>
      routeCrossings(
        (inspectPoints ?? []).map((p) => p.point),
        geom.noFly?.zones ?? [],
      ).n > 0,
    [inspectPoints, geom.noFly],
  )
  const exportInspection = useCallback(() => {
    if (inspectTerrainOk && !inspectCrossesZone) handleExportInspection()
  }, [inspectTerrainOk, inspectCrossesZone, handleExportInspection])

  // Fachada: folga só contra DSM LOCAL; com o relevo global fica "standoff
  // não verificado"
  const dsmLoaded = terrain.status === 'ready' && terrain.data?.source === 'file'
  const faceClearance = useMemo(() => {
    if (!facePlan || facePlan.error || !dsmLoaded) return null
    return checkFaceClearance(facePlan, terrain.data.elevationAt, {
      minClearanceM: faceConfig.minClearanceM,
    })
  }, [facePlan, dsmLoaded, terrain.data, faceConfig.minClearanceM])

  /* ---------- Corredor, parte 2: relevo, referência, exportação -------- */
  // Modos de rota única: a base de referência é a mais próxima da rota (ou
  // da geometria) desse modo; com uma só base é sempre ela, como antes
  const corridorBase = useMemo(
    () =>
      nearestBase(
        bases,
        corridorPlanFlat && !corridorPlanFlat.error
          ? corridorPlanFlat.waypoints
          : corridorConfig.centreline,
      ),
    [bases, corridorPlanFlat, corridorConfig.centreline],
  )
  const circularBase = useMemo(() => nearestBase(bases, ring), [bases, ring])
  const corridorOnTerrain = useCorridorRoute({
    corridor,
    terrainState,
    hw,
    basePoint: corridorBase?.point ?? null,
    baseRadiusM: corridorBase?.radiusM ?? null,
    altitude: corridorFlight.altitude,
    interval: corridorFlight.interval,
    bases,
    missionName,
    safety,
    sensorType: sensor.type,
    runExport,
  })
  const {
    corridorRoute: corridorPlan,
    handleExportCorridor,
    corridorExportKind,
  } = corridorOnTerrain

  /* ---------- Modo área, parte 2: plano, blocos, GCPs, exportação ------ */
  const area = useAreaMission({
    geom,
    basesState,
    hw,
    areaParams,
    terrainState,
    intervalS: trigger.seconds,
    safety,
    missionName,
    runExport,
  })
  const {
    gcpConfig,
    setGcpConfig,
    plan,
    planOk,
    blocks,
    gcps,
    baseLayout,
    manualLost,
    canExportKMZ,
    handleExportKMZ,
    exportKind: areaExportKind,
    exportSelection: areaExportSelection,
    handleExportFlights,
    flightFiles,
    exportBaseName,
  } = area

  // LiDAR sobre o relevo: a cobertura, a densidade e as propostas
  const lidar = useLidarPlanning({ hw, areaParams, geom, terrainState, area, bases })
  const slack = useBlockSlack({ hw, areaParams, geom, terrainState, area, bases })

  /* --------------- Modo circular (circlegrammetry) -------------------- */
  // Sobre o mesmo poligono da area: herda o relevo, a cota de referencia e
  // o seguimento de terreno; a geometria e os blocos sao proprios.
  const circular = useCircularMission({
    geom,
    hw,
    terrainState,
    areaParams,
    altitude: params.altitude,
    frontOverlap: params.frontOverlap,
    missionName,
    safety,
    basePoint: circularBase?.point ?? null,
    baseRadiusM: circularBase?.radiusM ?? null,
    reservePct: split.reservePct,
    missionMode,
    runExport,
  })
  const {
    circularConfig,
    setCircularConfig,
    circularSpeed,
    circularFlight,
    circularPlan,
    removeCircular,
    handleExportCircularSingle,
    handleExportCircularBlocks,
  } = circular

  // trânsitos, alcance visual, voos contra as baterias, métricas e resumo do
  // projecto (src/hooks/useMissionOps.js)
  const ops = useMissionOps({
    hw,
    basesState,
    areaParams,
    corridor,
    orbit,
    face,
    geom,
    corridorOnTerrain,
    area,
    circular,
    corridorBase,
    circularBase,
    missionMode,
  })
  const { perBlockBases, setsCheck, circularSetsCheck, statsOps } = ops

  // bacias de visão dos blocos com bases (src/hooks/useBaseViewsheds.js)
  const viewshedState = useBaseViewsheds({
    hw,
    basesState,
    areaParams,
    terrainState,
    area,
    ops,
    missionMode,
    obstacleM,
  })
  const { viewTerrain, viewsheds, viewshedByBlock } = viewshedState

  // bases: zonas no painel, arrasto, remoção, raio, «Propor bases» e
  // atribuição de blocos (src/hooks/useBases.js)
  const overlayOpen =
    show3d ||
    showProfile ||
    showHelp ||
    showReport ||
    showSettings ||
    showReset ||
    Boolean(disclaimer)
  const baseActions = useBaseActions({
    hw,
    basesState,
    geom,
    terrainState,
    area,
    viewshedState,
    missionMode,
    mode,
    setMode,
    corridorBase,
    circularBase,
    obstacleM,
    altitudeM: params.altitude,
    overlayOpen,
  })
  const {
    baseRows,
    removeBaseById,
    setBaseRadiusById,
    proposeBasesForBlocks,
    cancelProposal,
    proposing,
    proposeProgress,
    assignMode,
    dismissManualLost,
  } = baseActions

  // cliques, duplo clique e teclado no mapa, troca de separador
  // (src/hooks/useMapInteractions.js)
  const mapActions = useMapInteractions({
    basesState,
    corridor,
    orbit,
    face,
    inspect,
    geom,
    circular,
    mode,
    setMode,
    setDraftVertices,
    missionMode,
    setMissionMode,
    setParams: areaParams.setParams,
  })
  const { changeMissionMode, removeLastDraftVertex } = mapActions
  // o cartão pedido abriu-se neste render (o painel abre-o sem mudar a escolha
  // guardada): fica à vista, com o foco no título (numa gaveta, o foco é
  // dela), e o pedido acaba, para não se repetir quando o painel remontar
  useEffect(() => {
    if (!reveal) return
    const card = document.querySelector(`[data-testid="card-${reveal.card}"]`)
    // só a coluna do painel rola: o scrollIntoView rolava também a página, e
    // o cabeçalho saía do ecrã
    const column = card?.closest('[role="region"]')
    if (column)
      column.scrollTop += card.getBoundingClientRect().top - column.getBoundingClientRect().top - 8
    if (!reveal.drawer && !reveal.quiet) {
      const title = /** @type {HTMLElement|null} */ (card?.querySelector('h3 > button') ?? null)
      title?.focus({ preventScroll: true })
    }
    const id = setTimeout(() => setReveal(null))
    return () => clearTimeout(id)
  }, [reveal, setReveal])

  // atalhos da área: direcção das linhas, margem em metros, minutos de um
  // quadrado (src/hooks/useAreaTools.js)
  const areaTools = useAreaTools({ areaParams, geom, terrainState, area })

  // a rota que sairia no KMZ do separador aberto, a vista 3D, as fotos no
  // mapa e no 3D e os blocos do perfil (src/hooks/useActiveRoute.js)
  const routeView = useActiveRoute({
    hw,
    basesState,
    areaParams,
    corridor,
    orbit,
    face,
    terrainState,
    corridorOnTerrain,
    area,
    circular,
    missionMode,
    setRouteBox,
  })
  const { faceTakeoff, orbitTakeoff } = routeView

  // folga ao solo, buracos do relevo, trânsitos e RTH da rota que sairia no
  // KMZ (src/hooks/useRouteChecks.js)
  const safetyChecks = useRouteChecks({
    basesState,
    areaParams,
    terrainState,
    area,
    ops,
    routeView,
    missionMode,
    corridorBase,
    circularBase,
    safety,
  })
  const { rthInfo } = safetyChecks

  // fichas de campo, linha do dia e KML das bases (src/hooks/useFieldSheets.js)
  const sheets = useFieldSheets({
    hw,
    areaParams,
    corridor,
    geom,
    corridorOnTerrain,
    area,
    circular,
    ops,
    viewshedState,
    baseActions,
    routeView,
    safetyChecks,
    missionMode,
    corridorBase,
    circularBase,
    t,
    runExport,
    missionName,
  })
  const {
    fieldSheets,
    fieldSheetsDay,
    handleExportBasesKml,
    handleExportKmlAll,
    handleExportKmlByBase,
  } = sheets

  // a operação do dia: os voos com as bases pela ordem de voo e os feitos,
  // no registo de voos da checklist (src/hooks/useDayOperation.js); aberta,
  // fica com o lado direito e o painel de parâmetros recolhe-se
  const day = useDayOperation({ missionName, missionMode, area, sheets, ops, t })
  const dayToggleFocus = useToggleFocus(day.open)
  const panelShown = panelOpen && !day.open
  const togglePanel = () => {
    if (day.open) {
      day.setOpen(false)
      setPanelOpen(true)
    } else setPanelOpen((v) => !v)
  }
  // mudar de separador mostra o painel dele (recolhido no tablet ou com o
  // «Painel» desligado, a secção que se pedisse ficava escondida) e fecha a
  // operação do dia: a barra dos modos e as ligações dos painéis
  // Modo «Geofísica» (#135): a área com um sensor geofísico. O motor é o da
  // área (missionMode 'area'); a entrada do menu escolhe o sensor, e o menu
  // marca-a sempre que o sensor é geofísico — um projecto com o R3 abre
  // nela. Cada lado tem a sua aeronave, altura, espaçamento, divisão e
  // seguimento de terreno (src/mission/modeMemory.js, #145).
  const geoActive = missionMode === 'area' && isGeophysical(PAYLOADS[drone.payloadId])
  const showMode = (m) => {
    setPanelOpen(true)
    day.setOpen(false)
    const geo = m === 'geo'
    const swap = switchKind(
      {
        drone,
        params: rawParams,
        splitMode: split.mode,
        terrainFollow,
        battery: hw.missionBattery,
        areaRing: ring ?? [],
      },
      geo,
      modeMemory,
    )
    if (swap) {
      setDrone(swap.next.drone)
      setParams((p) => ({ ...p, ...swap.next.params }))
      geom.setSplitParam('mode', swap.next.splitMode)
      setTerrainFollow(swap.next.terrainFollow)
      if (swap.next.battery) hw.setMissionBattery(swap.next.battery)
      setModeMemory(swap.memory)
    }
    // entre a Área e a Geofísica o contorno a meio do desenho fica (#145)
    const target = geo ? 'area' : m
    const drawingArea = mode === 'draw' || mode === 'anchor'
    if (!(swap && target === missionMode && drawingArea)) changeMissionMode(target)
  }

  // abre um cartão do painel, e a gaveta dele se for lá: mostra o painel e,
  // se o cartão é da área e se está noutro separador, muda para ela (com um
  // sensor geofísico para a Geofísica, que não troca a aeronave)
  const openPlace = (place) => {
    setPanelOpen(true)
    day.setOpen(false)
    if (place.mode !== missionMode)
      showMode(
        place.mode === 'area' && isGeophysical(PAYLOADS[drone.payloadId]) ? 'geo' : place.mode,
      )
    setReveal({ ...place })
  }

  // o preflight do separador aberto: avisos, bloqueios e o que os alimenta
  // (src/hooks/usePreflight.js)
  const preflightState = usePreflight({
    hw,
    areaParams,
    corridor,
    orbit,
    face,
    inspect,
    geom,
    terrainState,
    corridorOnTerrain,
    area,
    circular,
    ops,
    lidarCoverage: lidar.coverage,
    viewshedState,
    routeView,
    safetyChecks,
    t,
    missionMode,
    corridorBase,
    circularBase,
    dsmLoaded,
    faceClearance,
  })
  const { preflight, aglWarn, exportBlocked } = preflightState
  const preflightAction = usePreflightActions({
    t,
    missionMode,
    terrainState,
    geom,
    lidar,
    slack,
    setMode,
    setWpmlVersion,
    onLeaveDay: () => day.setOpen(false),
    openPlace,
    // aberto sem tirar o foco nem mostrar um painel recolhido: o passo é no mapa
    revealCard: (card) => setReveal({ mode: missionMode, card, quiet: true }),
    showMode,
  })

  // Exportação da missão do SEPARADOR ABERTO, sempre atrás do preflight dela:
  // o botão do cabeçalho e os botões de cada painel. Antes o cabeçalho
  // exportava a área com o preflight do outro modo ao lado, e os painéis
  // exportavam rotas que o preflight bloqueava (rota dentro do relevo,
  // waypoints repetidos, base inalcançável).
  const modeExport = {
    area: handleExportKMZ,
    face: () => handleExportFace(faceTakeoff),
    orbit: () => handleExportOrbitSingle(orbitTakeoff),
    corridor: handleExportCorridor,
    circular: handleExportCircularSingle,
  }[missionMode]
  const modePlan = {
    face: facePlan,
    orbit: orbitPlan,
    corridor: corridorPlan,
    circular: circularPlan,
  }[missionMode]
  const modePlanOk = missionMode === 'area' ? canExportKMZ : Boolean(modePlan && !modePlan.error)
  // o que esse clique escreve (KMZ, ou ZIP com um KMZ por voo), decidido dos
  // mesmos dados da exportação: o rótulo do botão diz o que sai
  const modeExportKind = {
    area: areaExportKind,
    face: 'kmz',
    orbit: 'kmz',
    corridor: corridorExportKind,
    circular: 'kmz',
  }[missionMode]
  // o rótulo, um só no cabeçalho e no fim do painel: o destino e quantos voos
  // saem (os KMZ). Sem plano não há voos a contar, e uma rota única que não
  // cabe na bateria sai num ficheiro mas não é um voo: aí não se diz número
  const exportedFlights =
    modeExportKind === 'zip'
      ? ((missionMode === 'area' ? blocks?.length : corridorPlan?.flights?.length) ?? null)
      : statsOps?.flights > 1 || statsOps?.longestFrac > 1
        ? null
        : 1
  const modeExportLabel = missionExportLabel(t, modePlanOk ? exportedFlights : null)
  // a dica do mesmo botão, no cabeçalho e no fim do painel do separador: com
  // a área em vários voos diz qual dos ZIP de «Exportar voos» sai
  const modeExportTitle =
    missionMode === 'area' && areaExportKind === 'zip'
      ? t(
          areaExportSelection === 'byBase' ? 'app.exportWpmlByBaseTitle' : 'app.exportWpmlAllTitle',
          { file: `${flightsArchiveName(exportBaseName, { kind: areaExportSelection })}.zip` },
        )
      : t('app.exportWpmlTitle')
  const gated = (fn) => () => {
    if (!exportBlocked) fn()
  }

  /* --------------- Persistência do projecto (localStorage) -------------- */

  // leitura e migração (v1/v2) em src/mission/project.js e mecânica de
  // gravação/ficheiro em hooks/useProject.js; aqui só se distribui o
  // projecto normalizado pelo estado, porque é o App que tem os setters
  // Um projecto aberto parte das OMISSÕES e escreve todos os campos, presentes
  // ou não (M3-C1): antes fundia-se no estado corrente (`{...prev, ...n.x}`),
  // e um projecto v1 aberto por cima de uma sessão herdava o prolongamento, a
  // fiada, a margem e o seguir terreno que nunca teve
  const fitToArea = useCallback(() => setFitKey((k) => k + 1), [setFitKey])
  // um alvo GCP arrastado no mapa fica no projecto, pelo seu id; a heurística
  // continua a dar os outros
  const handleGcpDrag = useCallback(
    (id, point) =>
      setGcpConfig((c) => ({ ...c, manual: { ...(c.manual ?? {}), [String(id)]: point } })),
    [setGcpConfig],
  )
  const session = useProjectSession({
    values: {
      missionName,
      drone,
      custom,
      payloadTuning,
      missionBatteryType,
      batteryMin,
      inspectPoints,
      missionMode,
      faceConfig,
      corridorConfig,
      orbitConfig,
      circularConfig,
      // sem o que o sensor impõe (o espaçamento manual e o prolongamento do
      // magnetómetro), para a troca de sensor repor o que lá estava (#107)
      params: rawParams,
      split,
      anchor,
      ring,
      holes,
      gridCells,
      areaOrigin,
      bases,
      blockBaseState,
      tileSel,
      terrainFollow,
      modeMemory,
      gcpConfig,
      obstacleM,
      safety,
      wpmlVersion,
      demFileLabel,
      demSurface,
      demMemory,
    },
    setters: {
      setModeMemory,
      setMissionName,
      setDrone,
      setCustom,
      setPayloadTuning,
      setParams,
      setMissionBattery,
      setMissionMode,
      setFaceConfig: openFaceConfig,
      setOrbitConfig,
      setCorridorConfig: openCorridorConfig,
      setCircularConfig,
      setInspectPoints,
      inspectSeqRef,
      applyProjectGeometry,
      setBases,
      setBlockBaseState,
      setSelectedBaseId,
      setBaseProposal,
      setTerrainFollow,
      setGcpConfig,
      setObstacleM,
      setDemMemory,
      setSafety,
      setWpmlVersion,
    },
    equipment,
    onLoaded: fitToArea,
    t,
  })

  // modelos de missão, no cartão da aeronave de cada modo
  // (src/hooks/useMissionTemplates.js, #163, #168)
  const templates = useMissionTemplates({
    hw,
    areaParams,
    geom,
    terrainState,
    safety,
    setSafety,
    modeMemory,
    setModeMemory,
    face,
    orbit,
    corridor,
    circular,
    mode: geoActive ? 'geo' : missionMode,
    showMode: (m) => {
      const target = m === 'geo' ? 'area' : m
      setMissionMode(target)
      setMode((tool) => (MODE_TOOLS[target].includes(tool) ? tool : 'idle'))
    },
  })

  // «Repor tudo», no menu do projecto e no cartão 1 (src/hooks/useProjectReset.js, #249)
  const reset = useProjectReset({
    hw,
    areaParams,
    geom,
    basesState,
    terrainState,
    area,
    corridor,
    orbit,
    face,
    circular,
    inspect,
    session,
    missionName,
    own: [
      [missionName, setMissionName],
      [safety, setSafety],
      [obstacleM, setObstacleM],
      [demMemory, setDemMemory],
      [modeMemory, setModeMemory],
      [missionMode, setMissionMode],
      [mode, setMode],
      [draftVertices, setDraftVertices],
    ],
    locked: view === 'checklist',
    onReset: () => {
      day.setOpen(false)
      setExportError(null)
      setShowPreflight(false)
      templates.dismissApplied()
      templates.clearMessages()
    },
  })

  // Os blocos sob demanda (vista 3D, relatório, perfil) pedem-se depois do
  // arranque, para ficarem na cache do browser antes de se ir para o campo
  // sem rede (M3-C4); uma falha aqui não é erro: a janela volta a pedi-los
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((f) => setTimeout(f, 3000))
    const cancel = window.cancelIdleCallback ?? clearTimeout
    const id = idle(() => {
      import('./components/Map3D.jsx').catch(() => {})
      import('./components/MissionReport.jsx').catch(() => {})
      import('./components/ElevationProfile.jsx').catch(() => {})
    })
    return () => cancel(id)
  }, [])

  /* ----------------------------- Layout ------------------------------ */
  if (view === 'checklist') {
    return (
      <ChecklistPage
        missionName={missionName}
        droneLabel={hardwareLabel}
        sensorType={sensor.type}
        faceMode={missionMode === 'face' && Boolean(faceConfig.baseline)}
        corridorMode={missionMode === 'corridor' && Boolean(corridorConfig.centreline)}
        blocks={blocks ?? []}
        flightLabels={baseLayout?.byBlock ?? null}
        baseSheets={missionMode === 'area' ? fieldSheets : []}
        plannedGcps={gcps ?? []}
        params={params}
        terrainFollowOn={Boolean(terrainFollow?.enabled)}
        daySheets={missionMode === 'area' ? fieldSheetsDay : null}
        safety={safety}
        rthInfo={rthInfo}
        onBack={() => setView('planner')}
      />
    )
  }

  return (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      <AppHeader
        terrainState={terrainState}
        area={area}
        routeView={routeView}
        sheets={sheets}
        preflightState={preflightState}
        // as outras exportações do separador (a seta do botão de exportar)
        // e o projecto (nome, gravado, guardar e abrir)
        orbit={orbit}
        circular={circular}
        baseActions={baseActions}
        session={session}
        reset={reset}
        onReset={() => setShowReset(true)}
        missionName={missionName}
        setMissionName={setMissionName}
        overlayOpen={overlayOpen}
        setShow3d={setShow3d}
        missionMode={missionMode}
        setShowReport={setShowReport}
        setView={setView}
        showPreflight={showPreflight}
        setShowPreflight={setShowPreflight}
        gated={gated}
        modeExport={modeExport}
        modeExportLabel={modeExportLabel}
        preflightAction={preflightAction}
        modeExportTitle={modeExportTitle}
        modePlanOk={modePlanOk}
        setShowSettings={setShowSettings}
        setShowHelp={setShowHelp}
        setLang={setLang}
        lang={lang}
        exportError={exportError}
        setExportError={setExportError}
      />
      <div className="flex min-h-0 flex-1">
        {/* a barra dos modos à esquerda e o painel do modo; o mapa fica com o resto */}
        <div className="flex h-full shrink-0">
          <MissionModeSelector
            mode={geoActive ? 'geo' : missionMode}
            // um modo escolhido mostra o seu painel (e fecha a operação do dia)
            onChange={showMode}
            panelOpen={panelShown}
            onTogglePanel={togglePanel}
          />
          <div id="mode-panel" hidden={!panelShown} className="h-full min-h-0">
            {missionMode === 'face' && (
              <FacePanel
                hw={hw}
                face={face}
                templates={templates}
                // o resumo: os números das métricas, o preflight e o nome do ficheiro
                ops={statsOps}
                preflight={preflight}
                onShowPreflight={() => setShowPreflight(true)}
                missionName={missionName}
                gimbalRange={activePayload.gimbalPitch ?? null}
                safety={safety}
                setSafety={setSafety}
                rthInfo={rthInfo}
                faceClearance={faceClearance}
                dsmLoaded={dsmLoaded}
                // «Importar um GeoTIFF em Área e relevo», no aviso do afastamento
                onOpenArea={() => openPlace({ mode: 'area', card: 'area' })}
                cameraOk={sensor.type === 'camera'}
                mode={mode}
                draftCount={draftVertices.length}
                onUndoVertex={removeLastDraftVertex}
                onExport={gated(() => handleExportFace(faceTakeoff))}
                exportTitle={modeExportTitle}
                exportLabel={modeExportLabel}
                bases={bases}
                takeoff={faceTakeoff}
                exportBlocked={exportBlocked}
              />
            )}
            {missionMode === 'orbit' && (
              <OrbitPanel
                hw={hw}
                orbit={orbit}
                templates={templates}
                preflightState={preflightState}
                ops={statsOps}
                onShowPreflight={() => setShowPreflight(true)}
                missionName={missionName}
                gimbalRange={activePayload.gimbalPitch ?? null}
                safety={safety}
                setSafety={setSafety}
                rthInfo={rthInfo}
                cameraOk={sensor.type === 'camera'}
                mode={mode}
                onExportSingle={gated(() => handleExportOrbitSingle(orbitTakeoff))}
                exportTitle={modeExportTitle}
                exportLabel={modeExportLabel}
                onExportPerLevel={gated(() => handleExportOrbitPerLevel(orbitTakeoff))}
                bases={bases}
                takeoff={orbitTakeoff}
              />
            )}
            {missionMode === 'corridor' && (
              <CorridorPanel
                hw={hw}
                corridor={corridor}
                templates={templates}
                // os números das métricas e cada voo com o seu trânsito
                ops={statsOps}
                flightOps={ops.corridorFlightOps}
                preflight={preflight}
                onShowPreflight={() => setShowPreflight(true)}
                corridorOnTerrain={corridorOnTerrain}
                terrainState={terrainState}
                baseActions={baseActions}
                safety={safety}
                setSafety={setSafety}
                rthInfo={rthInfo}
                corridorConfig={
                  corridorConfig.speedMS === corridorSpeed
                    ? corridorConfig
                    : { ...corridorConfig, speedMS: corridorSpeed }
                }
                sensorType={sensor.type}
                mode={mode}
                onUndoAxisPoint={() => setDraftVertices((d) => d.slice(0, -1))}
                draftCount={draftVertices.length}
                onExport={gated(handleExportCorridor)}
                exportTitle={modeExportTitle}
                exportLabel={modeExportLabel}
                exportBlocked={exportBlocked}
                areaParams={{
                  altitude: params.altitude,
                  frontOverlap: params.frontOverlap,
                  sideOverlap: params.sideOverlap,
                }}
                onShowProfile={() => setShowProfile(true)}
              />
            )}
            {missionMode === 'circular' && (
              <CircularPanel
                hw={hw}
                circular={circular}
                templates={templates}
                ops={statsOps}
                preflight={preflight}
                onShowPreflight={() => setShowPreflight(true)}
                terrainState={terrainState}
                geom={geom}
                safety={safety}
                setSafety={setSafety}
                rthInfo={rthInfo}
                circularConfig={
                  circularConfig.speedMS === circularSpeed
                    ? circularConfig
                    : { ...circularConfig, speedMS: circularSpeed }
                }
                setsCheck={circularSetsCheck}
                batteryLabel={missionBatteryType.label || missionBatteryType.id}
                altitude={circularFlight.altitude}
                frontOverlap={circularFlight.frontOverlap}
                areaParams={{ altitude: params.altitude, frontOverlap: params.frontOverlap }}
                areaStats={planOk?.stats ?? null}
                areaKind={params.crosshatch ? 'crosshatch' : 'serpentine'}
                terrainReady={terrain.status === 'ready'}
                mode={mode}
                draftCount={draftVertices.length}
                hasRing={Boolean(ring)}
                onUndoVertex={removeLastDraftVertex}
                onExportSingle={gated(handleExportCircularSingle)}
                exportTitle={modeExportTitle}
                exportLabel={modeExportLabel}
                onExportBlocks={gated(handleExportCircularBlocks)}
                exportBlocked={exportBlocked}
                onRemove={() => {
                  removeCircular()
                  showMode('area')
                }}
              />
            )}
            {missionMode === 'area' && (
              <ControlPanel
                reveal={reveal}
                hw={hw}
                areaParams={areaParams}
                lidar={lidar}
                geom={geom}
                area={area}
                terrainState={terrainState}
                inspect={inspect}
                session={session}
                onProjectReset={() => setShowReset(true)}
                templates={templates}
                exportBlocked={exportBlocked}
                areaTools={areaTools}
                baseActions={baseActions}
                safetyChecks={safetyChecks}
                missionName={missionName}
                setMissionName={setMissionName}
                // o painel lê params.speed directamente; recebe-o já limitado aos
                // limites da aeronave, sem que o estado guardado seja reescrito
                params={params.speed === speed ? params : { ...params, speed }}
                mode={mode}
                onPickMagCal={() => setMode((m) => (m === 'magcal' ? 'idle' : 'magcal'))}
                draftCount={draftVertices.length}
                hasRing={Boolean(ring)}
                planError={plan?.error ?? null}
                planErrorCells={plan?.cells ?? null}
                hasBase={bases.length > 0}
                bases={bases}
                setsCheck={setsCheck}
                onOpenSettings={() => setShowSettings(true)}
                gridActive={Boolean(gridCells)}
                tilesTotal={tiles?.length ?? null}
                aglWarn={aglWarn}
                ops={statsOps}
                preflightBlockers={preflight
                  .filter((i) => i.level === 'block')
                  .slice(0, 2)
                  .map((i) => t(`preflight.${i.code}`, i.params))}
                onShowPreflight={() => setShowPreflight(true)}
                rememberedDem={demFileLabel ? null : demMemory}
                onShowProfile={() => setShowProfile(true)}
                onExportInspection={exportInspection}
                inspectTerrainOk={inspectTerrainOk}
                inspectCrossesZone={inspectCrossesZone}
                onUndoVertex={removeLastDraftVertex}
                tileOrientation={tiles ? tileOrientation : null}
                zoneRadiusM={equipment.zoneRadiusM}
                safety={safety}
                setSafety={setSafety}
                // cartão «Resumo e exportar»: os números do painel de métricas
                summary={{
                  flights: blocks?.length || (planOk ? 1 : 0),
                  timeS: planOk?.stats?.flightTimeS ?? null,
                  areaHa: planOk?.stats?.areaHa ?? null,
                  photos: planOk?.stats?.photoCount ?? null,
                }}
                onExportMission={gated(handleExportKMZ)}
                canExportMission={canExportKMZ && !exportBlocked}
                exportMissionTitle={modeExportTitle}
                exportMissionLabel={modeExportLabel}
                exportKml={sheets.kmlExport}
                basesPanel={{
                  rows: baseRows,
                  selectedBaseId,
                  onSelect: setSelectedBaseId,
                  onRemove: removeBaseById,
                  onRadius: setBaseRadiusById,
                  onPropose: proposeBasesForBlocks,
                  // proposta em curso: progresso e cancelar
                  proposing: proposing
                    ? { progress: proposeProgress, onCancel: cancelProposal }
                    : null,
                  // atribuições manuais que não passaram para o mosaico refeito
                  carryLost: blocks?.length ? manualLost : 0,
                  onDismissCarry: dismissManualLost,
                  hasBlocks: Boolean(blocks?.length),
                  proposal: baseProposal,
                  assignMode,
                  vlosM,
                  defaultRadiusM: equipment.zoneRadiusM,
                  maxFlightsPerBase: equipment.maxFlightsPerBase ?? 0,
                  // exportação por voo / por base, atrás do preflight
                  exportFlights: {
                    files: flightFiles,
                    baseName: exportBaseName,
                    canExport: canExportKMZ,
                    blocked: exportBlocked,
                    onExport: (sel) => gated(() => handleExportFlights(sel))(),
                    onExportKml: fieldSheets.length ? handleExportBasesKml : null,
                    // os KML dos blocos, o par dos dois ZIP dos voos: todos
                    // soltos, e numa pasta por base (com bases)
                    onExportKmlAll: handleExportKmlAll,
                    onExportKmlByBase: fieldSheets.length ? handleExportKmlByBase : null,
                  },
                  // bacias de visão: por voo no painel, relevo usado e camada do mapa
                  viewshed: perBlockBases
                    ? {
                        byBlock: viewshedByBlock,
                        terrain: viewTerrain,
                        running: viewsheds.running,
                        layerOn: viewshedLayerOn,
                        onLayer: setViewshedLayerOn,
                        obstacleM,
                        onObstacle: setObstacleM,
                      }
                    : null,
                }}
              />
            )}
          </div>
        </div>

        <MapPane
          hw={hw}
          basesState={basesState}
          areaParams={areaParams}
          corridor={corridor}
          orbit={orbit}
          face={face}
          inspect={inspect}
          geom={geom}
          area={area}
          pointDensity={lidar.pointDensity}
          circular={circular}
          ops={ops}
          viewshedState={viewshedState}
          baseActions={baseActions}
          mapActions={mapActions}
          routeView={routeView}
          preflightState={preflightState}
          mode={mode}
          // o guia: o relevo, o ponto de calibração, a lista do preflight, a
          // folga da face, a rota do corredor e a secção onde se desenha
          terrainState={terrainState}
          corridorOnTerrain={corridorOnTerrain}
          faceClearance={faceClearance}
          onRevealCard={(card) => setReveal({ mode: missionMode, card, quiet: true })}
          setMode={setMode}
          onShowPreflight={() => setShowPreflight(true)}
          draftVertices={draftVertices}
          missionMode={missionMode}
          handleGcpDrag={handleGcpDrag}
          viewshedLayerOn={viewshedLayerOn}
          setViewshedLayerOn={setViewshedLayerOn}
          lineFit={lineFit}
          day={day}
          sunAt={sunAt}
          projectEpoch={reset.epoch}
          dayOpener={
            day.available
              ? {
                  flights: day.flights.length,
                  totalS: statsOps?.totalS ?? null,
                  buttonRef: dayToggleFocus.ref,
                  onOpen: () => {
                    dayToggleFocus.mark()
                    day.setOpen(true)
                  },
                }
              : null
          }
        />
        {day.open && (
          <DayPanel
            flights={day.flights}
            done={day.done}
            unmatched={day.unmatched}
            labelOnly={day.labelOnly}
            onConfirm={day.confirm}
            next={day.next}
            focusId={day.focusId}
            ops={statsOps}
            daySheets={fieldSheetsDay}
            days={ops.days}
            missionTimeS={planOk?.stats?.flightTimeS ?? null}
            battery={batteryLabel(missionBatteryType, t)}
            usefulMin={batteryMin}
            estimated={Boolean(missionBatteryType.estimated && !hw.batteryOverridden)}
            vlosM={vlosM}
            onToggle={day.toggle}
            onMark={day.mark}
            onShow={day.show}
            closeRef={dayToggleFocus.ref}
            onClose={() => {
              dayToggleFocus.mark()
              day.setOpen(false)
            }}
            onOpenSettings={() => setShowSettings(true)}
            // o tempo útil por voo está na secção 4 do painel da área
            onAdjustUseful={() => openPlace({ mode: 'area', card: 'divisao' })}
          />
        )}
      </div>

      <AppOverlays
        hw={hw}
        areaParams={areaParams}
        corridor={corridor}
        inspect={inspect}
        geom={geom}
        terrainState={terrainState}
        corridorOnTerrain={corridorOnTerrain}
        area={area}
        pointDensity={lidar.pointDensity}
        circular={circular}
        baseActions={baseActions}
        routeView={routeView}
        safetyChecks={safetyChecks}
        sheets={sheets}
        statsOps={statsOps}
        days={ops.days}
        preflightState={preflightState}
        session={session}
        showHelp={showHelp}
        setShowHelp={setShowHelp}
        setDisclaimer={setDisclaimer}
        showReset={showReset}
        setShowReset={setShowReset}
        onReset={reset.resetProject}
        showSettings={showSettings}
        setShowSettings={setShowSettings}
        disclaimer={disclaimer}
        lang={lang}
        setLang={setLang}
        closeDisclaimer={closeDisclaimer}
        showProfile={showProfile}
        setShowProfile={setShowProfile}
        missionMode={missionMode}
        showReport={showReport}
        setShowReport={setShowReport}
        missionName={missionName}
        show3d={show3d}
        setShow3d={setShow3d}
      />
    </div>
  )
}

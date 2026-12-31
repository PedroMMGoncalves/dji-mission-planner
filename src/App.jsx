import { useCallback, useEffect, useState } from 'react'
import { checklistStorageKey } from './data/checklistStore.js'
import { PAYLOADS, isGeophysical } from './data/drones.js'
import MissionModeSelector from './components/MissionModeSelector.jsx'
import ChecklistPage from './components/ChecklistPage.jsx'
import AirspaceOverlay from './components/airspace/AirspaceOverlay.jsx'
import AppOverlays from './components/AppOverlays.jsx'
import MapPane from './components/MapPane.jsx'
import AppHeader from './components/AppHeader.jsx'
import { useMedia, useToggleFocus } from './components/MapOverlay.jsx'
import { PanelCollapseContext } from './components/ui/PanelCollapse.jsx'
import { RevealContext } from './components/ui/reveal.js'
import { EditGestureContext } from './components/ui/editGesture.js'
import { acceptDisclaimer, disclaimerAccepted } from './components/DisclaimerModal.jsx'
import { useHardware } from './hooks/useHardware.js'
import { useAreaParams } from './hooks/useAreaParams.js'
import { useTerrainStore } from './hooks/useTerrain.js'
import { useBaseActions, useBasesState } from './hooks/useBases.js'
import { useAirspace } from './hooks/useAirspace.js'
import { useAreaTools } from './hooks/useAreaTools.js'
import { useMapInteractions } from './hooks/useMapInteractions.js'
import { useDayOperation } from './hooks/useDayOperation.js'
import { useFileChecklist } from './hooks/useFileChecklist.js'
import { useFlownGuard, useFlownLoss } from './hooks/useFlownGuard.js'
import { useFlownMarks } from './hooks/useFlownMarks.js'
import { resolvePlace } from './mission/preflightActions.js'
import { useImportCheck } from './hooks/useImportCheck.js'
import { useGuardedSettings } from './hooks/useGuardedSettings.js'
import { usePreflight } from './hooks/usePreflight.js'
import { useHeightUnderCap } from './hooks/useHeightUnderCap.js'
import { usePreflightActions } from './hooks/usePreflightActions.js'
import { usePreflightChanges } from './hooks/usePreflightChanges.js'
import { useProjectReset } from './hooks/useProjectReset.js'
import { useReferenceLayers } from './hooks/useReferenceLayers.js'
import { useMissionTemplates } from './hooks/useMissionTemplates.js'
import { useExport } from './app/useExport.js'
import { useAppView, useViewshedLayer, useRevealedCard, useIdlePrefetch } from './app/shell.js'
import { useModes } from './app/useModes.js'
import { useModeTerrain } from './app/useModeTerrain.js'
import { useModeRoutes } from './app/useModeRoutes.js'
import { useRouteOutputs } from './app/useRouteOutputs.js'
import { switchMode } from './app/switchMode.js'
import { modeExportOf } from './app/modeExport.js'
import { useAppSession } from './app/useAppSession.js'
import SkipLink from './components/SkipLink.jsx'
import ModePanels from './app/ModePanels.jsx'
import DayPane from './app/DayPane.jsx'
import { limitName } from './mission/missionName.js'
import { DEFAULT_MISSION_NAME } from './mission/defaults.js'
import { DEFAULT_SAFETY } from './mission/safety.js'
import { LANGS, LangContext, useT } from './i18n.jsx'

/** As ferramentas do mapa de cada modo: as outras desligam-se ao voltar a ele. */
const MODE_TOOLS = {
  area: ['draw', 'rect', 'anchor', 'base', 'inspect', 'magcal', 'ruler'],
  face: ['face'],
  orbit: ['orbit'],
  corridor: ['corridor', 'base'],
  circular: ['draw'],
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
    // o leitor de ecrã e a hifenização seguem a língua escolhida
    document.documentElement.lang = lang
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
  // num telemóvel o painel tapa o mapa todo: começa fechado
  const [panelOpen, setPanelOpen] = useState(() => !window.matchMedia('(max-width: 559px)').matches)
  const compact = useMedia('(max-width: 1179px)')
  const phone = useMedia('(max-width: 559px)')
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
            phone={phone}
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

function AppInner({ lang, setLang, phone, panelOpen, setPanelOpen, reveal, setReveal }) {
  const t = useT()
  /* ----------------------------- Estado ----------------------------- */
  const { view, setView } = useAppView()
  // as zonas da ANAC e as capitanias (src/hooks/useAirspace.js); `airAsked` muda quando se
  // pede para ver a missão no mapa delas
  const air = useAirspace()
  const [airAsked, setAirAsked] = useState(0)
  const airOpen = view === 'airspace'
  const [missionName, setAnyName] = useState(DEFAULT_MISSION_NAME)
  // cortado já aqui: o projecto corta-o ao gravar, e recarregado abria outra checklist
  const setMissionName = useCallback(
    (/** @type {string} */ name) => setAnyName(limitName(name)),
    [],
  )
  // acções de segurança (fim da missão, sinal perdido) de todos os modos
  const [safety, setSafety] = useState(() => ({ ...DEFAULT_SAFETY }))
  // aeronave, payload, equipamento e bateria da missão (src/hooks/useHardware.js)
  const hw = useHardware({ t })
  const { drone, aircraftRef, speedRange, hardwareLabel, activePayload, sensor, setWpmlVersion } =
    hw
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
  // os voos feitos que o projecto conta (src/hooks/useFlownMarks.js)
  const [flownMarks, setFlownMarks] = useState(
    /** @type {import('./mission/flownMarks.js').FlownMarks|null} */ (null),
  )
  const { viewshedLayerOn, setViewshedLayerOn } = useViewshedLayer()
  const [mode, setMode] = useState('idle') // 'idle' | 'draw' | 'anchor' | 'base' | 'inspect' | 'face'
  // no telemóvel, uma ferramenta pedida no painel mostra o mapa onde se usa
  useEffect(() => {
    if (phone && mode !== 'idle') setPanelOpen(false)
  }, [phone, mode, setPanelOpen])
  // tipo de missão activo (E1.0, modelo A): troca a ferramenta e o painel
  const [missionMode, setMissionMode] = useState('area') // 'area' | 'face' | 'orbit' | 'corridor'
  // pontos de inspeção (R2.9): waypoints avulsos com rumo/pitch/foto próprios
  const [draftVertices, setDraftVertices] = useState([])
  // bases de descolagem: estado, Ctrl+Z e a última proposta (src/hooks/useBases.js)
  const basesState = useBasesState()

  // ficheiros só para ver e prender o cursor: fora do projecto (#280)
  const reference = useReferenceLayers()

  const [exportError, setExportError] = useState(null)
  // o que o outro lado (a Geofísica, ou os outros modos) tinha quando se saiu dele
  const [modeMemory, setModeMemory] = useState(
    /** @type {import('./mission/modeMemory.js').KindMemory|null} */ (null),
  )
  // a versão que gravou o projecto aberto (M3-U17): o cartão 1 diz o que mudou
  // desde então; null depois de lido ou quando é a actual

  const { runExport, exporting } = useExport(setExportError)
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
  const { params } = areaParams

  // o que se desenha em cada modo, com um só Ctrl+Z (src/app/useModes.js)
  // (o relevo guarda-se aqui: a divisão da área também o lê)
  const terrainStore = useTerrainStore()
  // a pergunta antes de uma mudança que ponha voos feitos por voar (#279)
  const flown = useFlownGuard()
  // a pergunta antes de uma importação que não pareça certa
  const importCheck = useImportCheck({ basesState })
  // a checklist e o registo de voos do ficheiro que se abre
  const fileLog = useFileChecklist()
  const { lineFit, corridor, orbit, face, inspect, geom } = useModes({
    missionName,
    safety,
    hw,
    mode,
    setMode,
    missionMode,
    draftVertices,
    setDraftVertices,
    basesState,
    runExport,
    areaParams,
    terrainStore,
    guard: flown.guard,
    importCheck: importCheck.check,
  })
  const { corridorConfig } = corridor
  const { faceConfig } = face

  // o relevo e o que se verifica contra ele (src/app/useModeTerrain.js)
  const {
    setRouteBox,
    terrainState,
    sunAt,
    inspectTerrainOk,
    inspectCrossesZone,
    inspectIssues,
    exportInspection,
    dsmLoaded,
    faceClearance,
  } = useModeTerrain({
    terrainStore,
    demMemory,
    missionMode,
    basesState,
    corridor,
    orbit,
    face,
    inspect,
    geom,
    hw,
    safety,
    altitude: params.altitude,
    guard: flown.guard,
  })
  const { terrainFollow } = terrainState

  // as rotas sobre o relevo e as contas da missão (src/app/useModeRoutes.js)
  const {
    takeoffs,
    corridorBase,
    circularBase,
    corridorOnTerrain,
    area,
    lidar,
    slack,
    links,
    circular,
    ops,
    viewshedState,
  } = useModeRoutes({
    missionName,
    safety,
    hw,
    obstacleM,
    missionMode,
    basesState,
    runExport,
    areaParams,
    corridor,
    orbit,
    face,
    inspect,
    geom,
    terrainState,
    guard: flown.guard,
  })
  const { blocks, gcps, baseLayout } = area
  const { statsOps } = ops

  // os parâmetros como os painéis os mudam, com a pergunta antes (#279); os de origem
  // ficam para quem abre, repõe ou aplica vários de uma vez
  // (src/hooks/useGuardedSettings.js)
  const guarded = useGuardedSettings({
    guard: flown.guard,
    hw,
    areaParams,
    corridor,
    face,
    orbit,
    circular,
    geom,
    terrainState,
    safety,
    setSafety,
    missionName,
    setMissionName,
  })

  // bases: zonas no painel, arrasto, remoção, raio, «Propor bases» e
  // atribuição de blocos (src/hooks/useBases.js)
  const windowOpen =
    show3d ||
    showProfile ||
    showHelp ||
    showReport ||
    showSettings ||
    showReset ||
    Boolean(flown.question) ||
    Boolean(fileLog.question) ||
    Boolean(importCheck.question) ||
    Boolean(disclaimer)
  const overlayOpen = windowOpen || airOpen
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
    takeoffs,
    obstacleM,
    altitudeM: params.altitude,
    overlayOpen,
    guard: flown.guard,
  })

  // cliques, duplo clique e teclado no mapa, troca de separador
  // (src/hooks/useMapInteractions.js)
  const mapActions = useMapInteractions({
    basesState,
    corridor,
    // o POI marca-se e muda-se no mapa, com a pergunta antes
    orbit: guarded.orbit,
    face,
    inspect,
    geom,
    circular,
    mode,
    setMode,
    draftVertices,
    setDraftVertices,
    missionMode,
    setMissionMode,
    areaParams,
    guard: flown.guard,
  })

  useRevealedCard({ reveal, setReveal })

  // atalhos da área: direcção das linhas, margem em metros, minutos de um
  // quadrado (src/hooks/useAreaTools.js)
  const areaTools = useAreaTools({
    areaParams: guarded.areaParams,
    geom,
    terrainState,
    area,
  })

  // a rota que sairia no KMZ, as verificações dela e as fichas (src/app/useRouteOutputs.js)
  const { routeView, safetyChecks, sheets, modeFlown } = useRouteOutputs({
    t,
    missionName,
    safety,
    hw,
    missionMode,
    basesState,
    runExport,
    areaParams,
    corridor,
    orbit,
    face,
    geom,
    setRouteBox,
    terrainState,
    corridorBase,
    circularBase,
    corridorOnTerrain,
    area,
    circular,
    ops,
    viewshedState,
    baseActions,
  })
  const { rthInfo } = safetyChecks

  // a operação do dia: os voos com as bases pela ordem de voo e os feitos,
  // no registo de voos da checklist (src/hooks/useDayOperation.js); aberta,
  // fica com o lado direito e o painel de parâmetros recolhe-se
  const day = useDayOperation({ missionName, missionMode, area, sheets, ops, t })
  useFlownLoss({
    connect: flown.connect,
    log: day.log,
    hw,
    areaParams,
    geom,
    basesState,
    terrainState,
    area,
    corridor,
    face,
    orbit,
    circular,
    modeMemory,
    safety,
  })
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
  const showMode = (m, then = null) =>
    switchMode({
      m,
      then,
      setPanelOpen,
      hw,
      mode,
      missionMode,
      modeMemory,
      setModeMemory,
      areaParams,
      geom,
      terrainState,
      mapActions,
      day,
      guard: flown.guard,
    })

  // abre um cartão do painel, e a gaveta dele se for lá: mostra o painel e,
  // se o cartão é da área e se está noutro separador, muda para ela (com um
  // sensor geofísico para a Geofísica, que não troca a aeronave)
  const openPlace = (place) => {
    const show = () => {
      setPanelOpen(true)
      day.setOpen(false)
      setReveal({ ...place })
    }
    if (place.mode === missionMode) show()
    else
      showMode(
        place.mode === 'area' && isGeophysical(PAYLOADS[drone.payloadId]) ? 'geo' : place.mode,
        show,
      )
  }

  // o preflight do separador aberto: avisos, bloqueios e o que os alimenta
  // (src/hooks/usePreflight.js)
  const preflightState = usePreflight({
    hw,
    basesState,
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
    takeoffs,
    safety,
    dsmLoaded,
    faceClearance,
    done: day.done,
    air,
  })
  const { leaveOut } = area
  useEffect(() => leaveOut(preflightState.leftOut), [leaveOut, preflightState.leftOut])

  // a exportação do separador aberto (src/app/modeExport.js)
  const { modeExport, modePlanOk, modeExportLabel, modeExportTitle, gated } = modeExportOf({
    t,
    missionMode,
    orbit,
    face,
    corridorOnTerrain,
    area,
    circular,
    ops,
    routeView,
    preflightState,
  })

  // gravação e abertura do projecto (src/app/useAppSession.js)
  const { handleGcpDrag, session } = useAppSession({
    t,
    missionName,
    setMissionName,
    safety,
    setSafety,
    hw,
    obstacleM,
    setObstacleM,
    demMemory,
    setDemMemory,
    missionMode,
    setMissionMode,
    basesState,
    modeMemory,
    setModeMemory,
    areaParams,
    corridor,
    orbit,
    face,
    inspect,
    geom,
    terrainState,
    area,
    circular,
    fileLog,
    flownMarks,
    setFlownMarks,
    beforeExport: flown.marks.now,
  })
  // os que deixam de contar sem se perguntar: a Configuração mudada com outra missão
  // aberta, ou outro relevo (src/hooks/useFlownMarks.js)
  const lostMarks = useFlownMarks({
    marks: flown.marks,
    held: flownMarks,
    setHeld: setFlownMarks,
    hw,
    setEquipment: guarded.hw.setEquipment,
    settled: terrainState.settled,
    missingDem: terrainState.demFileLabel ? null : (demMemory?.label ?? null),
    epoch: session.epoch,
  })

  // os botões do preflight, e o que por eles mudou, com o que o repõe
  // (src/hooks/usePreflightActions.js, usePreflightChanges.js)
  const { changes: preflightChanges, spacing } = usePreflightChanges({
    t,
    hw,
    areaParams,
    setParam: guarded.areaParams.setParam,
    area,
    missionMode,
    projectEpoch: session.epoch,
  })
  const height = useHeightUnderCap({
    ...{ hw, areaParams, geom, terrainState, area, basesState, missionMode },
    aglWarn: preflightState.aglWarn,
    gainM: preflightState.zoneGainM,
  })
  const preflightAction = usePreflightActions({
    t,
    missionMode,
    terrainState: guarded.terrainState,
    geom: guarded.geom,
    lidar,
    slack,
    height,
    links,
    spacing,
    proposal: {
      ready: blocks?.length > 0,
      running: baseActions.proposing,
      start: baseActions.proposeBasesForBlocks,
    },
    applyZoneRadii: baseActions.setZoneRadii,
    setMode,
    setWpmlVersion,
    setParams: guarded.areaParams.setParams,
    onLeaveDay: () => day.setOpen(false),
    openPlace,
    // aberto sem tirar o foco nem mostrar um painel recolhido: o passo é no mapa
    revealCard: (card) => setReveal({ mode: missionMode, card, quiet: true }),
    showMode,
    showAirspace: () => {
      setAirAsked((n) => n + 1)
      setView('airspace')
    },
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
    projectEpoch: session.epoch,
    guard: flown.guard,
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
      [flownMarks, setFlownMarks],
      [missionMode, setMissionMode],
      [mode, setMode],
      [draftVertices, setDraftVertices],
      [reference.layers, reference.setLayers],
    ],
    locked: view !== 'planner',
    onReset: () => {
      day.setOpen(false)
      mapActions.ruler.clear()
      reference.cancel()
      reference.setLayers([])
      setExportError(null)
      setShowPreflight(false)
      templates.dismissApplied()
      templates.clearMessages()
    },
  })

  useIdlePrefetch()

  /* ----------------------------- Layout ------------------------------ */
  if (view === 'checklist') {
    // a checklist é a da missão: antes de o projecto gravado chegar, o nome é o
    // de omissão, e ela lia-se (e gravava-se vazia) com ele
    if (!session.hydrated) return null
    return (
      <ChecklistPage
        // outra missão é outra checklist: a página nasce de novo, com a sua chave
        key={checklistStorageKey(missionName)}
        missionName={missionName}
        droneLabel={hardwareLabel}
        sensorType={sensor.type}
        faceMode={missionMode === 'face' && Boolean(faceConfig.baseline)}
        corridorMode={missionMode === 'corridor' && Boolean(corridorConfig.centreline)}
        missionMode={missionMode}
        // os voos do separador aberto: os blocos da área, ou os ficheiros que ele exporta
        blocks={(missionMode === 'area' ? blocks : modeFlown?.blocks) ?? undefined}
        flightLabels={
          (missionMode === 'area' ? baseLayout?.byBlock : modeFlown?.layout.byBlock) ?? null
        }
        baseSheets={sheets.paperSheets}
        plannedGcps={gcps ?? []}
        pointCloud={Boolean(sensor.pointCloud)}
        own={drone.payloadId === 'CUSTOM'}
        manualImu={Boolean(activePayload.manualImu)}
        spec={sheets.missionSpec}
        terrainFollowOn={Boolean(terrainFollow?.enabled)}
        daySheets={sheets.paperDay}
        safety={safety}
        rthInfo={modeFlown?.rthInfo ?? rthInfo}
        onBack={() => setView('planner')}
      />
    )
  }

  return (
    <EditGestureContext.Provider value={flown.fields}>
      <div className="flex h-full flex-col bg-slate-950 text-slate-100">
        <SkipLink />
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
          lostMarks={lostMarks}
          onLoadTerrain={() => openPlace(resolvePlace('terrain', missionMode))}
          onReset={() => setShowReset(true)}
          missionName={missionName}
          setMissionName={guarded.setMissionName}
          overlayOpen={windowOpen || Boolean(session.opening)}
          setShow3d={setShow3d}
          missionMode={missionMode}
          setShowReport={setShowReport}
          view={view}
          setView={setView}
          showPreflight={showPreflight}
          setShowPreflight={setShowPreflight}
          gated={gated}
          modeExport={modeExport}
          modeExportLabel={modeExportLabel}
          preflightAction={preflightAction}
          preflightChanges={preflightChanges}
          modeExportTitle={modeExportTitle}
          modePlanOk={modePlanOk}
          reportOk={missionMode === 'area' ? Boolean(area.planOk) : Boolean(modeFlown)}
          setShowSettings={setShowSettings}
          setShowHelp={setShowHelp}
          setLang={setLang}
          lang={lang}
          exportError={exportError}
          exporting={exporting}
          dense={missionMode === 'area' ? geom.dense : null}
          onAcceptDense={geom.acceptDense}
          setExportError={setExportError}
        />
        <div className="relative flex min-h-0 flex-1">
          {airOpen && (
            <AirspaceOverlay
              air={air}
              mission={preflightState.airspace}
              showMission={airAsked}
              onClose={() => {
                setAirAsked(0)
                setView('planner')
              }}
            />
          )}
          {/* por trás do espaço aéreo nada recebe o foco */}
          <div className="contents" inert={airOpen}>
            {/* a barra dos modos à esquerda e o painel do modo; o mapa fica com o resto */}
            <div className="flex h-full shrink-0">
              <MissionModeSelector
                mode={geoActive ? 'geo' : missionMode}
                // um modo escolhido mostra o seu painel (e fecha a operação do dia)
                onChange={showMode}
                panelOpen={panelShown}
                onTogglePanel={togglePanel}
              />
              <ModePanels
                reveal={reveal}
                t={t}
                missionName={missionName}
                setMissionName={guarded.setMissionName}
                safety={safety}
                setSafety={guarded.setSafety}
                hw={guarded.hw}
                setShowSettings={setShowSettings}
                setShowReset={setShowReset}
                obstacleM={obstacleM}
                setObstacleM={setObstacleM}
                demMemory={demMemory}
                viewshedLayerOn={viewshedLayerOn}
                setViewshedLayerOn={setViewshedLayerOn}
                mode={mode}
                setMode={setMode}
                missionMode={missionMode}
                draftVertices={draftVertices}
                setDraftVertices={setDraftVertices}
                basesState={basesState}
                setShowProfile={setShowProfile}
                setShowPreflight={setShowPreflight}
                areaParams={guarded.areaParams}
                corridor={guarded.corridor}
                orbit={guarded.orbit}
                face={guarded.face}
                inspect={inspect}
                geom={guarded.geom}
                terrainState={guarded.terrainState}
                inspectTerrainOk={inspectTerrainOk}
                inspectCrossesZone={inspectCrossesZone}
                inspectIssues={inspectIssues}
                exportInspection={exportInspection}
                dsmLoaded={dsmLoaded}
                faceClearance={faceClearance}
                corridorOnTerrain={corridorOnTerrain}
                area={area}
                lidar={lidar}
                circular={guarded.circular}
                ops={ops}
                viewshedState={viewshedState}
                baseActions={baseActions}
                mapActions={mapActions}
                areaTools={areaTools}
                reference={reference}
                routeView={routeView}
                safetyChecks={safetyChecks}
                sheets={sheets}
                // voos marcados feitos que o plano de agora não tem
                flownOut={day.unmatched.length}
                done={day.done}
                panelShown={panelShown}
                showMode={showMode}
                openPlace={openPlace}
                preflightState={preflightState}
                modeExportLabel={modeExportLabel}
                modeExportTitle={modeExportTitle}
                gated={gated}
                session={session}
                templates={templates}
              />
            </div>

            <MapPane
              hw={guarded.hw}
              basesState={basesState}
              areaParams={guarded.areaParams}
              corridor={guarded.corridor}
              orbit={guarded.orbit}
              face={guarded.face}
              inspect={inspect}
              geom={guarded.geom}
              area={area}
              pointDensity={lidar.pointDensity}
              reference={reference}
              circular={guarded.circular}
              ops={ops}
              viewshedState={viewshedState}
              baseActions={baseActions}
              mapActions={mapActions}
              routeView={routeView}
              preflightState={preflightState}
              mode={mode}
              // o guia: o relevo, o ponto de calibração, a lista do preflight, a
              // folga da face, a rota do corredor e a secção onde se desenha
              terrainState={guarded.terrainState}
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
              air={air}
              lineFit={lineFit}
              day={day}
              sunAt={sunAt}
              projectEpoch={session.epoch}
              overlayOpen={overlayOpen}
              fixedNote={flown.note}
              onCloseFixedNote={flown.dismissNote}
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
              <DayPane
                t={t}
                hw={guarded.hw}
                setShowSettings={setShowSettings}
                area={area}
                ops={ops}
                sheets={sheets}
                day={day}
                dayToggleFocus={dayToggleFocus}
                openPlace={openPlace}
              />
            )}
          </div>
        </div>

        <AppOverlays
          hw={guarded.hw}
          areaParams={guarded.areaParams}
          inspect={inspect}
          geom={guarded.geom}
          terrainState={guarded.terrainState}
          corridorOnTerrain={corridorOnTerrain}
          area={area}
          pointDensity={lidar.pointDensity}
          circular={circular}
          baseActions={baseActions}
          routeView={routeView}
          safetyChecks={safetyChecks}
          sheets={sheets}
          modeFlown={modeFlown}
          statsOps={statsOps}
          days={ops.days}
          day={day}
          preflightState={preflightState}
          session={session}
          showHelp={showHelp}
          setShowHelp={setShowHelp}
          setDisclaimer={setDisclaimer}
          showReset={showReset}
          setShowReset={setShowReset}
          onReset={reset.resetProject}
          flown={flown}
          importQuestion={importCheck.question}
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
    </EditGestureContext.Provider>
  )
}

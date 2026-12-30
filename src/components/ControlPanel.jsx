import { flightOwnS } from '../mission/opsSummary.js'
import { useRef, useState } from 'react'
import {
  AIRCRAFT,
  PAYLOADS,
  aircraftShortLabel,
  customEnumsStatus,
  isGeophysical,
  payloadLensLabel,
  payloadPair,
  payloadsOfKind,
} from '../data/drones.js'
import { sensorControls } from '../data/sensorTypes.js'
import { useLang, useT } from '../i18n.jsx'
import { IconBlocked, IconCheck, IconFolder, IconMountain, IconWarning } from './Icons.jsx'
import { CardColumn, useDrawers, useOnSignal, useSubSections } from './Cards.jsx'
import { useAccordion } from './ui/useAccordion.js'
import { Button, buttonWrap } from './ui/Button.jsx'
import { Units } from './ui/Units.jsx'
import { Badge } from './ui/Pill.jsx'
import { MoreButton } from './ui/Section.jsx'
import { magDesign } from '../mission/magnetometer.js'
import { gapText } from '../mission/splitChoices.js'
import { rangeText, tCount } from '../i18n/format.js'
import { splitNames } from '../i18n/spec.js'
import AreaCard from './panel/AreaCard.jsx'
import AreaDrawer from './panel/AreaDrawer.jsx'
import BasesCard from './panel/BasesCard.jsx'
import ExtrasCard from './panel/ExtrasCard.jsx'
import ExtrasDrawer from './panel/ExtrasDrawer.jsx'
import FlightCard from './panel/FlightCard.jsx'
import FlightDrawer from './panel/FlightDrawer.jsx'
import { coverageSummary, drawerGroups, sensorOvershootM } from './panel/flightState.js'
import MagFlightCard from './panel/MagFlightCard.jsx'
import MissionCard from './panel/MissionCard.jsx'
import MissionDrawer from './panel/MissionDrawer.jsx'
import SplitCard from './panel/SplitCard.jsx'
import SplitDrawer from './panel/SplitDrawer.jsx'
import SummaryCard from './panel/SummaryCard.jsx'
import { fmtTime } from './panel/shared.jsx'

/** As secções do painel da área, pela ordem do trabalho. */
const SECTION_IDS = ['missao', 'area', 'voo', 'divisao', 'bases', 'extras', 'resumo']
/**
 * A secção aberta do painel da área (o id, ou null com todas fechadas),
 * lembrada neste aparelho. A chave é nova: a de antes guardava várias
 * secções abertas ao mesmo tempo, e fica só para as caixas (SUBSECTIONS_KEY).
 */
const SECTION_KEY = 'dji-mission-planner:areaPanel:open'
/**
 * As caixas que fecham dentro das secções (as acções de segurança, os grupos do cartão 3 com
 * o magnetómetro), abertas
 * ou fechadas, lembradas neste aparelho (das secções que lá ficaram de
 * antes, nenhuma conta).
 */
const SUBSECTIONS_KEY = 'dji-mission-planner:areaSections'

/**
 * Painel da área: sete secções numeradas pela ordem do trabalho — Missão,
 * Área e relevo, Parâmetros de voo, Divisão em voos, Bases e segurança,
 * Extras, Resumo e exportar —, cada uma com o essencial e, fechada, o resumo
 * numa linha; o resto de cada secção está na sua gaveta («Mais opções ›»,
 * src/components/Cards.jsx). Cada secção e cada gaveta tem o seu ficheiro em
 * src/components/panel/; aqui ficam o estado e os valores que elas recebem.
 * As secções abertas ficam lembradas neste
 * aparelho; uma secção abre-se sozinha quando passa a ter alguma coisa a
 * dizer (um erro de importação, as medidas do rectângulo, a base escolhida
 * no mapa). Nenhum controlo se perdeu na passagem para as secções: o cenário
 * E2E `inventario-painel-area` verifica-os todos, na secção ou na gaveta.
 */
export default function ControlPanel({
  // grupos do App (o resultado de cada hook), desfeitos abaixo nos nomes que o corpo usa
  hw,
  areaParams,
  // voos marcados feitos que o plano de agora não tem (useFlightLog)
  flownOut = 0,
  // os rótulos dos voos marcados feitos
  done = null,
  // a densidade e as propostas de um LiDAR (useLidarPlanning)
  lidar = null,
  geom,
  area,
  terrainState,
  inspect,
  session,
  onProjectReset,
  templates,
  areaTools,
  exportBlocked = false,
  baseActions,
  safetyChecks,
  missionName,
  setMissionName,
  params,
  mode,
  onPickMagCal = null,
  onPlaceCalibration = null,
  draftCount,
  hasRing,
  planError,
  planErrorCells,
  hasBase,
  setsCheck = null,
  onOpenSettings,
  gridActive,
  tilesTotal,
  aglWarn,
  // resumo operacional (voos, conjuntos, voo mais longo), para a secção 7 (M3-U13)
  ops = null,
  // os primeiros bloqueios do preflight, ditos na secção 7 (M3-U6)
  preflightBlockers = [],
  onShowPreflight = null,
  // um cartão a abrir de fora, e a gaveta ou a caixa dele (ui/reveal.js)
  reveal = null,
  rememberedDem = null,
  onShowProfile,
  onExportInspection,
  inspectTerrainOk = true,
  inspectCrossesZone = false,
  // os pontos de inspecção fora da distância VLOS (src/mission/inspectSight.js)
  inspectVlos = null,
  // e o que o relevo faz às suas pernas, à ida e ao regresso (src/mission/inspectRelief.js)
  inspectIssues = [],
  onOpenPlace,
  onUndoVertex,
  // as bases marcadas, para comparar as divisões (#177)
  bases = [],
  // bases múltiplas: props de BasesPanel (null esconde a lista)
  basesPanel = null,
  // orientação efectiva dos quadrados (segue as faixas, ou a manual)
  tileOrientation = null,
  zoneRadiusM = 100,
  // acções de segurança (fim da missão, sinal perdido): secção 5
  safety = null,
  setSafety = (_next) => {},
  // secção 7: números da missão e exportação; os dois botões do fim são os
  // do cabeçalho, com as dicas deles
  summary = null,
  onExportMission = null,
  canExportMission = false,
  exportMissionTitle = null,
  exportMissionLabel,
  // «Exportar KML da área» (useFieldSheets: kmlExport): o polígono da área, ou os KML
  // dos blocos num ZIP como o botão da missão, com o rótulo, a dica e os
  // avisos do KML da área (buracos, partes e células desactivadas que ficam
  // de fora ou dentro do polígono: K-B1, K-E1, K-M8 da revisão)
  exportKml = null,
  // as camadas de referência (useReferenceLayers), no cartão 2
  reference,
}) {
  const {
    drone,
    setDrone,
    custom,
    setCustom,
    // a lente montada (null nos payloads de lente fixa) e a sua escolha
    lensMm = null,
    setLens = null,
    effectiveFov,
    setEffectiveFov: onEffectiveFov,
    // modos de aquisição de um LiDAR que os tenha (a L3), e a sua escolha
    acquisition = null,
    setAcquisition: onAcquisition = null,
    equipmentBatteries: batteries = [],
    missionBatteryType: battery = null,
    batteryMin: usefulMin,
    batteryOverridden: usefulOverridden = false,
    setMissionBatteryId: onBatteryId,
    setUsefulMin: onUsefulMin,
    wpmlVersion,
    setWpmlVersion = null,
  } = hw
  const {
    setParam,
    gsd,
    gsdOblique = null,
    setAltitudeFromGsd: onGsdTarget,
    flightPresets: presets,
    applyPreset: onApplyPreset,
    triggerWarn,
    // intervalo de disparo efectivo e sobreposição frontal resultante (triggerInterval)
    trigger = null,
    // espaçamento entre faixas automático (pela sobreposição lateral)
    spacing = null,
  } = areaParams
  const {
    zones,
    verticesEditable,
    noFly = null,
    validation,
    form: anchor,
    redrawing,
    setAnchorParam,
    refAzimuth,
    split,
    // a com que se planeia: com o magnetómetro, «Bateria» divide como «Blocos»
    splitUsed = split,
    setSplitParam,
    tilesError,
    tileSide,
    // blocos rectangulares por bateria (#174): as medidas
    blockSizes = null,
    batteryRects = false,
    blockLengthM = null,
    maxSideM = null,
    importState,
    importError,
    importWarning = null,
    importParts = null,
    useAllImportedParts: onImportUseAll = null,
    handleImportFile: onImportFile,
    handleImportCrs: onImportCrs,
    cancelImport: onImportCancel,
    undoEdit: onTilesUndo,
    redoEdit: onTilesRedo,
    redoNext,
    restoreAllTiles: onTilesRestoreAll,
    disabledGap = null,
    dismissDisabledGap: onDismissCellGap = null,
    handleFinishDraw: onFinishDraw,
    clearAll: onClear,
  } = geom
  const {
    plan = null,
    blocks,
    waypointWarn,
    terrainResult,
    gcpConfig,
    setGcpConfig,
    gcpAutoCount,
    gcpInfo,
    handleExportGcps: onExportGcps,
    // voos por bloco (layoutBlocks): rótulo "A-1" e cor da base
    baseLayout = null,
    // secção 7: o que a exportação da missão escreve ('kmz' | 'zip'), para o
    // botão dizer o que sai
    // magnetómetro: a tabela das linhas em CSV (null sem plano)
    exportLineTable: onExportLineTable = null,
    // e a figura de calibração sozinha, para os outros dias de campo (#155)
    exportCalibration: onExportCalibration = null,
    // a base de onde esse voo descola (null: do ponto de calibração), e o ficheiro
    calibrationFrom = null,
    calibrationFile = null,
    calibrationIn = null,
  } = area
  const {
    terrain,
    terrainCovers,
    terrainFollow,
    setTerrainFollow,
    handleLoadTerrain: onLoadTerrain,
    handleImportDem: onImportDem,
    demSurface = 'dtm',
    setDemSurface: onDemSurface = null,
    slopeHint,
  } = terrainState
  const {
    inspectPoints,
    startInspect: onStartInspect,
    updateInspectPoint: onInspectUpdate,
    removeInspectPoint: onInspectRemove,
    moveInspectPoint: onInspectMove,
    reorderInspectPoints: onInspectReorder,
    suggestInspectOrder: onInspectSuggestOrder,
  } = inspect
  const {
    // o projecto que não abriu: na secção 1, junto do botão (M3-U18)
    projectError = null,
    // o projecto aberto foi gravado por uma versão anterior (M3-U17): {saved, now}
    projectVersion = null,
    dismissVersionNote: onDismissVersionNote = null,
    choicesNote = false,
    dismissChoicesNote: onDismissChoicesNote = null,
    // o que mudou ao passar um ficheiro antigo ao formato de agora: a divisão
    // ('dropped' | 'redone'), e os valores inválidos que se corrigiram
    divisionNote = null,
    dismissDivisionNote: onDismissDivisionNote = null,
    corrected = [],
    dismissCorrected: onDismissCorrected = null,
    // a checklist e os voos feitos que o ficheiro trouxe
    fileLog = null,
    exportProject: onProjectExport,
    importProject: onProjectImport,
  } = session
  const {
    // margem em metros (M3-U22; a do bloco com a área dividida: buffer) e
    // minutos de um quadrado (M3-U20)
    bufferM = 0,
    buffer = null,
    squareMinutes = null,
    applySlopeAngle: onApplySlopeAngle,
    setAngleRelative: onSetAngleRelative,
    setAngleOptimal: onSetAngleOptimal,
  } = areaTools
  const { startBase: onStartBase, removeBase: onRemoveBase } = baseActions
  const {
    // folga ao solo da rota (min/max), para o intervalo AGL sobre a área (M3-U2)
    clearance: routeClearance = null,
    // altura de regresso (RTH) e subida de descolagem escritas no KMZ (M3-U3)
    rthInfo = null,
  } = safetyChecks
  const t = useT()
  const lang = useLang()
  // E1.3: arrastar-e-largar na lista de pontos de inspecção (as setas
  // mantêm-se para ecrãs tácteis, onde o HTML5 DnD não dispara)
  const dragIndexRef = useRef(null)
  const aircraft = AIRCRAFT[drone.aircraftId]
  const payload = PAYLOADS[drone.payloadId]
  const isCustom = payload.type === 'custom'
  // sem óptica, gimbal nem disparo: os campos da câmara não aparecem
  const isMag = payload.type === 'magnetometer'
  // modo «Geofísica» (#135): a área com um sensor geofísico; as listas de
  // aeronaves e de payloads mostram só as do tipo do modo
  const geo = isGeophysical(payload)
  const kindPayloads = payloadsOfKind(aircraft, geo)
  // desenho do levantamento magnético: a proposta para o objectivo escolhido
  // (Reid, 1980)
  const magProposal = isMag
    ? magDesign({ objective: params.magObjective, minSourceM: params.magMinSourceM })
    : null
  // o par aeronave + payload: bloqueado, ou com uma câmara de substituição
  const pair = payloadPair(aircraft, payload)
  // payload «Personalizado»: o que o KMZ declara ao Pilot 2 (escolhido ou não)
  const declared = customEnumsStatus(aircraft, payload, custom) ?? {
    ok: true,
    aircraftName: null,
    payloadName: null,
  }
  const projectFileRef = useRef(null)
  const demFileRef = useRef(null)
  // a tabela dos voos toda à vista, ou só as primeiras linhas
  const [allFlights, setAllFlights] = useState(false)

  const d = useDrawers()
  // uma secção aberta de cada vez: à partida a da área (é por ali que se
  // começa) e, quando a área chega, a dos parâmetros de voo; depois, a que o
  // operador abrir (ou nenhuma), lembrada neste aparelho
  const S = useAccordion(hasRing ? 'voo' : 'area', { storageKey: SECTION_KEY, ids: SECTION_IDS })
  // as caixas dentro das secções (as acções de segurança) abrem e fecham à parte
  const boxes = useSubSections(SUBSECTIONS_KEY)
  const sec = (id) => ({ open: S.isOpen(id), onToggle: () => S.toggle(id) })
  const more = (id, label, part = null, look = {}) => {
    const m = d.more(id, part)
    return (
      <MoreButton
        label={label}
        onClick={m.onToggle}
        expanded={m.expanded}
        controls={`drawer-${id}`}
        testId={`card-more-${id}`}
        {...look}
      />
    )
  }
  // o que aparece numa secção fechada abre-a (e fecha a outra), sem mudar a
  // escolha do operador: o projecto que não abriu (ou de uma versão
  // anterior), o ficheiro da área (coordenadas, erro, partes), o desenho e as
  // medidas do rectângulo, escolher o ponto da calibração, marcar uma base, a
  // base escolhida no mapa e marcar os pontos de inspecção
  useOnSignal(projectError, () => S.show('missao'))
  useOnSignal(projectVersion, () => S.show('missao'))
  useOnSignal(choicesNote, () => S.show('missao'))
  useOnSignal(divisionNote, () => S.show('missao'))
  // a velocidade que a câmara baixou pode ter mudado a divisão, e tirado marcas de voos feitos
  const speedLowered = areaParams.pace?.lowered ?? null
  useOnSignal(speedLowered && flownOut > 0, () => S.show('voo'))
  useOnSignal(corrected.length > 0, () => S.show('missao'))
  useOnSignal(fileLog?.brought, () => S.show('missao'))
  useOnSignal(importState, () => S.show('area'))
  useOnSignal(importError, () => S.show('area'))
  useOnSignal(importWarning, () => S.show('area'))
  useOnSignal(['draw', 'rect', 'anchor'].includes(mode) ? mode : null, () => S.show('area'))
  useOnSignal(mode === 'magcal' ? mode : null, () => S.show('voo'))
  useOnSignal(mode === 'base' ? mode : null, () => S.show('bases'))
  useOnSignal(basesPanel?.selectedBaseId, () => S.show('bases'))
  useOnSignal(mode === 'inspect' ? mode : null, () => S.show('extras'))
  useOnSignal(reveal, () => {
    S.show(reveal.card)
    if (reveal.drawer) d.show(reveal.card, reveal.group)
    else d.close()
    if (reveal.box) boxes.show(reveal.box)
  })

  const terrainReady = terrain.status === 'ready'
  const exportFlights = basesPanel?.exportFlights ?? null
  // com vários voos, as escolhas (todos, por base, um voo; KMZ e KML) em
  // «Exportar voos», por cima do par do cabeçalho
  const perFlight = Boolean(exportFlights && exportFlights.files.length > 1)
  const viewshed = basesPanel?.viewshed ?? null
  const tf = Boolean(terrainFollow?.enabled)
  // descarregar o relevo global e importar um MDT: na secção enquanto não há
  // relevo; depois, na gaveta (reimportar ou voltar ao global)
  const terrainButtons = (
    <div className="grid grid-cols-1 gap-2">
      <Button
        onClick={onLoadTerrain}
        disabled={!hasRing || terrain.status === 'loading'}
        icon={<IconMountain />}
        size="field"
        className={`${buttonWrap} min-h-10!`}
      >
        <span>
          <Units>
            {t(terrain.status === 'loading' ? 'cp.terrain.loading' : 'cp.terrain.downloadGlobal')}
          </Units>
        </span>
      </Button>
      <Button
        onClick={() => demFileRef.current?.click()}
        disabled={!hasRing || terrain.status === 'loading'}
        title={t('cp.terrain.importDemTitle')}
        icon={<IconFolder />}
        size="field"
        className={`${buttonWrap} min-h-10!`}
      >
        {t('cp.terrain.importDem')}
      </Button>
    </div>
  )

  /* ---------------- resumos numa linha (secção fechada) ---------------- */
  const missionSummary = [
    aircraftShortLabel(aircraft, t),
    payloadLensLabel(payload, lensMm, t),
    t(drone.rtk === true ? 'cards.sum.rtkOn' : 'cards.sum.rtkOff'),
  ].join(' · ')
  const terrainSummary =
    terrain.status === 'loading'
      ? t('cp.terrain.loading')
      : terrainReady && terrain.data?.source === 'file'
        ? t(demSurface === 'dsm' ? 'cards.sum.dsmFile' : 'cards.sum.dtmFile', {
            label: terrain.data.label,
            res: terrain.data.resolutionM?.toFixed(1),
          })
        : terrainReady
          ? t('cards.sum.terrainGlobal')
          : t('cards.sum.noTerrain')
  const areaProblem = redrawing
    ? null
    : hasRing && !validation.valid
      ? t('cards.sum.invalid')
      : planError
        ? t('cards.sum.planError')
        : terrain.status === 'error' || (terrainReady && !terrainCovers)
          ? t('cards.sum.terrainError')
          : null
  const areaSummary = !hasRing
    ? t('cards.sum.noArea')
    : (areaProblem ??
      [Number.isFinite(summary?.areaHa) ? `${summary.areaHa.toFixed(2)} ha` : null, terrainSummary]
        .filter(Boolean)
        .join(' · '))
  const areaStatus = !hasRing ? null : areaProblem ? (
    <IconBlocked label={t('cards.status.error')} className="h-4 w-4 text-red-300" />
  ) : terrainReady && terrainCovers ? (
    <IconCheck label={t('cards.status.ready')} className="h-4 w-4 text-emerald-400" />
  ) : null
  const isLidar = hw.sensor.type === 'lidar'
  const flightSummary = [
    t(tf ? 'cards.sum.agl' : 'cards.sum.rel', { m: params.altitude }),
    gsd == null
      ? null
      : gsdOblique != null
        ? t('stats.gsdBoth', { nadir: gsd.toFixed(2), oblique: gsdOblique.toFixed(2) })
        : `${gsd.toFixed(2)} cm/px`,
    isMag
      ? // com o magnetómetro é sempre o escrito: sem «(manual)»
        t('cards.sum.spacing', { m: params.manualSpacing })
      : coverageSummary(t, params, isLidar),
    tf ? t('cards.sum.tf') : null,
  ]
    .filter(Boolean)
    .join(' · ')
  // minutos de cada voo, com a deslocação (os da tabela)
  const sortedBlocks = blocks
    ? [...blocks].sort(
        (a, b) =>
          (baseLayout?.byBlock[a.id]?.flight ?? a.id) - (baseLayout?.byBlock[b.id]?.flight ?? b.id),
      )
    : []
  const blockMinutes = sortedBlocks.map((b) =>
    Math.round((flightOwnS(b) + (baseLayout?.byBlock[b.id]?.transitS ?? 0)) / 60),
  )
  // as células desligadas que não passaram inteiras para a divisão nova (#193)
  const cellGap = disabledGap && gapText(disabledGap)
  const flightsText =
    blockMinutes.length > 0
      ? tCount(t, 'cards.sum.flights', blockMinutes.length, {
          n: blockMinutes.length,
          range: rangeText(Math.min(...blockMinutes), Math.max(...blockMinutes)),
        })
      : null
  const splitName = splitNames(t)
  const splitSummary = gridActive
    ? [t('cards.sum.grid'), flightsText].filter(Boolean).join(' · ')
    : split.mode === 'none'
      ? // (com a calibração à parte são dois voos, e não um só)
        (flightsText ?? splitName.none)
      : [splitName[split.mode], flightsText].filter(Boolean).join(' · ')
  const safe = { finishAction: 'goHome', exitOnRCLost: 'executeLostAction', ...(safety ?? {}) }
  const finishShort = t(`safety.finishShort.${safe.finishAction}`)
  const safetySummary = [
    finishShort,
    safe.exitOnRCLost === 'goContinue'
      ? t('safety.lostShort.goContinue')
      : t('safety.lostShort.stop', {
          action: t(`safety.actionShort.${safe.executeRCLostAction ?? 'goBack'}`),
        }),
  ].join(' · ')
  const nBases = basesPanel?.rows.length ?? (hasBase ? 1 : 0)
  const basesSummary = [
    nBases > 0 ? tCount(t, 'bases.count', nBases, { n: nBases }) : t('cards.sum.noBases'),
    finishShort,
    rthInfo ? t('cards.sum.takeoff', { m: rthInfo.takeoffM }) : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const reducedBases = basesPanel?.rows.filter((r) => r.reduced).length ?? 0
  const basesStatus =
    reducedBases > 0 ? (
      <Badge tone="warn" className="h-[22px]! px-[7px]! text-xs font-semibold">
        <IconWarning className="h-3 w-3 text-amber-500" />
        <span aria-hidden="true">{reducedBases}</span>
        <span className="sr-only">
          {tCount(t, 'bases.reducedWarn', reducedBases, { n: reducedBases })}
        </span>
      </Badge>
    ) : null
  const gcpCount = gcpInfo?.count ?? gcpConfig.count ?? gcpAutoCount
  // os GCP não se aplicam à Geofísica (#165); num projecto que já os tenha
  // planeado continuam à vista, para os exportar ou desligar, e quem os
  // desliga na gaveta ainda os pode voltar a ligar antes de a fechar
  const gcpShown =
    !geo ||
    gcpConfig.enabled ||
    Object.keys(gcpConfig.manual ?? {}).length > 0 ||
    d.more('extras', 'gcp').expanded
  const extrasSummary = t(gcpShown ? 'cards.extras.summary' : 'cards.extras.summaryNoGcp', {
    gcp: gcpConfig.enabled ? gcpCount : t('cards.extras.gcpOff'),
    n: inspectPoints?.length ?? 0,
  })
  const totalS = ops?.totalS ?? summary?.timeS ?? null
  const blocked = preflightBlockers.length > 0
  const exportSummary = !summary?.flights
    ? t('cards.sum.noPlan')
    : [
        tCount(t, 'stats.flightsN', summary.flights, { n: summary.flights }),
        Number.isFinite(totalS) ? fmtTime(totalS) : null,
        blocked ? t('cards.sum.blocked') : canExportMission ? t('cards.sum.ready') : null,
      ]
        .filter(Boolean)
        .join(' · ')
  const exportStatus = blocked ? (
    <IconBlocked label={t('cards.status.blocked')} className="h-4 w-4 text-red-300" />
  ) : canExportMission ? (
    <IconCheck label={t('cards.status.exportReady')} className="h-4 w-4 text-emerald-400" />
  ) : null

  // as escolhas do disparo, tal como o plano as lê
  const { triggerMode } = params
  const uses = sensorControls(hw.sensor)
  // (a L3 pára onde o Pilot 2 pára, sem escolha: pointCloudParams)
  const stopsShown = uses.stops && ((uses.trigger && triggerMode === 'waypoint') || tf)
  const stops = params.waypointStops === 'all' ? 'all' : 'corners'
  const headingFixed = params.headingMode === 'fixed'
  // «Paralelas», «Perpend.» e «45°» premidas quando o ângulo é o que dariam
  const relPressed = (offset) =>
    refAzimuth != null && params.angle === Math.round((refAzimuth + offset) % 360)
  // o que o cartão 3 recebe com qualquer sensor
  const flightCard = {
    t,
    flightSummary,
    sec,
    more,
    params,
    setParam,
    tf,
    aircraft,
    terrainFollow,
    setTerrainFollow,
    payload,
    routeClearance,
    aglWarn,
    triggerWarn,
    speedLowered,
    flownOut,
    waypointWarn,
    refAzimuth,
    relPressed,
    onSetAngleRelative,
    hasRing,
    validation,
    onSetAngleOptimal,
    terrainReady,
    terrainStatus: terrain.status,
    terrainButtons,
    terrainCovers,
    terrainResult,
    // o rótulo de um voo pelo id
    flightLabelOf: (id) => baseLayout?.byBlock?.[id]?.flightLabel ?? String(id),
  }

  return (
    <div className="relative h-full">
      <CardColumn
        label={t('cards.panel')}
        title={t(geo ? 'mode.geo' : 'mode.area')}
        subtitle={t(geo ? 'cards.geoSubtitle' : 'cards.areaSubtitle')}
        testId="area-panel"
      >
        {/* 1. Missão */}
        <MissionCard
          t={t}
          lang={lang}
          sec={sec}
          missionSummary={missionSummary}
          isCustom={isCustom}
          more={more}
          missionName={missionName}
          setMissionName={setMissionName}
          onProjectExport={onProjectExport}
          projectFileRef={projectFileRef}
          onProjectImport={onProjectImport}
          onProjectReset={onProjectReset}
          choicesNote={choicesNote}
          onDismissChoicesNote={onDismissChoicesNote}
          divisionNote={divisionNote}
          onDismissDivisionNote={onDismissDivisionNote}
          corrected={corrected}
          onDismissCorrected={onDismissCorrected}
          fileLog={fileLog}
          projectVersion={projectVersion}
          onDismissVersionNote={onDismissVersionNote}
          projectError={projectError}
          templates={templates}
          drone={drone}
          setDrone={setDrone}
          geo={geo}
          kindPayloads={kindPayloads}
          aircraft={aircraft}
          payload={payload}
          lensMm={lensMm}
          onLens={setLens}
          effectiveFov={effectiveFov}
          onEffectiveFov={onEffectiveFov}
          acquisition={acquisition}
          onAcquisition={onAcquisition}
          isMag={isMag}
          pair={pair}
          presets={presets}
          params={params}
          setParam={setParam}
          speed={areaParams.speed}
          speedRange={hw.speedRange}
          onApplyPreset={onApplyPreset}
        />

        {/* 2. Área e relevo */}
        <AreaCard
          t={t}
          areaSummary={areaSummary}
          areaStatus={areaStatus}
          sec={sec}
          more={more}
          hasRing={hasRing}
          mode={mode}
          redrawing={redrawing}
          verticesEditable={verticesEditable}
          onImportFile={onImportFile}
          onClear={onClear}
          importState={importState}
          importError={importError}
          onImportCrs={onImportCrs}
          onImportCancel={onImportCancel}
          importWarning={importWarning}
          importParts={importParts}
          partsLeftOut={geom.partsLeftOut}
          onImportUseAll={onImportUseAll}
          onRotate={geom.rotateArea}
          zones={zones}
          noFly={noFly}
          setSplitParam={setSplitParam}
          draftCount={draftCount}
          onUndoVertex={onUndoVertex}
          onFinishDraw={onFinishDraw}
          squareMinutes={squareMinutes}
          anchor={anchor}
          setAnchorParam={setAnchorParam}
          rect={geom.rect}
          planError={planError}
          planErrorCells={planErrorCells}
          terrainReady={terrainReady}
          terrainButtons={terrainButtons}
          demFileRef={demFileRef}
          onImportDem={onImportDem}
          terrain={terrain}
          demSurface={demSurface}
          onDemSurface={onDemSurface}
          onShowProfile={onShowProfile}
          terrainCovers={terrainCovers}
          rememberedDem={rememberedDem}
          slopeHint={slopeHint}
          reference={reference}
        />

        {/* 3. Parâmetros de voo */}
        {isMag ? (
          <MagFlightCard
            {...flightCard}
            boxes={boxes}
            sideAlign={geom.sideAlign}
            magProposal={magProposal}
            mode={mode}
            onPickMagCal={onPickMagCal}
            withBases={nBases > 0}
            calibrationFrom={calibrationFrom}
            calibrationFile={calibrationFile}
            calibrationIn={calibrationIn}
            onExportCalibration={onExportCalibration}
            exportBlocked={exportBlocked}
          />
        ) : (
          <FlightCard
            {...flightCard}
            gsd={gsd}
            onGsdTarget={onGsdTarget}
            lidar={lidar}
            uses={uses}
            isLidar={isLidar}
            groups={drawerGroups(t, params, {
              uses,
              spacingM: spacing,
              terrainFollow,
              stopsShown,
            })}
            spacing={spacing}
            acrossM={areaParams.footprint.across}
            pace={areaParams.pace}
            plan={plan}
            blocks={blocks}
            pointDensity={lidar?.pointDensity ?? null}
            margins={{
              overshootMinM: sensorOvershootM(hw.sensor),
              bufferM,
              buffer,
              blockSizes,
            }}
          />
        )}

        {/* 4. Divisão em voos */}
        <SplitCard
          t={t}
          splitSummary={splitSummary}
          sec={sec}
          gridActive={gridActive}
          split={split}
          more={more}
          isMag={isMag}
          setSplitParam={setSplitParam}
          splitName={splitName}
          tilesError={tilesError}
          planError={planError}
          boxes={boxes}
          onOpenSettings={onOpenSettings}
          battery={battery}
          onBatteryId={onBatteryId}
          batteries={batteries}
          usefulMin={usefulMin}
          onUsefulMin={onUsefulMin}
          usefulOverridden={usefulOverridden}
          blockLengthM={blockLengthM}
          plan={plan}
          tileSide={tileSide}
          blockSizes={blockSizes}
          maxSideM={maxSideM}
          zoneRadiusM={zoneRadiusM}
          cellGap={cellGap}
          onDismissCellGap={onDismissCellGap}
          hw={hw}
          areaParams={areaParams}
          geom={geom}
          terrainState={terrainState}
          area={area}
          bases={bases}
          ops={ops}
          S={S}
          blocks={blocks}
          allFlights={allFlights}
          sortedBlocks={sortedBlocks}
          baseLayout={baseLayout}
          blockMinutes={blockMinutes}
          setAllFlights={setAllFlights}
          done={done}
        />

        {/* 5. Bases e segurança */}
        <BasesCard
          t={t}
          sec={sec}
          basesSummary={basesSummary}
          basesStatus={basesStatus}
          mode={mode}
          onStartBase={onStartBase}
          onRemoveBase={onRemoveBase}
          hasBase={hasBase}
          basesPanel={basesPanel}
          onShowPreflight={onShowPreflight}
          viewshed={viewshed}
          safetySummary={safetySummary}
          boxes={boxes}
          safety={safety}
          setSafety={setSafety}
          rthInfo={rthInfo}
          wpmlVersion={wpmlVersion}
          setWpmlVersion={setWpmlVersion}
        />

        {/* 6. Extras */}
        <ExtrasCard
          t={t}
          sec={sec}
          extrasSummary={extrasSummary}
          gcpConfig={gcpConfig}
          gcpCount={gcpCount}
          gcpShown={gcpShown}
          inspectPoints={inspectPoints}
          d={d}
          mode={mode}
        />

        {/* 7. Resumo e exportar */}
        <SummaryCard
          t={t}
          sec={sec}
          exportSummary={exportSummary}
          exportStatus={exportStatus}
          summary={summary}
          ops={ops}
          totalS={totalS}
          setsCheck={setsCheck}
          battery={battery}
          preflightBlockers={preflightBlockers}
          onShowPreflight={onShowPreflight}
          perFlight={perFlight}
          exportFlights={exportFlights}
          basesPanel={basesPanel}
          onExportMission={onExportMission}
          canExportMission={canExportMission}
          exportMissionTitle={exportMissionTitle}
          exportMissionLabel={exportMissionLabel}
          exportKml={exportKml}
        />
      </CardColumn>

      {/* ---------------- gavetas («Mais opções ›») ---------------- */}
      <MissionDrawer
        t={t}
        d={d}
        isCustom={isCustom}
        payload={payload}
        custom={custom}
        setCustom={setCustom}
        declared={declared}
        aircraft={aircraft}
      />

      <AreaDrawer
        t={t}
        d={d}
        mode={mode}
        anchor={anchor}
        setAnchorParam={setAnchorParam}
        slopeHint={slopeHint}
        onApplySlopeAngle={onApplySlopeAngle}
        terrain={terrain}
        terrainSummary={terrainSummary}
        terrainReady={terrainReady}
        terrainButtons={terrainButtons}
      />

      <FlightDrawer
        t={t}
        d={d}
        isMag={isMag}
        params={params}
        spacing={spacing}
        setParam={setParam}
        splitMode={splitUsed.mode}
        gridActive={Boolean(gridActive)}
        setSplitParam={setSplitParam}
        onLinkFlights={geom.linkFlights}
        area={geom.ring}
        onPlaceCalibration={onPlaceCalibration}
        onExportCalibration={onExportCalibration}
        calibrationFrom={calibrationFrom}
        calibrationFile={calibrationFile}
        exportBlocked={exportBlocked}
        onExportLineTable={onExportLineTable}
        terrainFollow={terrainFollow}
        setTerrainFollow={setTerrainFollow}
        terrainResult={terrainResult}
        photoStepM={areaParams.options.export.photoStepM}
        triggerMode={triggerMode}
        sensor={hw.sensor}
        headingFixed={headingFixed}
        trigger={trigger}
        stopsShown={stopsShown}
        stops={stops}
        sideAlign={geom.sideAlign}
      />

      <SplitDrawer
        t={t}
        d={d}
        gridActive={gridActive}
        split={splitUsed}
        tilesTotal={tilesTotal}
        blocks={blocks}
        maxSideM={maxSideM}
        setSplitParam={setSplitParam}
        batteryRects={batteryRects}
        tileOrientation={tileOrientation}
        onTilesUndo={onTilesUndo}
        onTilesRedo={redoNext ? onTilesRedo : null}
        onTilesRestoreAll={onTilesRestoreAll}
        hasBase={hasBase}
      />

      <ExtrasDrawer
        t={t}
        d={d}
        gcpShown={gcpShown}
        gcpConfig={gcpConfig}
        gcpCount={gcpCount}
        hasRing={hasRing}
        setGcpConfig={setGcpConfig}
        gcpAutoCount={gcpAutoCount}
        gcpInfo={gcpInfo}
        onExportGcps={onExportGcps}
        inspectPoints={inspectPoints}
        onStartInspect={onStartInspect}
        mode={mode}
        dragIndexRef={dragIndexRef}
        onInspectReorder={onInspectReorder}
        onInspectUpdate={onInspectUpdate}
        onInspectMove={onInspectMove}
        onInspectRemove={onInspectRemove}
        onInspectSuggestOrder={onInspectSuggestOrder}
        onExportInspection={onExportInspection}
        inspectTerrainOk={inspectTerrainOk}
        inspectCrossesZone={inspectCrossesZone}
        inspectVlos={inspectVlos}
        inspectIssues={inspectIssues}
        onOpenPlace={onOpenPlace}
        pointCloud={Boolean(payload.pointCloud)}
        gimbalRange={hw.activePayload?.gimbalPitch ?? null}
      />
    </div>
  )
}

/**
 * Modo corredor: configuração, plano, pré-visualização, desenho do eixo e
 * exportação. Estado e ligação à interface; a geometria está em
 * utils/corridor.js e os parâmetros de exportação em mission/exportParams.js.
 */
import { useCallback, useMemo, useState } from 'react'
import { DEFAULT_CORRIDOR_CONFIG, corridorBufferRing } from '../utils/corridor.js'
import { missionSignature } from '../mission/exportParams.js'
import { baseToRouteM, bboxOfPoints } from '../mission/corridorTerrain.js'
import {
  corridorCoveredBy,
  corridorExportOf,
  corridorFlightOf,
  corridorPlanOf,
  corridorRouteOf,
  corridorRoutesOf,
  corridorSplitOf,
  corridorTerrainOf,
  routeReference,
} from '../mission/corridorMission.js'
import { exportWPMLKmz } from '../utils/exporters.js'
import { finishDraft } from '../mission/draft.js'
import { paramPatch } from '../mission/paramPatch.js'
import { NO_GUARD } from './useFlownGuard.js'
import { useLineImport } from './useLineImport.js'
import { corridorPhotoPoints, photoPositions2d, photosAtWaypoints } from '../mission/photoPoints.js'
import { exportBlocksZip } from '../utils/exporters.js'
import { useExported } from './useExported.js'

/** Cores dos voos de um corredor partido (as dos blocos da área; o painel lista-os nelas). */
export const FLIGHT_COLORS = ['#fde047', '#38bdf8', '#f472b6', '#a3e635', '#fb923c', '#c4b5fd']

/**
 * O corredor no mapa: a faixa, as passagens e as fotos; com vários voos, os de cada um na
 * sua cor.
 */
function corridorPreviewOf({ config, plan, flights, photoStepM }) {
  const axis = config.centreline
  if (!axis || axis.length < 2) return null
  const byPoint = config.photoMode === 'waypoint'
  // fotos por distância, com os grupos de disparo da exportação; por
  // waypoint, os waypoints com a acção de foto
  const photosOf = (p) =>
    byPoint
      ? photoPositions2d(photosAtWaypoints(p.waypoints, p.perWaypoint))
      : photoStepM > 0
        ? corridorPhotoPoints(p, photoStepM)
        : null
  const strip = { centreline: axis, buffer: corridorBufferRing(axis, config.bufferM) }
  if (flights)
    return {
      ...strip,
      passes: null,
      pieces: flights.map((f, i) => ({
        label: f.label,
        passes: f.plan.lines,
        color: FLIGHT_COLORS[i % FLIGHT_COLORS.length],
        start: f.plan.waypoints[0] ?? null,
      })),
      photos: flights.flatMap((f) => photosOf(f.plan) ?? []),
    }
  return { ...strip, passes: plan ? plan.lines : null, photos: plan ? photosOf(plan) : null }
}

export function useCorridorMission({
  hw,
  // altura e sobreposições do separador Área: valem quando o corredor não
  // tem as suas (corridorConfig.ownParams)
  altitude: areaAltitude,
  frontOverlap: areaFrontOverlap,
  sideOverlap: areaSideOverlap,
  setMode,
  setDraftVertices,
  draftVertices = [],
  // o Ctrl+Z e o enquadramento do eixo importado (useLineEdits)
  lineEdits,
  // a pergunta antes de uma linha importada que não pareça certa (useImportCheck)
  importCheck,
  // a pergunta antes de pôr voos feitos por voar (useFlownGuard)
  guard = NO_GUARD,
}) {
  const {
    sensor,
    speedRange,
    activePayload,
    // tempo útil por voo (min), para a divisão em voos por bateria
    batteryMin: usableMin = null,
  } = hw
  const [corridorConfig, setCorridorConfig] = useState(DEFAULT_CORRIDOR_CONFIG)

  // A velocidade guardada pode exceder a aeronave (o painel aceita até
  // 25 m/s): o painel mostra a versão limitada, e a que se voa sai dela (pacedCorridor).
  const askedSpeed = Math.min(speedRange.max, Math.max(speedRange.min, corridorConfig.speedMS))
  // altura, sobreposições e intervalo de disparo do corredor: os próprios ou
  // os da área; o intervalo é sempre o automático (pegada × (1 − frontal))
  const {
    speed: corridorSpeed,
    pace: corridorPace,
    flight: corridorFlight,
  } = useMemo(
    () =>
      corridorFlightOf(corridorConfig, {
        area: {
          altitude: areaAltitude,
          frontOverlap: areaFrontOverlap,
          sideOverlap: areaSideOverlap,
        },
        sensor,
        payload: activePayload,
        askedSpeed,
        minSpeed: speedRange.min,
      }),
    [
      corridorConfig,
      areaAltitude,
      areaFrontOverlap,
      areaSideOverlap,
      sensor,
      activePayload,
      askedSpeed,
      speedRange.min,
    ],
  )
  const corridorTriggerWarn = corridorPace?.warn ?? null
  const corridorSpeedLowered = corridorPace?.lowered ?? null

  // um parâmetro, ou vários de uma vez (um objecto); `set`, aqui e nos outros modos: por onde
  // entra (os painéis passam o que pergunta antes de perder voos feitos, useGuardedSettings)
  const setCorridorParam = useCallback((key, value, set = setCorridorConfig) => {
    set((c) => ({ ...c, ...paramPatch(key, value) }))
  }, [])

  // desenhar, importar e limpar o eixo são passos do Ctrl+Z (#170)
  const { pushHistory, fitLine } = lineEdits
  const importedAxis = useCallback(
    (line, done) => {
      const go = () => {
        pushHistory()
        setCorridorConfig((c) => ({ ...c, centreline: line }))
        setMode('idle')
        setDraftVertices([])
        fitLine('corridor', line)
        done()
      }
      guard.ask({ corridor: { centreline: line } }, go, { what: 'axis' })
    },
    [guard, pushHistory, fitLine, setMode, setDraftVertices],
  )
  const axisImport = useLineImport(importedAxis, importCheck)
  const { reset: resetImport } = axisImport
  /** Um projecto aberto: a pergunta ou o aviso da importação eram do outro. */
  const openCorridorConfig = useCallback(
    (config) => {
      resetImport()
      setCorridorConfig(config)
    },
    [resetImport],
  )
  const restoreAxis = useCallback(
    (line) => {
      if (line === corridorConfig.centreline) return
      resetImport()
      setCorridorConfig((c) => ({ ...c, centreline: line }))
    },
    [corridorConfig.centreline, resetImport],
  )

  const startCorridorDraw = useCallback(() => {
    resetImport()
    setMode((m) => (m === 'corridor' ? 'idle' : 'corridor'))
    setDraftVertices([])
  }, [resetImport, setMode, setDraftVertices])

  const handleFinishCorridor = useCallback(() => {
    const { ok, clean } = finishDraft(draftVertices, 2)
    if (!ok) return
    const go = () => {
      pushHistory()
      setCorridorConfig((c) => ({ ...c, centreline: clean }))
      setMode('idle')
      setDraftVertices([])
    }
    guard.ask({ corridor: { centreline: clean } }, go, {
      what: 'axis',
      // o desenho fica por acabar, sem o vértice a mais do duplo clique
      cancel: () => setDraftVertices(clean),
    })
  }, [guard, draftVertices, pushHistory, setMode, setDraftVertices])

  const clearCorridorAxis = useCallback(() => {
    const go = () => {
      resetImport()
      if (corridorConfig.centreline) pushHistory()
      setCorridorConfig((c) => ({ ...c, centreline: null }))
      setDraftVertices([])
      setMode('idle')
    }
    guard.ask({ corridor: { centreline: null } }, go, { what: 'axis' })
  }, [guard, corridorConfig.centreline, resetImport, pushHistory, setMode, setDraftVertices])

  // Sem guarda de missionMode, tal como os planos de fachada e órbita: o
  // resumo do projecto agrega os planos que EXISTEM, seja qual for o
  // separador aberto. A pré-visualização é que depende do modo.
  const planInputs = useMemo(
    () => ({ sensor, flight: corridorFlight, speed: corridorSpeed, pace: corridorPace }),
    [sensor, corridorFlight, corridorSpeed, corridorPace],
  )
  const corridorPlan = useMemo(
    () => corridorPlanOf(corridorConfig, planInputs),
    [corridorConfig, planInputs],
  )

  // Divisão em voos por bateria, ainda sem as bases, que contam na parte 2
  const corridorSplit = useMemo(
    () => corridorSplitOf(corridorConfig, { usableMin, ...planInputs }),
    [corridorConfig, usableMin, planInputs],
  )

  // caixa do corredor para o relevo: a faixa coberta, antes de haver plano
  const corridorBbox = useMemo(
    () => bboxOfPoints(corridorBufferRing(corridorConfig.centreline, corridorConfig.bufferM)),
    [corridorConfig.centreline, corridorConfig.bufferM],
  )

  return {
    corridorConfig,
    setCorridorConfig,
    openCorridorConfig,
    axisImport,
    restoreAxis,
    setCorridorParam,
    corridorSpeed,
    corridorAskedSpeed: askedSpeed,
    corridorSpeedLowered,
    corridorTriggerWarn,
    corridorFlight,
    corridorSplit,
    corridorPlan,
    corridorBbox,
    startCorridorDraw,
    handleFinishCorridor,
    clearCorridorAxis,
  }
}

/**
 * Corredor, parte 2 — depois do relevo: cobertura, cota de referência,
 * seguimento de terreno e exportação. Separado de useCorridorMission porque
 * o relevo a carregar depende da caixa do corredor (que sai da parte 1) e o
 * seguimento de terreno depende do relevo carregado.
 */
export function useCorridorRoute({
  corridor,
  terrainState,
  hw,
  basePoint,
  baseRadiusM = null,
  // a base da rota num só voo, para o nome do ficheiro com várias marcadas
  base = null,
  altitude,
  interval,
  missionName,
  // acções de segurança da missão (src/mission/safety.js)
  safety = null,
  sensorType,
  runExport,
  // as bases do projecto: cada voo da divisão com a sua
  bases = [],
  missionMode,
}) {
  const {
    corridorPlan: planFlat,
    corridorConfig,
    corridorSpeed,
    corridorFlight,
    // divisão em voos (parte 1)
    corridorSplit = null,
  } = corridor
  const { terrain, terrainFollow } = terrainState
  const {
    // zona de descolagem da base (radius/maxRelief do equipamento): a cota de
    // referência é a mínima da zona, como na área
    zoneConfig = null,
    wpml,
  } = hw
  const planOk = planFlat && !planFlat.error ? planFlat : null

  // o relevo carregado cobre a rota (com margem para os lados da faixa)?
  const corridorCovers = useMemo(() => corridorCoveredBy(terrain, planOk), [terrain, planOk])

  // Cota de referência única (src/mission/reference.js), como na área
  const corridorReference = useMemo(
    () =>
      corridorCovers
        ? routeReference(terrain.data?.elevationAt, {
            basePoint,
            baseRadiusM,
            zoneConfig,
            waypoints: planOk.waypoints,
          })
        : null,
    [corridorCovers, terrain.data, basePoint, planOk, zoneConfig, baseRadiusM],
  )

  const corridorTerrain = useMemo(
    () =>
      corridorTerrainOf(planOk, {
        terrainFollow,
        covers: corridorCovers,
        terrainData: terrain.data,
        refElev: corridorReference?.elev ?? null,
        altitude,
        speed: corridorSpeed,
        waypointStops: corridorConfig.waypointStops,
      }),
    [
      terrainFollow,
      planOk,
      corridorCovers,
      terrain.data,
      corridorReference,
      altitude,
      corridorSpeed,
      corridorConfig.waypointStops,
    ],
  )

  // Vários voos: cada um com a sua base, referência e seguimento de terreno
  const split = useMemo(
    () =>
      planOk
        ? corridorRoutesOf(corridorConfig.centreline, corridorSplit, {
            bases,
            terrainData: terrain.data,
            covers: corridorCovers,
            zoneConfig,
            terrainFollow,
            altitude,
            speed: corridorSpeed,
            waypointStops: corridorConfig.waypointStops,
          })
        : null,
    [
      planOk,
      corridorSplit,
      bases,
      terrain.data,
      corridorCovers,
      zoneConfig,
      terrainFollow,
      altitude,
      corridorSpeed,
      corridorConfig.centreline,
      corridorConfig.waypointStops,
    ],
  )
  const corridorPreview = useMemo(
    () =>
      missionMode === 'corridor'
        ? corridorPreviewOf({
            config: corridorConfig,
            plan: planOk,
            flights: split?.routes ?? null,
            photoStepM: corridorFlight.photoStepM,
          })
        : null,
    [missionMode, corridorConfig, planOk, split, corridorFlight.photoStepM],
  )

  // o plano que sai no KMZ e que o resto da app mostra
  const corridorRoute = useMemo(
    () => corridorRouteOf(planFlat, split, corridorTerrain),
    [split, planFlat, corridorTerrain],
  )

  const corridorBaseDistance = useMemo(() => {
    if (!planOk) return null
    if (!split) return baseToRouteM(basePoint, planOk.waypoints)
    // o voo mais longe da sua base
    const d = split.routes
      .map((r) => (r.base ? baseToRouteM(r.base.point, r.plan.waypoints) : null))
      .filter((v) => Number.isFinite(v))
    return d.length ? Math.max(...d) : null
  }, [basePoint, planOk, split])

  // com vários voos: a referência comum (a menor) e o seguimento de terreno
  // de todos (o primeiro erro, ou o relevo de todos)
  const splitReference = useMemo(() => {
    if (!split) return null
    const refs = split.routes.map((r) => r.reference).filter(Boolean)
    if (refs.length === 0 || !Number.isFinite(split.combined.refElev)) return null
    const fin = (k, f) => {
      const v = refs.map((r) => r[k]).filter((x) => Number.isFinite(x))
      return v.length ? f(...v) : null
    }
    const tMin = fin('terrainMin', Math.min)
    const tMax = fin('terrainMax', Math.max)
    return {
      elev: split.combined.refElev,
      source: refs.every((r) => r.source === 'base') ? 'base' : 'area-min',
      baseOutside: refs.some((r) => r.baseOutside),
      terrainMin: tMin,
      terrainMax: tMax,
      reliefM: tMin != null && tMax != null ? tMax - tMin : null,
      // cada voo tem a sua zona (em flights); não há uma zona comum
      zone: null,
    }
  }, [split])
  const splitTerrain = useMemo(() => {
    if (!split || !terrainFollow?.enabled) return null
    const bad = split.routes.find((r) => r.terrain?.error)
    if (bad) return { error: bad.terrain.error }
    const tfs = split.routes.map((r) => r.terrain).filter(Boolean)
    if (tfs.length === 0) return null
    return {
      waypoints: split.combined.waypoints,
      refElev: split.combined.refElev,
      elevMin: Math.min(...tfs.map((x) => x.elevMin)),
      elevMax: Math.max(...tfs.map((x) => x.elevMax)),
      warnings: tfs.flatMap((x) => x.warnings ?? []),
    }
  }, [split, terrainFollow])

  // o que o KMZ (ou o ZIP dos voos) leva, ou null sem nada exportável
  const buildExport = useCallback(
    () =>
      corridorExportOf(planOk, {
        split,
        terrainFollow,
        terrainResult: corridorTerrain,
        photoMode: corridorConfig.photoMode,
        altitude,
        speed: corridorSpeed,
        wpml,
        photoIntervalM: interval,
        sensorType,
        waypointStops: corridorConfig.waypointStops,
        safety,
        missionName,
        bases,
        base,
      }),
    [
      planOk,
      split,
      terrainFollow,
      corridorTerrain,
      corridorConfig.photoMode,
      corridorConfig.waypointStops,
      corridorSpeed,
      missionName,
      altitude,
      wpml,
      interval,
      sensorType,
      safety,
      bases,
      base,
    ],
  )
  // exportada, tal como está agora (o guia, #167)
  const signatureOf = useCallback(() => {
    const out = buildExport()
    return out && missionSignature(out.params, out.blocks)
  }, [buildExport])
  const { isExported, markExported } = useExported(signatureOf)
  const zipName = `${missionName}_corridor_voos`
  const handleExportCorridor = useCallback(() => {
    const out = buildExport()
    if (!out) return
    runExport(() =>
      out.blocks ? exportBlocksZip(out.params, out.blocks, zipName) : exportWPMLKmz(out.params),
    ).then((ok) => ok && markExported())
  }, [buildExport, zipName, runExport, markExported])

  return {
    corridorRoute,
    corridorPreview,
    // com vários voos, o seguimento e a referência de todos
    corridorTerrain: split ? splitTerrain : corridorTerrain,
    corridorReference: split ? splitReference : corridorReference,
    corridorCovers,
    corridorBaseDistance,
    buildExport,
    handleExportCorridor,
    isExported,
    // o que handleExportCorridor escreve, para o rótulo do botão: partido em
    // voos, um ZIP com um KMZ por voo; senão um KMZ
    corridorExportKind: split ? 'zip' : 'kmz',
    corridorZipName: `${zipName}.zip`,
  }
}

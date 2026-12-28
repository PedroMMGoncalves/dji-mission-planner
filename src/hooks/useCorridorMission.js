/**
 * Modo corredor: configuração, plano, pré-visualização, desenho do eixo e
 * exportação. Estado e ligação à interface; a geometria está em
 * utils/corridor.js e os parâmetros de exportação em mission/exportParams.js.
 */
import { useCallback, useMemo, useState } from 'react'
import {
  DEFAULT_CORRIDOR_CONFIG,
  corridorBufferRing,
  generateCorridorPlan,
} from '../utils/corridor.js'
import { corridorExportParams, missionSignature } from '../mission/exportParams.js'
import {
  baseToRouteM,
  bboxCovers,
  bboxOfPoints,
  corridorRouteWithTerrain,
  planCorridorTerrain,
} from '../mission/corridorTerrain.js'
import { computeZones, measuredBases } from '../mission/baseLayout.js'
import { nearestBase } from '../mission/bases.js'
import { blockWorstTransitM } from '../mission/takeoffZones.js'
import { baseZoneFor, referenceElevation } from '../mission/reference.js'
import { exportWPMLKmz } from '../utils/exporters.js'
import { finishDraft } from '../mission/draft.js'
import { useLineImport } from './useLineImport.js'
import { corridorPhotoPoints, photoPositions2d, photosAtWaypoints } from '../mission/photoPoints.js'
import { computeFootprint, photoInterval } from '../utils/geo.js'
import {
  corridorFlightRoutes,
  corridorFlightsForBases,
  planCorridorFlights,
} from '../mission/corridorFlights.js'
import { pacedCorridor } from '../mission/modePace.js'
import { exportBlocksZip } from '../utils/exporters.js'
import { useExported } from './useExported.js'
import { COVER_MARGIN_DEG } from '../mission/limits/terrain.js'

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
  const own = corridorConfig.ownParams === true
  const altitude = own ? corridorConfig.altitude : areaAltitude
  const frontOverlap = own ? corridorConfig.frontOverlap : areaFrontOverlap
  const sideOverlap = own ? corridorConfig.sideOverlap : areaSideOverlap
  const alongM = useMemo(() => computeFootprint(sensor, altitude).along, [sensor, altitude])
  const interval = useMemo(() => photoInterval(alongM, frontOverlap), [alongM, frontOverlap])
  // parado em cada foto, a câmara tem o tempo que precisar
  const byPoint = corridorConfig.photoMode === 'waypoint'
  const stopsAtPhotos = byPoint && corridorConfig.waypointStops === 'all'
  const { speed: corridorSpeed, pace: corridorPace } = useMemo(
    () =>
      pacedCorridor({
        intervalM: interval,
        alongM,
        speed: askedSpeed,
        sensorType: sensor.type,
        byPoint,
        stops: stopsAtPhotos,
        payload: activePayload,
        minSpeed: speedRange.min,
      }),
    [
      interval,
      alongM,
      askedSpeed,
      sensor.type,
      byPoint,
      stopsAtPhotos,
      activePayload,
      speedRange.min,
    ],
  )
  const photoStepM = corridorPace?.stepM ?? null
  const corridorFlight = useMemo(
    () => ({
      own,
      altitude,
      frontOverlap,
      sideOverlap,
      interval,
      photoStepM,
      photoLimited: Boolean(corridorPace?.limited),
      byPoint,
      stopsAtPhotos,
    }),
    [
      own,
      altitude,
      frontOverlap,
      sideOverlap,
      interval,
      photoStepM,
      corridorPace,
      byPoint,
      stopsAtPhotos,
    ],
  )
  const corridorTriggerWarn = corridorPace?.warn ?? null
  const corridorSpeedLowered = corridorPace?.lowered ?? null

  const setCorridorParam = useCallback((key, value) => {
    setCorridorConfig((c) => ({ ...c, [key]: value }))
  }, [])

  // desenhar, importar e limpar o eixo são passos do Ctrl+Z (#170)
  const { pushHistory, fitLine } = lineEdits
  const importedAxis = useCallback(
    (line) => {
      pushHistory()
      setCorridorConfig((c) => ({ ...c, centreline: line }))
      setMode('idle')
      setDraftVertices([])
      fitLine('corridor', line)
    },
    [pushHistory, fitLine, setMode, setDraftVertices],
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
    pushHistory()
    setCorridorConfig((c) => ({ ...c, centreline: clean }))
    setMode('idle')
    setDraftVertices([])
  }, [draftVertices, pushHistory, setMode, setDraftVertices])

  const clearCorridorAxis = useCallback(() => {
    resetImport()
    if (corridorConfig.centreline) pushHistory()
    setCorridorConfig((c) => ({ ...c, centreline: null }))
    setDraftVertices([])
    setMode('idle')
  }, [corridorConfig.centreline, resetImport, pushHistory, setMode, setDraftVertices])

  // Sem guarda de missionMode, tal como os planos de fachada e órbita: o
  // resumo do projecto agrega os planos que EXISTEM, seja qual for o
  // separador aberto. A pré-visualização é que depende do modo.
  const corridorPlan = useMemo(() => {
    if (!corridorConfig.centreline) return null
    return generateCorridorPlan(corridorConfig.centreline, {
      sensor,
      altitude,
      bufferM: corridorConfig.bufferM,
      sideOverlapPct: sideOverlap,
      photoIntervalM: interval ?? 0,
      photoStepM: photoStepM ?? undefined,
      minPhotoStepM: corridorPace?.minStepM ?? 0,
      speed: corridorSpeed,
      photoMode: corridorConfig.photoMode,
      simplifyM: corridorConfig.simplifyM,
      waypointStops: corridorConfig.waypointStops,
    })
  }, [
    corridorConfig,
    corridorSpeed,
    sensor,
    altitude,
    sideOverlap,
    interval,
    photoStepM,
    corridorPace,
  ])

  // Divisão em voos por bateria: troços do eixo, cada um com o seu plano,
  // `error` quando não cabe. Ainda sem as bases, que contam na parte 2
  const corridorSplit = useMemo(() => {
    if (corridorConfig.split !== 'battery' || !corridorConfig.centreline) return null
    const options = {
      sensor,
      altitude,
      bufferM: corridorConfig.bufferM,
      sideOverlapPct: sideOverlap,
      photoIntervalM: interval ?? 0,
      photoStepM: photoStepM ?? undefined,
      minPhotoStepM: corridorPace?.minStepM ?? 0,
      speed: corridorSpeed,
      photoMode: corridorConfig.photoMode,
      simplifyM: corridorConfig.simplifyM,
      waypointStops: corridorConfig.waypointStops,
    }
    const usableS = usableMin > 0 ? usableMin * 60 : null
    const r = planCorridorFlights(corridorConfig.centreline, options, { usableS })
    if (r.error) return { flights: null, error: r.error, options, usableS }
    return { flights: r.flights, error: null, options, usableS }
  }, [
    corridorConfig,
    corridorSpeed,
    sensor,
    altitude,
    sideOverlap,
    interval,
    photoStepM,
    corridorPace,
    usableMin,
  ])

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
  const corridorCovers = useMemo(() => {
    if (terrain.status !== 'ready' || !planOk) return false
    const b = bboxOfPoints(planOk.waypoints)
    if (!b) return false
    const m = COVER_MARGIN_DEG
    return bboxCovers(terrain.data?.bbox, [b[0] - m, b[1] - m, b[2] + m, b[3] + m])
  }, [terrain, planOk])

  // Cota de referência única (src/mission/reference.js), como na área: base
  // com relevo, senão a mínima do relevo debaixo da rota
  const corridorReference = useMemo(() => {
    const elevationAt = terrain.data?.elevationAt
    if (!corridorCovers || typeof elevationAt !== 'function') return null
    const ref = referenceElevation({ elevationAt, basePoint, waypoints: planOk.waypoints })
    // a cota do PONTO da base baixava o voo até ao desnível da zona quando se
    // descolava na mínima dela (M2-T6): a mínima da zona, como a área
    const zone = baseZoneFor(basePoint, { elevationAt, zoneConfig, baseRadiusM })
    return zone ? { ...ref, elev: zone.refElev, source: 'base', baseOutside: false, zone } : ref
  }, [corridorCovers, terrain.data, basePoint, planOk, zoneConfig, baseRadiusM])

  const corridorTerrain = useMemo(() => {
    if (!terrainFollow?.enabled || !planOk) return null
    if (!corridorCovers) return { error: 'terrain-not-loaded' }
    try {
      return planCorridorTerrain(terrain.data, planOk, {
        refElev: corridorReference?.elev ?? null,
        agl: altitude,
        toleranceM: terrainFollow.tolerance,
        speed: corridorSpeed,
        waypointStops: corridorConfig.waypointStops,
      })
    } catch (err) {
      return { error: err?.message ?? 'terrain-failed' }
    }
  }, [
    terrainFollow,
    planOk,
    corridorCovers,
    terrain.data,
    corridorReference,
    altitude,
    corridorSpeed,
    corridorConfig.waypointStops,
  ])
  const tfOk = corridorTerrain && !corridorTerrain.error ? corridorTerrain : null

  // Vários voos: cada um com a sua base, referência e seguimento de terreno,
  // e a rota de todos junta (src/mission/corridorFlights.js)
  const routesOf = useCallback(
    (/** @type {any[]} */ flights) =>
      corridorFlightRoutes(flights, {
        bases,
        elevationAt: corridorCovers ? terrain.data?.elevationAt : null,
        zoneConfig,
        terrainFollow,
        terrainData: corridorCovers ? terrain.data : null,
        altitude,
        speed: corridorSpeed,
        waypointStops: corridorConfig.waypointStops,
      }),
    [
      bases,
      corridorCovers,
      terrain,
      zoneConfig,
      terrainFollow,
      altitude,
      corridorSpeed,
      corridorConfig.waypointStops,
    ],
  )
  // com bases marcadas, cada voo cabe na bateria com a ida e a volta à sua, medidas como no
  // relatório e no preflight (useMissionOps)
  const split = useMemo(() => {
    const flights = corridorSplit?.flights
    if (!flights || !planOk) return null
    const several = (/** @type {any[]} */ fs) => (fs.length > 1 ? routesOf(fs) : null)
    if (!bases.length || !corridorSplit.usableS) return several(flights)
    const now = routesOf(flights)
    const zones = computeZones(bases, {
      elevationAt: terrain.data?.elevationAt ?? null,
      radiusM: zoneConfig?.radiusM,
      maxReliefM: zoneConfig?.maxReliefM,
    })
    const cut = corridorFlightsForBases(corridorConfig.centreline, flights, corridorSplit.options, {
      usableS: corridorSplit.usableS,
      timesS: now.routes.map((r) => r.route.stats.flightTimeS),
      transitOf: (w) => {
        const [zone] = measuredBases([nearestBase(bases, w)], zones, zoneConfig?.radiusM)
        return blockWorstTransitM(zone, w[0], w[w.length - 1]) / corridorSpeed
      },
    })
    if (cut !== flights) return several(cut)
    return flights.length > 1 ? now : null
  }, [
    corridorSplit,
    planOk,
    bases,
    routesOf,
    terrain.data,
    zoneConfig,
    corridorConfig.centreline,
    corridorSpeed,
  ])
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

  // o plano que sai no KMZ e que o resto da app mostra: alturas do terreno
  // quando as há, com as acções por waypoint reindexadas, e a rota 3D
  // correspondente nas estatísticas; com vários voos, a rota junta (com
  // `breaks`) e as estatísticas somadas
  const corridorRoute = useMemo(() => {
    if (!split) return corridorRouteWithTerrain(planFlat, planOk, tfOk)
    const times = split.routes.map((r) => r.route.stats?.flightTimeS ?? 0)
    const sum = (k) => split.routes.reduce((n, r) => n + (r.route.stats?.[k] ?? 0), 0)
    return {
      ...planOk,
      waypoints: split.combined.waypoints,
      perWaypoint: split.combined.perWaypoint,
      breaks: split.combined.breaks,
      flights: split.routes,
      stats: {
        ...planOk.stats,
        waypointCount: split.combined.waypoints.length,
        pathLengthM: sum('pathLengthM'),
        flightTimeS: sum('flightTimeS'),
        photoCount: planOk.stats.photoCount != null ? sum('photoCount') : null,
        flightCount: split.routes.length,
        longestFlightS: Math.max(...times),
        path3D: Boolean(tfOk) || split.routes.some((r) => r.route.stats?.path3D),
      },
    }
  }, [split, planFlat, planOk, tfOk])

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
  const buildExport = useCallback(() => {
    if (!planOk) return null
    const common = {
      photoMode: corridorConfig.photoMode,
      altitude,
      speed: corridorSpeed,
      wpml,
      photoIntervalM: interval,
      sensorType,
      waypointStops: corridorConfig.waypointStops,
      safety,
    }
    // vários voos: um KMZ por voo, num ZIP, cada um com a sua referência
    if (split) {
      if (terrainFollow?.enabled && split.routes.some((r) => !r.terrain || r.terrain.error))
        return null
      const perFlight = split.routes.map((r) =>
        corridorExportParams({
          ...common,
          missionName: `${missionName}_${r.label}`,
          plan: r.plan,
          terrainResult: r.terrain && !r.terrain.error ? r.terrain : null,
          // C-1 é o voo, e não uma base C: a dele vai no fim do nome
          from: { bases, base: r.base, several: true },
        }),
      )
      const blocks = perFlight.map((p, i) => ({
        id: i + 1,
        name: p.name,
        waypoints: p.waypoints,
        perWaypoint: p.perWaypoint ?? null,
        triggerRanges: p.triggerRanges ?? null,
        passThrough: p.passThrough ?? null,
        durationS: p.durationS ?? null,
      }))
      return { params: perFlight[0], blocks }
    }
    // seguimento de terreno pedido e impossível: o preflight bloqueia, e
    // aqui também não sai nada com alturas planas
    if (terrainFollow?.enabled && !tfOk) return null
    return {
      params: corridorExportParams({
        ...common,
        missionName,
        plan: planOk,
        terrainResult: tfOk,
        from: { bases, base },
      }),
      blocks: null,
    }
  }, [
    planOk,
    split,
    terrainFollow,
    tfOk,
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
  ])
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

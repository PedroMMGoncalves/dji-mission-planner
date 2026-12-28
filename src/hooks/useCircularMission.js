/**
 * Modo circular («circlegrammetry»): grelha de círculos sobre o polígono da
 * área, com a câmara oblíqua apontada ao centro de cada círculo. Reutiliza a
 * área desenhada (useAreaGeometry), o relevo carregado e a cota de
 * referência da área; a geometria está em utils/circular.js e os
 * parâmetros de exportação em mission/exportParams.js.
 */
import { useCallback, useMemo, useState } from 'react'
import {
  DEFAULT_CIRCULAR_CONFIG,
  MAX_CIRCLES,
  applyCircularTerrain,
  circularBlocks,
  overlapAdvice,
  suggestCircleRadius,
} from '../utils/circular.js'
import { circularExportParams, missionSignature } from '../mission/exportParams.js'
import { measuredBases } from '../mission/baseLayout.js'
import { bboxCovers, bboxOfPoints } from '../mission/corridorTerrain.js'
import { baseZoneFor, referenceElevation } from '../mission/reference.js'
import { pacedCircular } from '../mission/modePace.js'
import { usableBatteryMin } from '../mission/preflight.js'
import { exportBlocksZip, exportWPMLKmz } from '../utils/exporters.js'
import { useExported } from './useExported.js'

export function useCircularMission({
  geom,
  hw,
  terrainState,
  // altura e sobreposição frontal do separador Área: valem quando o
  // circular não tem as suas (circularConfig.ownParams)
  altitude: areaAltitude,
  frontOverlap: areaFrontOverlap,
  missionName,
  // acções de segurança da missão (src/mission/safety.js)
  safety = null,
  basePoint,
  baseRadiusM = null,
  // as do projecto e a do circular: com várias, o nome do ficheiro di-la
  bases = [],
  base = null,
  // as zonas de descolagem (computeZones): o raio que o relatório conta na ida e na volta
  zones = null,
  reservePct,
  missionMode,
  runExport,
}) {
  const { ring, holes = null, validation } = geom
  const {
    sensor,
    speedRange,
    activePayload,
    wpml,
    // zona de descolagem da base: a cota de referência é a mínima da zona
    zoneConfig = null,
    batteryMin,
  } = hw
  const { terrain, terrainFollow } = terrainState
  const [circularConfig, setCircularConfig] = useState(() => ({ ...DEFAULT_CIRCULAR_CONFIG }))

  const setCircularParam = useCallback((key, value) => {
    setCircularConfig((c) => ({ ...c, [key]: value }))
  }, [])

  // a velocidade guardada limita-se à aeronave, como no corredor; a que se voa sai dela
  const askedSpeed = Math.min(speedRange.max, Math.max(speedRange.min, circularConfig.speedMS))
  // altura e sobreposição frontal do circular: as próprias ou as da área
  const ownParams = circularConfig.ownParams === true
  const altitude = ownParams ? circularConfig.altitude : areaAltitude
  const frontOverlap = ownParams ? circularConfig.frontOverlap : areaFrontOverlap

  // A missão circular só existe quando foi criada (abrir o separador liga
  // `enabled`): usa o polígono da área e, sem isto, qualquer área dava uma
  // missão circular que o resumo do projecto somava. Criada, conta no resumo
  // seja qual for o separador aberto, como as outras.
  const active = circularConfig.enabled || missionMode === 'circular'
  // O obturador acompanha a distância entre fotos AO LONGO DO CÍRCULO: se não chega,
  // voa-se mais devagar (pacedCircular)
  const minSpeed = speedRange.min
  const paced = useMemo(() => {
    if (!active || !ring || !validation?.valid) return null
    return pacedCircular(
      ring,
      {
        sensor: sensor.type === 'camera' ? sensor : null,
        radiusM: circularConfig.radiusM,
        overlapPct: circularConfig.overlapPct,
        altitude,
        gimbalPitch: circularConfig.gimbalPitch,
        frontOverlapPct: frontOverlap,
        speed: askedSpeed,
        angleDeg: circularConfig.angleDeg,
        holes,
      },
      { payload: activePayload, minSpeed },
    )
  }, [
    active,
    ring,
    holes,
    validation?.valid,
    sensor,
    circularConfig,
    altitude,
    frontOverlap,
    askedSpeed,
    activePayload,
    minSpeed,
  ])
  const planFlat = paced?.plan ?? null
  const circularSpeed = paced?.speed ?? askedSpeed
  const circularPace = paced?.pace ?? null
  const circularTriggerWarn = circularPace?.warn ?? null
  const planFlatOk = planFlat && !planFlat.error ? planFlat : null

  const circularAdvice = useMemo(
    () =>
      active && ring && validation?.valid
        ? overlapAdvice(ring, {
            radiusM: circularConfig.radiusM,
            overlapPct: circularConfig.overlapPct,
            angleDeg: circularConfig.angleDeg,
          })
        : null,
    [
      active,
      ring,
      validation?.valid,
      circularConfig.radiusM,
      circularConfig.overlapPct,
      circularConfig.angleDeg,
    ],
  )

  // Círculos a mais: o menor raio que cabe (#169). Não depende do raio
  // escrito, e só se procura com o painel aberto e o erro à vista
  const tooMany = missionMode === 'circular' && planFlat?.error === 'too-many-circles'
  const { overlapPct, gimbalPitch, angleDeg } = circularConfig
  const circularRadiusAdvice = useMemo(
    () =>
      tooMany
        ? suggestCircleRadius(ring, {
            sensor: sensor.type === 'camera' ? sensor : null,
            overlapPct,
            altitude,
            gimbalPitch,
            angleDeg,
            holes,
          })
        : null,
    [tooMany, ring, holes, sensor, overlapPct, altitude, gimbalPitch, angleDeg],
  )

  // O relevo cobre os CÍRCULOS, e não só a área: os círculos saem da área
  // até um raio. Margem para os pontos exactamente no bordo.
  const circularCovers = useMemo(() => {
    if (terrain.status !== 'ready' || !planFlatOk) return false
    const b = bboxOfPoints(planFlatOk.waypoints)
    const m = 0.0005
    return Boolean(b) && bboxCovers(terrain.data?.bbox, [b[0] - m, b[1] - m, b[2] + m, b[3] + m])
  }, [terrain, planFlatOk])

  // Cota de referência única (src/mission/reference.js): base com relevo,
  // senão a mínima do relevo debaixo da rota
  const circularReference = useMemo(() => {
    const elevationAt = terrain.data?.elevationAt
    if (typeof elevationAt !== 'function' || !planFlatOk) return null
    const ref = referenceElevation({ elevationAt, basePoint, waypoints: planFlatOk.waypoints })
    // a mínima da zona da base, como a área (M2-T6)
    const zone = baseZoneFor(basePoint, { elevationAt, zoneConfig, baseRadiusM })
    return zone ? { ...ref, elev: zone.refElev, source: 'base', baseOutside: false, zone } : ref
  }, [terrain.data, basePoint, planFlatOk, zoneConfig, baseRadiusM])

  // Seguimento de terreno por ponto: os índices das acções não mudam. Pedido
  // e impossível é um ERRO (o preflight bloqueia), nunca alturas planas.
  const terrainResult = useMemo(() => {
    if (!terrainFollow?.enabled || !planFlatOk) return null
    if (!circularCovers) return { error: 'terrain-not-loaded' }
    const elevationAt = terrain.data?.elevationAt
    if (typeof elevationAt !== 'function') return { error: 'terrain-not-loaded' }
    return applyCircularTerrain(planFlatOk, {
      elevationAt,
      refElev: circularReference?.elev ?? null,
      agl: altitude,
      speed: circularSpeed,
    })
  }, [
    terrainFollow,
    circularCovers,
    planFlatOk,
    terrain.data,
    circularReference,
    altitude,
    circularSpeed,
  ])

  // o plano que sai no KMZ: alturas do terreno quando há, e as estatísticas
  // da rota 3D correspondente
  const tfOk = terrainResult && !terrainResult.error ? terrainResult : null
  const circularPlan = useMemo(() => {
    if (!planFlat) return null
    if (!planFlatOk || !tfOk) return planFlat
    return {
      ...planFlatOk,
      waypoints: tfOk.waypoints,
      stats: {
        ...planFlatOk.stats,
        pathLengthM: tfOk.pathLengthM,
        flightTimeS: tfOk.flightTimeS,
        path3D: true,
        terrainMissing: tfOk.missing,
      },
    }
  }, [planFlat, planFlatOk, tfOk])
  const circularPlanOk = circularPlan && !circularPlan.error ? circularPlan : null

  const usableMin = usableBatteryMin(batteryMin, reservePct)
  const zoneRadiusM = base
    ? (measuredBases([base], zones, zoneConfig?.radiusM)[0]?.radiusM ?? 0)
    : 0
  const blocks = useMemo(
    () =>
      circularPlanOk
        ? circularBlocks(circularPlanOk, circularPlanOk.waypoints, {
            usableS: usableMin != null ? usableMin * 60 : null,
            speed: circularSpeed,
            // o trânsito de cada bloco conta para o encaixe na bateria
            basePoint,
            zoneRadiusM,
          })
        : [],
    [circularPlanOk, usableMin, circularSpeed, basePoint, zoneRadiusM],
  )

  const circularPreview = useMemo(() => {
    if (missionMode !== 'circular' || !circularPlanOk) return null
    return {
      radiusM: circularPlanOk.stats.radiusM,
      circles: circularPlanOk.circles.map((c) => ({ centre: c.centre, clockwise: c.clockwise })),
      path: circularPlanOk.waypoints,
    }
  }, [missionMode, circularPlanOk])

  // em vários voos, todos da mesma base, o ficheiro leva a base; num só, o voo
  const several = blocks.length > 1
  const exportParams = useCallback(
    () =>
      circularExportParams({
        missionName,
        plan: circularPlanOk,
        waypoints: circularPlanOk.waypoints,
        terrainOk: Boolean(tfOk),
        altitude,
        speed: circularSpeed,
        wpml,
        sensorType: sensor.type,
        safety,
        from: { bases, base, several },
      }),
    [
      missionName,
      circularPlanOk,
      tfOk,
      altitude,
      circularSpeed,
      wpml,
      sensor.type,
      safety,
      bases,
      base,
      several,
    ],
  )

  // seguimento de terreno pedido e sem resultado: não sai nada com alturas planas
  const tfBlocked = Boolean(terrainFollow?.enabled && !tfOk)
  // exportada, tal como está agora (o guia, #167): num só KMZ, ou num por
  // bloco, que também depende da divisão pela bateria
  const singleSignature = useCallback(
    () => (circularPlanOk && !tfBlocked ? missionSignature(exportParams()) : null),
    [circularPlanOk, tfBlocked, exportParams],
  )
  const blocksSignature = useCallback(
    () => (circularPlanOk && !tfBlocked ? missionSignature(exportParams(), blocks) : null),
    [circularPlanOk, tfBlocked, exportParams, blocks],
  )
  // o que o botão principal escreve: os voos que o painel conta, um KMZ cada
  // num ZIP; com um só voo, o KMZ
  const circularExportKind = blocks.length > 1 ? 'zip' : 'kmz'
  const buildExport = useCallback(
    () =>
      circularPlanOk && !tfBlocked
        ? { params: exportParams(), blocks: blocks.length > 1 ? blocks : null }
        : null,
    [circularPlanOk, tfBlocked, exportParams, blocks],
  )
  const { isExported: singleOut, markExported: markSingle } = useExported(singleSignature)
  const { isExported: blocksOut, markExported: markBlocks } = useExported(blocksSignature)
  const isExported = useCallback(() => singleOut() || blocksOut(), [singleOut, blocksOut])

  const handleExportCircularSingle = useCallback(() => {
    if (!circularPlanOk || tfBlocked) return
    runExport(() => exportWPMLKmz(exportParams())).then((ok) => ok && markSingle())
  }, [circularPlanOk, tfBlocked, exportParams, runExport, markSingle])

  const handleExportCircularBlocks = useCallback(() => {
    const out = buildExport()
    if (!out?.blocks) return
    runExport(() => exportBlocksZip(out.params, out.blocks)).then((ok) => ok && markBlocks())
  }, [buildExport, runExport, markBlocks])

  const handleExportCircular =
    circularExportKind === 'zip' ? handleExportCircularBlocks : handleExportCircularSingle

  // abrir o separador cria a missão; retirá-la tira-a do projecto e do resumo
  const enableCircular = useCallback(() => {
    setCircularConfig((c) => (c.enabled ? c : { ...c, enabled: true }))
  }, [])
  const removeCircular = useCallback(() => {
    setCircularConfig((c) => ({ ...c, enabled: false }))
  }, [])

  return {
    circularConfig,
    setCircularConfig,
    setCircularParam,
    circularSpeed,
    circularAskedSpeed: askedSpeed,
    // altura e sobreposição frontal que o circular usa (as suas ou as da área)
    circularFlight: { own: ownParams, altitude, frontOverlap },
    circularTriggerWarn,
    circularSpeedLowered: circularPace?.lowered ?? null,
    circularPace,
    circularPlan,
    circularAdvice,
    circularRadiusAdvice,
    circularReference,
    circularTerrain: terrainResult,
    circularCovers,
    enableCircular,
    removeCircular,
    circularBlocks: blocks,
    circularUsableMin: usableMin,
    circularPreview,
    circularMaxCircles: MAX_CIRCLES,
    buildExport,
    circularExportKind,
    circularZipName: circularPlanOk ? `${exportParams().name}_blocos.zip` : null,
    handleExportCircular,
    handleExportCircularSingle,
    isExported,
  }
}

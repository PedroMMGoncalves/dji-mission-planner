/**
 * Modo órbita: POI, níveis, plano, pré-visualização e exportação (única ou
 * um KMZ por nível). A geometria está em utils/orbit.js.
 */
import * as turf from '@turf/turf'
import { shotPitches } from '../mission/gimbal.js'
import { useCallback, useMemo, useState } from 'react'
import { nearestBase } from '../mission/bases.js'
import { pacedOrbit } from '../mission/modePace.js'
import { DEFAULT_ORBIT_CONFIG, orbitLevelsToBlocks } from '../utils/orbit.js'
import { computeGSD } from '../utils/geo.js'
import { headingTicks } from '../utils/preview.js'
import { missionSignature, orbitExportParams } from '../mission/exportParams.js'
import { planForTakeoff } from '../mission/takeoffRef.js'
import { exportBlocksZip, exportWPMLKmz } from '../utils/exporters.js'
import { useExported } from './useExported.js'
import { ORBIT_LIMITS } from '../mission/limits/modes.js'

export function useOrbitMission({
  hw,
  missionMode,
  missionName,
  // acções de segurança da missão (src/mission/safety.js)
  safety = null,
  // bases do projecto: a órbita começa no rumo POI → base mais próxima
  bases = [],
  setMode,
  runExport,
}) {
  const { sensor, wpml, activePayload, speedRange } = hw
  const [orbitConfig, setOrbitConfig] = useState(() => ({ ...DEFAULT_ORBIT_CONFIG }))

  // A órbita começa no rumo do POI para a base mais próxima (M2-E13): com a
  // aproximação «safely» (sobe e segue a direito até ao 1.º waypoint),
  // começar sempre a norte punha a perna de aproximação a atravessar um
  // alvo alto quando a base está a sul. Sem base, a norte, como antes.
  const startBearingDeg = useMemo(() => {
    const base = orbitConfig.poi ? nearestBase(bases, [orbitConfig.poi]) : null
    if (!base?.point) return 0
    return ((Math.round(turf.bearing(orbitConfig.poi, base.point)) % 360) + 360) % 360
  }, [bases, orbitConfig.poi])

  const setOrbitParam = useCallback((key, value) => {
    setOrbitConfig((c) => ({ ...c, [key]: value }))
  }, [])

  const startOrbitPoi = useCallback(() => {
    setMode((m) => (m === 'orbit' ? 'idle' : 'orbit'))
  }, [setMode])

  const clearOrbitPoi = useCallback(() => {
    setOrbitConfig((c) => ({ ...c, poi: null }))
    setMode('idle')
  }, [setMode])

  const handleOrbitPoiDrag = useCallback((lonlat) => {
    setOrbitConfig((c) => ({ ...c, poi: lonlat }))
  }, [])

  // Obturador na órbita (M2-E6): a corda voada entre fotos contra o intervalo mínimo do
  // payload; se não chega, voa-se mais devagar (pacedOrbit)
  const minSpeed = speedRange.min
  const paced = useMemo(() => {
    if (!orbitConfig.poi) return null
    const opts = {
      sensor: sensor.type === 'camera' ? sensor : null,
      radiusM: orbitConfig.radiusM,
      levels: {
        count: orbitConfig.levelCount,
        startM: orbitConfig.levelStartM,
        stepM: orbitConfig.levelStepM,
      },
      horizontalOverlapPct: orbitConfig.horizontalOverlapPct,
      poiHeightM: orbitConfig.poiHeightM,
      clockwise: orbitConfig.clockwise,
      speed: orbitConfig.speedMS,
      capture: orbitConfig.capture,
      // várias inclinações: as escritas ou as por omissão, no intervalo do gimbal
      shots:
        orbitConfig.capture === 'multi'
          ? shotPitches(orbitConfig.multiPitches, wpml?.gimbalPitchRange)
          : null,
      hoverS: orbitConfig.hoverS,
      startBearingDeg,
    }
    return pacedOrbit(orbitConfig.poi, opts, { payload: activePayload, minSpeed })
  }, [orbitConfig, sensor, startBearingDeg, wpml, activePayload, minSpeed])
  const orbitPlan = paced?.plan ?? null
  const orbitPace = paced?.pace ?? null
  const orbitSpeed = paced?.speed ?? orbitConfig.speedMS

  const gsdAtRadius = useMemo(
    () => (sensor.type === 'camera' ? computeGSD(sensor, orbitConfig.radiusM) : null),
    [sensor, orbitConfig.radiusM],
  )

  const setRadiusFromGsd = useCallback(
    (gsdTarget) => {
      if (sensor.type !== 'camera' || !sensor.imageWidth || !(gsdTarget > 0)) return
      const r = (gsdTarget * sensor.focalLength * sensor.imageWidth) / (sensor.sensorWidth * 100)
      setOrbitConfig((c) => ({
        ...c,
        radiusM: Math.max(
          ORBIT_LIMITS.radiusM[0],
          Math.min(ORBIT_LIMITS.radiusM[1], Math.round(r)),
        ),
      }))
    },
    [sensor],
  )

  const orbitPreview = useMemo(() => {
    if (missionMode !== 'orbit') return null
    const ok = orbitPlan && !orbitPlan.error ? orbitPlan : null
    const per = ok ? ok.stats.pointsPerOrbit + 1 : 0
    return {
      poi: orbitConfig.poi,
      ring: ok ? ok.waypoints.slice(0, per) : null,
      ticks: ok
        ? headingTicks(ok.waypoints, ok.perWaypoint, {
            lengthM: Math.min(12, orbitConfig.radiusM * 0.25),
            limit: per,
          })
        : null,
    }
  }, [missionMode, orbitPlan, orbitConfig.poi, orbitConfig.radiusM])

  // `takeoff` (takeoffReference): com a descolagem numa base, as alturas
  // saem relativas a ela; sem, como sempre (descolagem no chão do POI)
  const orbitParams = useCallback(
    (takeoff = null, several = false) =>
      orbitExportParams({
        missionName,
        plan: planForTakeoff(orbitPlan, takeoff),
        speed: orbitSpeed,
        wpml,
        sensorType: sensor.type,
        safety,
        // um ficheiro por nível são vários voos da mesma base
        from: { bases, base: takeoff?.base, several },
      }),
    [orbitPlan, missionName, orbitSpeed, wpml, sensor.type, safety, bases],
  )

  // exportada, tal como está agora, com a descolagem dada (o guia, #167); os
  // níveis todos, um KMZ cada um, também são a missão inteira
  const signatureOf = useCallback(
    (takeoff) => (orbitPlan && !orbitPlan.error ? missionSignature(orbitParams(takeoff)) : null),
    [orbitPlan, orbitParams],
  )
  const { isExported, markExported } = useExported(signatureOf)

  const handleExportOrbitSingle = useCallback(
    (takeoff = null) => {
      if (!orbitPlan || orbitPlan.error) return
      runExport(() => exportWPMLKmz(orbitParams(takeoff))).then((ok) => ok && markExported(takeoff))
    },
    [orbitPlan, orbitParams, runExport, markExported],
  )

  const handleExportOrbitPerLevel = useCallback(
    (takeoff = null) => {
      if (!orbitPlan || orbitPlan.error) return
      // em video a gravacao e uma so, do primeiro ao ultimo ponto: fatiar a
      // espiral deixava os KMZ intermedios sem startRecord/stopRecord
      if (orbitPlan.stats.capture === 'video') return
      runExport(() =>
        exportBlocksZip(
          orbitParams(takeoff, true),
          orbitLevelsToBlocks(planForTakeoff(orbitPlan, takeoff), orbitSpeed),
        ),
      ).then((ok) => ok && markExported(takeoff))
    },
    [orbitPlan, orbitParams, orbitSpeed, runExport, markExported],
  )

  return {
    orbitConfig,
    setOrbitConfig,
    setOrbitParam,
    startOrbitPoi,
    clearOrbitPoi,
    handleOrbitPoiDrag,
    orbitPlan,
    // a que se voa; a escrita fica em orbitConfig.speedMS
    orbitSpeed,
    orbitPace,
    gsdAtRadius,
    setRadiusFromGsd,
    orbitPreview,
    // o que handleExportOrbitSingle escreve
    exportParams: orbitParams,
    handleExportOrbitSingle,
    handleExportOrbitPerLevel,
    isExported,
  }
}

/**
 * Modo órbita: POI, níveis, plano, pré-visualização e exportação (única ou
 * um KMZ por nível). A geometria está em utils/orbit.js.
 */
import { useCallback, useMemo, useState } from 'react'
import { orbitPacedOf, orbitParamsOf, orbitStartDeg } from '../mission/targetMissions.js'
import { DEFAULT_ORBIT_CONFIG, orbitLevelsToBlocks } from '../utils/orbit.js'
import { computeGSD } from '../utils/geo.js'
import { headingTicks } from '../utils/preview.js'
import { missionSignature } from '../mission/exportParams.js'
import { planForTakeoff } from '../mission/takeoffRef.js'
import { exportBlocksZip, exportWPMLKmz } from '../utils/exporters.js'
import { useExported } from './useExported.js'
import { paramPatch } from '../mission/paramPatch.js'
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

  const startBearingDeg = useMemo(
    () => orbitStartDeg(orbitConfig.poi, bases),
    [bases, orbitConfig.poi],
  )

  const setOrbitParam = useCallback((key, value, set = setOrbitConfig) => {
    set((c) => ({ ...c, ...paramPatch(key, value) }))
  }, [])

  const startOrbitPoi = useCallback(() => {
    setMode((m) => (m === 'orbit' ? 'idle' : 'orbit'))
  }, [setMode])

  /** O POI, ou null; `set(mudança, então)`, como em setOrbitParam. */
  const setOrbitPoi = useCallback(
    (
      poi,
      set = (change, then) => {
        setOrbitConfig(change)
        then()
      },
    ) =>
      set(
        (c) => ({ ...c, poi }),
        () => setMode('idle'),
      ),
    [setMode],
  )
  const clearOrbitPoi = useCallback(() => setOrbitPoi(null), [setOrbitPoi])
  const handleOrbitPoiDrag = setOrbitPoi

  // Obturador na órbita (M2-E6): a corda voada entre fotos contra o intervalo mínimo do
  // payload; se não chega, voa-se mais devagar (pacedOrbit)
  const minSpeed = speedRange.min
  const paced = useMemo(
    () =>
      orbitPacedOf(orbitConfig, {
        sensor,
        wpml,
        payload: activePayload,
        minSpeed,
        startBearingDeg,
      }),
    [orbitConfig, sensor, startBearingDeg, wpml, activePayload, minSpeed],
  )
  const orbitPlan = paced?.plan ?? null
  const orbitPace = paced?.pace ?? null
  const orbitSpeed = paced?.speed ?? orbitConfig.speedMS

  const gsdAtRadius = useMemo(
    () => (sensor.type === 'camera' ? computeGSD(sensor, orbitConfig.radiusM) : null),
    [sensor, orbitConfig.radiusM],
  )

  const setRadiusFromGsd = useCallback(
    (gsdTarget, set = setOrbitConfig) => {
      if (sensor.type !== 'camera' || !sensor.imageWidth || !(gsdTarget > 0)) return
      const r = (gsdTarget * sensor.focalLength * sensor.imageWidth) / (sensor.sensorWidth * 100)
      set((c) => ({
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
      orbitParamsOf(orbitPlan, {
        takeoff,
        // um ficheiro por nível são vários voos da mesma base
        several,
        missionName,
        speed: orbitSpeed,
        wpml,
        sensorType: sensor.type,
        safety,
        bases,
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
    setOrbitPoi,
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

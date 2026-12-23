/**
 * Modo fachada: linha de base, plano de passagens empilhadas,
 * pré-visualização e exportação (a folga contra o MDT local fica no App,
 * depois do relevo, que por sua vez precisa da caixa da fachada). A geometria está em
 * utils/faceMode.js.
 */
import { useCallback, useMemo, useState } from 'react'
import { shotPitches } from '../mission/gimbal.js'
import { DEFAULT_FACE_CONFIG, generateFacePlan } from '../utils/faceMode.js'
import { headingTicks } from '../utils/preview.js'
import { faceExportParams, missionSignature } from '../mission/exportParams.js'
import { exportWPMLKmz } from '../utils/exporters.js'
import { finishDraft } from '../mission/draft.js'
import { planForTakeoff } from '../mission/takeoffRef.js'
import { useExported } from './useExported.js'

export function useFaceMission({
  hw,
  missionMode,
  missionName,
  // acções de segurança da missão (src/mission/safety.js)
  safety = null,
  setMode,
  setDraftVertices,
  draftVertices = [],
  runExport,
}) {
  const { sensor, wpml } = hw
  const [faceConfig, setFaceConfig] = useState(() => ({ ...DEFAULT_FACE_CONFIG }))

  const setFaceParam = useCallback((key, value) => {
    setFaceConfig((c) => ({ ...c, [key]: value }))
  }, [])

  const startFaceDraw = useCallback(() => {
    setMode((m) => (m === 'face' ? 'idle' : 'face'))
    setDraftVertices([])
  }, [setMode, setDraftVertices])

  const handleFinishFace = useCallback(() => {
    const { ok, clean } = finishDraft(draftVertices, 2)
    if (!ok) return
    setFaceConfig((c) => ({ ...c, baseline: clean }))
    setMode('idle')
    setDraftVertices([])
  }, [draftVertices, setMode, setDraftVertices])

  const clearFaceBaseline = useCallback(() => {
    setFaceConfig((c) => ({ ...c, baseline: null }))
    setDraftVertices([])
    setMode('idle')
  }, [setMode, setDraftVertices])

  const facePlan = useMemo(() => {
    if (!faceConfig.baseline || sensor.type !== 'camera') return null
    return generateFacePlan(faceConfig.baseline, {
      sensor,
      faceHeightM: faceConfig.heightM,
      standoffM: faceConfig.standoffM,
      side: faceConfig.side,
      verticalOverlapPct: faceConfig.verticalOverlapPct,
      horizontalOverlapPct: faceConfig.horizontalOverlapPct,
      gimbalPitch: faceConfig.gimbalPitch,
      // a velocidade é um parâmetro explícito da fachada — o tempo estimado
      // usa exactamente o valor que a exportação escreve
      speed: faceConfig.speedMS,
      extendEnds: faceConfig.extendEnds,
      hoverS: faceConfig.hoverS,
      // várias inclinações: as escritas ou as por omissão, no intervalo do gimbal
      shots:
        faceConfig.capture === 'multi'
          ? shotPitches(faceConfig.multiPitches, wpml?.gimbalPitchRange)
          : null,
    })
  }, [faceConfig, sensor, wpml])

  const facePreview = useMemo(() => {
    if (missionMode !== 'face') return null
    const ok = facePlan && !facePlan.error ? facePlan : null
    return {
      baseline: faceConfig.baseline,
      offsetLine: ok?.offsetLine ?? null,
      ticks: ok
        ? headingTicks(ok.waypoints, ok.perWaypoint, {
            lengthM: Math.min(12, faceConfig.standoffM * 0.4),
            limit: ok.stats.pointsPerPass,
          })
        : null,
    }
  }, [missionMode, facePlan, faceConfig.baseline, faceConfig.standoffM])

  // `takeoff` (takeoffReference): com a descolagem numa base, as alturas
  // saem relativas a ela; sem, como sempre (descolagem no pé da face)
  const faceParams = useCallback(
    (takeoff = null) =>
      facePlan && !facePlan.error
        ? faceExportParams({
            missionName,
            plan: planForTakeoff(facePlan, takeoff),
            speed: faceConfig.speedMS,
            wpml,
            gimbalPitch: faceConfig.gimbalPitch,
            sensorType: sensor.type,
            safety,
          })
        : null,
    [facePlan, missionName, faceConfig.speedMS, wpml, faceConfig.gimbalPitch, sensor.type, safety],
  )
  // exportada, tal como está agora, com a descolagem dada (o guia, #167)
  const signatureOf = useCallback((takeoff) => missionSignature(faceParams(takeoff)), [faceParams])
  const { isExported, markExported } = useExported(signatureOf)
  const handleExportFace = useCallback(
    (takeoff = null) => {
      const params = faceParams(takeoff)
      if (!params) return
      runExport(() => exportWPMLKmz(params)).then((ok) => ok && markExported(takeoff))
    },
    [faceParams, runExport, markExported],
  )

  return {
    faceConfig,
    setFaceConfig,
    setFaceParam,
    startFaceDraw,
    handleFinishFace,
    clearFaceBaseline,
    facePlan,
    facePreview,
    handleExportFace,
    isExported,
  }
}

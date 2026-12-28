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
import { useLineImport } from './useLineImport.js'
import { planForTakeoff } from '../mission/takeoffRef.js'
import { useExported } from './useExported.js'

export function useFaceMission({
  hw,
  missionMode,
  missionName,
  // as do projecto: com várias, o nome do ficheiro diz de qual se descola
  bases = [],
  // acções de segurança da missão (src/mission/safety.js)
  safety = null,
  setMode,
  setDraftVertices,
  draftVertices = [],
  // o Ctrl+Z e o enquadramento do pé importado (useLineEdits)
  lineEdits,
  // a pergunta antes de uma linha importada que não pareça certa (useImportCheck)
  importCheck,
  runExport,
}) {
  const { sensor, wpml } = hw
  const [faceConfig, setFaceConfig] = useState(() => ({ ...DEFAULT_FACE_CONFIG }))

  // o lado que o operador escolheu ou confirmou, e para que linha: o guia e o
  // painel perguntam o mesmo, e basta responder num deles
  const [sidePick, setSidePick] = useState(
    /** @type {{baseline: number[][]|null, side: string}|null} */ (null),
  )
  const { baseline } = faceConfig
  const setFaceParam = useCallback(
    (key, value) => {
      if (key === 'side') setSidePick({ baseline, side: value })
      setFaceConfig((c) => ({
        ...c,
        [key]: value,
        // escolher o lado, mesmo o que já estava, é confirmá-lo
        ...(key === 'side' ? { sideToConfirm: false } : {}),
      }))
    },
    [baseline],
  )
  const sideConfirmed =
    Boolean(baseline) &&
    !faceConfig.sideToConfirm &&
    sidePick?.baseline === baseline &&
    sidePick?.side === faceConfig.side

  // desenhar, importar e limpar o pé são passos do Ctrl+Z (#170)
  const { pushHistory, fitLine } = lineEdits
  const importedBaseline = useCallback(
    (line) => {
      pushHistory()
      // o sentido é o do ficheiro: o lado do voo fica por confirmar
      setFaceConfig((c) => ({ ...c, baseline: line, sideToConfirm: true }))
      setMode('idle')
      setDraftVertices([])
      fitLine('face', line)
    },
    [pushHistory, fitLine, setMode, setDraftVertices],
  )
  const baselineImport = useLineImport(importedBaseline, importCheck)
  const { reset: resetImport } = baselineImport
  /** Um projecto aberto: a pergunta ou o aviso da importação eram do outro. */
  const openFaceConfig = useCallback(
    (config) => {
      resetImport()
      setFaceConfig(config)
    },
    [resetImport],
  )
  // o lado volta com a linha: o escolhido para a importada podia ser o errado
  // na de antes, e já ninguém o pedia
  const restoreBaseline = useCallback(
    ({ baseline, side, sideToConfirm }) => {
      if (baseline === faceConfig.baseline) return
      resetImport()
      setFaceConfig((c) => ({ ...c, baseline, side, sideToConfirm }))
    },
    [faceConfig.baseline, resetImport],
  )

  const startFaceDraw = useCallback(() => {
    resetImport()
    setMode((m) => (m === 'face' ? 'idle' : 'face'))
    setDraftVertices([])
  }, [resetImport, setMode, setDraftVertices])

  const handleFinishFace = useCallback(() => {
    const { ok, clean } = finishDraft(draftVertices, 2)
    if (!ok) return
    pushHistory()
    setFaceConfig((c) => ({ ...c, baseline: clean, sideToConfirm: false }))
    setMode('idle')
    setDraftVertices([])
  }, [draftVertices, pushHistory, setMode, setDraftVertices])

  const clearFaceBaseline = useCallback(() => {
    resetImport()
    if (faceConfig.baseline) pushHistory()
    setFaceConfig((c) => ({ ...c, baseline: null, sideToConfirm: false }))
    setDraftVertices([])
    setMode('idle')
  }, [faceConfig.baseline, resetImport, pushHistory, setMode, setDraftVertices])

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
            from: { bases, base: takeoff?.base },
          })
        : null,
    [
      facePlan,
      missionName,
      faceConfig.speedMS,
      wpml,
      faceConfig.gimbalPitch,
      sensor.type,
      safety,
      bases,
    ],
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
    openFaceConfig,
    baselineImport,
    restoreBaseline,
    setFaceParam,
    sideConfirmed,
    startFaceDraw,
    handleFinishFace,
    clearFaceBaseline,
    facePlan,
    facePreview,
    // o que handleExportFace escreve
    exportParams: faceParams,
    handleExportFace,
    isExported,
  }
}

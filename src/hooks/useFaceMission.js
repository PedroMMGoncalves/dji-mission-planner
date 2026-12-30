/**
 * Modo fachada: linha de base, plano de passagens empilhadas,
 * pré-visualização e exportação (a folga contra o MDT local fica no App,
 * depois do relevo, que por sua vez precisa da caixa da fachada). A geometria está em
 * utils/faceMode.js.
 */
import { useCallback, useMemo, useState } from 'react'
import { DEFAULT_FACE_CONFIG } from '../utils/faceMode.js'
import { headingTicks } from '../utils/preview.js'
import { missionSignature } from '../mission/exportParams.js'
import { exportWPMLKmz } from '../utils/exporters.js'
import { finishDraft } from '../mission/draft.js'
import { paramPatch } from '../mission/paramPatch.js'
import { NO_GUARD } from './useFlownGuard.js'
import { useLineImport } from './useLineImport.js'
import { faceParamsOf, facePlanOf } from '../mission/targetMissions.js'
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
  // a pergunta antes de pôr voos feitos por voar (useFlownGuard)
  guard = NO_GUARD,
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
    (
      key,
      value,
      set = (change, then) => {
        setFaceConfig(change)
        then()
      },
    ) => {
      const patch = paramPatch(key, value)
      set(
        // escolher o lado, mesmo o que já estava, é confirmá-lo
        (c) => ({ ...c, ...patch, ...('side' in patch ? { sideToConfirm: false } : {}) }),
        () => {
          if ('side' in patch) setSidePick({ baseline, side: patch.side })
        },
      )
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
    (line, done) => {
      // o sentido é o do ficheiro: o lado do voo fica por confirmar
      const next = { baseline: line, sideToConfirm: true }
      const go = () => {
        pushHistory()
        setFaceConfig((c) => ({ ...c, ...next }))
        setMode('idle')
        setDraftVertices([])
        fitLine('face', line)
        done()
      }
      guard.ask({ face: next }, go, { what: 'foot' })
    },
    [guard, pushHistory, fitLine, setMode, setDraftVertices],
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
    const next = { baseline: clean, sideToConfirm: false }
    const go = () => {
      pushHistory()
      setFaceConfig((c) => ({ ...c, ...next }))
      setMode('idle')
      setDraftVertices([])
    }
    guard.ask({ face: next }, go, {
      what: 'foot',
      // o desenho fica por acabar, sem o vértice a mais do duplo clique
      cancel: () => setDraftVertices(clean),
    })
  }, [guard, draftVertices, pushHistory, setMode, setDraftVertices])

  const clearFaceBaseline = useCallback(() => {
    const next = { baseline: null, sideToConfirm: false }
    const go = () => {
      resetImport()
      if (faceConfig.baseline) pushHistory()
      setFaceConfig((c) => ({ ...c, ...next }))
      setDraftVertices([])
      setMode('idle')
    }
    guard.ask({ face: next }, go, { what: 'foot' })
  }, [guard, faceConfig.baseline, resetImport, pushHistory, setMode, setDraftVertices])

  const facePlan = useMemo(
    () => facePlanOf(faceConfig, { sensor, wpml }),
    [faceConfig, sensor, wpml],
  )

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
      faceParamsOf(facePlan, faceConfig, {
        takeoff,
        missionName,
        wpml,
        sensorType: sensor.type,
        safety,
        bases,
      }),
    [facePlan, faceConfig, missionName, wpml, sensor.type, safety, bases],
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

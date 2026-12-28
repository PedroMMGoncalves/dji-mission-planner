/**
 * O que o mapa faz com cada clique, conforme a ferramenta activa (área,
 * base, linha de base da face, eixo do corredor, POI da órbita, pontos de
 * inspecção), o duplo clique que conclui o desenho, o teclado nos desenhos
 * (Backspace, Delete, Ctrl+Z e Esc) e a troca de separador. As medidas do
 * desenho e o que nele se escreve estão em useDraftEntry.
 */
import { useCallback, useEffect } from 'react'
import { addBase } from '../mission/bases.js'
import { draftShapeOf } from '../mission/drawMeasure.js'
import { MAP_CLICK_MODES } from '../mission/mapModes.js'
import { useAltKey } from './useAltKey.js'
import { catchOf, useDraftEntry } from './useDraftEntry.js'
import { NO_GUARD } from './useFlownGuard.js'
import { useRuler } from './useRuler.js'

export function useMapInteractions({
  basesState,
  corridor,
  orbit,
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
  // a pergunta antes de pôr voos feitos por voar (useFlownGuard)
  guard = NO_GUARD,
}) {
  const { rawParams, setParams } = areaParams
  const { bases, setBases, setSelectedBaseId } = basesState
  const { handleFinishCorridor } = corridor
  const { setOrbitConfig, setOrbitParam } = orbit
  const { handleFinishFace, setFaceParam } = face
  const { addInspectPoint } = inspect
  const { handleAreaClick, pushHistory, handleFinishDraw, zones } = geom
  const { enableCircular } = circular

  // o duplo clique no mapa conclui o desenho activo (área, baseline ou eixo)
  const handleFinishAny = useCallback(() => {
    if (mode === 'face') handleFinishFace()
    else if (mode === 'corridor') handleFinishCorridor()
    else handleFinishDraw()
  }, [mode, handleFinishFace, handleFinishCorridor, handleFinishDraw])

  const drawing = draftShapeOf(mode) != null
  // as medidas do desenho: a distância e o azimute escritos, os ângulos de 45°
  const draftEntry = useDraftEntry({
    mode,
    zone: zones.drawingZone ? zones.zoneTool : null,
    draftVertices,
    setDraftVertices,
    setRadius: (radiusM) => zones.setZoneSize({ radiusM }),
    finishCircle: zones.finishCircle,
    finishRect: geom.rect.finish,
    onFinish: handleFinishAny,
  })
  const { resolveClick, store } = draftEntry
  // a régua, e o Alt que solta o cursor dos vértices e lados
  const ruler = useRuler({ mode, setMode })
  const measure = ruler.click
  useAltKey({ store, active: drawing || ruler.active })

  const handleMapClick = useCallback(
    (clicked) => {
      if (mode === 'ruler') {
        measure(catchOf(store.get(), clicked)?.point ?? clicked)
        return
      }
      const lonlat = resolveClick(clicked)
      if (!lonlat) return
      if (handleAreaClick(lonlat)) return
      if (mode === 'base' || mode === 'takeoff') {
        // "Marcar base" acrescenta uma base (A, B, C...) e selecciona-a; a
        // descolagem marcada pelo guia (Face e Órbita, #167) é logo a escolhida
        const res = addBase(bases, lonlat)
        const go = () => {
          if (res.base) pushHistory()
          setBases(res.bases)
          if (res.base) setSelectedBaseId(res.base.id)
          if (res.base && mode === 'takeoff')
            (missionMode === 'face' ? setFaceParam : setOrbitParam)('takeoffBaseId', res.base.id)
          setMode('idle')
        }
        guard.ask({ bases: res.bases }, go, { what: 'baseAdd' })
      } else if (mode === 'face' || mode === 'corridor') {
        setDraftVertices((d) => [...d, lonlat])
      } else if (mode === 'orbit') {
        setOrbitConfig((c) => ({ ...c, poi: lonlat }))
        setMode('idle')
      } else if (mode === 'inspect') {
        addInspectPoint(lonlat)
      } else if (mode === 'magcal') {
        // o centro do voo de calibração do magnetómetro (um passo do Ctrl+Z,
        // que sem ele desfazia a área, #145)
        const params = {
          magCalibration: true,
          magCalPlaced: true,
          magCalLon: lonlat[0],
          magCalLat: lonlat[1],
          // o primeiro ponto de uma área começa pela base; mudá-lo guarda a escolha
          magCalFromPoint: Boolean(rawParams.magCalPlaced && rawParams.magCalFromPoint),
        }
        const go = () => {
          pushHistory()
          setParams((p) => ({ ...p, ...params }))
          setMode('idle')
        }
        guard.ask({ params }, go, { what: 'calibration' })
      }
    },
    [
      mode,
      resolveClick,
      measure,
      store,
      handleAreaClick,
      addInspectPoint,
      setOrbitConfig,
      missionMode,
      setFaceParam,
      setOrbitParam,
      bases,
      pushHistory,
      setBases,
      setSelectedBaseId,
      setMode,
      setDraftVertices,
      setParams,
      rawParams.magCalPlaced,
      rawParams.magCalFromPoint,
      guard,
    ],
  )

  /* ---------------------- Interacções comuns -------------------------- */
  const changeMissionMode = useCallback(
    (m) => {
      setMissionMode(m)
      setMode('idle')
      setDraftVertices([])
      // abrir o separador circular é escolher essa missão: passa a existir
      if (m === 'circular') enableCircular()
    },
    [enableCircular, setMissionMode, setMode, setDraftVertices],
  )

  const removeLastDraftVertex = useCallback(() => {
    setDraftVertices((d) => d.slice(0, -1))
  }, [setDraftVertices])

  // Teclado nos desenhos (polígono, rectângulo, linha de base, eixo): Backspace/Delete
  // ou Ctrl+Z anulam o último ponto (o Ctrl+Z das edições da área fica de
  // fora enquanto se desenha), Escape cancela o desenho (ignorado quando o
  // foco está num input)
  useEffect(() => {
    if (!drawing) return
    const onKey = (e) => {
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      const undo = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey
      if (e.key === 'Backspace' || e.key === 'Delete' || undo) {
        e.preventDefault()
        removeLastDraftVertex()
      } else if (e.key === 'Escape') {
        setMode('idle')
        setDraftVertices([])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawing, removeLastDraftVertex, setMode, setDraftVertices])

  // Esc larga qualquer outra ferramenta de clicar no mapa: calibração (#145), base,
  // descolagem, POI (#167), pontos de inspecção, rectângulo e quadrado pelo centro. A régua
  // tem o seu (useRuler): o primeiro apaga a medida
  useEffect(() => {
    if (drawing || mode === 'ruler' || !MAP_CLICK_MODES.has(mode)) return
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const el = /** @type {HTMLElement} */ (e.target)
      if (el?.closest?.('input, select, textarea, [role="menu"]')) return
      // uma janela por cima fecha-se primeiro
      if (document.querySelector('[aria-modal="true"]')) return
      setMode('idle')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawing, mode, setMode])

  return {
    handleMapClick,
    changeMissionMode,
    handleFinishAny,
    removeLastDraftVertex,
    draftEntry,
    ruler,
  }
}

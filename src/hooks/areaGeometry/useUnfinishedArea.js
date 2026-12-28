// Modo área, a geometria: um desenho novo apaga a área que lá está logo ao começar. Se se
// larga por acabar (o Esc, o mesmo botão outra vez, outra ferramenta, outro separador), a
// área volta, e o histórico fica como estava: cancelar não é um passo do Ctrl+Z.
import { useCallback, useEffect, useRef } from 'react'

/** Os modos em que se desenha a área. */
const AREA_DRAWING = ['draw', 'rect', 'anchor']

/**
 * @typedef {object} Unfinished
 * @property {any[]} stack o histórico de antes
 * @property {any[]} redo o que havia por refazer
 * @property {any} settingsStep
 *
 * @param {{
 *   mode: string, setMode: Function, setDraftVertices: Function,
 *   editHistoryRef: {current: any[]}, redoRef: {current: any[]},
 *   settingsStep: any, setSettingsStep: Function,
 *   undoEdit: () => void, showRedo: () => void,
 * }} o
 */
export function useUnfinishedArea({
  mode,
  setMode,
  setDraftVertices,
  editHistoryRef,
  redoRef,
  settingsStep,
  setSettingsStep,
  undoEdit,
  showRedo,
}) {
  const before = useRef(/** @type {Unfinished|null} */ (null))
  const settingsRef = useRef(settingsStep)
  useEffect(() => {
    settingsRef.current = settingsStep
  }, [settingsStep])

  /** Vai apagar-se a área para um desenho novo; a meio de outro, vale o primeiro. */
  const begin = useCallback(() => {
    before.current ??= {
      stack: [...editHistoryRef.current],
      redo: [...redoRef.current],
      settingsStep: settingsRef.current,
    }
  }, [editHistoryRef, redoRef])
  /** O desenho acabou, ou outra área tomou o lugar da que lá estava. */
  const finished = useCallback(() => {
    before.current = null
  }, [])

  useEffect(() => {
    const was = before.current
    if (!was || AREA_DRAWING.includes(mode)) return
    before.current = null
    // o passo do desenho é o de cima, a não ser que o próprio Ctrl+Z já o tenha desfeito
    const top = editHistoryRef.current[editHistoryRef.current.length - 1]
    if (top?.coalesce !== 'desenho') return
    undoEdit()
    editHistoryRef.current = was.stack
    redoRef.current = was.redo
    setSettingsStep(was.settingsStep)
    showRedo()
    // a ferramenta que o largou fica
    setMode(mode)
    setDraftVertices([])
  }, [
    mode,
    setMode,
    setDraftVertices,
    editHistoryRef,
    redoRef,
    setSettingsStep,
    undoEdit,
    showRedo,
  ])

  const capture = () => before.current
  const restore = useCallback((/** @type {Unfinished|null} */ was) => {
    before.current = was
  }, [])
  return { begin, finished, capture, restore }
}

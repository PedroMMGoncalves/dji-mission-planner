// Modo área, a geometria: o rectângulo pela linha de base e a profundidade (#280), que é o
// de omissão, ou pelo centro. As contas estão em mission/rectFromBaseline.js.
import { useCallback, useState } from 'react'
import { rectFromBaseline } from '../../mission/rectFromBaseline.js'

/** @typedef {'baseline'|'centre'} RectWay */

/**
 * @param {{
 *   draftVertices: number[][], startDraw: () => void, startAnchor: (shape: string) => void,
 *   setMode: Function, setDraftVertices: Function, setAnchor: Function,
 *   pushHistory: (coalesce?: string|null) => void, closeStep: () => void,
 * }} o
 */
export function useRect({
  draftVertices,
  startDraw,
  startAnchor,
  setMode,
  setDraftVertices,
  setAnchor,
  pushHistory,
  closeStep,
}) {
  // a maneira escolhida vale até se fechar a página
  const [way, setWay] = useState(/** @type {RectWay} */ ('baseline'))

  const begin = useCallback(
    (/** @type {RectWay} */ by) => {
      if (by === 'centre') {
        startAnchor('rect')
        return
      }
      // o que se apaga e o passo do Ctrl+Z são os de um desenho novo
      startDraw()
      setMode('rect')
    },
    [startAnchor, startDraw, setMode],
  )
  /** Muda a maneira, e recomeça com ela. */
  const choose = useCallback(
    (/** @type {RectWay} */ by) => {
      setWay(by)
      begin(by)
    },
    [begin],
  )

  /** Conclui: a área fica a da âncora, com uma só célula, para ser a que se desenhou. */
  const finish = useCallback(
    (depthM) => {
      const [a, b] = draftVertices
      pushHistory('desenho')
      closeStep()
      const rect = rectFromBaseline(a, b, depthM)
      setAnchor((now) => ({ ...now, ...rect, shape: 'rect', cols: 1, rows: 1 }))
      setMode('idle')
      setDraftVertices([])
    },
    [draftVertices, pushHistory, closeStep, setAnchor, setMode, setDraftVertices],
  )

  return { way, start: () => begin(way), choose, finish }
}

// Modo área, a geometria: o rectângulo pela linha de base e a profundidade (#280), que é o
// de omissão, ou pelo centro. As contas estão em mission/rectFromBaseline.js.
import { useCallback, useState } from 'react'
import { rectFromBaseline } from '../../mission/rectFromBaseline.js'

/** @typedef {'baseline'|'centre'} RectWay */

/**
 * @param {{
 *   draftVertices: number[][], redrawArea: () => void, placeAnchor: (shape: string) => void,
 *   guard: {ask: (change: any, go: () => void) => void},
 *   setMode: Function, setDraftVertices: Function, setAnchor: Function,
 *   pushHistory: (coalesce?: string|null) => void, closeStep: () => void,
 * }} o
 */
export function useRect({
  draftVertices,
  redrawArea,
  placeAnchor,
  guard,
  setMode,
  setDraftVertices,
  setAnchor,
  pushHistory,
  closeStep,
}) {
  // a maneira escolhida vale até se fechar a página
  const [way, setWay] = useState(/** @type {RectWay} */ ('baseline'))

  /** Começa com esta maneira; com voos feitos na área de agora, pergunta antes (#279). */
  const choose = useCallback(
    (/** @type {RectWay} */ by) =>
      guard.ask({ ring: null }, () => {
        setWay(by)
        if (by === 'centre') {
          placeAnchor('rect')
          return
        }
        // o que se apaga e o passo do Ctrl+Z são os de um desenho novo
        redrawArea()
        setMode('rect')
      }),
    [guard, placeAnchor, redrawArea, setMode],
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

  return { way, start: () => choose(way), choose, finish }
}

// Modo área, a geometria: o rectângulo pela linha de base e a profundidade (#280), que é o
// de omissão, ou pelo centro. As contas estão em mission/rectFromBaseline.js.
import { useCallback, useState } from 'react'
import { rectFromBaseline } from '../../mission/rectFromBaseline.js'

/** @typedef {'baseline'|'centre'} RectWay */

/**
 * @param {{
 *   mode: string, anchor: Record<string, any>, anchorShape: string,
 *   draftVertices: number[][], redrawArea: (tool: string) => void,
 *   placeAnchor: (shape: string) => void,
 *   putDrawn: (change: any, put: () => void) => void,
 *   setMode: Function, setDraftVertices: Function, setAnchor: Function,
 * }} o `putDrawn`: a área nova toma o lugar da de antes, com a pergunta (useRedraw)
 */
export function useRect({
  mode,
  anchor,
  anchorShape,
  draftVertices,
  redrawArea,
  placeAnchor,
  putDrawn,
  setMode,
  setDraftVertices,
  setAnchor,
}) {
  // a maneira escolhida vale até se fechar a página
  const [way, setWay] = useState(/** @type {RectWay} */ ('baseline'))

  /** Começa com esta maneira. */
  const choose = useCallback(
    (/** @type {RectWay} */ by) => {
      setWay(by)
      if (by === 'centre') placeAnchor('rect')
      else redrawArea('rect')
    },
    [placeAnchor, redrawArea],
  )

  /** Conclui: a área fica a da âncora, com uma só célula, para ser a que se desenhou. */
  const finish = useCallback(
    (depthM) => {
      const [a, b] = draftVertices
      const next = { ...anchor, ...rectFromBaseline(a, b, depthM), shape: 'rect', cols: 1, rows: 1 }
      putDrawn({ anchor: next }, () => {
        setAnchor(next)
        setMode('idle')
        setDraftVertices([])
      })
    },
    [draftVertices, anchor, putDrawn, setAnchor, setMode, setDraftVertices],
  )

  /** «Rectângulo»; outra vez, larga a ferramenta: a área que já se pôs fica. */
  const start = () => {
    if (mode === 'rect' || (mode === 'anchor' && anchorShape === 'rect')) setMode('idle')
    else choose(way)
  }

  return { way, start, choose, finish }
}

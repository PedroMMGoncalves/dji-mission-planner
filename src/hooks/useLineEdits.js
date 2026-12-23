/**
 * As linhas do Corredor (o eixo) e da Face (o pé) no Ctrl+Z (#170): desenhar,
 * importar e limpar são passos do histórico da área (useAreaGeometry), que já
 * leva as bases. Os hooks das linhas correm antes do da área: `pushHistory`
 * chega-lhes por aqui, ligado (`connect`) quando ela existe. Também leva ao
 * mapa a linha importada, para a enquadrar.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export function useLineEdits() {
  const pushRef = useRef(/** @type {(() => void)|null} */ (null))
  const pushHistory = useCallback(() => pushRef.current?.(), [])
  const connect = useCallback((push) => {
    pushRef.current = push
  }, [])
  // a última linha importada e o separador dela: um objecto novo por importação
  const [lineFit, setLineFit] = useState(
    /** @type {{mode: string, line: number[][]}|null} */ (null),
  )
  const fitLine = useCallback((mode, line) => setLineFit({ mode, line }), [])
  // estável, para os hooks das linhas; `lineFit` à parte
  const edits = useMemo(() => ({ pushHistory, fitLine }), [pushHistory, fitLine])
  return { edits, connect, lineFit }
}

/** O estado de fora da área que cada passo do Ctrl+Z guarda: as bases e as duas linhas. */
export function useEditHistory({ basesHistory, corridor, face }) {
  const { centreline } = corridor.corridorConfig
  const { baseline, side, sideToConfirm } = face.faceConfig
  const { restoreAxis } = corridor
  const { restoreBaseline } = face
  const now = useMemo(
    () => ({
      axis: centreline,
      foot: { baseline, side, sideToConfirm },
      restoreAxis,
      restoreBaseline,
    }),
    [centreline, baseline, side, sideToConfirm, restoreAxis, restoreBaseline],
  )
  const linesRef = useRef(now)
  useEffect(() => {
    linesRef.current = now
  }, [now])
  return useMemo(
    () => ({
      capture: () => {
        const { axis, foot } = linesRef.current
        return { bases: basesHistory.capture(), axis, foot }
      },
      restore: (snap) => {
        basesHistory.restore(snap.bases)
        linesRef.current.restoreAxis(snap.axis)
        linesRef.current.restoreBaseline(snap.foot)
      },
    }),
    [basesHistory],
  )
}

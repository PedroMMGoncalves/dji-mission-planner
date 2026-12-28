// Modo área, a geometria: desenhar outra área com uma já no mapa. O desenho por acabar é só
// da sessão: a área de antes fica no projecto (gravação, exportações, plano e histórico) até
// ele se concluir. Largá-lo não muda nada, e recarregar a página também não a perde.
import { useCallback, useState } from 'react'

/**
 * @typedef {typeof import('../../mission/defaults.js').DEFAULT_ANCHOR & {center: any}} Anchor
 * @param {{
 *   mode: string, anchor: Anchor, drawingZone: boolean,
 *   guard: {ask: Function}, pushHistory: (coalesce?: string|null) => void,
 *   closeStep: () => void, dropCalibration: () => void,
 *   setMarks: (marks: number[]) => void, setImportParts: Function,
 *   onEdit: (kind: 'done') => void,
 * }} o `anchor`: a da área que está no mapa
 */
export function useRedraw({
  mode,
  anchor,
  drawingZone,
  guard,
  pushHistory,
  closeStep,
  dropCalibration,
  setMarks,
  setImportParts,
  onEdit,
}) {
  // o rectângulo ou o quadrado pelo centro, antes do clique que o põe: as medidas são as
  // da forma seguinte, e não as da área que está no mapa
  const [form, setForm] = useState(/** @type {Anchor|null} */ (null))
  // conta as áreas acabadas de desenhar: o mapa mostra-as inteiras (MapView)
  const [doneKey, setDoneKey] = useState(0)
  const placing = mode === 'anchor' ? form : null
  /** Há um desenho da área por acabar (`placed` à parte: posta, a forma já é a área). */
  const redrawing = (mode === 'draw' && !drawingZone) || mode === 'rect' || Boolean(placing)

  /**
   * O desenho acabou: a área nova toma o lugar da que lá estava, num só passo do Ctrl+Z, que
   * a traz de volta. Com voos feitos que se percam, pergunta antes; `cancel`: o que se segue
   * se a resposta for não (o desenho fica por acabar).
   */
  const replaceArea = useCallback(
    (
      /** @type {import('../../mission/flownLoss.js').AreaChange} */ change,
      /** @type {() => void} */ put,
      /** @type {(() => void)|undefined} */ cancel = undefined,
    ) =>
      guard.ask(
        { ...change, noFlyZones: [] },
        () => {
          pushHistory('desenho')
          closeStep()
          dropCalibration()
          setMarks([]) // as marcas saem com as zonas: passavam para as da área seguinte
          setImportParts(null)
          put()
          setDoneKey((k) => k + 1)
          onEdit('done')
        },
        { cancel },
      ),
    [guard, pushHistory, closeStep, dropCalibration, setMarks, setImportParts, onEdit],
  )

  return { form: placing ?? anchor, placing, setForm, redrawing, replaceArea, doneKey }
}

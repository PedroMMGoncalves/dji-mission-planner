/**
 * A escrita e os cursores com voos marcados feitos (#279): enquanto se escreve ou se
 * arrasta, a mudança espera pelo fim — sair do campo, Enter ou largar — para a pergunta
 * ser uma só, e com o valor inteiro (useFlownGuard). Sem voos feitos, ou num campo que
 * não os toca, nada espera.
 */
import { createContext, useContext, useMemo, useRef } from 'react'

/** @typedef {{hold: (apply: () => void) => boolean,
 *   commit: (el: HTMLElement|null, apply: () => void, done?: () => void) => void}} Fields
 *   `done`: a mudança fez-se, ou respondeu-se à pergunta dela */

export const EditGestureContext = createContext(
  /** @type {Fields} */ ({
    hold: (apply) => {
      apply()
      return false
    },
    commit: (_el, apply, done) => {
      apply()
      done?.()
    },
  }),
)

export const useEditGesture = () => useContext(EditGestureContext)

/** Um campo que aplica cada tecla: `during` a cada uma, `end` ao sair dele ou com Enter. */
export function useHeldEdit() {
  const fields = useEditGesture()
  const waiting = useRef(/** @type {(() => void)|null} */ (null))
  return useMemo(
    () => ({
      during: (/** @type {() => void} */ apply) => {
        waiting.current = fields.hold(apply) ? apply : null
      },
      /** O que se escreveu já não é um valor: não há nada à espera. */
      drop: () => {
        waiting.current = null
      },
      end: (/** @type {HTMLElement|null} */ el) => {
        const apply = waiting.current
        waiting.current = null
        if (apply) fields.commit(el, apply)
      },
    }),
    [fields],
  )
}

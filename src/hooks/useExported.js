/**
 * A última exportação da missão inteira que saiu, para os «Primeiros passos»
 * (#162, #167): vale enquanto a missão der o mesmo ficheiro. Vive na sessão:
 * a aplicação não sabe o que se exportou antes de fechar a página.
 */
import { useCallback, useState } from 'react'

/**
 * @param {(arg?: any) => string|null} signatureOf o que a exportação
 *   escreveria, num texto só, ou null sem missão exportável; memorizada, e
 *   só muda quando a missão muda. `arg` é o que se dá ao exportar (a
 *   descolagem, na Face e na Órbita)
 * @returns {{isExported: (arg?: any) => boolean, markExported: (arg?: any) => void}}
 */
export function useExported(signatureOf) {
  const [last, setLast] = useState(
    /** @type {{of: Function, arg: any, signature: string|null}|null} */ (null),
  )
  const isExported = useCallback(
    (arg = null) =>
      last?.signature != null &&
      ((last.of === signatureOf && last.arg === arg) || last.signature === signatureOf(arg)),
    [last, signatureOf],
  )
  const markExported = useCallback(
    (arg = null) => setLast({ of: signatureOf, arg, signature: signatureOf(arg) }),
    [signatureOf],
  )
  return { isExported, markExported }
}

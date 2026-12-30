/**
 * Importar uma linha de um ficheiro (#170), no Corredor e na Face: a leitura
 * (utils/importLine.js), a escolha do sistema de coordenadas quando falta, os
 * erros com código e o que o operador tem de saber da linha usada. A linha
 * só muda quando a leitura corre bem (`onLine`); um erro deixa a que estava.
 */
import { useCallback, useRef, useState } from 'react'
import { errorInfo } from '../utils/appError.js'
import { skippedNote } from '../utils/archive.js'
import { CRS_OPTIONS, crsNote, crsOfCode } from '../utils/crs.js'
import { parseLineFile, pickLine } from '../utils/importLine.js'
import { swapLonLat } from '../mission/importCheck.js'
import { NO_IMPORT_CHECK } from './useImportCheck.js'

/** @typedef {{key: string, vars: Record<string, any>}} LineNote */

/**
 * `pending`: um ficheiro à espera do sistema; `notes`: linhas de fora e simplificação.
 * @type {{pending: {lines: number[][][], filename: string, crsHint: string|null, skipped?: string[]}|null,
 *   error: import('../utils/appError.js').ErrorInfo|null, notes: LineNote[]}}
 */
const EMPTY = { pending: null, error: null, notes: [] }

/**
 * @param {(line: number[][], done: () => void) => void} onLine recebe a linha, em WGS84, e chama
 *   `done` se a usar (pode perguntar antes)
 * @param {{ask: Function}} [importCheck] a pergunta antes de uma linha que não pareça certa
 */
export function useLineImport(onLine, importCheck = NO_IMPORT_CHECK) {
  const [status, setStatus] = useState(EMPTY)
  // só conta o último pedido: um desenho, uma limpeza ou um projecto aberto
  // a meio de uma leitura ficam por cima dela
  const request = useRef(0)

  const reset = useCallback(() => {
    request.current += 1
    setStatus(EMPTY)
  }, [])

  const fail = useCallback((err) => {
    const info = errorInfo(err)
    setStatus({
      ...EMPTY,
      error: info.code
        ? info
        : { ...info, code: 'import.read-failed', params: { d: info.message } },
    })
  }, [])

  const take = useCallback(
    (lines, crs = null, projDef = null, skipped = undefined) => {
      const { line, discarded, simplified } = pickLine(lines, projDef)
      const notes = []
      if (discarded > 0) notes.push({ key: 'li.discarded', vars: { n: discarded } })
      if (simplified) notes.push({ key: 'li.simplified', vars: simplified })
      const from = crsNote(crs)
      if (from) notes.push(from)
      const unread = skippedNote(skipped)
      if (unread) notes.push(unread)
      importCheck.ask(line, { line: true }, (/** @type {boolean} */ swap) => {
        onLine(swap ? swapLonLat(line) : line, () => setStatus({ ...EMPTY, notes }))
      })
    },
    [onLine, importCheck],
  )

  const importFile = useCallback(
    async (file) => {
      if (!file) return
      reset()
      const mine = request.current
      try {
        const { lines, needsCrs, crsHint, crs, skipped } = await parseLineFile(file)
        if (mine !== request.current) return
        if (needsCrs)
          setStatus({
            ...EMPTY,
            pending: { lines, filename: file.name, crsHint: crsHint ?? null, skipped },
          })
        else take(lines, crs, null, skipped)
      } catch (err) {
        if (mine === request.current) fail(err)
      }
    },
    [reset, take, fail],
  )

  const chooseCrs = useCallback(
    (code) => {
      const crs = CRS_OPTIONS.find((c) => c.code === code)
      if (!status.pending || !crs) return
      try {
        const { lines, skipped } = status.pending
        take(lines, crsOfCode(Number(code.replace('EPSG:', ''))), crs.def, skipped)
      } catch (err) {
        fail(err)
      }
    },
    [status.pending, take, fail],
  )

  return { ...status, importFile, chooseCrs, reset }
}

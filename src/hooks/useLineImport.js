/**
 * Importar uma linha de um ficheiro (#170), no Corredor e na Face: a leitura
 * (utils/importLine.js), a escolha do sistema de coordenadas quando falta, os
 * erros com código e o que o operador tem de saber da linha usada. A linha
 * só muda quando a leitura corre bem (`onLine`); um erro deixa a que estava.
 */
import { useCallback, useRef, useState } from 'react'
import { errorInfo } from '../utils/appError.js'
import { CRS_OPTIONS } from '../utils/importArea.js'
import { parseLineFile, pickLine } from '../utils/importLine.js'

/** @typedef {{key: string, vars: Record<string, any>}} LineNote */

/**
 * `pending`: um ficheiro à espera do sistema; `notes`: linhas de fora e simplificação.
 * @type {{pending: {lines: number[][][], filename: string, crsHint: string|null}|null,
 *   error: import('../utils/appError.js').ErrorInfo|null, notes: LineNote[]}}
 */
const EMPTY = { pending: null, error: null, notes: [] }

/** @param {(line: number[][]) => void} onLine recebe a linha, em WGS84 */
export function useLineImport(onLine) {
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
    (lines, projDef = null) => {
      const { line, discarded, simplified } = pickLine(lines, projDef)
      onLine(line)
      const notes = []
      if (discarded > 0) notes.push({ key: 'li.discarded', vars: { n: discarded } })
      if (simplified) notes.push({ key: 'li.simplified', vars: simplified })
      setStatus({ ...EMPTY, notes })
    },
    [onLine],
  )

  const importFile = useCallback(
    async (file) => {
      if (!file) return
      reset()
      const mine = request.current
      try {
        const { lines, needsCrs, crsHint } = await parseLineFile(file)
        if (mine !== request.current) return
        if (needsCrs)
          setStatus({ ...EMPTY, pending: { lines, filename: file.name, crsHint: crsHint ?? null } })
        else take(lines)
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
        take(status.pending.lines, crs.def)
      } catch (err) {
        fail(err)
      }
    },
    [status.pending, take, fail],
  )

  return { ...status, importFile, chooseCrs, reset }
}

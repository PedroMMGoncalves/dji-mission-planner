/**
 * As exportações da aplicação, uma de cada vez: um segundo toque enquanto um ZIP se faz, ou
 * logo a seguir, descarregava outra vez o mesmo ficheiro.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { EXPORT_PAUSE_MS } from '../mission/limits/interface.js'
import { exportSafely } from './runExport.js'

/**
 * @param {(e: {code: string, detail: string}|null) => void} setExportError
 * @returns {{runExport: (fn: () => any) => Promise<boolean>, exporting: boolean}} `runExport`
 *   devolve se correu bem; `exporting` fica até um segundo depois de acabar
 */
export function useExport(setExportError) {
  const [exporting, setExporting] = useState(false)
  const busy = useRef(false)
  const timer = useRef(/** @type {any} */ (null))
  useEffect(() => () => clearTimeout(timer.current), [])
  const runExport = useCallback(
    async (/** @type {() => any} */ fn) => {
      if (busy.current) return false
      busy.current = true
      clearTimeout(timer.current)
      setExporting(true)
      try {
        return await exportSafely({ fn, setExportError })
      } finally {
        busy.current = false
        timer.current = setTimeout(() => setExporting(false), EXPORT_PAUSE_MS)
      }
    },
    [setExportError],
  )
  return { runExport, exporting }
}

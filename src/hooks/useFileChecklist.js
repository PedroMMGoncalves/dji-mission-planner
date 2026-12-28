/**
 * A checklist de campo e o registo de voos que um ficheiro de projecto traz
 * («Abrir projecto»): junta-se ao que o browser tem para a mesma missão
 * (mission/fieldLog.js); se os dois dizem coisas diferentes, pergunta com qual
 * ficar antes de abrir. Um ficheiro sem ela não mexe na do browser.
 */
import { useCallback, useMemo, useState } from 'react'
import { DEFAULT_MISSION_NAME } from '../mission/defaults.js'
import { fieldLogCounts, mergeFieldLogs } from '../mission/fieldLog.js'
import { checklistOf, replaceChecklist } from './useFlightLog.js'

/** @typedef {'file'|'here'|null} Choice com qual se fica; null: não abrir */
/**
 * @typedef {{name: string, file: {flights: number, items: number, savedAt: string|null},
 *   here: {flights: number, items: number, savedAt: string|null}, answer: (c: Choice) => void}} LogQuestion
 */

const said = (log) => ({ ...fieldLogCounts(log), savedAt: log?.savedAt || null })

export function useFileChecklist() {
  const [question, setQuestion] = useState(/** @type {LogQuestion|null} */ (null))
  // o que o ficheiro trouxe, para o cartão 1 o dizer
  const [brought, setBrought] = useState(/** @type {{flights: number}|null} */ (null))
  const dismiss = useCallback(() => setBrought(null), [])

  /**
   * Antes de abrir o projecto `n` de um ficheiro: false se se desistiu; se não, o que grava
   * a checklist com que se fica, e que devolve o que o desfaz.
   */
  const onFile = useCallback(async (/** @type {any} */ n) => {
    const name = n.missionName || DEFAULT_MISSION_NAME
    const here = checklistOf(name)
    const { log, conflict, changed } = mergeFieldLogs(here, n.checklist ?? null)
    /** @type {any} */
    let keep = changed ? log : null
    if (conflict) {
      const choice = await new Promise((/** @type {(c: Choice) => void} */ resolve) =>
        setQuestion({ name, file: said(n.checklist), here: said(here), answer: resolve }),
      )
      setQuestion(null)
      if (!choice) return false
      keep = choice === 'file' ? n.checklist : null
    }
    return () => {
      setBrought(keep ? { flights: fieldLogCounts(keep).flights } : null)
      if (!keep) return () => {}
      const savedAt = keep.savedAt ?? new Date().toISOString().slice(0, 10)
      return replaceChecklist(name, { ...keep, missionName: name, savedAt })
    }
  }, [])

  return useMemo(
    () => ({ question, brought, setBrought, dismiss, onFile }),
    [question, brought, dismiss, onFile],
  )
}

/**
 * Mudar o nome da missão com a checklist já preenchida. A checklist e o registo de voos
 * guardam-se pelo nome: com outro nome a página abria vazia, sem se dizer, quando ainda não
 * havia nenhum voo feito. Pergunta-se se vão para o nome novo; a do nome antigo nunca se apaga.
 */
import { fieldLogCounts, fieldLogMark } from '../mission/fieldLog.js'
import { checklistOf, replaceChecklist } from './useFlightLog.js'

const keyName = (/** @type {string} */ name) => name.trim().normalize('NFC')

/**
 * @typedef {{from: string, to: string, flights: number, items: number, taken: boolean}} Rename
 *   `flights` e `items`: o que a checklist tem feito; `taken`: o nome novo já tem a dele
 */

/**
 * O que há a perguntar ao passar de um nome para outro; null se nada fica para trás.
 * @param {string} from
 * @param {string} to
 * @returns {Rename|null}
 */
export function renameOf(from, to) {
  if (keyName(from) === keyName(to)) return null
  const log = checklistOf(from)
  const mark = fieldLogMark(log)
  const there = fieldLogMark(checklistOf(to))
  if (mark === '' || mark === there) return null
  return { from, to, ...fieldLogCounts(log), taken: there !== '' }
}

/**
 * Leva uma cópia da checklist para o nome novo, salvo se ele já tem a dele. Devolve o que a
 * desfaz.
 * @param {string} from
 * @param {string} to
 * @returns {() => void}
 */
export function carryChecklist(from, to) {
  const log = checklistOf(from)
  if (!log || renameOf(from, to)?.taken !== false) return () => {}
  const typed = log.missao?.missao
  const missao =
    typed === undefined || keyName(String(typed)) === keyName(from)
      ? { ...log.missao, missao: to }
      : log.missao
  return replaceChecklist(to, { ...log, missionName: to, missao })
}

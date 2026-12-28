/**
 * O registo de voos da checklist de campo da missão, lido e escrito pela
 * operação do dia: um voo está feito quando o seu bloco tem uma linha com a
 * «Hora fim» (src/mission/dayPlan.js e flownBlock.js). Lê-se da mesma chave do armazenamento do browser
 * que a checklist (checklistStorageKey), a cada render — a checklist e o
 * planeador nunca estão abertos ao mesmo tempo, e ao voltar dela o painel
 * lê o que ela gravou —, e de outro separador (o evento «storage»). Sem
 * armazenamento (modo privado, quota), as marcas ficam só nesta sessão.
 */
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { flightLogRows } from '../data/checklist.js'
import {
  checklistKeys,
  checklistStorageKey,
  keptChecklist,
  parseStored,
  storedChecklist,
} from '../data/checklistStore.js'
import { clockText, markFlightDone, unmarkFlight, withFlightLog } from '../mission/dayPlan.js'
import { confirmByLabel, matchFlightLog, planFlights } from '../mission/flownBlock.js'
import { browserStorage } from '../utils/browserStorage.js'

/** O evento com que esta página avisa que escreveu o registo. */
const CHANGED = 'dmp:flight-log'
/** O registo escrito quando o browser recusou o armazenamento, por chave. */
const memory = new Map()

function read(key) {
  try {
    return browserStorage()?.getItem(key) ?? null
  } catch {
    return null
  }
}
function subscribe(onChange) {
  window.addEventListener('storage', onChange)
  window.addEventListener(CHANGED, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(CHANGED, onChange)
  }
}

/** O que está gravado numa chave, ou só nesta sessão. */
const readSession = (key) => memory.get(key) ?? read(key)

/**
 * O texto da checklist de uma missão ('' sem ela): o da chave dela, ou o de
 * uma chave de versões anteriores (storedChecklist). Uma string, que o React
 * compara pelo valor.
 */
function rawOf(missionName) {
  const { text, data } = storedChecklist(missionName, readSession)
  return text ?? (data ? JSON.stringify(data) : '')
}
/** A chave da checklist de uma missão neste browser. */
const keyOf = (/** @type {string} */ missionName) => checklistStorageKey(missionName, readSession)
/** A checklist gravada de uma missão, ou null. */
export const checklistOf = (/** @type {string} */ missionName) => parseStored(rawOf(missionName))

/** O mesmo, a acompanhar o que se grava. @param {string} missionName */
export function useChecklist(missionName) {
  const snapshot = useCallback(() => rawOf(missionName), [missionName])
  const raw = useSyncExternalStore(subscribe, snapshot, () => '')
  return useMemo(() => parseStored(raw), [raw])
}

/** O registo de voos gravado de outra missão: mudar o nome passa para ele. */
export const flightRowsOf = (/** @type {string} */ missionName) => checklistOf(missionName)?.voos

/** Há checklist gravada com o nome desta missão? */
export const hasChecklist = (missionName) => rawOf(missionName) !== ''

/** O texto gravado numa chave, ou o que ficou só nesta sessão; null sem nada. */
export const checklistText = readSession

/** Há checklists que o browser recusou gravar, e que se perdem ao fechar a página? */
export const useUnsavedChecklist = () =>
  useSyncExternalStore(
    subscribe,
    () => memory.size > 0,
    () => false,
  )

/** Grava a checklist de uma missão; sem armazenamento, fica só nesta sessão. */
export const storeChecklist = (missionName, data) =>
  storeChecklistText(keyOf(missionName), JSON.stringify(data))

/** O mesmo, com a chave e o texto feitos. @param {string} key @param {string} text */
export function storeChecklistText(key, text) {
  let stored = false
  try {
    const st = browserStorage()
    if (st) {
      st.setItem(key, text)
      stored = true
    }
  } catch {
    /* quota excedida: fica só nesta sessão */
  }
  if (stored) memory.delete(key)
  else memory.set(key, text)
  window.dispatchEvent(new Event(CHANGED))
}

/**
 * Deixa a checklist de outra missão, achada numa chave de versões anteriores
 * (storedChecklist), na chave da missão dela; o que lá estava não se apaga.
 * @param {{name: string, data: any}} other
 */
export function keepOtherChecklist(other) {
  const kept = keptChecklist(other, readSession)
  if (kept) storeChecklistText(kept.key, kept.text)
}

/**
 * O mesmo, e devolve o que o desfaz: volta o que lá estava, se entretanto ninguém escreveu
 * mais nada.
 * @param {string} missionName @param {any} data
 */
export function replaceChecklist(missionName, data) {
  const key = keyOf(missionName)
  const before = readSession(key)
  storeChecklistText(key, JSON.stringify(data))
  const after = readSession(key)
  return () => {
    if (readSession(key) !== after) return
    if (before != null) storeChecklistText(key, before)
    else {
      memory.delete(key)
      try {
        browserStorage()?.removeItem(key)
      } catch {
        /* armazenamento recusado: não há nada gravado */
      }
      window.dispatchEvent(new Event(CHANGED))
    }
  }
}

/**
 * Apaga a checklist de campo gravada das missões dadas — os itens, o registo
 * de voos e as notas —, com a de uma chave antiga se for de alguma delas («Repor
 * tudo», useProjectReset); as das outras missões ficam. Devolve o que a repõe:
 * a que entretanto se tenha começado onde não havia nenhuma não se apaga.
 * @param {string[]} missionNames
 * @returns {() => void}
 */
export function clearChecklists(missionNames) {
  const keys = new Set(missionNames.flatMap((name) => checklistKeys(name, readSession)))
  const before = [...keys]
    .map((key) => ({ key, stored: read(key), session: memory.get(key) ?? null }))
    .filter((b) => b.stored != null || b.session != null)
  for (const { key } of before) {
    memory.delete(key)
    try {
      browserStorage()?.removeItem(key)
    } catch {
      /* armazenamento recusado: não há nada gravado */
    }
  }
  window.dispatchEvent(new Event(CHANGED))
  return () => {
    for (const { key, stored, session } of before) {
      if (session != null) memory.set(key, session)
      else memory.delete(key)
      if (stored == null) continue
      try {
        browserStorage()?.setItem(key, stored)
      } catch {
        // quota excedida: fica nesta sessão
        memory.set(key, session ?? stored)
      }
    }
    window.dispatchEvent(new Event(CHANGED))
  }
}

/**
 * @param {{missionName: string, blocks: any[]|null, byBlock: Record<string, any>|null}} o
 *   os blocos e a disposição dão as linhas de «Importar blocos do plano»
 * @returns {{log: {rows: any[]|undefined, plan: import('../mission/flownBlock.js').PlanFlight[],
 *   marked: number, done: Set<string>},
 *   done: Set<string>, unmatched: any[], labelOnly: any[],
 *   toggle: (label: string) => void, mark: (label: string) => void, confirm: () => void}}
 *   `unmatched` e `labelOnly`: as linhas feitas que não contam (matchFlightLog);
 *   `log`: o registo gravado e os voos do plano, de que o resto sai, e quantos estão feitos
 */
export function useFlightLog({ missionName, blocks, byBlock }) {
  const saved = useChecklist(missionName)
  const flights = useMemo(() => planFlights(blocks, byBlock), [blocks, byBlock])
  const { done, unmatched, labelOnly } = useMemo(
    () => matchFlightLog(saved?.voos, flights),
    [saved, flights],
  )

  /** Escreve o registo devolvido por `change` (a partir do que está gravado agora). */
  const write = useCallback(
    (change) => {
      const current = checklistOf(missionName)
      const rows = change(current?.voos)
      if (rows === current?.voos) return
      // a data como a checklist a grava (savedAt)
      storeChecklist(
        missionName,
        withFlightLog(current, missionName, rows, new Date().toISOString().slice(0, 10)),
      )
    },
    [missionName],
  )
  const planRows = useMemo(() => flightLogRows(blocks ?? [], byBlock), [blocks, byBlock])
  const mark = useCallback(
    (label) =>
      write((rows) => markFlightDone(rows, label, clockText(new Date()), planRows, flights)),
    [write, planRows, flights],
  )
  const toggle = useCallback(
    (label) =>
      done.has(label) ? write((rows) => unmarkFlight(rows, label, flights)) : mark(label),
    [done, write, mark, flights],
  )
  const confirm = useCallback(
    () => write((rows) => (rows ? confirmByLabel(rows, flights) : rows)),
    [write, flights],
  )
  const log = useMemo(
    () => ({ rows: saved?.voos, plan: flights, marked: done.size, done }),
    [saved, flights, done],
  )
  return { log, done, unmatched, labelOnly, toggle, mark, confirm }
}

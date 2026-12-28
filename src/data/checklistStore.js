/**
 * Onde se guarda a checklist de campo de cada missão no armazenamento do
 * browser, e o que há gravado para ela. A página (ChecklistPage) e o planeador
 * (useFlightLog) lêem e escrevem as mesmas chaves.
 */
import { fieldLogMark } from '../mission/fieldLog.js'

/** A chave antiga, sem missão (a de quem actualizou); a de cada missão acrescenta-lhe o nome. */
export const STORAGE_KEY = 'dji-mission-planner:checklist:v1'

/** O nome como se compara: sem espaços à volta e com os acentos numa só forma. */
const nameOf = (missionName) =>
  String(missionName ?? '')
    .trim()
    .normalize('NFC')

/** O nome só com letras latinas, números e hífenes, até 60: o que fazia a chave. */
const slugOf = (name) =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'missao'

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
/** O objecto de um texto gravado (null: vazio ou corrompido). */
export function parseStored(text) {
  try {
    const v = text ? JSON.parse(text) : null
    return isObject(v) ? v : null
  } catch {
    return null
  }
}

/** O nome da missão com que uma checklist se gravou ('' sem ele). */
const savedName = (g) => {
  const n = g.missionName ?? g.missao?.missao ?? ''
  return typeof n === 'string' ? nameOf(n) : ''
}

const shortKey = (name) => `${STORAGE_KEY}:${slugOf(name)}`
const fullKey = (name) => `${shortKey(name)}~${name}`

/**
 * Chave do armazenamento POR MISSÃO (M3-U5): uma só checklist para todos os
 * projectos abria a missão de hoje com a missão, a plataforma e os itens
 * críticos de outra já marcados — e é o registo que se exporta e imprime.
 *
 * Duas missões têm sempre chaves diferentes. Só com o nome simplificado, «日本»
 * e «.» davam a mesma (`missao`), como «Évora» e «evora»: um nome que a
 * simplificação muda leva-se inteiro, depois de um «~», que ela nunca tem.
 *
 * Até à 1.6.0 a chave era sempre a do nome simplificado: a de «evora» pode ter lá a
 * checklist de «Évora». Com `read` vê-se de quem ela é; se é de outra missão, fica
 * onde está, e a desta vai para a do nome inteiro.
 * @param {string} missionName
 * @param {((key: string) => string|null)|null} [read] o texto de uma chave
 */
export function checklistStorageKey(missionName, read = null) {
  const name = nameOf(missionName)
  const short = shortKey(name)
  const full = fullKey(name)
  if (slugOf(name) !== name) return full
  if (typeof read !== 'function') return short
  if (read(full) != null) return full
  const there = parseStored(read(short))
  const owner = there ? savedName(there) : ''
  return owner && owner !== name ? full : short
}

/** As chaves em que versões anteriores podem ter gravado a checklist desta missão. */
const olderKeys = (missionName, own) =>
  [shortKey(nameOf(missionName)), STORAGE_KEY].filter((k) => k !== own)

/**
 * A checklist de uma chave anterior é desta missão? Diz-o o nome gravado dentro dela. Sem
 * nome, na chave sem missão, só se não tem nada escrito: de quem é, só o operador sabe.
 */
function isOf(missionName, key, data) {
  const name = savedName(data)
  if (name) return name === nameOf(missionName)
  return key === STORAGE_KEY && fieldLogMark(data) === ''
}

/**
 * O que há gravado para uma missão. A chave dela; sem nada lá, as das versões
 * anteriores, se são desta missão; a primeira que é de outra vai em `other`, para a
 * página perguntar, salvo se essa missão já tem a sua.
 * @param {string} missionName
 * @param {(key: string) => string|null} read o texto de uma chave
 * @returns {{key: string, text: string|null, data: any|null, from: string|null,
 *   other: {key: string, name: string, data: any}|null}} `key`: a chave da missão, e `text`
 *   o que lá está; `from`: a chave anterior de onde veio `data`; `other.name`: '' se não se
 *   sabe de quem é
 */
export function storedChecklist(missionName, read) {
  const key = checklistStorageKey(missionName, read)
  const text = read(key)
  const own = parseStored(text)
  if (own) return { key, text, data: own, from: null, other: null }
  let other = null
  for (const older of olderKeys(missionName, key)) {
    const data = parseStored(read(older))
    if (!data) continue
    if (isOf(missionName, older, data)) return { key, text, data, from: older, other: null }
    if (other) continue
    const name = savedName(data) || older.slice(STORAGE_KEY.length + 1)
    const its = name ? checklistStorageKey(name, read) : older
    if (its === older || !parseStored(read(its))) other = { key: older, name, data }
  }
  return { key, text, data: null, from: null, other }
}

/**
 * As chaves com a checklist de uma missão: a dela e, se forem dela, as das
 * versões anteriores.
 * @param {string} missionName
 * @param {(key: string) => string|null} read
 */
export function checklistKeys(missionName, read) {
  const own = checklistStorageKey(missionName, read)
  const older = olderKeys(missionName, own).filter((k) => {
    const data = parseStored(read(k))
    return data && isOf(missionName, k, data)
  })
  return [own, ...older]
}

/**
 * Onde fica a checklist de outra missão, achada numa chave anterior: na da missão dela.
 * null se não se sabe de quem é, ou se essa missão já tem a sua.
 * @param {{name: string, data: any}} other
 * @param {(key: string) => string|null} read
 * @returns {{key: string, text: string}|null}
 */
export function keptChecklist({ name, data }, read) {
  if (!name) return null
  const key = checklistStorageKey(name, read)
  return read(key) == null ? { key, text: JSON.stringify({ ...data, missionName: name }) } : null
}

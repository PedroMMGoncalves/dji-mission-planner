/**
 * Onde se guarda a checklist de campo de cada missão no armazenamento do
 * browser, e o que há gravado para ela. A página (ChecklistPage) e o planeador
 * (useFlightLog) lêem e escrevem as mesmas chaves.
 */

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

/**
 * Chave do armazenamento POR MISSÃO (M3-U5): uma só checklist para todos os
 * projectos abria a missão de hoje com a missão, a plataforma e os itens
 * críticos de outra já marcados — e é o registo que se exporta e imprime.
 *
 * Duas missões têm sempre chaves diferentes. Só com o nome simplificado, «日本»
 * e «.» davam a mesma (`missao`), como «Évora» e «evora»: um nome que a
 * simplificação muda leva-se inteiro, depois de um «~», que ela nunca tem.
 */
export function checklistStorageKey(missionName) {
  const name = nameOf(missionName)
  const slug = slugOf(name)
  return `${STORAGE_KEY}:${slug === name ? slug : `${slug}~${name}`}`
}

/** As chaves em que versões anteriores podem ter gravado a checklist desta missão. */
function olderKeys(missionName) {
  const old = `${STORAGE_KEY}:${slugOf(nameOf(missionName))}`
  return old === checklistStorageKey(missionName) ? [STORAGE_KEY] : [old, STORAGE_KEY]
}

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
  return typeof n === 'string' ? n : ''
}

/**
 * O que há gravado para uma missão. A chave dela; sem nada lá, as das versões
 * anteriores: servem se são desta missão (ou, na chave sem missão, se não têm
 * nome); a primeira que é de outra vai em `other`, para a página perguntar.
 * @param {string} missionName
 * @param {(key: string) => string|null} read o texto de uma chave
 * @returns {{text: string|null, data: any|null, from: string|null,
 *   other: {key: string, name: string, data: any}|null}} `text`: o da chave da
 *   missão; `from`: a chave anterior de onde veio `data`
 */
export function storedChecklist(missionName, read) {
  const text = read(checklistStorageKey(missionName))
  const own = parseStored(text)
  if (own) return { text, data: own, from: null, other: null }
  let other = null
  for (const key of olderKeys(missionName)) {
    const data = parseStored(read(key))
    if (!data) continue
    const name = savedName(data)
    const mine = name ? nameOf(name) === nameOf(missionName) : key === STORAGE_KEY
    if (mine) return { text, data, from: key, other: null }
    other ??= { key, name: name || key.slice(STORAGE_KEY.length + 1), data }
  }
  return { text, data: null, from: null, other }
}

/**
 * As chaves com a checklist de uma missão: a dela e, se forem dela, as das
 * versões anteriores.
 * @param {string} missionName
 * @param {(key: string) => string|null} read
 */
export function checklistKeys(missionName, read) {
  const own = checklistStorageKey(missionName)
  const { from } = storedChecklist(missionName, (k) => (k === own ? null : read(k)))
  return from ? [own, from] : [own]
}

/**
 * Os voos feitos que o projecto conta (`flownMarks`), para se saber quando um deixa de contar
 * sem ninguém o ter pedido: a Configuração mudou com outra missão aberta, ou o relevo já não é
 * o que era. A marca está no registo de voos (flownBlock.js); aqui guarda-se quais contavam da
 * última vez, e com que valores da Configuração se planeou. Lógica pura.
 */
import { rowEnd, rowLabel, rowMode } from './flownBlock.js'
import { EQUIPMENT_LIMITS, updateAircraftEquipment, vlosFor } from './equipment.js'
import { PROJECT_FLOWN_MARKS_MAX } from './limits/projectFile.js'
import { textMark } from '../utils/textMark.js'

/**
 * O que a Configuração dá ao corte dos voos e o projecto não guarda noutro sítio (o tempo
 * útil vai com a bateria da missão).
 * @typedef {{vlosM: number, zoneRadiusM: number, zoneMaxReliefM: number}} PlanLimits
 */
/** @typedef {{flights: string[], limits: PlanLimits}} FlownMarks `flights`: rowKey de cada linha; vazia, há voos feitos e nenhum conta */
/** @typedef {{mode: string, label: string}} NamedFlight */

/** Uma linha feita do registo: o modo, o rótulo, a hora, o bloco e o que se voou. */
export const rowKey = (/** @type {any} */ row) =>
  textMark(
    JSON.stringify([
      rowMode(row),
      rowLabel(row),
      rowEnd(row),
      row?.bloco?.id ?? null,
      row?.bloco?.contorno?.[0] ?? null,
      // o mesmo bloco voado de duas maneiras (a outra altura)
      row?.bloco?.missao ?? null,
    ]),
  )

/** As linhas feitas do registo com bloco, pela chave: só essas contam sem se confirmar. */
export const flownRowsByKey = (/** @type {any[]|null|undefined} */ rows) =>
  new Map(
    (Array.isArray(rows) ? rows : [])
      .filter((r) => rowLabel(r) && rowEnd(r) && r.bloco)
      .map((r) => [rowKey(r), r]),
  )

/** @param {any} equipment @param {string} aircraftId @returns {PlanLimits} */
export const planLimits = (equipment, aircraftId) => ({
  vlosM: vlosFor(equipment, aircraftId),
  zoneRadiusM: equipment.zoneRadiusM,
  zoneMaxReliefM: equipment.zoneMaxReliefM,
})

/** A Configuração com esses valores. @param {any} equipment @param {string} aircraftId @param {Partial<PlanLimits>} limits */
export function withLimits(equipment, aircraftId, { vlosM, ...zone }) {
  const eq = vlosM == null ? equipment : updateAircraftEquipment(equipment, aircraftId, { vlosM })
  return { ...eq, ...zone }
}

/** Os valores de `then` que são outros agora, um a um e, se forem vários, todos juntos. */
export function changedLimits(/** @type {PlanLimits} */ then, /** @type {PlanLimits} */ now) {
  const keys = /** @type {Array<keyof PlanLimits>} */ (Object.keys(now)).filter(
    (k) => then[k] !== now[k],
  )
  const pick = (/** @type {Array<keyof PlanLimits>} */ ks) =>
    /** @type {Partial<PlanLimits>} */ (Object.fromEntries(ks.map((k) => [k, then[k]])))
  return [...keys.map((k) => pick([k])), ...(keys.length > 1 ? [pick(keys)] : [])]
}

/**
 * As linhas que contavam e deixaram de contar. Uma que saiu do registo, ou se corrigiu à mão,
 * não se perdeu.
 * @param {string[]} held as que contavam
 * @param {Map<string, any>} rows flownRowsByKey
 * @param {Set<any>} counted as linhas que contam agora
 * @returns {string[]}
 */
export const lostMarks = (held, rows, counted) =>
  held.filter((k) => rows.has(k) && !counted.has(rows.get(k)))

/** Os voos dessas linhas, com o rótulo com que se marcaram. @returns {NamedFlight[]} */
export function namedFlights(/** @type {string[]} */ keys, /** @type {Map<string, any>} */ rows) {
  const out = new Map()
  for (const k of keys) {
    const row = rows.get(k)
    const f = { mode: rowMode(row), label: rowLabel(row) }
    out.set(JSON.stringify(f), f)
  }
  return [...out.values()]
}

const within = (/** @type {any} */ v, /** @type {{min: number, max: number}} */ { min, max }) =>
  Number.isFinite(v) && v >= min && v <= max

/** O campo lido de um ficheiro; null se não se lê: abre como um projecto que não o traz. */
export function normalizeFlownMarks(/** @type {any} */ v) {
  const { flights, limits } = v ?? {}
  if (!Array.isArray(flights) || flights.length > PROJECT_FLOWN_MARKS_MAX) return null
  if (!flights.every((k) => typeof k === 'string' && k.length > 0 && k.length <= 40)) return null
  const ok =
    within(limits?.vlosM, EQUIPMENT_LIMITS.vlosM) &&
    within(limits?.zoneRadiusM, EQUIPMENT_LIMITS.zoneRadiusM) &&
    within(limits?.zoneMaxReliefM, EQUIPMENT_LIMITS.zoneMaxReliefM)
  if (!ok) return null
  const { vlosM, zoneRadiusM, zoneMaxReliefM } = limits
  return /** @type {FlownMarks} */ ({
    flights: [...new Set(flights)],
    limits: { vlosM, zoneRadiusM, zoneMaxReliefM },
  })
}

/**
 * O trânsito dos modos que não contornam as zonas a não sobrevoar (corredor, circular,
 * face e órbita): de que base sai cada ficheiro que se exporta, e a que distância das
 * zonas passam a ida ao primeiro waypoint e a volta do último. A aeronave voa os dois
 * troços a direito, e eles não vêm no KMZ. Lógica pura.
 */
import { nearestBase } from './bases.js'
import { routeCrossings, routeTooClose, zonesInReach } from './noFly.js'

/**
 * Um voo que se exporta: de onde descola (null: não se sabe), e a sua rota.
 * @typedef {{base: number[]|null, waypoints: number[][]}} ModeFlight
 */

/**
 * Os voos de um modo com a base de cada um. A rota inteira conta sempre, e com ela os
 * ficheiros em que também se pode exportar (um por bloco de círculos, um por nível da
 * órbita): cada um tem a sua ida e a sua volta. Na face e na órbita vale a base de
 * descolagem escolhida; com a descolagem no chão do alvo, as alturas medem-se dali, mas é
 * da base marcada mais próxima que a aeronave sai.
 * @param {string} mode
 * @param {{waypoints: number[][]|null, bases?: any[], corridorFlights?: any[]|null,
 *   corridorBase?: any, circularBase?: any, takeoffBase?: any,
 *   files?: Array<{waypoints: number[][]}>|null}} o
 * @returns {ModeFlight[]}
 */
export function modeFlights(
  mode,
  {
    waypoints,
    bases = [],
    corridorFlights = null,
    corridorBase = null,
    circularBase = null,
    takeoffBase = null,
    files = null,
  },
) {
  if (!waypoints?.length || mode === 'area') return []
  if (mode === 'corridor' && corridorFlights?.length)
    return corridorFlights.map((f) => ({
      base: f.base?.point ?? null,
      waypoints: f.route?.waypoints ?? f.plan.waypoints,
    }))
  const base =
    mode === 'corridor'
      ? corridorBase
      : mode === 'circular'
        ? circularBase
        : (takeoffBase ?? nearestBase(bases, waypoints))
  const routes = [{ waypoints }, ...(files?.length > 1 ? files : [])]
  return routes
    .filter((r) => r.waypoints?.length > 0)
    .map((r) => ({ base: base?.point ?? null, waypoints: r.waypoints }))
}

/**
 * O que o trânsito destes voos faz às zonas. Um troço comum a dois ficheiros conta uma vez.
 * @param {{zones: any[], marginM: number}} noFly
 * @param {ModeFlight[]} flights
 * @param {number} vlosM
 * @returns {{crossings: number, near: {distM: number}|null, unknown: boolean}} `near`: o
 *   troço que passa mais perto do que se pediu, sem cruzar; `unknown`: há um voo sem base
 *   marcada, e uma zona onde ele pode chegar
 */
export function modeTransit({ zones, marginM }, flights, vlosM) {
  const legs = new Map()
  let unknown = false
  // (um buraco da área também só conta se a rota deste modo lhe chegar)
  const anywhere = zones.map((z) => ({ ...z, outside: true }))
  for (const { base, waypoints } of flights) {
    if (!base) {
      unknown ||= zonesInReach(anywhere, waypoints, vlosM)
      continue
    }
    const [first, last] = [waypoints[0], waypoints[waypoints.length - 1]]
    legs.set(`ida ${base} ${first[0]} ${first[1]}`, [base, first])
    legs.set(`volta ${base} ${last[0]} ${last[1]}`, [last, base])
  }
  let crossings = 0
  let near = null
  for (const leg of legs.values()) {
    if (routeCrossings(leg, zones).n > 0) {
      crossings += 1
      continue
    }
    const close = routeTooClose(leg, zones, marginM)
    if (close && (!near || close.distM < near.distM)) near = { distM: close.distM }
  }
  return { crossings, near, unknown }
}

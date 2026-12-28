/**
 * De que base sai cada voo do separador aberto. Com a área dividida em voos cada um tem a
 * sua (baseLayout.js); uma rota só, e os outros modos, saem todos de uma, e com várias
 * bases marcadas é preciso dizer qual: as alturas e o contorno das zonas que vão no
 * ficheiro só valem dali. Lógica pura.
 */
import { sortedBases } from './bases.js'
import { modeFlights, modeTransit } from './modeTransit.js'

/**
 * Um voo e a base de onde sai (`baseId` null: o ponto de calibração, ou nenhuma).
 * @typedef {{label: string, baseId: string|null, baseLabel: string|null}} TakeoffFlight
 */

/** O rótulo do único voo de uma base, como o do primeiro dela na área dividida: `A-1`. */
export const onlyFlightLabel = (base) => `${base.label}-1`

/**
 * O rótulo que uma só rota leva quando há mais do que uma base marcada; null com uma só,
 * que não deixa dúvida.
 * @param {any[]} bases as do projecto
 * @param {any} base aquela de onde a rota sai
 * @returns {string|null}
 */
export const labelAmong = (bases, base) =>
  bases?.length > 1 && base?.label ? onlyFlightLabel(base) : null

const planned = (plan) => Boolean(plan && !plan.error && plan.waypoints?.length)
const from = (label, base) => ({
  label: String(label),
  baseId: base?.id ?? null,
  baseLabel: base?.label ?? null,
})

/**
 * Os voos do separador aberto com a base de cada um; vazio sem plano, ou sem se saber de
 * que base saem (nenhuma marcada, ou a face e a órbita com a descolagem no chão do alvo).
 * @param {string} mode
 * @param {{plan: any, blocks?: any[]|null, byBlock?: Record<string, any>|null, refBase?: any,
 *   corridorBase?: any, circularBase?: any, circularBlocks?: any[]|null,
 *   takeoffBase?: any}} o `plan`: o do modo; `takeoffBase`: a escolhida na face ou na órbita
 * @returns {TakeoffFlight[]}
 */
export function takeoffFlights(
  mode,
  {
    plan,
    blocks = null,
    byBlock = null,
    refBase = null,
    corridorBase = null,
    circularBase = null,
    circularBlocks = null,
    takeoffBase = null,
  },
) {
  if (!planned(plan)) return []
  if (mode === 'area' && blocks?.length)
    return blocks
      .map((b) => ({ id: b.id, ...byBlock?.[b.id] }))
      .filter((b) => b.baseId)
      .sort((a, b) => a.flight - b.flight)
      .map((b) => from(b.flightLabel || b.id, { id: b.baseId, label: b.baseLabel }))
  if (mode === 'corridor' && plan.flights?.length)
    return plan.flights.filter((f) => f.base).map((f) => from(f.label, f.base))
  const base = { area: refBase, corridor: corridorBase, circular: circularBase }[mode]
  const one = mode === 'face' || mode === 'orbit' ? takeoffBase : base
  if (!one) return []
  if (mode === 'circular' && circularBlocks?.length > 1)
    return circularBlocks.map((_, i) => from(i + 1, one))
  return [from(onlyFlightLabel(one), one)]
}

/**
 * O que o preflight diz de uma rota só com várias bases marcadas: de qual sai, e as outras
 * de onde não se pode descolar para a mesma rota, porque a ida ou a volta a direito cruza
 * uma zona a não sobrevoar, ou passa mais perto do que se pediu.
 * @param {string} mode
 * @param {{flights: TakeoffFlight[], bases: any[], waypoints: number[][]|null,
 *   noFly?: {zones: any[], marginM: number}|null, vlosM: number,
 *   files?: Array<{waypoints: number[][]}>|null, finishAction?: string}} o `waypoints`: os do
 *   ficheiro; `files`: os ficheiros em que a rota também se exporta (modeFlights)
 * @returns {{base: string, others: string[],
 *   unsafe: Array<{base: string, crosses: boolean, m: number|null}>}|null} null com uma só
 *   base, sem base sabida, ou com os voos repartidos por elas
 */
export function takeoffAmong(
  mode,
  { flights, bases, waypoints, noFly = null, vlosM, files = null, finishAction = 'goHome' },
) {
  const [first] = flights
  if (!first || !(bases?.length > 1)) return null
  // na área e no corredor divididos, o rótulo de cada voo já diz a base
  if (mode !== 'circular' && flights.length > 1) return null
  const others = sortedBases(bases).filter((b) => b.id !== first.baseId && Array.isArray(b.point))
  // na área só há volta à base quando a missão acaba a regressar, ou à mão do piloto
  const returns = mode !== 'area' || finishAction === 'goHome' || finishAction === 'noAction'
  const legsFrom = (b) =>
    mode === 'area'
      ? [{ base: b.point, waypoints: returns ? waypoints : waypoints.slice(0, 1) }]
      : modeFlights(mode, {
          waypoints,
          corridorBase: b,
          circularBase: b,
          takeoffBase: b,
          files,
        })
  const unsafe =
    noFly?.zones?.length && waypoints?.length
      ? others.flatMap((b) => {
          const { crossings, near } = modeTransit(noFly, legsFrom(b), vlosM)
          return crossings > 0 || near
            ? [{ base: b.label, crosses: crossings > 0, m: near?.distM ?? null }]
            : []
        })
      : []
  return { base: first.baseLabel ?? '', others: others.map((b) => b.label), unsafe }
}

/** A base escolhida na face ou na órbita (`takeoffBaseId`), se ainda existe. */
export const chosenBase = (bases, id) => (id && bases?.find((b) => b.id === id)) || null

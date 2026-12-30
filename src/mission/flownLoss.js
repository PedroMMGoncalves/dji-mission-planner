/**
 * Quantos voos marcados feitos uma mudança da missão põe por voar (#279), antes de
 * se fazer: da geometria, dos parâmetros, da divisão, das bases ou do equipamento. A marca não está no plano: está no registo de voos, com o bloco voado, e
 * um voo conta como feito enquanto o plano tiver esse bloco (flownBlock.js). Aqui
 * calcula-se o plano com a mudança feita, pelo mesmo motor do painel
 * (planFromProject.js), e compara-se o registo com ele. Lógica pura.
 */
import { PAYLOADS, isGeophysical } from '../data/drones.js'
import { anchorArea } from '../utils/geo.js'
import {
  flownMissionOf,
  matchFlightLog,
  planFlights,
  rowEnd,
  rowMode,
  withFlownMission,
} from './flownBlock.js'
import { resolveMissionBattery, vlosFor } from './equipment.js'
import { freezeFlights } from './fixedFlights.js'
import { OWN_MODES, modeFlights } from './modeFlights.js'
import { KIND_PARAMS } from './modeMemory.js'
import { planMissionFromProject } from './planFromProject.js'
import { splitPatch } from './plannedSplit.js'

/**
 * O que uma acção muda; o que falta fica como está. `anchor`: a âncora nova, que
 * refaz o contorno e as células. `params`: só os que mudam.
 * @typedef {{ring?: number[][]|null, holes?: number[][][], gridCells?: number[][][]|null,
 *   noFlyZones?: number[], outsideZones?: number[][][], zoneNumbers?: any, cutZones?: any, anchor?: Record<string, any>,
 *   params?: Record<string, any>, split?: Record<string, any>, terrainFollow?: Record<string, any>,
 *   safety?: any, drone?: any, custom?: any, payloadTuning?: any, missionBattery?: any,
 *   equipment?: any, bases?: any[], blockBaseState?: any, tileSel?: any, missionName?: string,
 *   corridor?: Record<string, any>, face?: Record<string, any>, orbit?: Record<string, any>,
 *   circular?: Record<string, any>, terrain?: {status: string, data: any}}} AreaChange
 *   `split`: só os campos que mudam; `tileSel` e `blockBaseState`: as células desligadas e as
 *   atribuições manuais, com a disposição a que se referem; `missionName`: o registo passa a
 *   ser o dessa missão; `terrain`: o relevo que passa a estar carregado; `corridor`, `face`, `orbit` e `circular`: os campos que mudam na
 *   configuração desse modo
 */

/**
 * O que a aeronave e o equipamento dão ao plano: o tempo útil, o alcance visual e a zona de
 * descolagem.
 * @param {{equipment: any, drone: {aircraftId: string}, missionBattery: any}} hw
 */
export const flightLimits = ({ equipment, drone, missionBattery }) => ({
  usefulMin: resolveMissionBattery(equipment, drone.aircraftId, missionBattery).usefulMin,
  vlosM: vlosFor(equipment, drone.aircraftId),
  zoneRadiusM: equipment.zoneRadiusM,
  zoneMaxReliefM: equipment.zoneMaxReliefM,
})

/** O que uma mudança tem do equipamento da missão. */
const HARDWARE = ['drone', 'missionBattery', 'equipment']

/** Os grupos de que uma mudança só traz os campos que mudam (useGuardedSettings). */
const PARTIAL = ['params', 'custom', 'payloadTuning', 'terrainFollow', 'safety', ...OWN_MODES]

/**
 * O projecto com a mudança feita, na forma de planMissionFromProject.
 * @param {Record<string, any>} now o de agora (`cells`: as células da grelha)
 * @param {AreaChange} change
 */
export function changedProject(now, change) {
  const { anchor, noFlyZones, outsideZones, gridCells, split, ...others } = change
  // o nome, e os números e as formas de origem das zonas, não mudam o plano
  const {
    tileSel,
    blockBaseState,
    missionName: _name,
    zoneNumbers: _numbers,
    cutZones: _cuts,
    ...rest
  } = others
  const out = /** @type {Record<string, any>} */ ({ ...now, ...rest })
  if (gridCells !== undefined) out.cells = gridCells
  if (anchor) {
    const area = anchorArea(anchor)
    Object.assign(out, { ring: area?.ring ?? null, holes: [], cells: area?.cells ?? null })
  }
  if (split) out.split = { ...now.split, ...splitPatch(now.split ?? {}, split) }
  if (noFlyZones) out.split = { ...out.split, noFlyZones }
  if (outsideZones) out.split = { ...out.split, outsideZones }
  for (const k of PARTIAL) if (change[k]) out[k] = { ...now[k], ...change[k] }
  if (tileSel) {
    out.disabledTiles = [...tileSel.disabled]
    out.disabledTilesLayout = tileSel
  }
  if (blockBaseState) {
    out.blockBase = blockBaseState.map
    out.blockBaseLayout = blockBaseState
  }
  if (HARDWARE.some((k) => k in change))
    out.battery = { usefulMin: flightLimits(/** @type {any} */ (out)).usefulMin }
  return out
}

/** @typedef {ReturnType<typeof planMissionFromProject>} Planned */

/** Os voos de uma missão planeada, como o registo os compara. */
function plannedFlights(/** @type {Planned} */ m, /** @type {Record<string, any>} */ project) {
  return planFlights(
    withFlownMission(m.blocks, {
      altitudeM: m.params.altitude,
      spacingM: m.spacingM,
      payloadId: m.drone.payloadId,
      sensor: m.sensor,
      payload: m.payload,
      tuning: m.tuning,
      figureM: project.terrainFollow?.enabled ? m.params.magCalHeightM : 0,
    }),
    m.blocks ? m.layoutOf(m.blocks)?.byBlock : null,
  )
}

/**
 * Os voos do plano de um projecto, como o registo os compara, com o rótulo de cada um.
 * @param {Record<string, any>} project
 * @param {Parameters<typeof planMissionFromProject>[1]} opts
 */
const flightsOf = (project, opts) =>
  project.ring ? plannedFlights(planMissionFromProject(project, opts), project) : []

/**
 * Os voos feitos de agora, e quais deixam de o estar com os voos `next`.
 * @param {any[]|null|undefined} rows o registo de voos
 * @param {import('./flownBlock.js').PlanFlight[]} plan os voos do plano de agora
 * @param {() => import('./flownBlock.js').PlanFlight[]} next os do plano mudado; só se
 *   pedem havendo voos feitos
 * @returns {Loss} `labels`: os que se perdem, pela ordem do registo
 */
export function flightsLost(rows, plan, next) {
  const { done, flightOf } = matchFlightLog(rows, plan)
  if (done.size === 0) return lossOf(flightOf, new Set())
  const after = matchFlightLog(rows, next()).flightOf
  // um voo com duas linhas fica feito se uma delas o continuar a dizer
  const kept = new Set()
  for (const [row, flight] of flightOf) if (after.has(row)) kept.add(flight.label)
  return lossOf(flightOf, kept)
}

/**
 * `gone`: cada voo que se perde, com as linhas do registo que o diziam feito.
 * @typedef {{total: number, lost: number, labels: string[],
 *   gone: Array<{label: string, rows: any[]}>}} Loss
 */

/**
 * @param {Map<any, import('./flownBlock.js').PlanFlight>} flightOf as linhas feitas (matchFlightLog)
 * @param {Set<string>} kept os rótulos que continuam feitos
 * @returns {Loss}
 */
function lossOf(flightOf, kept) {
  /** @type {Map<string, any[]>} */
  const done = new Map()
  for (const [row, { label }] of flightOf) done.set(label, [...(done.get(label) ?? []), row])
  const gone = [...done]
    .filter(([label]) => !kept.has(label))
    .map(([label, r]) => ({ label, rows: r }))
  return { total: done.size, lost: gone.length, labels: gone.map((f) => f.label), gone }
}

/** O contorno de cada voo: os planos com os mesmos dividem o chão da mesma maneira. */
const cutOf = (/** @type {import('./flownBlock.js').PlanFlight[]} */ plan) =>
  JSON.stringify(plan.map((f) => JSON.stringify(f.bloco.contorno)).sort())

/** O contorno e as linhas de um voo. */
const routeOf = (/** @type {import('./flownBlock.js').PlanFlight|undefined} */ f) =>
  JSON.stringify([f?.bloco.contorno, f?.bloco.linhas])

/**
 * O que uma mudança faz aos voos feitos: os que se perdem (flightsLost), quantos mudam de
 * rótulo (`renamed`) ou de linhas (`moved`) e se o chão fica dividido de outra maneira (`recut`).
 * @param {Parameters<typeof flownLoss>[0]} now
 * @param {AreaChange} change
 */
function flownOutcome({ rows, plan, project, optsFor }, change) {
  const next = changedProject(project, change)
  const after = flightsOf(next, optsFor(next.ring, next))
  const { flightOf } = matchFlightLog(rows, plan)
  const there = matchFlightLog(rows, after).flightOf
  const renamed = [...flightOf].filter(
    ([row, f]) => there.has(row) && there.get(row)?.label !== f.label,
  ).length
  // um voo feito que ficava com outras linhas, ainda que o registo o reconheça
  const moved = [...flightOf].filter(
    ([row, f]) => there.has(row) && routeOf(there.get(row)) !== routeOf(f),
  ).length
  return {
    ...flightsLost(rows, plan, () => after),
    renamed,
    moved,
    recut: cutOf(after) !== cutOf(plan),
  }
}

/**
 * Os voos feitos que uma mudança perde, e os que ficam fixos para não se perderem
 * (fixedFlights.js): se a mudança refaz o corte, os feitos ficam como se voaram e só o
 * resto se divide de novo. Fixa-se só quando a mudança os perdia ou lhes dava outro rótulo
 * ou outras linhas; um
 * voo fixo que se deixou de marcar volta a ser chão por dividir na primeira que o refaça.
 * Uma base escolhida à mão para um voo, e «Dividir tudo de novo», fazem o que se pediu.
 * @param {Parameters<typeof flownLoss>[0] & {frozen?: string[]|null,
 *   freeze?: () => import('./fixedFlights.js').FixedFlights|null}} now `frozen`: os rótulos
 *   dos voos fixos de agora; `freeze`: os voos feitos do plano de agora, para se fixarem
 * @param {AreaChange} change
 * @returns {Loss & {fixed?: import('./fixedFlights.js').FixedFlights|null}} `fixed`: os voos fixos com a
 *   mudança (null: nenhum); falta quando ficam como estão
 */
export function flownDecision(now, change) {
  const byHand = 'blockBaseState' in change && !('bases' in change)
  if (change.missionName != null || byHand || (change.split && 'fixedFlights' in change.split))
    return flownLoss(now, change)
  if ('terrain' in change) return terrainDecision(now, change)
  const { renamed, moved, recut, ...plain } = flownOutcome(now, change)
  const { done } = matchFlightLog(now.rows, now.plan)
  const stale = recut && (now.frozen ?? []).some((label) => !done.has(label))
  if (plain.lost === 0 && renamed === 0 && moved === 0 && !stale) return plain
  const fixed = now.freeze?.() ?? null
  const none = done.size === 0 && stale ? { fixed: null } : {}
  if (!fixed) return { ...plain, ...none }
  const split = { ...change.split, fixedFlights: fixed }
  const kept = flownLoss(now, { ...change, split })
  if (kept.lost < plain.lost || (plain.lost === 0 && kept.lost === 0)) return { ...kept, fixed }
  // outra área, sem nenhum dos voos feitos: também não ficam à espera dela
  const gone = 'ring' in change || 'anchor' in change
  return gone && plain.lost === plain.total ? { ...plain, fixed: null } : plain
}

/**
 * O mesmo com outro relevo. Fixa-se só para não perder nenhum: um relevo que chega não é uma
 * edição, e um voo que o registo reconhece fica no plano que ele dá.
 * @param {Parameters<typeof flownDecision>[0]} now
 * @param {AreaChange} change
 * @returns {ReturnType<typeof flownDecision>}
 */
function terrainDecision(now, change) {
  const plain = flownLoss(now, change)
  const fixed = plain.lost > 0 ? now.freeze?.() : null
  if (!fixed) return plain
  const kept = flownLoss(now, { ...change, split: { fixedFlights: fixed } })
  return kept.lost < plain.lost ? { ...kept, fixed } : plain
}

/**
 * As linhas do registo que contam como voos feitos da área com a mudança feita.
 * @param {Parameters<typeof flownLoss>[0]} now
 * @param {AreaChange} change
 * @returns {Set<any>}
 */
export function rowsKept({ rows, project, optsFor }, change) {
  const next = changedProject(project, change)
  return new Set(matchFlightLog(rows, flightsOf(next, optsFor(next.ring, next))).flightOf.keys())
}

/**
 * Os voos feitos do plano que a mudança dava, para se fixarem: os de um projecto que se
 * planeou com outra Configuração. Null onde não se podem fixar (fixedFlights.js).
 * @param {Parameters<typeof flownLoss>[0]} now
 * @param {AreaChange} change
 */
export function freezeWith({ rows, project, optsFor }, change) {
  const next = changedProject(project, change)
  if (!next.ring) return null
  const m = planMissionFromProject(next, optsFor(next.ring, next))
  return freezeFlights({
    ...{ plan: m.planOk, blocks: m.blocks, split: m.splitUsed, noFly: m.noFly },
    byBlock: m.blocks ? (m.layoutOf(m.blocks)?.byBlock ?? null) : null,
    done: matchFlightLog(rows, plannedFlights(m, next)).done,
    gridCells: next.cells?.length ? next.cells : null,
    planRing: m.noFly ? m.noFly.ring : m.ring,
    planHoles: m.noFly ? m.noFly.holes : m.holes,
    options: m.options,
    mission: flownMissionOf({
      ...{ altitudeM: m.params.altitude, spacingM: m.spacingM, payloadId: m.drone.payloadId },
      ...{ sensor: m.sensor, payload: m.payload, tuning: m.tuning },
    }),
  })
}

/**
 * O mesmo, a partir da mudança.
 * @param {{rows: any[]|null|undefined, plan: import('./flownBlock.js').PlanFlight[],
 *   project: Record<string, any>, optsFor: (ring: number[][]|null, project: any) => any,
 *   rowsOf?: (missionName: string) => any[]|null|undefined}} now
 *   `optsFor`: as opções do motor (relevo, zonas, alcance) para um projecto; `rowsOf`: o
 *   registo de voos de outra missão
 * @param {AreaChange} change
 */
export function flownLoss({ rows, plan, project, optsFor, rowsOf }, change) {
  if (change.missionName != null) {
    // o plano é o mesmo: ficam feitos os que o outro registo também tem
    const { flightOf } = matchFlightLog(rows, plan)
    const there = matchFlightLog(rowsOf?.(change.missionName), plan).done
    return lossOf(flightOf, there)
  }
  return flightsLost(rows, plan, () => {
    const next = changedProject(project, change)
    return flightsOf(next, optsFor(next.ring, next))
  })
}

/** Uma mudança que só mexe em configurações de outros modos: a área fica como está. */
export const onlyOwnModes = (/** @type {AreaChange} */ change) =>
  Object.keys(change).every((k) => OWN_MODES.includes(/** @type {any} */ (k)))

const geophysical = (/** @type {any} */ drone) => isGeophysical(PAYLOADS[drone?.payloadId])
/** O que a Geofísica e os outros modos têm cada um seu (modeMemory.js). */
const KIND_FIELDS = ['drone', 'split', 'terrainFollow', 'missionBattery']
const without = (/** @type {Record<string, any>} */ o, /** @type {string[]} */ keys) =>
  Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)))

/**
 * O projecto e a mudança como os outros modos os vêem. Na Geofísica, a aeronave, a altura e o
 * resto do que é dela não lhes chegam: ficam com o que têm à espera (`memory`).
 * @param {Record<string, any>} project
 * @param {AreaChange} change
 * @param {import('./modeMemory.js').KindMemory|null} memory
 */
function outsideGeo(project, change, memory) {
  if (!geophysical(project.drone) || !memory || geophysical(memory.drone))
    return { project, change }
  const { drone, params, terrainFollow, battery } = memory
  const then = /** @type {Record<string, any>} */ ({
    ...{ ...project, drone, terrainFollow, params: { ...project.params, ...params } },
    ...(battery ? { missionBattery: battery } : {}),
  })
  const rest = /** @type {Record<string, any>} */ (without(change, KIND_FIELDS))
  if (rest.params) rest.params = without(rest.params, KIND_PARAMS)
  return {
    project: { ...then, battery: { usefulMin: flightLimits(/** @type {any} */ (then)).usefulMin } },
    change: /** @type {AreaChange} */ (rest),
  }
}

/**
 * Os voos feitos dos outros modos que uma mudança perde, por modo: só os modos em que se perde
 * algum. O corredor, a face, a órbita e o circular voam com a mesma aeronave e o mesmo sensor
 * da área, e alguns com a altura e as sobreposições dela.
 * @param {{rows: any[]|null|undefined, project: Record<string, any>,
 *   envFor: (project: any) => Parameters<typeof modeFlights>[2],
 *   rowsOf?: (missionName: string) => any[]|null|undefined,
 *   memory?: import('./modeMemory.js').KindMemory|null}} now `project`: com a configuração de
 *   cada modo (modeFlights); `envFor`: o relevo e as zonas para um projecto; `memory`: o que o
 *   outro lado da Geofísica tinha (modeMemory.js)
 * @returns {{marked: number, loss: (change: AreaChange) =>
 *   Array<Loss & {mode: import('./modeFlights.js').OwnMode}>,
 *   flown: (rows: any[]|null|undefined) => Array<[any, {mode: string, label: string}]>,
 *   kept: (change: AreaChange) => Set<any>}}
 *   `marked`: os feitos de agora; `flown`: as linhas de um registo que contam no plano de
 *   agora, com o voo de cada uma; `kept`: as deste que contam com a mudança feita
 */
export function otherModesLoss({ rows, project, envFor, rowsOf, memory = null }) {
  const seen = outsideGeo(project, {}, memory).project
  const env = envFor(seen)
  const planned = OWN_MODES.filter((mode) => rows?.some((r) => rowEnd(r) && rowMode(r) === mode))
    .map((mode) => ({ mode, plan: modeFlights(mode, seen, env) }))
    .map((m) => ({ ...m, ...matchFlightLog(rows, m.plan) }))
  const modes = planned.filter((m) => m.done.size > 0)
  return {
    marked: modes.reduce((n, m) => n + m.done.size, 0),
    flown: (log) =>
      planned.flatMap(({ mode, plan }) =>
        [...matchFlightLog(log, plan).flightOf].map(
          ([row, { label }]) =>
            /** @type {[any, {mode: string, label: string}]} */ ([row, { mode, label }]),
        ),
      ),
    kept: (change) => {
      const next = changedProject(seen, outsideGeo(project, change, memory).change)
      const envThen = envFor(next)
      return new Set(
        planned.flatMap(({ mode }) => [
          ...matchFlightLog(rows, modeFlights(mode, next, envThen)).flightOf.keys(),
        ]),
      )
    },
    loss: (change) => {
      // passar à Geofísica não lhes mexe: ao voltar, têm o que tinham
      if (!geophysical(project.drone) && change.drone && geophysical(change.drone)) return []
      const theirs = outsideGeo(project, change, memory).change
      const next = changedProject(seen, theirs)
      return modes
        .map(({ mode, plan, flightOf }) => ({
          mode,
          ...(change.missionName != null
            ? lossOf(flightOf, matchFlightLog(rowsOf?.(change.missionName), plan).done)
            : flightsLost(rows, plan, () => modeFlights(mode, next, envFor(next)))),
        }))
        .filter((m) => m.lost > 0)
    },
  }
}

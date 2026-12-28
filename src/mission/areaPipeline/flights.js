/**
 * Etapa 4 da missão de área: os voos — a rota com o relevo que o corte por linhas
 * conta, os blocos, a base de referência e as alturas de cada voo. As mesmas
 * funções no painel (useAreaMission, um memo por função) e em planFromProject.js;
 * o que não tem função própria aqui (layoutBlocks, blockReferences, areaReference,
 * withReliefTimes, areaRouteStats) já é a mesma nos dois. Lógica pura.
 *
 * Um relevo que não serve é um erro com nome no resultado do seguimento de terreno
 * (areaTerrainHeights), nunca uma excepção nem a falta de resultado.
 */
import { flightsTowardsBases } from '../flightSide.js'
import { noFlyOptions } from './division.js'
import { usefulFlightS } from './plan.js'
import { measuredBases } from '../baseLayout.js'
import { planBlocks } from '../blocks.js'
import { allFlights, fixedBlocks, freeIds, withFixed } from '../fixedFlights.js'
import { linksClear } from '../flownPieces.js'
import { withOwnControls } from '../ownControls.js'
import { terrainRangeAlong } from '../clearance.js'
import { reliefRouteFor, reliefTimesFor } from '../reliefTimes.js'
import { planTerrainFollow } from '../terrainFollow.js'
import { withOriginalElevation } from '../../utils/terrain.js'

/** @typedef {ReturnType<typeof import('../terrainFollow.js').terrainFollowOptions>} FollowOptions */
/** @typedef {import('../terrainFollow.js').TerrainFollowResult} TerrainFollowResult */

/**
 * Por linhas e nos «Blocos», com qualquer sensor: a rota do plano inteiro com o
 * relevo, antes de cortar (#178, #228, #240). Não depende dos blocos nem das bases
 * deles: o corte sai dela e nada volta atrás. As outras divisões não se cortam
 * pelo tempo das linhas.
 * @param {{on: boolean, splitMode: string,
 *   active: import('./division.js').ActiveCells|null, terrain: any, plan: any,
 *   follow: FollowOptions, zones: Record<string, any>}} o `on`: segue-se o
 *   terreno, e há relevo
 * @returns {TerrainFollowResult|null} null também com um relevo que não serve:
 *   areaTerrainHeights falha a seguir da mesma maneira, e di-lo
 */
export function areaReliefRoute({ on, splitMode, active, terrain, plan, follow, zones }) {
  const cutsByLines = (splitMode === 'lines' || splitMode === 'blocks') && !active
  if (!on || !plan?.lines?.length || !cutsByLines) return null
  try {
    return reliefRouteFor(withOriginalElevation(terrain), plan, follow, zones)
  } catch {
    return null
  }
}

/**
 * O tempo dos voos com o relevo, para os cortar: no magnetómetro (#228), que repete
 * linhas e corta as de controlo voo a voo, e nos «Blocos» de qualquer sensor (#240),
 * o relevo de cada voo só se mede depois de cortado. Por linhas, a câmara e o LiDAR
 * tiram-no da rota inteira (lineFlights.js) e não o lêem.
 * @param {{terrain: any, plan: any, follow: FollowOptions,
 *   reliefRoute: TerrainFollowResult|null, speed: number, lineChangeS: number|null}} o
 *   o `terrain` de withSafeElevation: um ponto que falha não interrompe o corte, e
 *   areaTerrainHeights di-lo a seguir
 */
export const areaReliefTimes = ({ terrain, plan, follow, reliefRoute, speed, lineChangeS }) =>
  reliefRoute ? reliefTimesFor(terrain, plan, follow, reliefRoute, { speed, lineChangeS }) : null

/**
 * Os voos numerados: as células, ou o corte da serpentina por área, por bateria
 * ou em faixas (planBlocks). O trânsito de cada um vem da base mais próxima (#94).
 * @param {{plan: any, active: import('./division.js').ActiveCells|null, split: any,
 *   options: import('./options.js').PlanOptions, overheadS: number, batteryMin: number,
 *   bases: any[], zones: Record<string, any>, zoneRadiusM: number,
 *   reliefRoute: TerrainFollowResult|null,
 *   reliefTimes: ReturnType<typeof areaReliefTimes>, flightRadiusM: number|null,
 *   linkVia: import('../flightDetour.js').LinkVia|null,
 *   transitWayM: import('../transitDetour.js').TransitLength|null,
 *   repeats: {overlapLines: number, tiePerBlock: boolean},
 *   noFly?: import('./division.js').NoFlyPlan,
 *   fixed?: import('../fixedFlights.js').ActiveFixed|null}} o `fixed`: os voos fixos, que
 *   os do que falta não numeram; `linkVia`: o contorno
 *   das zonas, que só se voa com o seguimento de terreno; `transitWayM`: e o do
 *   trânsito (transitLength), também só então
 */
export function areaFlights({
  plan,
  active,
  split,
  options,
  overheadS,
  batteryMin,
  bases,
  zones,
  zoneRadiusM,
  reliefRoute,
  reliefTimes,
  flightRadiusM,
  linkVia,
  transitWayM,
  repeats,
  fixed = null,
  noFly = null,
}) {
  const blocks = planBlocks(plan, {
    activeCells: active?.cells ?? null,
    cellIds: active?.ids ?? null,
    cellHoles: active?.holes ?? null,
    split,
    batteryMin,
    speed: options.speed,
    spacingM: options.spacingM,
    waypointStops: options.waypointStops,
    overshootM: options.overshootM,
    lineChangeS: options.lineChangeS,
    overheadS,
    basePoints: bases.map((b) => b.point),
    baseRadiusM: zoneRadiusM,
    baseZones: measuredBases(bases, zones, zoneRadiusM),
    reliefRoute,
    reliefTimes,
    flightRadiusM,
    linkVia,
    transitWayM,
    ...repeats,
  })
  return withOwnControls(freeIds(blocks, fixed, options), fixed, {
    ...options,
    tiePerBlock: repeats.tiePerBlock,
    usefulS: usefulFlightS(batteryMin, split.reservePct, overheadS),
    keepOut: noFlyOptions(noFly).keepOut ?? null,
    baseZones: measuredBases(bases, zones, zoneRadiusM),
    flightRadiusM: split.mode === 'blocks' ? flightRadiusM : null,
    reliefTimes,
  })
}

/**
 * Os voos fixos como blocos, e o corte com eles: o de que a disposição por bases sai.
 * @param {{cut: any[]|null, fixed: import('../fixedFlights.js').ActiveFixed|null,
 *   options: import('./options.js').PlanOptions, overheadS: number, bases: any[],
 *   zones: Record<string, any>, zoneRadiusM: number}} o
 * @returns {{own: any[]|null, all: any[]|null}} `own` null sem voos fixos
 */
export function areaFixedFlights({ cut, fixed, options, overheadS, bases, zones, zoneRadiusM }) {
  if (!fixed) return { own: null, all: cut }
  const baseZones = measuredBases(bases, zones, zoneRadiusM)
  const own = fixedBlocks(fixed, { ...options, overheadS, baseZones })
  return { own, all: allFlights(cut, own) }
}

/**
 * O plano e os voos do que falta (areaFlightsTurned) com os voos fixos.
 * @param {{plan: any, blocks: any[]|null}} left
 * @param {{fixed: import('../fixedFlights.js').ActiveFixed|null, own: any[]|null,
 *   options: import('./options.js').PlanOptions, calibration: any}} o
 */
export const areaWithFixed = (left, { fixed, own, options, calibration }) =>
  fixed && own && left.plan
    ? withFixed(left, fixed, own, { ...options, calRaiseM: calibration?.raiseM ?? 0 })
    : left

/**
 * Os voos de um corte por linhas ou por área, e a rota só do magnetómetro, do lado da base
 * de cada um (flightSide.js), com o plano pela mesma ordem. O corte é o mesmo: a disposição
 * a que as bases à mão se referem (blockLayoutKey) é a dele, antes disto. As células já vêm
 * assim do plano, e os «Blocos» têm o seu próprio arranjo.
 * @param {{plan: any, blocks: any[]|null, active: import('./division.js').ActiveCells|null,
 *   split: any, options: import('./options.js').PlanOptions, bases: any[],
 *   zones: Record<string, any>, manual: Record<string, string>, vlosM: number,
 *   zoneRadiusM: number, noFly: import('./division.js').NoFlyPlan,
 *   planRing: number[][]|null, planHoles: number[][][]|null, usefulS: number,
 *   reliefTimes: ReturnType<typeof areaReliefTimes>,
 *   transitWayM: import('../transitDetour.js').TransitLength|null,
 *   fixed?: import('../fixedFlights.js').ActiveFixed|null}} o `manual`: as
 *   atribuições à mão nos voos do corte (manualFor)
 * @returns {{plan: any, blocks: any[]|null}}
 */
export function areaFlightsTurned({
  plan,
  blocks,
  active,
  split,
  options,
  bases,
  zones,
  manual,
  vlosM,
  zoneRadiusM,
  noFly,
  planRing,
  planHoles,
  usefulS,
  reliefTimes,
  transitWayM,
  fixed = null,
}) {
  if (!plan || active || !TURNED_SPLITS.has(split.mode)) return { plan, blocks }
  return flightsTowardsBases({
    plan,
    blocks,
    towards: {
      ...{ bases, zones, manual, vlosM },
      defaultRadiusM: zoneRadiusM,
      noFlyZones: noFly?.zones ?? null,
      wayM: transitWayM,
    },
    options,
    area: { ring: planRing, holes: planHoles, avoid: noFlyOptions(noFly).avoid ?? null },
    usefulS,
    reliefTimes,
    clear: linksClear(fixed?.flown, options.overshootM),
  })
}

/** As divisões cujos voos se viram para a base depois do corte. */
const TURNED_SPLITS = new Set(['none', 'lines', 'area'])

/**
 * As alturas do seguimento de terreno: a rota inteira e cada voo com a cota da
 * zona da sua base (#202). Um relevo que não serve dá sempre um erro: sem cota de
 * referência, `ref-outside-terrain`; se lê-lo falha, `terrain-failed`. É um código,
 * não texto: o painel e o preflight traduzem-no.
 * @param {{on: boolean, terrain: any, plan: any, blocks: any[]|null,
 *   follow: FollowOptions, reference: {elev: number|null}|null,
 *   blockRefs: {refs: Array<number|null>}|null,
 *   reliefRoute: TerrainFollowResult|null}} o `on`: segue-se o terreno, e há relevo
 * @returns {TerrainFollowResult|null} null sem seguir o terreno, ou sem linhas
 */
export function areaTerrainHeights({
  on,
  terrain,
  plan,
  blocks,
  follow,
  reference,
  blockRefs,
  reliefRoute,
}) {
  if (!on || !plan?.lines?.length) return null
  try {
    const relief = withOriginalElevation(terrain)
    const refElev = reference?.elev ?? null
    // sem cota: o relevo não tem dados na rota, ou é lê-lo que falha (e lança aqui)
    if (refElev == null) terrainRangeAlong(plan.waypoints, relief)
    return planTerrainFollow(relief, plan, {
      ...follow,
      blocks,
      refElev,
      blockRefs: blockRefs?.refs ?? null,
      // só poupa contas: serve se a cota de referência for a mesma
      full: reliefRoute,
    })
  } catch (err) {
    return { error: 'terrain-failed', detail: err?.message ?? '' }
  }
}

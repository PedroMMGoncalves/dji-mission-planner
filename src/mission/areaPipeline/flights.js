/**
 * Etapa 4 da missão de área: os voos — a rota com o relevo que o corte por linhas
 * conta, os blocos, a base de referência e as alturas de cada voo. As mesmas
 * funções no painel (useAreaMission, um memo por função) e em planFromProject.js;
 * o que não tem função própria aqui (layoutBlocks, blockReferences, areaReference,
 * withReliefTimes, areaRouteStats) já é a mesma nos dois. Lógica pura.
 *
 * Os dois caminhos ainda diferem em dois pontos do relevo, cada um com a sua opção
 * (`everyDivision` e `onError`), para nenhum mudar sem se decidir.
 */
import { nearestBase } from '../bases.js'
import { measuredBases } from '../baseLayout.js'
import { planBlocks } from '../blocks.js'
import { reliefRouteFor, reliefTimesFor } from '../reliefTimes.js'
import { planTerrainFollow } from '../terrainFollow.js'

/** @typedef {ReturnType<typeof import('../terrainFollow.js').terrainFollowOptions>} FollowOptions */
/** @typedef {import('../terrainFollow.js').TerrainFollowResult} TerrainFollowResult */

/**
 * Por linhas, e nos «Blocos» do magnetómetro: a rota do plano inteiro com o
 * relevo, antes de cortar (#178, #228). Não depende dos blocos nem das bases
 * deles: o corte sai dela e nada volta atrás.
 * @param {{on: boolean, splitMode: string, lineChangeS: number|null,
 *   active: import('./division.js').ActiveCells|null, terrain: any, plan: any,
 *   follow: FollowOptions, zones: Record<string, any>, everyDivision?: boolean,
 *   onError?: 'null'|'throw'}} o `on`: segue-se o terreno, e há relevo;
 *   `everyDivision`: também nas outras divisões, onde só poupa contas a
 *   planTerrainFollow (salvo na câmara em «Blocos», que o painel não oferece: aí
 *   corta-se com o tempo do relevo); `onError`: um relevo estragado dá null (o
 *   seguimento de terreno falha a seguir da mesma maneira, e di-lo) ou lança
 * @returns {TerrainFollowResult|null}
 */
export function areaReliefRoute({
  on,
  splitMode,
  lineChangeS,
  active,
  terrain,
  plan,
  follow,
  zones,
  everyDivision = false,
  onError = 'null',
}) {
  const byTime = splitMode === 'lines' || (splitMode === 'blocks' && Number.isFinite(lineChangeS))
  const cutsByLines = byTime && !active
  if (!on || !plan?.lines?.length || !(cutsByLines || everyDivision)) return null
  try {
    return reliefRouteFor(terrain, plan, follow, zones)
  } catch (err) {
    if (onError === 'throw') throw err
    return null
  }
}

/**
 * O tempo dos voos do magnetómetro com o relevo, para os cortar (#228): repete
 * linhas e corta as de controlo voo a voo, e o relevo de cada voo só se mede depois
 * de cortado. A câmara e o LiDAR tiram-no da rota inteira (lineFlights.js): null.
 * @param {{terrain: any, plan: any, follow: FollowOptions,
 *   reliefRoute: TerrainFollowResult|null, speed: number, lineChangeS: number|null}} o
 */
export const areaReliefTimes = ({ terrain, plan, follow, reliefRoute, speed, lineChangeS }) =>
  reliefRoute && Number.isFinite(lineChangeS)
    ? reliefTimesFor(terrain, plan, follow, reliefRoute, { speed, lineChangeS })
    : null

/**
 * Os voos numerados: as células, ou o corte da serpentina por área, por bateria
 * ou em faixas (planBlocks). O trânsito de cada um vem da base mais próxima (#94).
 * @param {{plan: any, active: import('./division.js').ActiveCells|null, split: any,
 *   options: import('./options.js').PlanOptions, overheadS: number, batteryMin: number,
 *   bases: any[], zones: Record<string, any>, zoneRadiusM: number,
 *   reliefRoute: TerrainFollowResult|null,
 *   reliefTimes: ReturnType<typeof areaReliefTimes>, flightRadiusM: number|null,
 *   linkVia: import('../flightDetour.js').LinkVia|null,
 *   repeats: {overlapLines: number, tiePerBlock: boolean}}} o `linkVia`: o contorno
 *   das zonas, que só se voa com o seguimento de terreno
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
  repeats,
}) {
  return planBlocks(plan, {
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
    ...repeats,
  })
}

/**
 * A base de referência quando a missão sai numa só rota: a mais próxima dela (ou
 * da área, ainda sem plano).
 * @param {any[]} bases
 * @param {any} plan
 * @param {number[][]|null} ring
 */
export const referenceBase = (bases, plan, ring) =>
  bases.length ? nearestBase(bases, plan?.waypoints ?? ring) : null

/**
 * As alturas do seguimento de terreno: a rota inteira e cada voo com a cota da
 * zona da sua base (#202). O erro é um código, não texto: o painel e o preflight
 * traduzem-no.
 * @param {{on: boolean, terrain: any, plan: any, blocks: any[]|null,
 *   follow: FollowOptions, reference: {elev: number|null}|null,
 *   blockRefs: {refs: Array<number|null>}|null, reliefRoute: TerrainFollowResult|null,
 *   onError?: 'result'|'throw'}} o `on`: segue-se o terreno, e há relevo;
 *   `onError`: um relevo estragado dá `{error}` ou lança
 * @returns {TerrainFollowResult|null}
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
  onError = 'result',
}) {
  if (!on || !plan?.lines?.length) return null
  try {
    return planTerrainFollow(terrain, plan, {
      ...follow,
      blocks,
      refElev: reference?.elev ?? null,
      blockRefs: blockRefs?.refs ?? null,
      // só poupa contas: serve se a cota de referência for a mesma
      full: reliefRoute,
    })
  } catch (err) {
    if (onError === 'throw') throw err
    return { error: 'terrain-failed', detail: err?.message ?? '' }
  }
}

/**
 * A divisão com a folga automática (#228): na «Bateria» da câmara e do LiDAR os
 * blocos medem-se em planta, com uma base num canto do bloco; uma base mais longe
 * ou as subidas do relevo fazem um voo passar do tempo útil. A divisão voa-se
 * então aqui até ao fim (flightsOnDivision) e, se algum não couber, refaz-se com
 * mais folga por voo até caberem todos. A folga escrita pelo operador
 * (split.slackPct) é o mínimo, e a automática é só um resultado: nunca se grava.
 *
 * A mesma função no painel (useAreaCells) e em planFromProject.js. Lógica pura.
 */
import { calibrationFor } from '../magnetometer.js'
import { areaReference } from '../reference.js'
import { blockCells, blockLayoutKey, blockReferences, layoutBlocks } from '../baseLayout.js'
import { slackPctOf, usesBatteryBlocks } from '../batteryBlocks.js'
import { batteryUse } from '../batteryUse.js'
import {
  AUTO_SLACK_FLIGHTS_MAX,
  AUTO_SLACK_TRIES,
  AUTO_SLACK_TRIES_MAX,
} from '../limits/battery.js'
import { longestStripFor } from '../magBlocks.js'
import { detourFor } from '../noFly.js'
import { usableBatteryMin } from '../preflight.js'
import { withReliefTimes } from '../reliefTimes.js'
import { slackSearch } from '../slackSearch.js'
import { NO_LAYOUT, cellSplitError, manualFor } from '../splitChoices.js'
import { enclosingRadius } from '../takeoffZones.js'
import { terrainFollowOptions } from '../terrainFollow.js'
import { activeCellsOf, areaCells, cellLayoutOf, mosaicCellsOf } from './division.js'
import { areaPlan, cellsTowardsBases, usefulFlightS } from './plan.js'
import {
  areaFlights,
  areaReliefRoute,
  areaReliefTimes,
  areaTerrainHeights,
  referenceBase,
} from './flights.js'

/**
 * Das opções da missão, as que os voos lêem.
 * @typedef {Pick<import('./options.js').AreaOptions, 'plan'|'lineSurvey'|'overheadS'|
 *   'calibration'|'reciprocal'|'repeats'>} FlightOptions
 */

/**
 * O que a missão tem além da divisão, para a voar (flightsOnDivision). Tudo o que
 * o painel e o motor sem interface já têm antes de dividir.
 * @typedef {object} FlightContext
 * @property {boolean} valid
 * @property {number[][]|null} ring o contorno desenhado
 * @property {number[][]|null} planRing sem as zonas a não sobrevoar
 * @property {number[][][]|null} planHoles
 * @property {number[][][]|null} gridCells
 * @property {import('./division.js').NoFlyPlan} noFly
 * @property {any} split
 * @property {FlightOptions} options
 * @property {number} altitudeM
 * @property {string} sensorType
 * @property {number|null} maxDescentMS
 * @property {number} batteryMin
 * @property {number} reservePct
 * @property {number} vlosM
 * @property {number} zoneRadiusM
 * @property {number|null} flightRadiusM
 * @property {any[]} bases
 * @property {Record<string, any>} zones computeZones
 * @property {(import('../splitChoices.js').ChoiceLayout & {map: Record<string, string>})|null}
 *   blockBase as bases à mão, com a disposição em que se escolheram
 * @property {any} terrain o relevo (withSafeElevation), ou null
 * @property {{enabled: boolean, tolerance?: number}|null} terrainFollow
 */

/**
 * Os voos de uma divisão, do plano às alturas: as etapas 3 e 4, como o painel as
 * faz em useAreaMission.
 * @param {FlightContext} c
 * @param {{division: ReturnType<typeof areaCells>, disabled?: Set<number>,
 *   blockLengthM?: number|null}} o `disabled`: as células desligadas;
 *   `blockLengthM`: o comprimento das faixas nos «Blocos» (areaStripM)
 */
export function flightsOnDivision(c, { division, disabled = new Set(), blockLengthM = null }) {
  const { ring, gridCells, noFly, split, options, bases, zones, terrain, zoneRadiusM } = c
  const { speed, lineChangeS, overshootM, waypointStops, spacingM } = options.plan
  const elevationAt = typeof terrain?.elevationAt === 'function' ? terrain.elevationAt : null
  const mosaicCells = mosaicCellsOf(division)
  const tiles = mosaicCells?.map((m) => m.ring) ?? null
  // as atribuições manuais numa divisão (as células, ou os voos por linhas)
  const manualOn = (layout) => manualFor(c.blockBase ?? { ...NO_LAYOUT, map: {} }, layout).map
  const cellLayout = { ...cellLayoutOf({ tiles, gridCells }), ring }
  const active = activeCellsOf({ gridCells, mosaicCells, disabled })
  const activeCells = active?.cells ?? null
  const planned = areaPlan({
    valid: c.valid,
    planRing: c.planRing,
    planHoles: c.planHoles,
    // uma divisão em células sem nenhuma não se troca pela área inteira (#194)
    cellsError: cellSplitError({ gridCells, mosaic: division?.mosaic, cells: activeCells }),
    active,
    tileSideM: division?.side ?? null,
    options: options.plan,
    noFly,
    usefulS: usefulFlightS(c.batteryMin, c.reservePct, options.overheadS),
    towards: cellsTowardsBases({
      active,
      bases,
      zones,
      manual: manualOn(cellLayout),
      vlosM: c.vlosM,
      zoneRadiusM,
      speed,
      noFly,
    }),
    calibration: calibrationFor(options.calibration, c.sensorType),
    // as faixas são só dos blocos do magnetómetro (#134)
    stripM: options.lineSurvey ? blockLengthM : null,
    maxStripM: longestStripFor(c.vlosM, { zoneRadiusM, overshootM }),
    flightRadiusM: c.flightRadiusM,
    reciprocal: options.reciprocal,
  })
  const plan = planned && !planned.error ? planned : null
  // o seguimento de terreno: o corte por linhas usa o tempo de cada linha com o
  // relevo (#178)
  const follow =
    terrain && plan && c.terrainFollow?.enabled
      ? terrainFollowOptions({
          sensorType: c.sensorType,
          altitudeM: c.altitudeM,
          toleranceM: c.terrainFollow.tolerance ?? 5,
          spacingM,
          speed,
          maxDescentMS: c.maxDescentMS,
          linkVia: detourFor(noFly?.zones ?? null),
        })
      : null
  const reliefRoute = areaReliefRoute({
    on: Boolean(follow),
    splitMode: split.mode,
    active,
    terrain,
    plan,
    follow,
    zones,
  })
  const cut = plan
    ? areaFlights({
        plan,
        active,
        split,
        options: options.plan,
        overheadS: options.overheadS,
        batteryMin: c.batteryMin,
        bases,
        zones,
        zoneRadiusM,
        reliefRoute,
        reliefTimes: areaReliefTimes({ terrain, plan, follow, reliefRoute, speed, lineChangeS }),
        flightRadiusM: c.flightRadiusM,
        linkVia: follow?.linkVia ?? null,
        repeats: options.repeats,
      })
    : null
  // a base de cada voo
  const layoutOf = (blocks) => {
    const cells = tiles || gridCells ? cellLayout : null
    return layoutBlocks({
      blocks,
      bases,
      zones,
      manual: manualOn(
        cells ?? { key: blockLayoutKey({ blocks }), cells: blockCells(blocks), ring },
      ),
      vlosM: c.vlosM,
      defaultRadiusM: zoneRadiusM,
      speed,
      elevationAt,
    })
  }
  // as alturas de cada voo são relativas à zona da sua base (#202)
  const heightsFrom = () => {
    const blockRefs = blockReferences(cut, layoutOf(cut))
    const refBase = referenceBase(bases, plan, ring)
    const { waypoints } = plan
    return {
      reference: areaReference({ elevationAt, waypoints, blockRefs, refBase, zones }),
      blockRefs,
    }
  }
  const terrainResult = follow
    ? areaTerrainHeights({
        on: true,
        terrain,
        plan,
        blocks: cut,
        follow,
        ...heightsFrom(),
        reliefRoute,
      })
    : null
  const blocks = withReliefTimes(cut, terrainResult, { speed, waypointStops, lineChangeS })
  return { activeCells, planned, plan, terrainResult, blocks, layoutOf }
}

/**
 * A divisão, com a folga automática quando faz falta.
 *
 * As células desligadas e as bases à mão não contam: clicar num bloco não refaz os
 * outros debaixo do rato. Cada bloco conta com a base que lhe calha, e o que uma
 * escolha à mão fizer passar do tempo útil fica no aviso. Uma divisão que já se via inteira das bases não se troca por
 * outra que não se vê.
 * @param {ReturnType<typeof areaCells>} division a divisão com a folga pedida
 * @param {Parameters<typeof areaCells>[0]} cells os argumentos de areaCells com que se fez
 * @param {FlightContext|null} context null: sem folga automática
 * @returns {{division: ReturnType<typeof areaCells>, autoSlack: {pct: number,
 *   askedPct: number, flights: number, flightsBefore: number}|null,
 *   flown: ReturnType<typeof flightsOnDivision>|null}} `autoSlack`: a folga
 *   aplicada, a pedida (split.slackPct) e os voos com cada uma, ou null; `flown`: os
 *   voos da divisão com todas as células, se foi preciso contá-los e não há bases à mão
 */
export function withAutoSlack(division, cells, context) {
  const none = { division, autoSlack: null, flown: null }
  if (!context || !mosaicCellsOf(division)) return none
  if (!usesBatteryBlocks(cells.split, context.options.lineSurvey)) return none
  const usableS = (usableBatteryMin(context.batteryMin, context.reservePct) ?? 0) * 60
  const nearest = { ...context, blockBase: null }
  const byHand = Object.keys(context.blockBase?.map ?? {}).length > 0
  const fly = (d) => {
    const flown = mosaicCellsOf(d) ? flightsOnDivision(nearest, { division: d }) : null
    const byBlock = flown?.blocks?.length ? flown.layoutOf(flown.blocks)?.byBlock : null
    const use = byBlock ? batteryUse(flown.blocks, byBlock, usableS) : null
    if (!use) return null
    const seen = flown.blocks.every(
      (b) =>
        byBlock[b.id].withinVlos &&
        !(context.flightRadiusM > 0 && enclosingRadius(b.waypoints) > context.flightRadiusM + 1),
    )
    return { division: d, flown, flights: use.flights, worstFrac: use.worstFrac, seen }
  }
  const now = fly(division)
  if (!now) return none
  const asked = { division, autoSlack: null, flown: byHand ? null : now.flown }
  if (!(now.worstFrac > 1)) return asked
  const from = slackPctOf(cells.split)
  const best = slackSearch({
    from,
    now,
    at: (pct) =>
      fly(
        areaCells({
          ...cells,
          split: { ...cells.split, slackPct: pct },
          squared: division.squared,
        }),
      ),
    fits: (d) => d.worstFrac <= 1 && (d.seen || !now.seen),
    triesMax: AUTO_SLACK_TRIES_MAX,
    tries: AUTO_SLACK_TRIES,
    flightsMax: AUTO_SLACK_FLIGHTS_MAX,
  })
  if (!best) return asked
  return {
    division: best.tried.division,
    autoSlack: {
      pct: best.pct,
      askedPct: from,
      flights: best.tried.flights,
      flightsBefore: now.flights,
    },
    flown: byHand ? null : best.tried.flown,
  }
}

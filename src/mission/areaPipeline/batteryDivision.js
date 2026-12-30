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
import {
  blockCells,
  blockLayoutKey,
  blockReferences,
  layoutBlocks,
  measuredBases,
  withFlownSight,
} from '../baseLayout.js'
import { countedBases, referenceBase } from '../bases.js'
import { slackPctOf, usesBatteryBlocks } from '../batteryBlocks.js'
import { batteryUse } from '../batteryUse.js'
import {
  AUTO_SLACK_COST_MS,
  AUTO_SLACK_FLIGHTS_MAX,
  AUTO_SLACK_NEED_MAX_PCT,
  AUTO_SLACK_TRIES,
  AUTO_SLACK_TRIES_MAX,
  SIDE_WORK_MIN,
} from '../limits/battery.js'
import { longestStripFor } from '../magBlocks.js'
import { detourFor } from '../noFly.js'
import { usableBatteryMin } from '../preflight.js'
import { flownRoutes, withReliefTimes } from '../reliefTimes.js'
import { divisionNeeds, fitSearch } from '../slackSearch.js'
import { NO_LAYOUT, cellSplitError, manualFor } from '../splitChoices.js'
import { enclosingRadius } from '../takeoffZones.js'
import { transitLength, withTransits } from '../transitDetour.js'
import { terrainFollowOptions } from '../terrainFollow.js'
import { activeCellsOf, areaCells, cellLayoutOf, mosaicCellsOf } from './division.js'
import { areaPlan, cellsTowardsBases, usefulFlightS } from './plan.js'
import {
  areaFixedFlights,
  areaFlights,
  areaReliefRoute,
  areaReliefTimes,
  areaFlightsTurned,
  areaTerrainHeights,
  areaWithFixed,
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
 * @property {boolean} [small] sem tamanho para se levantar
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
 * @property {import('../fixedFlights.js').ActiveFixed|null} [fixed] os voos feitos que
 *   ficam como estão (activeFixed)
 * @property {any} [safety] as acções de segurança, que o contorno do trânsito lê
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
  const { fixed = null } = c
  const { speed, lineChangeS, overshootM, waypointStops, spacingM } = options.plan
  const elevationAt = typeof terrain?.elevationAt === 'function' ? terrain.elevationAt : null
  const mosaicCells = mosaicCellsOf(division)
  const tiles = mosaicCells?.map((m) => m.ring) ?? null
  // as atribuições manuais numa divisão (as células, ou os voos por linhas)
  const manualOn = (layout) => manualFor(c.blockBase ?? { ...NO_LAYOUT, map: {} }, layout).map
  const cellLayout = { ...cellLayoutOf({ tiles, gridCells }), ring }
  const active = activeCellsOf({ gridCells, mosaicCells, disabled })
  const activeCells = active?.cells ?? null
  const calibration = calibrationFor(options.calibration, c.sensorType)
  const usefulS = usefulFlightS(c.batteryMin, c.reservePct, options.overheadS)
  const planned = areaPlan({
    valid: c.valid,
    small: c.small,
    planRing: c.planRing,
    planHoles: c.planHoles,
    // uma divisão em células sem nenhuma não se troca pela área inteira (#194)
    cellsError: cellSplitError({ gridCells, mosaic: division?.mosaic, cells: activeCells }),
    active,
    tileSideM: division?.side ?? null,
    options: options.plan,
    noFly,
    usefulS,
    towards: cellsTowardsBases({
      active,
      splitMode: split.mode,
      bases,
      zones,
      manual: manualOn(cellLayout),
      vlosM: c.vlosM,
      zoneRadiusM,
      speed,
      noFly,
    }),
    calibration,
    // as faixas são só dos blocos do magnetómetro (#134)
    stripM: options.lineSurvey ? blockLengthM : null,
    maxStripM: longestStripFor(c.vlosM, { zoneRadiusM, overshootM }),
    flightRadiusM: c.flightRadiusM,
    reciprocal: options.reciprocal,
    kept: Boolean(split.keptCells),
    figureApart: bases.length > 0,
    fixed,
  })
  const cutFrom = planned && !planned.error ? planned : null
  // o seguimento de terreno: o corte por linhas usa o tempo de cada linha com o
  // relevo (#178)
  const follow =
    terrain && cutFrom && c.terrainFollow?.enabled
      ? terrainFollowOptions({
          sensorType: c.sensorType,
          altitudeM: c.altitudeM,
          toleranceM: c.terrainFollow.tolerance ?? 5,
          spacingM,
          speed,
          maxDescentMS: c.maxDescentMS,
          linkVia: detourFor(noFly?.zones ?? null, noFly?.marginM, noFly?.turns),
        })
      : null
  const reliefRoute = areaReliefRoute({
    on: Boolean(follow),
    splitMode: split.mode,
    active,
    terrain,
    plan: cutFrom,
    follow,
    zones,
  })
  const reliefTimes = areaReliefTimes({
    ...{ terrain, plan: cutFrom, follow, reliefRoute, speed, lineChangeS },
  })
  const transitWayM = follow ? transitLength(noFly, c.vlosM) : null
  const cut = cutFrom
    ? areaFlights({
        plan: cutFrom,
        active,
        split,
        options: options.plan,
        overheadS: options.overheadS,
        batteryMin: c.batteryMin,
        bases,
        zones,
        zoneRadiusM,
        reliefRoute,
        reliefTimes,
        flightRadiusM: c.flightRadiusM,
        linkVia: follow?.linkVia ?? null,
        transitWayM,
        repeats: options.repeats,
        fixed,
        noFly,
      })
    : null
  // com os voos fixos, que ficam como se voaram
  const { own, all } = areaFixedFlights({
    ...{ cut, fixed, options: options.plan, overheadS: options.overheadS },
    ...{ bases, zones, zoneRadiusM },
  })
  // a base de cada voo; as escolhas à mão referem-se à disposição do corte
  const choiceLayout =
    tiles || gridCells
      ? cellLayout
      : { key: blockLayoutKey({ blocks: all }), cells: blockCells(all), ring }
  const manual = manualOn(choiceLayout)
  // e, por linhas, cada voo do lado da sua
  const turned = areaFlightsTurned({
    ...{ plan: cutFrom, blocks: cut, active, split, options: options.plan },
    ...{ bases, zones, manual, vlosM: c.vlosM, zoneRadiusM, noFly },
    ...{ planRing: c.planRing, planHoles: c.planHoles, usefulS, reliefTimes, transitWayM },
    fixed,
  })
  const { plan, blocks: flights } = areaWithFixed(turned, {
    ...{ fixed, own, calibration },
    options: options.plan,
  })
  const plannedLayout = (blocks) =>
    layoutBlocks({
      blocks,
      bases,
      zones,
      manual,
      vlosM: c.vlosM,
      defaultRadiusM: zoneRadiusM,
      speed,
      elevationAt,
    })
  const layout = flights ? plannedLayout(flights) : null
  const refBase = referenceBase(bases, plan, ring)
  // as alturas de cada voo são relativas à zona da sua base (#202)
  const heightsFrom = () => {
    const blockRefs = blockReferences(flights, layout)
    const { waypoints } = plan
    return {
      reference: areaReference({
        ...{ elevationAt, waypoints, blocks: flights },
        ...{ blockRefs, refBase, zones },
      }),
      blockRefs,
    }
  }
  const heights = follow
    ? areaTerrainHeights({
        on: true,
        terrain,
        plan,
        blocks: flights,
        follow,
        ...heightsFrom(),
        // a rota já medida é a do plano por virar
        reliefRoute: plan === cutFrom ? reliefRoute : null,
      })
    : null
  // a ida da base e a volta, à volta das zonas a não sobrevoar (#279)
  const { terrainResult, transits } = withTransits(heights, {
    noFly,
    terrain,
    plan,
    blocks: flights,
    layout,
    single: refBase
      ? { ...measuredBases([refBase], zones, zoneRadiusM)[0], label: refBase.label }
      : null,
    follow,
    speed,
    vlosM: c.vlosM,
    safety: c.safety,
  })
  const blocks = withReliefTimes(flights, terrainResult, { speed, waypointStops, lineChangeS })
  /** A base de cada voo, com o alcance e a deslocação da rota que se exporta. */
  const layoutOf = (list) =>
    withFlownSight(plannedLayout(list), flownRoutes(list, terrainResult), c.vlosM)
  return {
    ...{ activeCells, planned, plan, terrainResult, transits, blocks, layoutOf },
    choiceLayout,
  }
}

/**
 * O que a divisão aplicou sozinha.
 * @typedef {object} AutoSlack
 * @property {number} pct a folga por voo
 * @property {number} askedPct e a pedida (split.slackPct)
 * @property {number|null} sideM o lado máximo dos blocos, ou null se só mudou a folga
 * @property {number} flights os voos da divisão
 * @property {number} flightsBefore e com o pedido
 */

/**
 * A divisão, com a folga automática quando faz falta; onde a folga não muda os blocos,
 * porque é o alcance visual que os limita, com um lado máximo menor (#262).
 *
 * As células desligadas e as bases à mão não contam: clicar num bloco não refaz os
 * outros debaixo do rato. Cada bloco conta com a base que lhe calha, e o que uma
 * escolha à mão fizer passar do tempo útil fica no aviso. Uma divisão que já se via inteira das bases não se troca por
 * outra que não se vê.
 *
 * As bases que «Propor bases» marcou também não contam (countedBases): a proposta fez-se
 * para estes blocos, e com ela aceite a divisão tem de ser a mesma.
 * @param {ReturnType<typeof areaCells>} division a divisão com a folga pedida
 * @param {Parameters<typeof areaCells>[0]} cells os argumentos de areaCells com que se fez
 * @param {FlightContext|null} context null: sem folga automática
 * @returns {{division: ReturnType<typeof areaCells>, autoSlack: AutoSlack|null,
 *   flown: ReturnType<typeof flightsOnDivision>|null}} `flown`: os voos da divisão com
 *   todas as células, se foi preciso contá-los e são os da missão (sem bases à mão nem
 *   propostas)
 */
export function withAutoSlack(division, cells, context) {
  const none = { division, autoSlack: null, flown: null }
  if (!context || !mosaicCellsOf(division)) return none
  if (!usesBatteryBlocks(cells.split, context.options.lineSurvey)) return none
  const usableS = (usableBatteryMin(context.batteryMin, context.reservePct) ?? 0) * 60
  const bases = countedBases(context.bases)
  const nearest = { ...context, bases, blockBase: null }
  const others =
    bases.length !== context.bases.length || Object.keys(context.blockBase?.map ?? {}).length > 0
  // a mesma divisão com outra folga, ou outro lado, não se voa outra vez
  /** @type {Map<string, any>} */
  const known = new Map()
  const fly = (d) => {
    const key = blockLayoutKey({ tiles: mosaicCellsOf(d)?.map((c) => c.ring) ?? null })
    if (!key) return null
    if (!known.has(key)) known.set(key, flightsUse(d))
    const use = known.get(key)
    return use && { ...use, division: d }
  }
  const flightsUse = (d) => {
    const flown = flightsOnDivision(nearest, { division: d })
    const byBlock = flown.blocks?.length ? flown.layoutOf(flown.blocks)?.byBlock : null
    const use = byBlock ? batteryUse(flown.blocks, byBlock, usableS) : null
    if (!use) return null
    const seen = flown.blocks.every(
      (b) =>
        byBlock[b.id].withinVlos &&
        !(context.flightRadiusM > 0 && enclosingRadius(b.waypoints) > context.flightRadiusM + 1),
    )
    return {
      flown,
      flights: use.flights,
      worstFrac: use.worstFrac,
      seen,
      ...divisionNeeds({
        blocks: flown.blocks,
        byBlock,
        usableS,
        speed: context.options.plan.speed,
        zoneRadiusM: context.zoneRadiusM,
        mosaic: d.mosaic,
        sideM: d.side,
        ring: context.planRing,
        holes: context.planHoles,
        bufferPct: context.options.plan.bufferPct,
      }),
    }
  }
  const now = fly(division)
  if (!now) return none
  const asked = { division, autoSlack: null, flown: others ? null : now.flown }
  if (!(now.worstFrac > 1)) return asked
  const from = slackPctOf(cells.split)
  const fits = (d) => d.worstFrac <= 1 && (d.seen || !now.seen)
  const best = fitSearch({
    from,
    now,
    // (com outro lado, os quadrados são outros)
    at: ({ pct, sideM }) =>
      fly(
        areaCells({
          ...cells,
          split: { ...cells.split, slackPct: pct },
          ...(sideM == null ? { squared: division.squared } : { maxSideM: sideM }),
        }),
      ),
    fits,
    limits: {
      triesMax: AUTO_SLACK_TRIES_MAX,
      tries: AUTO_SLACK_TRIES,
      flightsMax: AUTO_SLACK_FLIGHTS_MAX,
      costMax: AUTO_SLACK_COST_MS,
      needMax: AUTO_SLACK_NEED_MAX_PCT,
      descend: false,
      workMin: SIDE_WORK_MIN,
    },
  })
  if (!best) return asked
  return {
    division: best.tried.division,
    autoSlack: {
      pct: best.pct,
      askedPct: from,
      sideM: best.sideM,
      flights: best.tried.flights,
      flightsBefore: now.flights,
    },
    flown: others ? null : best.tried.flown,
  }
}

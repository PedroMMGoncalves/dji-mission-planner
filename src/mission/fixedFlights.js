/**
 * Voos feitos fixos. A meio de uma campanha marca-se uma zona nova, ou move-se uma base,
 * e a divisão refazia-se por inteiro: voos já voados deixavam de o estar, e o chão deles
 * voava-se outra vez. Aqui os voos feitos ficam como se voaram — as linhas, o rótulo e a
 * base — e só o resto da área se planeia de novo, na mesma grelha (rowsLeft).
 *
 *  - `split.fixedFlights` guarda-os no projecto (freezeFlights), com a grelha e a missão em
 *    que se voaram. Falta enquanto nada se fixou.
 *  - Só contam na mesma missão: outra altura, outro espaçamento, outro rumo ou outro sensor
 *    não juntam linhas com as deles (activeFixed). O guardado fica, para quando se voltar.
 *  - O plano do que falta faz-se como sempre, com a opção `flown`; os voos dele levam os
 *    números livres (freeIds), e no fim juntam-se-lhes os fixos (withFixed).
 *
 * Só nas divisões que cortam linhas («Blocos», «Linhas» e «Área máx.»). As células da
 * «Bateria», do mosaico e das partes importadas não se cortam assim, nem a dupla grelha, a
 * foto por waypoint, a gravação linha a linha da L3 e a fiada de amarração. Lógica pura.
 */
import * as turf from '@turf/turf'
import { flownRowShare } from '../utils/geo/flownRows.js'
import { insideTester, ringToPolygon } from '../utils/geo/polygon.js'
import { sweepArea } from '../utils/geo/sweep.js'
import { selfTransitM, shortDistM, stripRouteStats } from '../utils/geo.js'
import { metersPerDegLon } from '../utils/units.js'
import { noFlyOptions } from './areaPipeline/division.js'
import { TIE_EXTRA_FRAC } from './limits/controlLines.js'
import { FLOWN_AGAIN_FRAC } from './limits/division.js'

/**
 * Um voo fixo. `lines`: as linhas pela ordem de voo — a figura de calibração (`figure`), as
 * de sentido contrário (`back`), as do levantamento e, a partir de `controlFrom`, os troços
 * de controlo, com a linha de controlo inteira de cada um em `ties`. O voo só com a figura
 * não tem linhas: a figura é a do plano.
 * @typedef {{n: number, label: string, base: string|null, calibrationOnly?: boolean,
 *   lines?: number[][][], overshootM?: number, areaHa?: number, figure?: number,
 *   back?: number, controlFrom?: number|null, ties?: number[][][]}} FixedFlight
 */
/**
 * @typedef {{frame: import('../utils/geo/flownRows.js').FlownFrame,
 *   mission: Record<string, any>, flights: FixedFlight[]}} FixedFlights
 */
/**
 * Os voos fixos que contam no plano de agora. `flown`: a opção do plano (rowsLeft);
 * `figure` e `back`: um deles já leva a figura de calibração, ou as linhas nos dois
 * sentidos, com as do levantamento.
 * @typedef {{flights: FixedFlight[], flown: import('../utils/geo/flownRows.js').Flown|null,
 *   figure: boolean, back: boolean, numbers: Set<number>}} ActiveFixed
 */

const SPLITS = new Set(['blocks', 'lines', 'area'])

/**
 * A divisão de agora corta as linhas de uma grelha só? Só aí se podem fixar voos.
 * @param {{split: any, gridCells: any, options: any}} o `options`: areaOptions
 */
export function canFix({ split, gridCells, options }) {
  const { plan, repeats } = options
  const ties = !plan.tieLine || (plan.tieEveryM > 0 && repeats.tiePerBlock && split.mode !== 'area')
  return (
    SPLITS.has(split.mode) &&
    !gridCells &&
    !plan.crosshatch &&
    plan.photoMode !== 'waypoint' &&
    !plan.coreMarks &&
    ties
  )
}

/** A missão em que as linhas se juntam: a do registo (flownMissionOf), com o rumo delas. */
const missionKey = (mission, angleDeg) => ({
  ...mission,
  rumo: Math.round((((angleDeg % 180) + 180) % 180) * 100) / 100,
})
const sameKey = (a, b) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => a[k] === b[k])

/** O troço útil de uma linha: sem o prolongamento, se o tem. */
function coreOf([a, b], overshootM) {
  const m = shortDistM(a, b)
  if (!(overshootM > 0) || m <= 2 * overshootM) return [a, b]
  const f = overshootM / m
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  return [at(f), at(1 - f)]
}

const headOf = (f) => (f.figure ?? 0) + (f.back ?? 0)
const surveyOf = (f) => f.lines.slice(headOf(f), f.controlFrom ?? f.lines.length)

/**
 * Os voos fixos que contam: os da mesma missão, com alguma linha dentro da área.
 * @param {{split: any, ring: number[][]|null, gridCells: any, options: any,
 *   mission: Record<string, any>}} o `mission`: flownMissionOf
 * @returns {ActiveFixed|null}
 */
export function activeFixed({ split, ring, gridCells, options, mission }) {
  /** @type {FixedFlights|null|undefined} */
  const saved = split.fixedFlights
  if (!saved?.flights?.length || !ring || !canFix({ split, gridCells, options })) return null
  if (!sameKey(saved.mission, missionKey(mission, options.plan.angleDeg))) return null
  const inside = insideTester(ringToPolygon(ring))
  const mid = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const flights = saved.flights.filter(
    (f) =>
      f.calibrationOnly ||
      surveyOf(f).some((l) => [l[0], mid(l), l[1]].some(([x, y]) => inside(x, y))),
  )
  const flown = flights.filter((f) => !f.calibrationOnly)
  if (flights.length === 0) return null
  const cores = (list, f) => list.map((l) => coreOf(l, f.overshootM ?? 0))
  return {
    flights,
    flown: flown.length
      ? {
          frame: saved.frame,
          lines: flown.flatMap((f) => cores(surveyOf(f), f)),
          columns: flown.flatMap((f) =>
            f.controlFrom == null ? [] : cores(f.lines.slice(f.controlFrom), f),
          ),
          repeat: options.repeats.overlapLines,
        }
      : null,
    figure: flown.some((f) => f.figure),
    back: flown.some((f) => f.back),
    numbers: new Set(flights.map((f) => f.n)),
  }
}

/** A grelha do plano de agora (sweepArea), para os voos fixos a guardarem. */
function frameOf({ planRing, planHoles, noFly, options }) {
  const { plan } = options
  const sweep = sweepArea(planRing, { ...plan, ...noFlyOptions(noFly), holes: planHoles })
  if (!sweep || sweep.error) return null
  const [minX, , maxX] = sweep.bounds
  const { midLatRot: midLat, pivot, latStep, yRef } = sweep
  let xRef = (minX + maxX) / 2
  if (plan.tieEveryM > 0) {
    // a primeira da malha de routePlan
    const widthM = turf.distance([minX, midLat], [maxX, midLat], { units: 'meters' })
    const n = Math.max(1, Math.ceil(widthM / plan.tieEveryM - TIE_EXTRA_FRAC))
    xRef -= (((n - 1) / 2) * plan.tieEveryM) / metersPerDegLon(midLat)
  }
  return { pivot, yRef, latStep, midLat, xRef }
}

/**
 * Os voos feitos do plano de agora, para `split.fixedFlights`. Os que já estavam fixos
 * ficam com o que se guardou, e a grelha é a deles.
 * @param {{plan: any, blocks: any[]|null, byBlock: Record<string, any>|null,
 *   done: Set<string>, split: any, gridCells: any, planRing: number[][]|null,
 *   planHoles: number[][][]|null, noFly: any, options: any,
 *   mission: Record<string, any>}} o `done`: os rótulos dos voos feitos
 * @returns {FixedFlights|null} null onde não se podem fixar
 */
export function freezeFlights(o) {
  const { plan, blocks, byBlock, done, split, gridCells, options, mission } = o
  if (!plan?.lines || plan.error || plan.perLine || plan.cellPlans || !blocks?.length) return null
  if (!canFix({ split, gridCells, options })) return null
  const labelOf = (b) => byBlock?.[b.id]?.flightLabel || String(b.id)
  const flown = blocks.filter((b) => done.has(labelOf(b)))
  if (flown.length === 0) return null
  const known = new Map((split.fixedFlights?.flights ?? []).map((f) => [f.n, f]))
  const nFigure = plan.calFigure ?? plan.calLines ?? 0
  const figure = new Set(plan.lines.slice(0, nFigure))
  const back = new Set(plan.lines.slice(nFigure, plan.calLines ?? 0))
  const flights = flown.map((b) => {
    if (b.fixed) return known.get(b.fixed.n) ?? b.fixed
    const info = byBlock?.[b.id]
    const own = { n: info?.flight || b.id, label: labelOf(b), base: info?.baseId ?? null }
    if (b.calibrationOnly) return { ...own, calibrationOnly: true }
    const count = (set) => b.lines.filter((l) => set.has(l)).length
    return {
      ...own,
      lines: b.lines.map((l) => [l[0].slice(0, 2), l[l.length - 1].slice(0, 2)]),
      overshootM: options.plan.overshootM,
      areaHa: b.areaHa,
      ...(count(figure) ? { figure: count(figure) } : {}),
      ...(count(back) ? { back: count(back) } : {}),
      ...(b.controlFrom != null
        ? { controlFrom: b.controlFrom, ties: (b.controlPlanLines ?? []).map((i) => plan.lines[i]) }
        : {}),
    }
  })
  const fixed = blocks.some((b) => b.fixed && !b.calibrationOnly)
  const grid = (fixed && split.fixedFlights?.frame) || frameOf(o)
  if (!grid) return null
  const cuts = plan.stripCuts ?? grid.cuts
  return {
    frame: cuts ? { ...grid, cuts } : grid,
    mission: missionKey(mission, options.plan.angleDeg),
    flights,
  }
}

/** Os voos de agora que se fixavam são os que já estão fixos? */
export const sameFixed = (a, b) =>
  a === b ||
  (a?.flights.length === b?.flights.length &&
    (a?.flights ?? []).every((f) => b.flights.some((g) => g.n === f.n)))

/** O plano de uma área toda voada: nenhuma linha. */
export const nothingLeft = (planRing, planHoles, options) => {
  const area = ringToPolygon(planRing, planHoles)
  const areaHa = turf.area(area) / 10000
  const photos = options.photoIntervalM > 0
  return {
    area,
    lines: [],
    waypoints: [],
    stats: {
      ...{ lineCount: 0, waypointCount: 0, totalLineLengthM: 0, pathLengthM: 0 },
      photoCount: photos ? 0 : null,
      photoCountArea: photos && options.overshootM > 0 ? 0 : null,
      flightTimeS: 0,
      ...{ areaHa, bufferedAreaHa: areaHa },
    },
  }
}

/** A que linha voada corresponde uma linha do plano do que falta, se só a repete; senão null. */
function repeatedBy(seg, fixed, overshootM) {
  if (!fixed.flown?.lines.length) return null
  const { share, at } = flownRowShare(coreOf(seg, overshootM), fixed.flown)
  return share >= FLOWN_AGAIN_FRAC ? at : null
}

/**
 * Os voos do que falta com os números que os fixos deixam livres; um só com linhas
 * repetidas não se voa.
 * @template {any[]|null} T
 * @param {T} blocks
 * @param {ActiveFixed|null} fixed
 * @param {{overshootM: number, spacingM: number}} plan
 * @returns {T}
 */
export function freeIds(blocks, fixed, { overshootM, spacingM }) {
  if (!fixed || !blocks) return blocks
  const figure = fixed.flights.find((f) => f.calibrationOnly)
  let next = 0
  const free = () => {
    do next += 1
    while (fixed.numbers.has(next))
    return next
  }
  const out = []
  for (const b of blocks) {
    if (b.calibrationOnly) {
      out.push(figure ? { ...b, id: figure.n, fixed: figure } : { ...b, id: free() })
      continue
    }
    const survey = b.lines.slice(0, b.controlFrom ?? b.lines.length)
    const again = survey.filter((l) => repeatedBy(l, fixed, overshootM) != null)
    if (again.length === survey.length) continue
    const againM = again.reduce((m, l) => {
      const [p, q] = coreOf(l, overshootM)
      return m + shortDistM(p, q)
    }, 0)
    out.push({
      ...b,
      id: free(),
      areaHa: Math.max(0, b.areaHa - (againM * spacingM) / 10000),
      ownLines: true,
    })
  }
  return /** @type {T} */ (out)
}

/**
 * Os voos fixos como blocos do plano.
 * @param {ActiveFixed} fixed
 * @param {{speed: number, lineChangeS: number|null, waypointStops: string, overheadS: number,
 *   baseZones: Array<{point: number[], radiusM: number}>}} o
 */
export function fixedBlocks(fixed, { speed, lineChangeS, waypointStops, overheadS, baseZones }) {
  return fixed.flights
    .filter((f) => !f.calibrationOnly)
    .map((f) => {
      const lines = f.lines ?? []
      const waypoints = lines.flat()
      const { flightTimeS } = stripRouteStats(waypoints, {
        ...{ speed, waypointStops, lineChangeS, lines },
        lineCount: lines.length,
      })
      return {
        id: f.n,
        fixed: f,
        ...{ lines, waypoints },
        areaHa: f.areaHa ?? 0,
        lengthM: lines.reduce((m, l) => m + shortDistM(l[0], l[1]), 0),
        transitS: 0,
        timeS: flightTimeS,
        selfTransitS: selfTransitM(lines, baseZones) / speed,
        ...(overheadS > 0 ? { overheadS } : {}),
        ownLines: true,
        ...(f.controlFrom != null ? { controlFrom: f.controlFrom } : {}),
        ...(headOf(f) ? { calibration: true } : {}),
      }
    })
}

/** Os voos do que falta e os fixos, pelo número. */
export const allFlights = (blocks, fixed) =>
  [...(blocks ?? []), ...fixed].sort((a, b) => a.id - b.id)

const sameEnds = (a, b) => a[0] === b[0] && a[1] === b[1]

/**
 * O plano e os voos com os fixos: as linhas do que falta e as deles, na ordem que o plano
 * tem sempre — a figura e as de sentido contrário, o levantamento, o controlo.
 * @param {{plan: any, blocks: any[]|null}} left o plano do que falta e os seus voos (freeIds)
 * @param {ActiveFixed} fixed
 * @param {any[]} own fixedBlocks
 * @param {{overshootM: number, speed: number, lineChangeS: number|null, waypointStops: string,
 *   calRaiseM?: number}} o
 * @returns {{plan: any, blocks: any[]}}
 */
export function withFixed({ plan, blocks }, fixed, own, o) {
  const { overshootM, speed, lineChangeS, waypointStops, calRaiseM = 0 } = o
  const calLines = plan.calLines ?? 0
  const calFigure = plan.calFigure ?? calLines
  const tieFrom = plan.tieStartLine ?? plan.lines.length
  const parts = own.map((b) => {
    const f = b.fixed
    const head = headOf(f)
    const to = f.controlFrom ?? f.lines.length
    return {
      figure: f.lines.slice(0, f.figure ?? 0),
      back: f.lines.slice(f.figure ?? 0, head),
      survey: f.lines.slice(head, to),
    }
  })
  const figure = [...plan.lines.slice(0, calFigure), ...parts.flatMap((p) => p.figure)]
  const back = [...plan.lines.slice(calFigure, calLines), ...parts.flatMap((p) => p.back)]
  const survey = [...plan.lines.slice(calLines, tieFrom), ...parts.flatMap((p) => p.survey)]
  // uma linha de controlo que vários voos fixos voaram entra uma vez
  /** @type {Map<string, number>} */
  const tieAt = new Map()
  const ties = plan.lines.slice(tieFrom)
  const tieStart = figure.length + back.length + survey.length
  const tieOf = (t) => {
    const key = JSON.stringify(t)
    if (!tieAt.has(key)) {
      tieAt.set(key, tieStart + ties.length)
      ties.push(t)
    }
    return tieAt.get(key)
  }
  const fixedTies = own.map((b) => (b.fixed.ties ?? []).map(tieOf))
  // e as que os voos novos levam só suas (ownControls.js)
  for (const b of blocks ?? [])
    for (const t of b.controlPlanLines ?? []) if (Array.isArray(t)) tieOf(t)
  const lines = [...figure, ...back, ...survey, ...ties]
  const waypoints = lines.flatMap((l) => [l[0], l[l.length - 1]])
  const head = figure.length + back.length
  // as linhas do levantamento que o plano do que falta repete das voadas
  const flownFrom = head + tieFrom - calLines
  /** @type {Record<number, number>} */
  const repeatOf = {}
  for (let i = calLines; i < tieFrom; i++) {
    const at = repeatedBy(plan.lines[i], fixed, overshootM)
    if (at != null) repeatOf[head + i - calLines] = flownFrom + at
  }
  const moved = (i) =>
    i >= tieFrom
      ? tieStart + i - tieFrom
      : i >= calLines
        ? head + i - calLines
        : i < calFigure
          ? i
          : i - calFigure + figure.length
  const reciprocalOf = [
    ...(plan.reciprocalOf ?? []).map(moved),
    ...parts
      .flatMap((p) => p.back)
      .map((l) => lines.findIndex((s) => sameEnds(s[0], l[1]) && sameEnds(s[1], l[0]))),
  ]
  const ownS = own.reduce((s, b) => s + b.timeS, 0)
  const { pathLengthM } = stripRouteStats(waypoints, {
    ...{ speed, waypointStops, lineChangeS, lines },
    lineCount: lines.length,
  })
  const {
    calLines: _c,
    calFigure: _f,
    tieStartLine: _t,
    reciprocalOf: _r,
    pieces: _p,
    ...rest
  } = plan
  return {
    plan: {
      ...rest,
      ...{ lines, waypoints },
      ...(head ? { calLines: head, calFigure: figure.length } : {}),
      ...(figure.length ? { calRaiseM: plan.calRaiseM ?? calRaiseM } : {}),
      ...(reciprocalOf.length ? { reciprocalOf } : {}),
      ...(ties.length ? { tieStartLine: tieStart } : {}),
      ...(plan.strips
        ? {
            strips: plan.strips.map((s) => ({
              ...s,
              lines: s.lines.map(moved),
              ties: s.ties.map(moved),
            })),
          }
        : {}),
      ...(Object.keys(repeatOf).length ? { repeatOf } : {}),
      fixedFlights: fixed.flights.length,
      stats: {
        ...plan.stats,
        lineCount: lines.length,
        waypointCount: waypoints.length,
        totalLineLengthM: lines.reduce((m, l) => m + shortDistM(l[0], l[l.length - 1]), 0),
        pathLengthM,
        flightTimeS: (plan.stats.flightTimeS ?? 0) + ownS,
      },
    },
    blocks: allFlights(
      (blocks ?? []).map((b) =>
        b.controlPlanLines
          ? {
              ...b,
              controlPlanLines: b.controlPlanLines.map((t) =>
                Array.isArray(t) ? tieOf(t) : moved(t),
              ),
            }
          : b,
      ),
      own.map((b, i) =>
        b.fixed.controlFrom != null ? { ...b, controlPlanLines: fixedTies[i] } : b,
      ),
    ),
  }
}

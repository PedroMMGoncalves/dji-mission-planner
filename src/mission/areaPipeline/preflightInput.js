/**
 * Etapa 6 da missão de área: o que o preflight lê do plano, dos voos e do sensor —
 * os rótulos dos voos, o levantamento do magnetómetro, a nuvem da L3, a distância
 * mínima do LiDAR e as zonas a não sobrevoar. preflightFor.js junta-o ao resto do
 * estado do separador. Lógica pura, chamada por usePreflight.
 */
import * as turf from '@turf/turf'
import { coordinatedTurnAt } from '../../utils/exporters.js'
import { distanceToArea } from '../../utils/geo.js'
import { insideTester, ringToPolygon } from '../../utils/geo/polygon.js'
import { crossingHeights, crossingLimitM, magToleranceM } from '../magHeights.js'
import {
  MAG_TURN_DAMPING_M,
  angleToStrike,
  controlCrossings,
  flightGroups,
  isLineSurvey,
  isMagnetometer,
  lineTable,
  magCornerDampingM,
  overlapUnused,
  reciprocalState,
  timeModelFor,
} from '../magnetometer.js'
import { noFlyCheck, noFlyStripM, routeCrossings, routeTooClose } from '../noFly.js'
import {
  CALIBRATIONS_PER_FLIGHT,
  calibrationS,
  pointCloudPhotos,
  pointCloudTurnM,
} from '../pointCloud.js'
import { MAX_CHECKED_LINES, NO_FLY_NEAR_FRAC } from '../limits/controlLines.js'

/**
 * O rótulo do voo de cada bloco (o do mapa e do ficheiro): um só identificador
 * visível no cartão, no preflight e nas fichas (M3-U4).
 * @param {any} layout layoutBlocks
 * @returns {Record<string, string>}
 */
export function flightLabelsOf(layout) {
  /** @type {Record<string, string>} */
  const out = {}
  for (const [id, info] of Object.entries(layout?.byBlock ?? {}))
    if (info?.flightLabel) out[id] = info.flightLabel
  return out
}

/**
 * O voo a que um índice da rota de verificação pertence (os blocos seguem-se pela
 * ordem da rota; os cortes em `breaks`), ou null sem divisão.
 * @param {any} view a rota de verificação (activeRoute)
 * @param {any[]|null} blocks
 * @param {Record<string, string>} labels flightLabelsOf
 * @returns {((i: number) => string|null)|null}
 */
export function flightAtIndex(view, blocks, labels) {
  if (!view?.breaks?.length || !blocks?.length) return null
  const starts = [0, ...view.breaks]
  const withWps = blocks.filter((b) => b.waypoints?.length > 0)
  return (i) => {
    let k = 0
    while (k + 1 < starts.length && i >= starts[k + 1]) k += 1
    const b = withWps[k]
    return b ? (labels[b.id] ?? String(b.id)) : null
  }
}

/**
 * A nuvem de pontos da L3 (#77): o que falta confirmar, a calibração do IMU e o
 * seu tempo por voo, e a versão do WPML contra a do ficheiro. null sem ela.
 * @param {any} pc a nuvem do WPML (missionWpml)
 * @param {{altitudeM: number, speed: number, minSpeed: number, frontOverlapPct: number,
 *   wpmlVersion: string, t: (key: string) => string}} o
 */
export function pointCloudInput(
  pc,
  { altitudeM, speed, minSpeed, frontOverlapPct, wpmlVersion, t },
) {
  if (!pc) return null
  const photos = pointCloudPhotos({ altitudeM, speed, frontOverlapPct })
  const label = {
    rate: 'cp.acq.rate',
    returns: 'cp.acq.returns',
    scan: 'cp.acq.scan',
    photo: 'cp.acq.photo',
  }
  return {
    missing: pc.missing.map((k) => t(label[k])),
    imuCalibration: pc.imuCalibration,
    calibrationS: pc.imuCalibration
      ? CALIBRATIONS_PER_FLIGHT * calibrationS(pc.calibration, speed)
      : 0,
    wpmlVersion,
    wpmlReference: pc.wpmlVersion ?? null,
    photos: photos ? { ...photos, askedPct: frontOverlapPct, speed, minSpeed } : null,
  }
}

/**
 * A distância mínima a que o LiDAR mede, contra a altura; null com outro sensor.
 * @param {string} sensorType
 * @param {{minRangeM?: number}} payload
 * @param {number} altitudeM
 */
export const lidarRangeInput = (sensorType, payload, altitudeM) =>
  sensorType === 'lidar' && payload.minRangeM > 0
    ? { minRangeM: payload.minRangeM, altitudeM }
    : null

/**
 * O levantamento com magnetómetro: o prolongamento que sai do corte, o modelo de
 * tempo, as linhas mais curtas do que dois prolongamentos, os cruzamentos com o
 * controlo e o voo de calibração. null com outro sensor.
 * @param {{sensorType: string, params: Record<string, any>, speed: number, spacingM: number,
 *   plan: any, blocks: any[]|null, terrainResult: any, toleranceM: number,
 *   ring: number[][]|null, splitMode?: string|null, grid?: boolean, labels?: Record<string, string>,
 *   done?: Set<string>|null}} o `labels`: flightLabelsOf; `done`: os voos feitos; `plan`: o plano válido, ou null;
 *   `toleranceM`: a do seguimento de terreno, como se pediu; `splitMode`: a divisão em voos;
 *   `grid`: as células vêm num ficheiro
 */
export function magnetometerInput({
  sensorType,
  params,
  speed,
  spacingM,
  plan,
  blocks,
  terrainResult,
  toleranceM: askedM,
  ring,
  splitMode = null,
  grid = false,
  labels = {},
  done = null,
}) {
  if (!isMagnetometer(sensorType)) return null
  const overshootM = Math.max(0, params.overshoot || 0)
  const { lineChangeS, overheadS } = timeModelFor(params, sensorType)
  const cal = plan?.calLines > 0 ? plan.calLines : 0
  let shortLines = 0
  // (os lados da manobra de calibração não são linhas do levantamento, #108; em células, as
  // de sentido contrário estão à cabeça de uma delas)
  const backFrom = plan?.reciprocalFrom ?? Infinity
  const backN = plan?.reciprocalFrom != null ? plan.reciprocalOf.length : 0
  const survey = (plan?.lines ?? []).filter(
    (_, i) => i >= cal && !(i >= backFrom && i < backFrom + backN),
  )
  for (const seg of survey) {
    const core = turf.distance(seg[0], seg[1], { units: 'meters' }) - 2 * overshootM
    if (overshootM > 0 && core < 2 * overshootM) shortLines += 1
  }
  // a diferença de altura entre linhas e controlo onde se cruzam (#140)
  const tf = terrainResult && !terrainResult.error ? terrainResult : null
  const starts = controlStarts(plan, blocks)
  const heights = tf
    ? crossingHeights(
        blocks?.length && tf.blocks3
          ? tf.blocks3.map((b) => ({
              tf: b,
              controlFrom: starts.of.get(b.id) ?? null,
              calLines: b.calibration ? cal : (b.reciprocalLines ?? 0),
            }))
          : [{ tf, controlFrom: plan?.tieStartLine ?? null, calLines: cal }],
        crossingLimitM(params.altitude),
        { across: starts.across },
      )
    : null
  const toleranceM = magToleranceM(askedM, { altitudeM: params.altitude, spacingM })
  // acima disto a verificação par a par demora mais do que o plano (#146)
  const table =
    plan && plan.lines.length <= MAX_CHECKED_LINES ? lineTable(plan, { blocks, overshootM }) : []
  const carrier = blocks?.length > 1 ? blocks.find((b) => b.reciprocalLines) : null
  const crossings = params.magControlEvery > 0 ? controlCrossings(table) : { lines: 0, under: 0 }
  return {
    overshootM,
    speed,
    underCrossed: crossings.under,
    surveyLines: crossings.lines,
    // (por área, o controlo vai inteiro nos últimos voos)
    bareFlights:
      params.magControlEvery > 0 && splitMode !== 'area'
        ? withoutControl(table, blocks, labels, done, starts.of)
        : [],
    surveyRows: plan
      ? (plan.surveyRows ??
        (Number.isInteger(plan.tieStartLine) ? plan.tieStartLine - cal : survey.length))
      : null,
    crossingHeights: heights,
    toleranceM: toleranceM < askedM ? toleranceM : null,
    toleranceAskedM: askedM,
    // o corte que o prolongamento dá de facto: o parâmetro está limitado
    // em metros, e a velocidades altas dá menos segundos do que o pedido (#108)
    cutS: speed > 0 && overshootM > 0 ? overshootM / speed : params.magCutS,
    lineChangeS,
    overheadMin: overheadS / 60,
    shortLines,
    // desenho do levantamento (magDesignItems)
    altitudeM: params.altitude,
    spacingM,
    objective: params.magObjective,
    minSourceM: params.magMinSourceM,
    strikeOn: Boolean(params.magStrikeOn),
    angleToStrike: angleToStrike(params.angle, params.magStrikeDeg || 0),
    controlEvery: params.magControlEvery,
    overlapLines: params.magOverlapLines,
    margin: Boolean(params.magMargin),
    calibration: {
      on: Boolean(params.magCalibration),
      placed: Boolean(params.magCalPlaced),
      applied: (plan?.calFigure ?? plan?.calLines ?? 0) > 0,
      // (sem plano não há divisão em que não caiba)
      planned: Boolean(plan),
      // com bases, um voo só seu por regra (#268)
      apart: Boolean(plan?.calApart),
      // sem elas, o primeiro voo só leva a figura porque não coube (splitIntoBlocks)
      alone: !plan?.calApart && blocks?.length > 1 && blocks[0].calibrationOnly === true,
      // distância à área: um ponto esquecido de outra área ia no 1.º voo (#139)
      distanceM:
        params.magCalPlaced && ring
          ? distanceToArea([params.magCalLon, params.magCalLat], ring)
          : null,
      sideM: params.magCalSideM,
      heightM: Math.max(params.altitude, params.magCalHeightM),
    },
    reciprocal: params.magReciprocal ? reciprocalState(plan, table) : null,
    // a divisão de uma versão anterior, que não levava a figura nem estas linhas
    asFlown: Boolean(plan?.asFlown),
    // em células, o voo que leva as linhas nos dois sentidos pode não ser o primeiro
    reciprocalFlight: carrier ? (labels[carrier.id] ?? String(carrier.id)) : null,
    flights: blocks?.length ?? 1,
    // voos que o nivelamento não consegue ligar entre si (#142)
    flightGroups: blocks?.length > 1 ? flightGroups(table).length : 1,
    // onde nenhum voo repete linhas de outro, o aviso diz o que resolve ali
    noOverlap: overlapUnused(splitMode, grid),
  }
}

/**
 * Em que linha de cada voo começa o controlo. Os voos que cortam as linhas de controlo
 * trazem-no (`controlFrom`); os da divisão por área e o das linhas a seguir ao voo de
 * calibração, em «Voo único», são o plano cortado por ordem, e conta-se a partir dele.
 * @param {any} plan
 * @param {any[]|null} blocks
 * @returns {{of: Map<number, number>, across: boolean}} `across`: contado do plano, com o
 *   controlo talvez noutro voo do que as linhas que cruza
 */
function controlStarts(plan, blocks) {
  /** @type {Map<number, number>} */
  const of = new Map()
  const flown = blocks ?? []
  for (const b of flown) if (Number.isInteger(b.controlFrom)) of.set(b.id, b.controlFrom)
  const n = flown.reduce((sum, b) => sum + b.lines.length, 0)
  const across = of.size === 0 && Number.isInteger(plan?.tieStartLine) && n === plan.lines.length
  let at = 0
  for (const b of across ? flown : []) {
    of.set(b.id, Math.min(b.lines.length, Math.max(0, plan.tieStartLine - at)))
    at += b.lines.length
  }
  return { of, across }
}

/**
 * Os rótulos dos voos por fazer com linhas do levantamento e nenhuma de controlo que as cruze.
 * @param {ReturnType<typeof lineTable>} table
 * @param {Map<number, number>} starts controlStarts
 */
function withoutControl(table, blocks, labels, done, starts) {
  if (!(blocks?.length > 1) || !table.length) return []
  const label = (b) => labels[b.id] ?? String(b.id)
  return blocks
    .filter((b) => !b.calibrationOnly && b.lines.length > 0 && !done?.has(label(b)))
    .filter((b) => (starts.get(b.id) ?? b.lines.length) === b.lines.length)
    .map(label)
}

/**
 * Os pontos da figura de calibração que a rota da área leva; null sem ela.
 * @param {any} plan o plano válido, ou null
 * @returns {number[][]|null}
 */
export function figureOf(plan) {
  const n = plan?.calFigure ?? plan?.calLines ?? 0
  return n > 0 ? plan.lines.slice(0, n).flat() : null
}

/**
 * As zonas a não sobrevoar (#86): o que a rota de verificação (a que se exporta,
 * voo a voo) e os trânsitos de e para a base ainda cruzam. Nos outros modos a rota
 * não se desvia das zonas: só se verifica (#154). null sem zonas.
 * @param {import('./division.js').NoFlyPlan} zones
 * @param {{isArea: boolean, waypoints: number[][]|null, breaks: number[]|null,
 *   baseOf: (flight: number) => number[]|null, sensor: any, overshootM: number,
 *   flightOfIndex: ((i: number) => string|null)|null,
 *   transits?: import('../transitDetour.js').TransitReport[]|null,
 *   labels?: Record<string, string>,
 *   figure?: number[][]|null,
 *   flown?: ReturnType<typeof flownNow>,
 *   legs?: ReturnType<typeof import('../modeTransit.js').modeTransit>|null}} o `baseOf`: o
 *   ponto da base de cada voo; `legs`: nos outros modos, o que o trânsito faz às zonas;
 *   `figure`: figureOf(plano); `transits`: na área, por onde vai o trânsito de cada um; `labels`: flightLabelsOf;
 *   `flown`: os voos já feitos que não se verificam (flownNow)
 */
export function noFlyInput(
  zones,
  {
    isArea,
    waypoints,
    breaks,
    baseOf,
    sensor,
    overshootM,
    flightOfIndex,
    transits = null,
    labels = {},
    legs = null,
    figure = null,
    flown = null,
  },
) {
  if (!zones?.zones?.length) return null
  // as curvas coordenadas cortam os cantos (as mesmas da exportação)
  const line = isLineSurvey(sensor.type)
  const maxM = !isArea ? null : line ? MAG_TURN_DAMPING_M : pointCloudTurnM(sensor)
  const cornerM = line ? magCornerDampingM(overshootM) : null
  const legsNow = transits?.filter((t) => !flown?.ids.has(t.id)) ?? null
  const {
    crossings,
    curves,
    at,
    index,
    transit,
    near,
    figure: onFigure,
  } = noFlyCheck(zones, waypoints, {
    breaks,
    figure,
    baseOf,
    skip: flown?.skip ?? null,
    dampingAt: maxM
      ? (flight, i) => coordinatedTurnAt(flight, i, maxM, cornerM)?.damping ?? 0
      : null,
  })
  return {
    checkOnly: !isArea,
    curves,
    zones: zones.zones.length,
    cuts: zones.cuts,
    marginM: zones.marginM,
    stripM: noFlyStripM(zones.marginM, overshootM),
    lostHa: zones.lostHa,
    flown: flown?.overZone ?? [],
    cutUnknown: zones.cutUnknown ?? [],
    goneBy: zones.goneBy ?? [],
    crossings,
    figure: onFigure,
    at,
    flight: index != null && flightOfIndex ? flightOfIndex(index) : null,
    transit: legs?.crossings ?? transit,
    transitNear: legs?.near ?? null,
    transitUnknown: legs?.unknown ?? false,
    transits:
      legsNow?.map(({ id, way: _way, back: _back, ...t }) => ({
        ...t,
        // o que ainda cruza uma zona, visto na rota que se exporta
        problem: t.problem ?? (transit > 0 && legsNow?.every((x) => x.returns) ? 'path' : null),
        flight: id == null ? '1' : (labels[id] ?? String(id)),
      })) ?? null,
    near: near
      ? {
          distM: near.distM,
          at: near.at,
          curve: near.curve,
          flight: flightOfIndex ? flightOfIndex(near.index) : null,
        }
      : null,
  }
}

/**
 * Os voos feitos fixos (fixedFlights.js) que a área ou as zonas de agora já não deixavam
 * voar assim: voaram-se antes. Não se verificam nem se voltam a exportar, e diz-se quais.
 * @param {{blocks: any[]|null, waypoints: number[][]|null, breaks: number[]|null,
 *   ring: number[][]|null, zones: import('./division.js').NoFlyPlan, done: Set<string>|null,
 *   labels: Record<string, string>,
 *   transits: import('../transitDetour.js').TransitReport[]|null}} o `waypoints` e `breaks`:
 *   a rota que se exporta, voo a voo; `done`: os rótulos dos voos marcados feitos
 * @returns {{ids: Set<any>, skip: Set<number>, overZone: string[], outside: string[],
 *   blocks: any[]}|null} `ids` e `skip`: os que tocam numa zona, ou passam a menos da
 *   distância pedida, pelo bloco e pela ordem na rota; `outside`: os que têm linhas fora do
 *   contorno; `blocks`: os voos por fazer (todos, se não faltar nenhum); null sem voos
 *   fixos feitos
 */
export function flownNow({ blocks, waypoints, breaks, ring, zones, done, labels, transits }) {
  const label = (b) => labels[b.id] ?? String(b.id)
  const kept = (b) => Boolean(b.fixed && done?.has(label(b)))
  if (!blocks?.some(kept)) return null
  const starts = [0, ...(breaks ?? [])]
  const inside = ring ? insideTester(ringToPolygon(ring)) : () => true
  /** @type {{ids: Set<any>, skip: Set<number>, overZone: string[], outside: string[]}} */
  const out = { ids: new Set(), skip: new Set(), overZone: [], outside: [] }
  blocks
    .filter((b) => b.waypoints?.length > 0)
    .forEach((b, k) => {
      if (!kept(b)) return
      const { lines = [], figure = 0 } = b.fixed
      const mids = lines.slice(figure).map(([p, q]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])
      if (mids.some(([x, y]) => !inside(x, y))) out.outside.push(label(b))
      if (!zones?.zones?.length) return
      const route = waypoints?.slice(starts[k], starts[k + 1] ?? waypoints.length) ?? b.waypoints
      const hit =
        routeCrossings(route, zones.zones).n > 0 ||
        routeTooClose(route, zones.zones, zones.marginM, NO_FLY_NEAR_FRAC) ||
        transits?.some((t) => t.id === b.id && t.problem)
      if (!hit) return
      out.ids.add(b.id)
      out.skip.add(k)
      out.overZone.push(label(b))
    })
  const left = blocks.filter((b) => !kept(b))
  return { ...out, blocks: left.length ? left : blocks }
}

/**
 * De onde descola cada voo da área: da base do bloco, senão da de referência; o voo
 * só com a figura de calibração, do ponto dela.
 * @param {{blocks: any[]|null, layout: any, basePoint: number[]|null}} o
 * @returns {(flight: number) => number[]|null}
 */
export function flightBasePoint({ blocks, layout, basePoint }) {
  const own = blocks?.filter((b) => b.waypoints?.length > 0)
  return (k) => {
    const info = own?.[k] ? layout?.byBlock?.[own[k].id] : null
    const baseId = info?.baseId
    const point = baseId != null ? layout?.bases?.find((s) => s.id === baseId)?.point : null
    return info?.takeoff ?? point ?? basePoint ?? null
  }
}

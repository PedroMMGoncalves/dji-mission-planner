/**
 * Cada voo de um corte por linhas começa, e se puder acaba, do lado da sua base, como as
 * células (planArea): as mesmas linhas, noutro sentido ou pela ordem contrária.
 *
 * O corte não muda: cada voo fica com as linhas que tinha, e os voos já feitos continuam a
 * ser os mesmos. Mudam a ordem e o sentido em que se voam, e o plano leva-os pela mesma
 * ordem (o seguimento de terreno, o mapa e a exportação de um voo só lêem-no a ele).
 *
 * No magnetómetro o sentido das linhas leva o erro de rumo: vira-se em todos os voos ou em
 * nenhum, para continuar alternado de linha para linha, também de um voo para o seguinte, e
 * para as linhas repetidas e as de sentido contrário formarem os mesmos pares. A ordem
 * escolhe-se voo a voo. As linhas de controlo continuam no fim, a começar pela mais perto. A
 * figura de calibração não se toca. Lógica pura.
 */
import { shortDistM } from '../utils/geo/distance.js'
import { startAwayFrom } from '../utils/geo/controlLines.js'
import { stripRouteStats } from '../utils/geo/flightTime.js'
import { reverseMarks } from '../utils/geo/flightPlan.js'
import { linksOutsideM, nearArea } from '../utils/geo/insideLinks.js'
import { bestWay, linksCanLeave } from './areaPlan.js'
import { blockTransits } from './baseLayout.js'
import { RELIEF_MARGIN_S } from './limits/battery.js'
import { MIN_INSIDE_GAIN_M, MIN_LINK_M } from './limits/geometry.js'

/**
 * Uma linha com os seus waypoints e as acções deles (lista esparsa).
 * @typedef {{line: number[][], waypoints: number[][], marks: any[]}} Pass
 */

const lastOf = (list) => list[list.length - 1]

/** As linhas de uma rota (o plano ou um voo), cada uma com os seus waypoints. */
function passesOf({ lines, waypoints, perLine, perWaypoint }) {
  let at = 0
  return lines.map((line, i) => {
    const n = perLine?.[i] ?? 2
    const from = at
    at += n
    return {
      line,
      waypoints: waypoints.slice(from, at),
      marks: (perWaypoint ?? []).slice(from, at),
    }
  })
}

/**
 * A mesma linha voada ao contrário. Uma linha repetida em dois voos é um só objecto, por
 * onde a tabela das linhas a reconhece no plano (lineTable), e continua a sê-lo.
 */
function flipper() {
  /** @type {Map<number[][], number[][]>} */
  const known = new Map()
  return (/** @type {any} */ p) => {
    if (!known.has(p.line)) known.set(p.line, [...p.line].reverse())
    return {
      ...p,
      line: known.get(p.line),
      waypoints: [...p.waypoints].reverse(),
      marks: reverseMarks(p.marks, p.waypoints.length),
    }
  }
}

/**
 * A rota de uma lista de linhas, com os campos que `like` tem.
 * @param {Pass[]} passes
 * @param {any} like
 */
function routeOf(passes, like) {
  const waypoints = []
  const perWaypoint = []
  for (const p of passes) {
    p.marks.forEach((m, i) => {
      if (m) perWaypoint[waypoints.length + i] = m
    })
    waypoints.push(...p.waypoints)
  }
  return {
    lines: passes.map((p) => p.line),
    waypoints,
    ...(like.perLine ? { perLine: passes.map((p) => p.waypoints.length) } : {}),
    ...(like.perWaypoint ? { perWaypoint } : {}),
  }
}

/**
 * As linhas de controlo pela ordem de voo, a partir do fim da última do levantamento: a
 * mais próxima primeiro, como splitIntoBlocks as põe.
 */
function chained(controls, from, overshootM) {
  const left = [...controls]
  const out = []
  let pos = from
  while (left.length) {
    const far = left.map(({ line }) => Math.min(shortDistM(pos, line[0]), shortDistM(pos, line[1])))
    const [c] = left.splice(far.indexOf(Math.min(...far)), 1)
    const [a, b] = c.line
    const seg = startAwayFrom(
      pos,
      shortDistM(pos, b) < shortDistM(pos, a) ? [b, a] : [a, b],
      overshootM,
    )
    out.push({ ...c, line: seg, waypoints: [...seg], marks: [] })
    pos = seg[1]
  }
  return out
}

/** A ligação mais curta entre linhas seguidas (m). */
const shortestLinkM = (lines) =>
  Math.min(...lines.slice(1).map((l, i) => shortDistM(lastOf(lines[i]), l[0])))

/**
 * As maneiras de voar um voo: a de sempre, ao espelho, pela ordem contrária, e as duas.
 * @param {any} block
 * @param {{order: boolean, overshootM: number, n: number, flip: (p: any) => any}} o
 *   `order`: pode-se trocar a ordem; `n`: as linhas do levantamento, antes das de controlo
 */
function waysOf(block, { order, overshootM, n, flip }) {
  const passes = passesOf(block).map((p, i) => ({
    ...p,
    planLine: i < n ? null : (block.controlPlanLines?.[i - n] ?? null),
  }))
  const survey = passes.slice(0, n)
  const controls = passes.slice(n)
  const way = (mirror, reverse) => {
    if (!mirror && !reverse) return { mirror, route: block, block }
    const turned = mirror ? survey.map(flip) : [...survey]
    if (reverse) turned.reverse()
    const ties = controls.length ? chained(controls, lastOf(lastOf(turned).line), overshootM) : []
    const route = routeOf([...turned, ...ties], block)
    return {
      mirror,
      route,
      block: {
        ...block,
        ...route,
        ...(block.controlPlanLines ? { controlPlanLines: ties.map((c) => c.planLine) } : {}),
      },
    }
  }
  if (!survey.length) return [way(false, false)]
  return [
    way(false, false),
    way(true, false),
    ...(order && survey.length > 1 ? [way(false, true), way(true, true)] : []),
  ]
}

/** O primeiro e o último waypoint de uma rota. */
const endsOf = ({ waypoints }) => [waypoints[0], lastOf(waypoints)]

/**
 * @param {object} o
 * @param {any} o.plan plano de área válido
 * @param {any[]|null} o.blocks o corte (planBlocks), ou null numa rota só
 * @param {any} o.towards o que blockTransits pede das bases: `bases`, `zones`, `manual`,
 *   `vlosM`, `defaultRadiusM`, `noFlyZones` e `wayM` (transitLength)
 * @param {{speed: number, lineChangeS?: number|null, waypointStops?: string,
 *   overshootM?: number}} o.options as do plano
 * @param {{ring: number[][]|null, holes?: number[][][]|null, avoid?: any[]|null}} o.area a
 *   área de planeamento, para as ligações não passarem a sair dela
 * @param {number} o.usefulS o tempo útil de um voo, já sem o tempo fixo
 * @param {((blocks: any[]) => any[]|null)|null} [o.reliefTimes] o tempo dos voos com o relevo
 * @param {((lines: number[][][]) => boolean)|null} [o.clear] com voos fixos: a rota não
 *   atravessa o chão já voado (linksClear)
 * @returns {{plan: any, blocks: any[]|null}} os mesmos objectos quando nada muda
 */
export function flightsTowardsBases({
  plan,
  blocks,
  towards,
  options,
  area,
  usefulS,
  reliefTimes = null,
  clear = null,
}) {
  const same = { plan, blocks }
  if (!plan?.lines?.length || plan.error || !towards.bases?.length) return same
  const { speed, lineChangeS = null, waypointStops = 'corners', overshootM = 0 } = options
  const measured = Number.isFinite(lineChangeS)
  // (uma rota só da câmara e do LiDAR já vem do lado da base, de planArea)
  if (!blocks?.length && !measured) return same
  // uma rota só é um voo com o plano inteiro
  const cut = blocks?.length
    ? blocks
    : [
        {
          id: 1,
          ...routeOf(passesOf(plan), plan),
          lines: plan.lines,
          nadirLineLocal: plan.nadirStartLine ?? null,
          ...(Number.isInteger(plan.tieStartLine)
            ? {
                controlFrom: plan.tieStartLine,
                controlPlanLines: plan.lines.slice(plan.tieStartLine).map((_, k) => k),
              }
            : {}),
        },
      ]
  const transits = blockTransits({ ...towards, blocks: cut, speed })
  if (!transits) return same
  const stats = (route) =>
    stripRouteStats(route.waypoints, {
      speed,
      lineCount: route.lines.length,
      perLine: route.perLine ?? null,
      waypointStops,
      lineChangeS,
      lines: route.lines,
      perWaypoint: route.perWaypoint ?? null,
    })
  const leaves = area.ring && linksCanLeave(area.ring, area.holes ?? [], area.avoid)
  const inside = leaves && plan.area ? nearArea(plan.area) : null
  const outM = (lines) => (inside ? linksOutsideM(lines, inside) : 0)
  // as linhas de sentido contrário voam-se com as primeiras, à cabeça (withReciprocal)
  const head = new Set(plan.lines.slice(0, plan.calLines > 0 ? plan.calLines : 0))
  const ties = new Set(
    Number.isInteger(plan.tieStartLine) ? plan.lines.slice(plan.tieStartLine) : [],
  )
  const flip = flipper()
  const flights = cut.map((b, i) => {
    const transit = b.calibrationOnly || !b.lines.length ? null : transits[i]
    if (!transit) return { ways: null, b }
    const { nadirLineLocal: nadir } = b
    const split = Number.isInteger(nadir) && nadir > 0 && nadir < b.lines.length
    // uma fiada de amarração da câmara continua a ser a última
    const tie = b.lines.findIndex((l) => ties.has(l))
    const tied = !measured && tie >= 0
    const n = Number.isInteger(b.controlFrom) ? b.controlFrom : measured && tie >= 0 ? tie : null
    const all = waysOf(b, {
      n: n ?? b.lines.length,
      flip,
      order: !split && !tied && !b.lines.some((l) => head.has(l)),
      overshootM: Math.max(0, overshootM || 0),
    }).map((w) => {
      const st = stats(w.route)
      const ends = endsOf(w.route)
      return {
        ...w,
        ...st,
        ends,
        s: (st.flightTimeS ?? 0) + transit.seconds(ends),
        startS: transit.startS(ends),
      }
    })
    const now = all[0]
    const minM = Math.min(MIN_LINK_M, shortestLinkM(now.route.lines))
    const crossings = transit.crossings(now.ends)
    const inRoute = transit.routeCrossings(now.route.waypoints)
    const nowOutM = outM(now.route.lines)
    const ways = all.filter(
      (w) =>
        w === now ||
        (shortestLinkM(w.route.lines) >= minM &&
          (!clear || clear(w.route.lines.slice(0, n ?? b.lines.length))) &&
          transit.crossings(w.ends) <= crossings &&
          transit.routeCrossings(w.route.waypoints) <= inRoute &&
          outM(w.route.lines) <= nowOutM + MIN_INSIDE_GAIN_M),
    )
    return { ways, b, transit }
  })
  const chosen = measured
    ? togetherOrNot(flights, { usefulS, reliefTimes })
    : flights.map(({ ways }) => (ways ? bestWay(ways) : null))
  if (!chosen || chosen.every((w, i) => !w || w === flights[i].ways[0])) return same

  const turned = flights.map(({ b, ways }, i) => {
    const w = chosen[i]
    if (!w || w === ways[0]) return b
    const now = ways[0]
    return {
      ...w.block,
      lengthM: b.lengthM + lengthOf(w.route.lines) - lengthOf(b.lines),
      timeS: b.timeS + (w.flightTimeS ?? 0) - (now.flightTimeS ?? 0),
      // a deslocação com que o corte o dimensionou
      ...(Number.isFinite(b.selfTransitS)
        ? { selfTransitS: b.selfTransitS + (w.s - w.flightTimeS) - (now.s - now.flightTimeS) }
        : {}),
    }
  })
  const mirror = chosen.some((w) => w?.mirror)
  return withFlights({ plan, blocks, cut, turned, stats, mirror, flip })
}

const lengthOf = (lines) => lines.reduce((m, l) => m + shortDistM(l[0], lastOf(l)), 0)

/**
 * O magnetómetro: ao espelho todos os voos ou nenhum, e a ordem de cada um. Um voo que
 * assim demore mais tem de continuar a caber no tempo útil, também com o relevo.
 */
function togetherOrNot(flights, { usefulS, reliefTimes }) {
  /** @type {any[]|null|undefined} */
  let relief
  const spareS = (i) => {
    relief ??= reliefTimes?.(flights.map((f) => f.b)) ?? []
    const { b } = flights[i]
    const climbS = relief[i] ? relief[i].timeS - b.timeS + RELIEF_MARGIN_S : 0
    return usefulS - Math.max(0, climbS)
  }
  const sides = [false, true].map((mirror) => {
    const picks = flights.map(({ ways }, i) => {
      if (!ways) return null
      const own = ways.filter((w) => w.mirror === mirror)
      if (!own.length) return undefined
      const w = bestWay(own)
      return w.s <= ways[0].s + 1e-3 || w.s <= spareS(i) ? w : undefined
    })
    if (picks.includes(undefined)) return null
    const sum = (f) => picks.reduce((m, w) => m + (w ? f(w) : 0), 0)
    return { picks, s: sum((w) => w.s), startS: sum((w) => w.startS) }
  })
  return bestWay(/** @type {any[]} */ (sides.filter(Boolean)))?.picks ?? null
}

/**
 * O plano com os voos como ficaram. Quando eles são o plano inteiro, sem linhas repetidas
 * nem controlo cortado, é a sequência deles; senão, as linhas do plano no sentido em que se
 * voam, com as de controlo por cortar.
 */
function withFlights({ plan, blocks, cut, turned, stats, mirror, flip }) {
  const all = cut.flatMap((b) => b.lines)
  const whole = all.length === plan.lines.length && all.every((l, i) => l === plan.lines[i])
  if (whole) {
    const route = routeOf(turned.flatMap(passesOf), plan)
    const at = new Map(route.lines.map((l, i) => [l, i]))
    return {
      plan: withRoute(plan, route, stats),
      blocks: blocks?.length
        ? turned.map((b) =>
            b.controlPlanLines
              ? { ...b, controlPlanLines: b.lines.slice(b.controlFrom).map((l) => at.get(l)) }
              : b,
          )
        : blocks,
    }
  }
  if (!mirror) return { plan, blocks: turned }
  const from = plan.calFigure ?? plan.calLines ?? 0
  const to = Number.isInteger(plan.tieStartLine) ? plan.tieStartLine : plan.lines.length
  const passes = passesOf(plan).map((p, i) => (i >= from && i < to ? flip(p) : p))
  return { plan: withRoute(plan, routeOf(passes, plan), stats), blocks: turned }
}

/** O plano com outra rota sobre as mesmas linhas, e as estatísticas dela. */
function withRoute(plan, route, stats) {
  const [was, now] = [stats(plan), stats(route)]
  const st = plan.stats ?? {}
  return {
    ...plan,
    ...route,
    stats: {
      ...st,
      ...(Number.isFinite(st.pathLengthM)
        ? { pathLengthM: st.pathLengthM + now.pathLengthM - was.pathLengthM }
        : {}),
      ...(Number.isFinite(st.flightTimeS)
        ? { flightTimeS: st.flightTimeS + now.flightTimeS - was.flightTimeS }
        : {}),
    },
  }
}

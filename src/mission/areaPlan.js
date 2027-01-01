/**
 * Plano de ÁREA a partir do polígono e, no mosaico, das células activas:
 * cada célula é planeada com os mesmos parâmetros e com alinhamento global,
 * para as faixas de células adjacentes serem colineares (o buffer, se
 * activo, cria a sobreposição entre células). Uma célula sem plano é um
 * erro explícito (cell-uncovered), nunca uma missão silenciosamente mais
 * curta do que a área desenhada. Lógica pura que vivia num useMemo do App.
 */
import * as turf from '@turf/turf'
import {
  bufferDistanceMeters,
  composeCellPlans,
  computeAlignment,
  cellLinksOutsideM,
  flightPlanWays,
  generateFlightPlan,
  MIN_INSIDE_GAIN_M,
  ringToPolygon,
  selfTransitM,
} from '../utils/geo.js'
import { polyDifference, polyIntersect, polyUnion } from '../utils/polyOps.js'
import { FLAT_M, MIN_GAIN_S, MARGIN_SCRAP_M2, MARGIN_BRIDGE_M } from './limits/geometry.js'

/**
 * A margem de cada célula, em metros para cada lado. A percentagem lê-se
 * pelo bloco, nunca pela área inteira (decisão do autor: é a sobreposição
 * entre blocos vizinhos, de 0 a 30 %, para o ajuste entre as fiadas de voos
 * diferentes): no mosaico, pct/100 × lado/2 do quadrado, a mesma em todas as
 * células, também nas que a orla recorta; na grelha e nas partes
 * importadas, pct/100 × √área/2 de cada célula. Dois blocos vizinhos voam
 * assim uma faixa de pct/100 do lado, metade de cada um.
 * @param {number[][][]|null} cells
 * @param {{bufferPct?: number, sideM?: number|null}} [opts] `sideM`: o lado do mosaico
 * @returns {number[]}
 */
export function cellBuffersM(cells, { bufferPct = 0, sideM = null } = {}) {
  const list = Array.isArray(cells) ? cells : []
  if (!(bufferPct > 0)) return list.map(() => 0)
  if (sideM > 0) return list.map(() => (bufferPct / 100) * (sideM / 2))
  return list.map((c) => bufferDistanceMeters(ringToPolygon(c), bufferPct))
}

/**
 * O maior polígono de um Polygon ou MultiPolygon, como anel aberto; com
 * `inside`, o maior dos que contêm esse ponto.
 */
function largestRing(feature, inside = null) {
  const g = feature?.geometry
  if (!g) return null
  const polys = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]
  let best = null
  let bestArea = 0
  for (const p of polys) {
    if (inside && !turf.booleanPointInPolygon(inside, turf.polygon(p))) continue
    const a = turf.area(turf.polygon(p))
    if (a > bestArea) {
      bestArea = a
      best = p[0]
    }
  }
  return best ? best.slice(0, -1) : null
}

/**
 * Células com a margem em METROS do contorno da área (a do magnetómetro):
 * cada célula recebe a parte da margem que lhe fica encostada, isto é, a
 * célula alargada `bufferM` menos a área e menos o que as células
 * anteriores já levaram. As células do interior ficam como estão e a margem
 * é voada uma só vez. Sem isto, a margem escrita no painel era substituída
 * pela margem por célula (em %), e o levantamento saía sem ela (#119).
 * Uma célula cuja margem não se consiga calcular fica sem margem.
 * @param {number[][]} ring contorno da área
 * @param {number[][][]} cells anéis das células activas
 * @param {number} bufferM
 * @param {number[][][]|null} [avoid] zonas a não sobrevoar alargadas, onde a
 *   margem não entra (#143)
 * @returns {number[][][]}
 */
export function cellsWithMargin(ring, cells, bufferM, avoid = null) {
  if (!(bufferM > 0) || !Array.isArray(cells)) return cells
  const areaPoly = ringToPolygon(ring)
  let claimed = /** @type {any} */ (areaPoly)
  for (const z of avoid ?? []) claimed = polyUnion([claimed, ringToPolygon(z)]) ?? claimed
  const out = cells.slice()
  // Das células mais pequenas para as maiores: a margem de uma célula
  // grande contorna uma tira estreita vizinha e deixava-a sem a sua, com um
  // bocado de margem que nenhuma alcançava.
  const size = cells.map((c) => turf.area(ringToPolygon(c)))
  const order = cells.map((_, i) => i).sort((a, b) => size[a] - size[b] || a - b)
  // duas voltas: um bocado de margem que uma célula alcança sem lhe estar
  // encostado fica para a vizinha, que pode já ter passado na primeira
  for (let pass = 0; pass < 2; pass++) {
    for (const i of order) {
      const cell = cells[i]
      try {
        const grown = turf.buffer(ringToPolygon(cell), bufferM, { units: 'meters' })
        const extra = grown ? polyDifference(grown, claimed) : null
        // restos de menos de 25 m² são aparas das operações, não margem
        if (!extra || turf.area(extra) < MARGIN_SCRAP_M2) continue
        // Uma ponte de meio metro entre a célula e a sua margem: os vértices
        // do mosaico e os do contorno não coincidem ao centímetro, e a união
        // saía em dois polígonos (a célula perdia-se quando a margem era a
        // maior). A ponte fica só na junta das duas, sem entrar nas vizinhas.
        const own = ringToPolygon(out[i])
        const near = (f) =>
          /** @type {any} */ (turf.buffer(f, MARGIN_BRIDGE_M, { units: 'meters' }))
        const bridge = polyIntersect(near(own), near(extra))
        // dos polígonos da união, o que contém a célula: um bocado de
        // margem solto dela não a pode substituir
        const kept = largestRing(
          polyUnion(bridge ? [own, extra, bridge] : [own, extra]),
          turf.pointOnFeature(own),
        )
        if (!kept) continue
        // só fica atribuído o que a célula leva de facto
        claimed = polyUnion([claimed, ringToPolygon(kept)]) ?? claimed
        out[i] = kept
      } catch {
        // geometria degenerada: a célula fica como estava
      }
    }
  }
  return out
}

/** Uma célula (anel e buracos) sem as zonas dadas; se ficar em pedaços, o maior. */
function withoutZones(ring, holes, zones) {
  let poly = /** @type {any} */ (ringToPolygon(ring, holes))
  let touched = false
  for (const z of zones ?? []) {
    const zone = ringToPolygon(z)
    if (!turf.booleanIntersects(poly, zone)) continue
    const cut = polyDifference(poly, zone)
    if (!cut) continue
    poly = cut
    touched = true
  }
  if (!touched) return { ring, holes }
  const g = poly.geometry
  const parts = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
  const best = parts.reduce((a, b) =>
    turf.area(turf.polygon(b)) > turf.area(turf.polygon(a)) ? b : a,
  )
  const inner = best.slice(1).map((h) => h.slice(0, -1))
  return { ring: best[0].slice(0, -1), holes: inner.length ? inner : null }
}

/**
 * Se uma ligação recta entre dois pontos da área pode sair dela: com um buraco,
 * uma zona a não sobrevoar ou uma reentrância. Numa área convexa nunca sai, e a
 * rota de cada célula é a mais curta.
 */
export function linksCanLeave(ring, holes, avoid) {
  if (holes.length || avoid?.length) return true
  const hull = turf.convex(ringToPolygon(ring))
  if (!hull) return false
  const edge = turf.polygonToLine(/** @type {any} */ (hull))
  return ring.some(
    (p) => turf.pointToLineDistance(p, /** @type {any} */ (edge), { units: 'meters' }) > FLAT_M,
  )
}

/**
 * Uma célula no sentido que dá menos tempo, com a rota e a deslocação da sua
 * base (#184, #200): as mesmas linhas a começar e a acabar noutros extremos
 * (flightPlanWays), sem atravessar mais zonas a não sobrevoar.
 * @param {any} plan plano da célula
 * @param {{ring: number[][], opts: any}} input o que o gerou
 * @param {import('./baseLayout.js').CellTransit|null} transit null sem base
 * @param {any} area a área toda, com os buracos
 */
function towardsBase(plan, { ring, opts }, transit, area) {
  if (!transit || !plan || plan.error) return plan
  const ends = endsOf(plan)
  const limitS = (plan.stats.flightTimeS ?? 0) + transit.seconds(ends) - MIN_GAIN_S
  const crossings = transit.crossings(ends)
  const inRoute = transit.routeCrossings(plan.waypoints)
  const ways = flightPlanWays(ring, opts, area)
    .map((way) => ({ way, s: way.flightTimeS + transit.seconds(way.ends) }))
    .filter(({ s }) => s < limitS)
    .sort((a, b) => a.s - b.s)
  for (const { way } of ways) {
    if (transit.crossings(way.ends) > crossings || !way.valid()) continue
    const best = way.plan()
    // (a ligação às fiadas de amarração e a outra grelha pode atravessar uma)
    if (transit.routeCrossings(best.waypoints) <= inRoute) return best
  }
  return plan
}

/**
 * A área numa rota só, do lado da sua base: como as células e, com o mesmo tempo, a começar
 * na ponta mais perto dela.
 */
function wholePlan(ring, holes, { towards = null, ...own }) {
  const { cellHoles: _holes, cellSideM: _side, usefulS: _useful, ...opts } = own
  const plan = generateFlightPlan(ring, opts)
  const transit = plan && !plan.error ? (towards?.([plan])[0] ?? null) : null
  if (!transit) return plan
  const crossings = transit.crossings(endsOf(plan))
  const inRoute = transit.routeCrossings(plan.waypoints)
  const timed = (w, ends, flightTimeS) => ({
    ...w,
    s: (flightTimeS ?? 0) + transit.seconds(ends),
    startS: transit.startS(ends),
  })
  let ways = flightPlanWays(ring, opts, ringToPolygon(ring, holes), { bothEnds: true })
    .filter((w) => transit.crossings(w.ends) <= crossings)
    .map((way) => timed({ way }, way.ends, way.flightTimeS))
  const now = timed({ way: null }, endsOf(plan), plan.stats.flightTimeS)
  for (;;) {
    const { way } = bestWay([now, ...ways])
    if (!way) return plan
    const best = way.valid() ? way.plan() : null
    if (best && transit.routeCrossings(best.waypoints) <= inRoute) return best
    ways = ways.filter((w) => w.way !== way)
  }
}

/**
 * O melhor de uma lista de maneiras com `s` (tempo, com a deslocação) e `startS` (da base ao
 * primeiro ponto): a de menos tempo; das que dão praticamente o mesmo, e não mais do que
 * agora, a que começa mais perto da base. A primeira é a de agora, e só se troca por uma
 * que valha a pena (MIN_GAIN_S).
 * @template {{s: number, startS: number}} T
 * @param {T[]} ways
 * @returns {T}
 */
export function bestWay(ways) {
  const now = ways[0]
  const least = ways.reduce((a, b) => (b.s < a.s ? b : a))
  const from = least.s < now.s - MIN_GAIN_S ? least : now
  const limit = Math.min(now.s + 1e-3, least.s + MIN_GAIN_S)
  return ways
    .filter((w) => w.s <= limit)
    .reduce((a, b) => (b.startS < a.startS - MIN_GAIN_S ? b : a), from)
}

/** O primeiro e o último waypoint de um plano. */
const endsOf = (plan) => [plan.waypoints[0], plan.waypoints[plan.waypoints.length - 1]]

/**
 * @param {number[][]} ring
 * @param {number[][][]|null} activeCells anéis das células activas
 * @param {any} opts parâmetros de generateFlightPlan; `cellHoles` (opcional,
 *   alinhado com activeCells) dá os buracos de cada célula já recortados pelo
 *   mosaico (buildSquareMosaic), em vez de os procurar entre os da área;
 *   `cellSideM` (opcional) é o lado do mosaico, para a margem de cada célula
 *   (cellBuffersM); `towards` (opcional, cellTransits) dá, para os planos das
 *   células, o tempo de deslocação de cada uma à sua base: cada célula voa-se
 *   então no sentido que dá menos tempo, salvo no magnetómetro (`lineChangeS`),
 *   em que o sentido leva o erro de rumo e só se conta o tempo; `usefulS` (opcional), o tempo útil de
 *   um voo: com ele, numa área com reentrâncias, buracos ou zonas a não
 *   sobrevoar, cada célula leva as ligações por dentro (insideLinks), se assim
 *   couber na bateria. Sem ele as rotas são as mais curtas, e é com essas que a
 *   divisão se dimensiona
 */
export function planArea(ring, activeCells, opts) {
  if (!ring) return null
  const holes = Array.isArray(opts.holes) ? opts.holes : []
  // (`reachM`: a oblíqua inteligente prolonga cada voo para todos os lados, smartOblique.js)
  if (!activeCells)
    return wholePlan(ring, holes, opts.reachM > 0 ? { ...opts, bufferM: opts.reachM } : opts)
  // com a margem em metros (magnetómetro), a régua das faixas é a da área
  // alargada, como no plano único, e as células do bordo levam a margem
  const marginM = Number.isFinite(opts.bufferM) && opts.bufferM > 0 ? opts.bufferM : 0
  let outline = ring
  if (marginM > 0) {
    const grown = turf.buffer(ringToPolygon(ring), marginM, { units: 'meters' })
    outline = largestRing(grown) ?? ring
  }
  const flown = marginM > 0 ? cellsWithMargin(ring, activeCells, marginM, opts.avoid) : activeCells
  const align = computeAlignment(outline, opts.spacingM, opts.angleDeg, holes)
  const align2 = opts.crosshatch
    ? computeAlignment(outline, opts.spacingM, (opts.angleDeg + 90) % 360, holes)
    : null
  // cada célula só leva os buracos que a tocam: um anel interior fora da
  // célula faria um polígono inválido
  const holesFor = (cell) => {
    if (holes.length === 0) return null
    const cellPoly = ringToPolygon(cell)
    return holes.filter((h) => {
      try {
        return turf.booleanIntersects(cellPoly, ringToPolygon(h))
      } catch {
        return false
      }
    })
  }
  const cellHoles = Array.isArray(opts.cellHoles) ? opts.cellHoles : null
  const {
    cellHoles: _ignored,
    cellSideM = null,
    towards = null,
    usefulS = null,
    ...cellOpts
  } = opts
  // a margem de cada célula vem do bloco, nunca da área inteira
  // (cellBuffersM); com a margem em metros do contorno, já vem nas células
  const buffers =
    marginM > 0
      ? activeCells.map(() => 0)
      : opts.reachM > 0
        ? activeCells.map(() => opts.reachM)
        : cellBuffersM(activeCells, { bufferPct: opts.bufferPct, sideM: cellSideM })
  const inputs = flown.map((cell, i) => {
    const own = cellHoles ? (cellHoles[i]?.length ? cellHoles[i] : null) : holesFor(cell)
    // a margem de uma célula pode rodear uma zona a não sobrevoar junto ao
    // contorno: volta a tirar-se da célula (#143)
    // (e as células da grelha e das partes importadas não vêm recortadas)
    const cut =
      marginM > 0 || !cellHoles ? withoutZones(cell, own, opts.avoid) : { ring: cell, holes: own }
    return {
      ring: cut.ring,
      opts: {
        ...cellOpts,
        bufferPct: 0,
        bufferM: buffers[i],
        align,
        align2,
        holes: cut.holes,
      },
    }
  })
  const plans = inputs.map((c) => generateFlightPlan(c.ring, c.opts))
  const transits = towards?.(plans) ?? []
  const whole = ringToPolygon(ring, holes)
  // com o modelo medido (magnetómetro) o sentido não se muda, e o voo sem bases
  // conta a deslocação do seu centro, como no preflight (blocks.js). Sem contar
  // nenhuma, as ligações por dentro gastavam o tempo que era dela (#228)
  const measured = Number.isFinite(opts.lineChangeS) && opts.speed > 0
  const turned = (p, input, i) => (measured ? p : towardsBase(p, input, transits[i] ?? null, whole))
  const usual = plans.map((p, i) => turned(p, inputs[i], i))
  const ownS = (p) => (measured ? selfTransitM(p.lines) / opts.speed : 0)
  const timeS = (p, i) => p.stats.flightTimeS + (transits[i]?.seconds(endsOf(p)) ?? ownS(p))
  const inside = usefulS > 0 && linksCanLeave(ring, holes, opts.avoid)
  const perCell = usual.map((p, i) => {
    if (!inside || !p || p.error) return p
    const outM = cellLinksOutsideM(p)
    if (outM < MIN_INSIDE_GAIN_M) return p
    const input = { ring: inputs[i].ring, opts: { ...inputs[i].opts, insideLinks: true } }
    const linked = generateFlightPlan(input.ring, input.opts)
    const best = turned(linked, input, i)
    // a ligação por dentro pode ser mais comprida: não faz a célula passar da bateria
    const fits = timeS(best, i) <= Math.max(usefulS, timeS(p, i))
    return fits && cellLinksOutsideM(best) < outM - MIN_INSIDE_GAIN_M ? best : p
  })
  return composeCellPlans(ring, perCell, {
    photoIntervalM: opts.photoIntervalM,
    photoMode: opts.photoMode,
    overshootM: opts.overshootM,
    holes,
  })
}

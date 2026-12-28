/**
 * Divisão por linhas da câmara e do LiDAR (#173): a serpentina cortada em
 * voos de linhas contíguas, cada um dentro do tempo útil com tudo o que
 * gasta — as linhas, as ligações (também a comprida, entre as duas grelhas
 * ou à volta de um buraco), as inversões, as paragens, o tempo fixo e a ida
 * e volta à base.
 *
 * O trânsito é o que o preflight verifica depois: do pior ponto da zona da
 * base que fica com o voo (a de menor alcance visual, assignBlocksToBases)
 * ao primeiro ponto, e do último de volta. Sem bases, o de uma base junto do
 * voo: d(primeiro, último) + 2r, o menos que uma zona de raio r pode dar.
 *
 * O corte é o melhor de todos os que respeitam a ordem das linhas:
 *  1. o menor número de voos;
 *  2. com esse número, o voo mais longo o mais curto possível;
 *  3. com esse máximo, a menor soma dos quadrados, para os outros voos
 *     também ficarem parecidos.
 * Resolve-se por programação dinâmica e não enchendo voo a voo, porque o
 * custo não cresce sempre com mais uma linha: o fim da linha seguinte pode
 * ficar mais perto da base. Uma linha que sozinha passe do tempo útil fica
 * num voo só dela, com o aviso do preflight. Um corte na mudança de grelha
 * da dupla grelha é um dos possíveis, e sai quando poupa um voo ou encurta o
 * mais longo.
 *
 * O magnetómetro (tempo medido, linhas repetidas, controlo por voo) tem o
 * seu próprio corte (splitIntoBlocks, stripBlocks). Lógica pura.
 */
import * as turf from '@turf/turf'
import {
  lineCalibrationsS,
  lineStops,
  routeLengthM,
  stopCostS,
  stripRouteStats,
  turnCostS,
} from '../utils/geo.js'
import { distanceM } from './takeoffZones.js'
import { MIN_USABLE_S, FLIGHT_EPS_S, RELIEF_MARGIN_S } from './limits/battery.js'

/**
 * Uma rota linha a linha: a do plano, ou a do seguimento de terreno sobre
 * as mesmas linhas (`perLink`: os pontos da ligação que conduz a cada linha,
 * contados em `perLine`).
 * @typedef {{waypoints: number[][], perLine?: number[]|null, perLink?: number[]|null,
 *   perWaypoint?: any[]|null}} LineRoute
 */

/**
 * O tempo de cada linha (`own`) e o de lhe chegar da anterior no mesmo voo
 * (`join`: a ligação e a inversão). A soma dá o tempo de stripRouteStats
 * sobre a rota do voo, em que a ligação antes da primeira linha não se voa.
 * @param {LineRoute} route
 * @param {number} n número de linhas
 * @param {{speed: number, waypointStops?: string}} opts
 */
export function lineTimes(route, n, { speed, waypointStops = 'corners' }) {
  const own = new Float64Array(n)
  const join = new Float64Array(n)
  let from = 0
  for (let i = 0; i < n; i++) {
    const count = route.perLine?.[i] ?? 2
    const link = i > 0 ? (route.perLink?.[i] ?? 0) : 0
    const start = from + link
    const end = from + count
    const stops = lineStops(count - link, waypointStops)
    own[i] =
      routeLengthM(route.waypoints.slice(start, end)) / speed +
      stopCostS(stops, speed) +
      (waypointStops === 'corners'
        ? 0
        : lineCalibrationsS(route.perWaypoint?.slice(start, end), speed))
    if (i > 0)
      join[i] =
        routeLengthM(route.waypoints.slice(from - 1, start + 1)) / speed +
        turnCostS(speed) +
        stopCostS(lineStops(count, waypointStops) - stops, speed)
    from = end
  }
  return { own, join }
}

/**
 * O trânsito (m) do voo das linhas i a j − 1, com `j` a crescer a partir de
 * `open(i)`.
 * @param {number[][][]} lines
 * @param {Array<{point: number[], radiusM: number}>} zones bases com o raio
 *   efectivo da zona, pela ordem dos rótulos
 * @param {number} radiusM raio da zona sem bases marcadas
 * @param {import('./transitDetour.js').TransitLength|null} [wayM] o caminho com o
 *   contorno das zonas a não sobrevoar; a base escolhe-se na mesma pela distância
 */
function transitScan(lines, zones, radiusM, wayM = null) {
  const first = lines.map((s) => s[0])
  const last = lines.map((s) => s[s.length - 1])
  if (zones.length === 0) {
    let i = 0
    return {
      minM: 2 * radiusM,
      open: (k) => {
        i = k
      },
      add: (j) => distanceM(first[i], last[j]) + 2 * radiusM,
    }
  }
  const out = zones.map((z) => first.map((p) => distanceM(z.point, p)))
  const back = zones.map((z) => last.map((p) => distanceM(z.point, p)))
  const way = (straight, points) =>
    wayM ? zones.map((z) => points.map((p) => wayM(z, p))) : straight
  const outM = way(out, first)
  const backM = way(back, last)
  const far = new Float64Array(zones.length)
  let i = 0
  return {
    minM: 2 * Math.min(...zones.map((z) => z.radiusM)),
    open: (k) => {
      i = k
      far.fill(0)
    },
    add: (j) => {
      let at = 0
      for (let b = 0; b < zones.length; b++) {
        far[b] = Math.max(far[b], out[b][j], back[b][j])
        if (far[b] + zones[b].radiusM < far[at] + zones[at].radiusM) at = b
      }
      return outM[at][i] + backM[at][j] + 2 * zones[at].radiusM
    },
  }
}

/**
 * Onde cortar `n` linhas: os índices da primeira linha de cada voo e, no
 * fim, `n`. Função pura e determinista dos tempos.
 * @param {object} o
 * @param {number[][][]} o.lines
 * @param {{own: Float64Array, join: Float64Array}} o.times lineTimes
 * @param {number} o.speed
 * @param {number} o.capS tempo útil de um voo, já sem o tempo fixo
 * @param {Array<{point: number[], radiusM: number}>} [o.zones]
 * @param {number} [o.radiusM]
 * @param {import('./transitDetour.js').TransitLength|null} [o.wayM]
 * @param {Set<number>|null} [o.starts] linhas em que tem de começar um voo
 * @returns {number[]}
 */
export function cutLines({
  lines,
  times,
  speed,
  capS,
  zones = [],
  radiusM = 0,
  wayM = null,
  starts = null,
}) {
  const n = lines.length
  const transit = transitScan(lines, zones, radiusM, wayM)
  const minS = transit.minM / speed
  // custos dos voos que cabem, por primeira linha: costs[i][k] é o das
  // linhas i a i + k (Infinity se não cabe). Uma linha que não cabe sozinha
  // custa 0: é obrigatória e não deve mandar no equilíbrio das outras
  const costs = []
  const count = new Int32Array(n + 1)
  for (let i = n - 1; i >= 0; i--) {
    transit.open(i)
    const row = []
    let t = 0
    let least = Infinity
    for (let j = i; j < n; j++) {
      if (j > i && starts?.has(j)) break
      t += times.own[j] + (j > i ? times.join[j] : 0)
      if (j > i && t + minS > capS) break
      const c = t + transit.add(j) / speed
      const fits = c <= capS
      row.push(fits ? c : j === i ? 0 : Infinity)
      if (fits || j === i) least = Math.min(least, 1 + count[j + 1])
    }
    count[i] = least
    costs[i] = row
  }
  // Com o menor número de voos, cada linha onde um voo começa tem um só
  // número de voos por diante (count): basta uma passagem para o voo mais
  // longo e outra para a soma dos quadrados
  const longest = new Float64Array(n + 1)
  for (let i = n - 1; i >= 0; i--) {
    longest[i] = Infinity
    costs[i].forEach((c, k) => {
      if (c === Infinity || count[i + k + 1] !== count[i] - 1) return
      longest[i] = Math.min(longest[i], Math.max(c, longest[i + k + 1]))
    })
  }
  const top = longest[0] + FLIGHT_EPS_S
  const squares = new Float64Array(n + 1)
  const next = new Int32Array(n + 1)
  for (let i = n - 1; i >= 0; i--) {
    squares[i] = Infinity
    costs[i].forEach((c, k) => {
      if (c > top || count[i + k + 1] !== count[i] - 1) return
      const s = c * c + squares[i + k + 1]
      if (s < squares[i] - FLIGHT_EPS_S) {
        squares[i] = s
        next[i] = i + k + 1
      }
    })
  }
  const cuts = [0]
  while (cuts[cuts.length - 1] < n) cuts.push(next[cuts[cuts.length - 1]])
  return cuts
}

/** O trânsito (m) do voo das linhas `from` a `to` − 1, como o corte o conta. */
function flightTransitM(lines, from, to, zones, radiusM, wayM) {
  const scan = transitScan(lines.slice(from, to), zones, radiusM, wayM)
  scan.open(0)
  let m = 0
  for (let j = 0; j < to - from; j++) m = scan.add(j)
  return m
}

/**
 * Os voos da divisão por linhas, com a forma dos blocos de splitIntoBlocks.
 * `timeS` é o tempo da rota do voo em planta; `selfTransitS` o trânsito com
 * que se dimensionou, para quem o mostra sem bases (com bases, layoutBlocks
 * dá o mesmo valor); `transitS` fica a 0, para ninguém o contar duas vezes.
 *
 * Com `reliefRoute` (a rota do seguimento de terreno, reliefTimes.js), se
 * algum voo do corte em planta passar do tempo útil com as subidas e os
 * vértices do relevo, corta-se de novo com esses tempos (#178). O tempo de
 * cada linha não depende da cota de referência nem do corte, pelo que não há
 * volta: o segundo corte não muda os tempos com que foi feito.
 * @param {any} plan plano de área (lines, waypoints, perLine?, perWaypoint?)
 * @param {{batteryMin: number, reservePct?: number, speed: number, spacingM: number,
 *   waypointStops?: string, overshootM?: number, overheadS?: number,
 *   zones?: Array<{point: number[], radiusM: number}>, radiusM?: number,
 *   reliefRoute?: LineRoute|null,
 *   transitWayM?: import('./transitDetour.js').TransitLength|null}} opts
 * @returns {any[]|null}
 */
export function lineFlights(
  plan,
  {
    batteryMin,
    reservePct = 0,
    speed,
    spacingM,
    waypointStops = 'corners',
    overshootM = 0,
    overheadS = 0,
    zones = [],
    radiusM = 0,
    reliefRoute = null,
    transitWayM: wayM = null,
  },
) {
  const lines = plan?.lines
  if (!lines?.length) return null
  const n = lines.length
  const v = speed > 0 ? speed : 10
  const fixedS = overheadS > 0 ? overheadS : 0
  const r = Math.max(0, radiusM || 0)
  const capS =
    Math.max(MIN_USABLE_S, (batteryMin || 0) * 60 * (1 - reservePct / 100) - fixedS) - FLIGHT_EPS_S
  // com voos fixos, cada pedaço do que falta começa um voo (inPieces)
  const starts = plan.pieces
    ? new Set(/** @type {any[]} */ (plan.pieces).map((p) => p.lines[0]))
    : null
  const cutWith = (times, cap) =>
    cutLines({ lines, times, speed: v, capS: cap, zones, radiusM: r, wayM, starts })
  const opts = { speed: v, waypointStops }
  let cuts = cutWith(lineTimes(plan, n, opts), capS)
  if (reliefRoute) {
    const times = lineTimes(reliefRoute, n, opts)
    const cap = capS - RELIEF_MARGIN_S
    const over = cuts.slice(0, -1).some((from, k) => {
      const to = cuts[k + 1]
      if (to - from < 2) return false
      let t = flightTransitM(lines, from, to, zones, r, wayM) / v
      for (let i = from; i < to; i++) t += times.own[i] + (i > from ? times.join[i] : 0)
      return t > cap
    })
    if (over) cuts = cutWith(times, cap)
  }

  const offsets = [0]
  for (let i = 0; i < n; i++) offsets.push(offsets[i] + (plan.perLine?.[i] ?? 2))
  return cuts.slice(0, -1).map((from, k) => {
    const to = cuts[k + 1]
    const own = lines.slice(from, to)
    const waypoints = plan.waypoints.slice(offsets[from], offsets[to])
    const extra = plan.perLine
      ? {
          perLine: plan.perLine.slice(from, to),
          perWaypoint: (plan.perWaypoint ?? []).slice(offsets[from], offsets[to]),
        }
      : null
    let lengthM = 0
    let areaM2 = 0
    for (const s of own) {
      const m = turf.distance(s[0], s[1], { units: 'meters' })
      lengthM += m
      // a área coberta é a do núcleo, sem o prolongamento (M2-G15)
      areaM2 += Math.max(0, m - 2 * Math.max(0, overshootM)) * spacingM
    }
    return {
      id: k + 1,
      lines: own,
      waypoints,
      areaHa: areaM2 / 10000,
      lengthM,
      transitS: 0,
      timeS: stripRouteStats(waypoints, {
        speed: v,
        lineCount: own.length,
        perLine: extra?.perLine ?? null,
        waypointStops,
        perWaypoint: extra?.perWaypoint ?? null,
      }).flightTimeS,
      selfTransitS: flightTransitM(lines, from, to, zones, r, wayM) / v,
      ...(fixedS > 0 ? { overheadS: fixedS } : {}),
      ...extra,
    }
  })
}

/**
 * DIVISÃO EM BLOCOS DE UM LEVANTAMENTO MAGNÉTICO (#134)
 * -----------------------------------------------------
 * Numa área grande, voos de linhas inteiras afastam a aeronave da base para
 * lá do alcance visual. A divisão em blocos corta primeiro a área em faixas,
 * na perpendicular às linhas, com o comprimento L de um bloco ao longo das
 * linhas; cada linha parte-se nos limites das faixas. Dentro de cada faixa
 * os voos cortam-se pelo tempo útil, no fim de uma linha, como na divisão
 * por linhas (splitIntoBlocks): cada voo é um bloco de L × as linhas que
 * cabem numa bateria, com os seus troços de controlo, a sobreposição entre
 * voos e a linha de referência da faixa.
 *
 * Os limites das faixas ficam sobre linhas de controlo, e o troço útil de
 * cada pedaço passa CONTROL_END_MARGIN_M para lá do limite: a linha de
 * controlo do limite cruza as linhas das duas faixas e voa-se nas duas. É
 * ela que liga as faixas no nivelamento. O prolongamento de cada pedaço,
 * para lá desse troço, é o das linhas (o corte do processamento).
 */
import * as turf from '@turf/turf'
import {
  CONTROL_END_MARGIN_M,
  CONTROL_MIN_M,
  controlHits,
  splitIntoBlocks,
  stripRouteStats,
} from '../utils/geo.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import { pickReferenceLine } from './magnetometer.js'

/**
 * O comprimento L dos blocos ao longo das linhas: o escrito à mão, ou o do
 * lado do quadrado que cabe numa bateria (squareSideWithBaseTransit), ×√2
 * nos blocos rectangulares (proporção 2:1, a mesma área, menos viragens).
 * Com linhas de controlo, o automático é um múltiplo do seu intervalo, para
 * os limites das faixas caírem sobre elas com faixas iguais.
 * @param {{blockShape?: string, blockLengthAuto?: boolean, blockLengthM?: number}} split
 * @param {number|null} squareSideM
 * @param {number|null} [tieEveryM] intervalo das linhas de controlo (m)
 * @returns {number|null}
 */
export function blockLengthFor(split, squareSideM, tieEveryM = null) {
  if (split?.blockLengthAuto === false && split.blockLengthM > 0) return split.blockLengthM
  if (!(squareSideM > 0)) return null
  const L = split?.blockShape === 'square' ? squareSideM : squareSideM * Math.SQRT2
  if (tieEveryM > 0) return Math.max(1, Math.round(L / tieEveryM)) * tieEveryM
  return Math.max(50, Math.round(L / 10) * 10)
}

/**
 * Os limites das faixas: `n − 1` posições escolhidas entre as das linhas de
 * controlo, as que dão a faixa mais comprida mais curta (e, entre essas, as
 * faixas mais iguais), com duas linhas de controlo ou mais em cada faixa
 * (os limites contam: são linhas de controlo), para cada linha ter os dois
 * cruzamentos do nivelamento. Sem linhas de controlo (ou com uma só),
 * partes iguais; com elas, null quando nenhuma escolha serve.
 * @param {number} U0
 * @param {number} U1
 * @param {number} n número de faixas
 * @param {number[]} cands posições das linhas de controlo
 * @param {number} minPiece faixa mais curta admitida
 * @returns {number[]|null}
 */
export function stripBounds(U0, U1, n, cands, minPiece) {
  const equal = () => Array.from({ length: n - 1 }, (_, j) => U0 + ((j + 1) * (U1 - U0)) / n)
  const all = [...new Set(cands)].sort((a, b) => a - b)
  if (all.length < 2) return equal()
  const c = all.filter((u) => u >= U0 + minPiece && u <= U1 - minPiece)
  if (c.length < n - 1) return null
  const pts = [U0, ...c, U1]
  // linhas de controlo entre a e b, extremos incluídos
  const tiesIn = (a, b) => all.filter((u) => u >= a - 1e-6 && u <= b + 1e-6).length
  const last = pts.length - 1
  // best[j][i]: a melhor partição de [U0, pts[i]] em j faixas, como
  // [faixa mais comprida, soma dos quadrados, ponto anterior]
  const better = (a, b) => a[0] < b[0] - 1e-6 || (Math.abs(a[0] - b[0]) <= 1e-6 && a[1] < b[1])
  /** @type {Array<Array<[number, number, number]|null>>} */
  const best = [pts.map((_, i) => (i === 0 ? [0, 0, -1] : null))]
  for (let j = 1; j <= n; j++) {
    const row = pts.map(() => null)
    for (let i = 1; i <= last; i++) {
      if (j === n ? i !== last : i === last) continue
      for (let p = 0; p < i; p++) {
        const prev = best[j - 1][p]
        if (!prev) continue
        const len = pts[i] - pts[p]
        if (len < minPiece || tiesIn(pts[p], pts[i]) < 2) continue
        const cand = /** @type {[number, number, number]} */ ([
          Math.max(prev[0], len),
          prev[1] + len * len,
          p,
        ])
        if (!row[i] || better(cand, row[i])) row[i] = cand
      }
    }
    best.push(row)
  }
  if (!best[n][last]) return null
  const out = []
  let i = last
  for (let j = n; j > 1; j--) {
    i = best[j][i][2]
    out.unshift(pts[i])
  }
  return out
}

/**
 * O plano cortado em faixas de blocos. As linhas do levantamento passam a
 * pedaços, faixa a faixa, cada faixa pela ordem de voo do plano (a mesma
 * serpentina, o mesmo sentido de cada linha); o voo de calibração fica à
 * cabeça e as linhas de controlo no fim, inteiras, como estavam. `strips`
 * diz, por faixa, os índices dos seus pedaços e das linhas de controlo que
 * cruzam duas ou mais das suas linhas. Uma área que cabe numa faixa, ou um
 * plano com waypoints densificados ou células, volta como veio.
 * @param {any} plan plano de área (withCalibration), sem perLine
 * @param {{stripM: number|null, overshootM?: number, tieEveryM?: number|null,
 *   speed: number, lineChangeS?: number|null, waypointStops?: string}} o
 */
export function cutIntoStrips(
  plan,
  { stripM, overshootM = 0, tieEveryM = null, speed, lineChangeS = null, waypointStops },
) {
  if (!plan || plan.error || plan.perLine || plan.cellPlans || !(stripM > 0)) return plan
  const cal = plan.calLines > 0 ? plan.calLines : 0
  const tieFrom = Number.isInteger(plan.tieStartLine) ? plan.tieStartLine : plan.lines.length
  const survey = plan.lines.slice(cal, tieFrom)
  const ties = plan.lines.slice(tieFrom)
  if (survey.length === 0) return plan
  const o = Math.max(0, overshootM)
  const m = CONTROL_END_MARGIN_M
  const minPiece = CONTROL_MIN_M

  // referencial local em metros, com u ao longo das linhas
  let lon0 = 0
  let lat0 = 0
  for (const s of survey) {
    lon0 += s[0][0] + s[1][0]
    lat0 += s[0][1] + s[1][1]
  }
  lon0 /= 2 * survey.length
  lat0 /= 2 * survey.length
  const kx = metersPerDegLon(lat0)
  const xy = (p) => [(p[0] - lon0) * kx, (p[1] - lat0) * M_PER_DEG_LAT]
  const geo = (x, y) => [lon0 + x / kx, lat0 + y / M_PER_DEG_LAT]
  let e = [1, 0]
  let longest = -1
  for (const s of survey) {
    const a = xy(s[0])
    const b = xy(s[1])
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (len > longest) {
      longest = len
      e = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    }
  }
  const nrm = [-e[1], e[0]]
  const uOf = (p) => p[0] * e[0] + p[1] * e[1]
  const wOf = (p) => p[0] * nrm[0] + p[1] * nrm[1]

  // o troço útil [c0, c1] de cada linha em u, o seu sentido e a sua fila
  const rows = survey.map((s) => {
    const a = xy(s[0])
    const b = xy(s[1])
    const ua = uOf(a)
    const ub = uOf(b)
    const dir = ub >= ua ? 1 : -1
    const lo = Math.min(ua, ub)
    const hi = Math.max(ua, ub)
    const short = hi - lo <= 2 * o
    return {
      seg: s,
      dir,
      w: (wOf(a) + wOf(b)) / 2,
      c0: short ? lo : lo + o,
      c1: short ? hi : hi - o,
      short,
    }
  })
  const U0 = Math.min(...rows.map((r) => r.c0))
  const U1 = Math.max(...rows.map((r) => r.c1))
  const span = U1 - U0
  // as faixas que o comprimento pede (10 % de folga: uma área de 1,05 L
  // fica numa faixa)
  const n0 = Math.max(1, Math.ceil(span / stripM - 0.1))
  if (n0 <= 1 || span < 2 * minPiece) return plan

  // limites das faixas sobre linhas de controlo (stripBounds). As linhas de
  // controlo estão onde estão (centradas na área): se nenhuma escolha dá
  // faixas até 15 % acima do comprimento pedido, acrescenta-se uma faixa
  const tieU =
    tieEveryM > 0
      ? ties.map((t) => uOf(xy([(t[0][0] + t[1][0]) / 2, (t[0][1] + t[1][1]) / 2])))
      : []
  // (com as faixas que dão duas linhas de controlo a cada uma: menos do que
  // as pedidas, se as linhas de controlo forem poucas para elas)
  const longestOf = (b) => {
    const ends = [U0, ...b, U1]
    return Math.max(...ends.slice(1).map((u, i) => u - ends[i]))
  }
  /** @type {number[]|null} */
  let bounds = null
  for (let n = n0; n <= n0 + 3; n++) {
    const b = stripBounds(U0, U1, n, tieU, minPiece)
    if (!b) break
    bounds = b
    if (longestOf(b) <= 1.15 * stripM) break
  }
  for (let n = n0 - 1; !bounds && n >= 2; n--) bounds = stripBounds(U0, U1, n, tieU, minPiece)
  if (!bounds) return plan
  const edges = [-Infinity, ...bounds, Infinity]
  const nStrips = edges.length - 1

  // os pedaços de cada linha, por faixa; um pedaço com menos do que o troço
  // mínimo dentro da sua faixa junta-se ao vizinho da mesma linha
  /** @type {Array<Array<{seg: number[][], order: number}>>} */
  const byStrip = Array.from({ length: nStrips }, () => [])
  const at = (u, w) => geo(e[0] * u + nrm[0] * w, e[1] * u + nrm[1] * w)
  rows.forEach((r, order) => {
    if (r.short) {
      const mid = (r.c0 + r.c1) / 2
      const k = edges.findIndex((x, i) => i > 0 && mid < x) - 1
      byStrip[Math.max(0, k)].push({ seg: r.seg, order })
      return
    }
    let parts = []
    for (let k = 0; k < nStrips; k++) {
      const lo = Math.max(r.c0, edges[k])
      const hi = Math.min(r.c1, edges[k + 1])
      if (hi > lo) parts.push({ k, lo, hi })
    }
    // junta os pedaços curtos ao vizinho (o de antes, ou o de depois)
    while (parts.length > 1) {
      const i = parts.findIndex((p) => p.hi - p.lo < minPiece)
      if (i < 0) break
      const j = i > 0 ? i - 1 : i + 1
      const into = parts[j]
      into.lo = Math.min(into.lo, parts[i].lo)
      into.hi = Math.max(into.hi, parts[i].hi)
      parts = parts.filter((_, q) => q !== i)
    }
    if (parts.length === 1) {
      byStrip[parts[0].k].push({ seg: r.seg, order })
      return
    }
    for (const p of parts) {
      // o troço útil passa a margem para lá de um limite interior
      const lo = p.lo > r.c0 ? Math.max(r.c0, p.lo - m) : p.lo
      const hi = p.hi < r.c1 ? Math.min(r.c1, p.hi + m) : p.hi
      const a = at(lo - o, r.w)
      const b = at(hi + o, r.w)
      byStrip[p.k].push({ seg: r.dir > 0 ? [a, b] : [b, a], order })
    }
  })

  const cals = plan.lines.slice(0, cal)
  const pieces = []
  const strips = []
  for (const list of byStrip) {
    list.sort((p, q) => p.order - q.order)
    const from = cal + pieces.length
    for (const p of list) pieces.push(p.seg)
    strips.push({ lines: Array.from({ length: list.length }, (_, i) => from + i), ties: [] })
  }
  const lines = [...cals, ...pieces, ...ties]
  const tieStart = cal + pieces.length
  strips.forEach((s) => {
    const own = s.lines.map((i) => lines[i])
    ties.forEach((t, k) => {
      if (controlHits(t, own, o) >= 2) s.ties.push(tieStart + k)
    })
  })
  const waypoints = lines.flatMap((s) => [s[0], s[1]])
  const totalLineLengthM = lines.reduce(
    (sum, s) => sum + turf.distance(s[0], s[1], { units: 'meters' }),
    0,
  )
  const { pathLengthM, flightTimeS } = stripRouteStats(waypoints, {
    speed,
    lineCount: lines.length,
    waypointStops,
    lineChangeS,
    lines,
  })
  return {
    ...plan,
    lines,
    waypoints,
    ...(Number.isInteger(plan.tieStartLine) ? { tieStartLine: tieStart } : {}),
    strips,
    stripM,
    stats: {
      ...plan.stats,
      lineCount: lines.length,
      waypointCount: waypoints.length,
      totalLineLengthM,
      pathLengthM,
      flightTimeS,
    },
  }
}

/**
 * O corte por tempo útil de uma faixa com os voos equilibrados: o corte
 * guloso enche os voos pela ordem e deixa o último com o que sobra (duas
 * linhas, num voo de 9 min). Com o mesmo número de voos, procura-se o
 * tempo útil mais curto que ainda o dá, e os voos ficam parecidos.
 * @param {any} sub
 * @param {Record<string, any>} opts
 */
function balanced(sub, opts) {
  const cut = splitIntoBlocks(sub, opts)
  if (!cut || cut.length < 2 || !(opts.batteryMin > 0)) return cut
  const k = cut.length
  let lo = 0.3
  let hi = 1
  let best = cut
  for (let it = 0; it < 10; it++) {
    const f = (lo + hi) / 2
    const c = splitIntoBlocks(sub, { ...opts, batteryMin: opts.batteryMin * f })
    if (c && c.length === k) {
      best = c
      hi = f
    } else lo = f
  }
  return best
}

/**
 * Os voos de um plano cortado em faixas: a divisão por tempo útil
 * (splitIntoBlocks), faixa a faixa, sobre o plano de cada faixa (os seus
 * pedaços e as linhas de controlo que os cruzam; o voo de calibração na
 * primeira). Os voos ficam numerados pela ordem das faixas, com a faixa
 * (`strip`, a partir de 1), e os índices das linhas de controlo voltam aos
 * do plano inteiro, para a tabela das linhas.
 * @param {any} plan plano com `strips` (cutIntoStrips)
 * @param {Record<string, any>} opts as opções de splitIntoBlocks (modo
 *   'battery'); `referenceLine` não nulo liga a linha de referência, que se
 *   escolhe por faixa
 */
export function stripBlocks(plan, opts) {
  const cal = plan.calLines > 0 ? plan.calLines : 0
  const tieFrom = Number.isInteger(plan.tieStartLine) ? plan.tieStartLine : plan.lines.length
  // uma área que cabe numa faixa: uma faixa só, com todas as linhas
  const strips = Array.isArray(plan.strips)
    ? plan.strips
    : [
        {
          lines: Array.from({ length: tieFrom - cal }, (_, i) => cal + i),
          ties: Array.from({ length: plan.lines.length - tieFrom }, (_, i) => tieFrom + i),
        },
      ]
  const out = []
  strips.forEach((s, k) => {
    const idx = [
      ...(k === 0 ? Array.from({ length: cal }, (_, i) => i) : []),
      ...s.lines,
      ...s.ties,
    ]
    const nCal = k === 0 ? cal : 0
    const sub = {
      lines: idx.map((i) => plan.lines[i]),
      calLines: nCal,
      ...(s.ties.length ? { tieStartLine: nCal + s.lines.length } : {}),
    }
    const subOpts = {
      ...opts,
      mode: 'battery',
      referenceLine: opts.referenceLine != null ? pickReferenceLine(sub) : null,
    }
    const cut = balanced(sub, subOpts)
    for (const b of cut ?? []) {
      out.push({
        ...b,
        id: out.length + 1,
        strip: k + 1,
        ...(Array.isArray(b.controlPlanLines)
          ? { controlPlanLines: b.controlPlanLines.map((i) => idx[i]) }
          : {}),
      })
    }
  })
  return out.length ? out : null
}

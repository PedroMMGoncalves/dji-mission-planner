/**
 * DIVISÃO EM BLOCOS DE UM LEVANTAMENTO MAGNÉTICO (#134)
 * -----------------------------------------------------
 * Numa área grande, voos de linhas inteiras afastam a aeronave da base para
 * lá do alcance visual. A divisão em blocos corta primeiro a área em faixas,
 * na perpendicular às linhas, com o comprimento L de um bloco ao longo das
 * linhas; cada linha parte-se nos limites das faixas. Dentro de cada faixa
 * os voos cortam-se pelo tempo útil, no fim de uma linha, como na divisão
 * por linhas (splitIntoBlocks): cada voo é um bloco de L × as linhas que
 * cabem numa bateria, com os seus troços de controlo e a sobreposição entre
 * voos. Nenhum voo leva linhas de outra faixa: sairia do seu bloco. E nenhum
 * passa do círculo que se vê do pior ponto da zona de descolagem
 * (flightRadiusFor): com uma bateria grande ou linhas curtas, o corte é pelo
 * tamanho e não pelo tempo.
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
  CONTROL_JOIN_M,
  CONTROL_MIN_M,
  CONTROL_PAD_M,
  CONTROL_SAME_COLUMN_M,
  CONTROL_SEP_M,
  controlHits,
  extraControlColumns,
  joinControls,
  MIN_STRIP_OVERLAP_M,
  shortDistM,
  splitIntoBlocks,
  stripRouteStats,
} from '../utils/geo.js'
import { findRegions, routeRegions } from '../utils/sweepRoute.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import { DEFAULT_ZONE_RADIUS_M, enclosingRadius } from './takeoffZones.js'

/**
 * Quanto cada pedaço de linha passa para lá de um limite interior: a janela
 * de leituras que o processamento pede num cruzamento (10 m), mais 10 m para
 * um corte um segundo mais comprido não os perder todos.
 */
export const STRIP_OVERLAP_M = CONTROL_END_MARGIN_M + 10

/** Faixa mais comprida, em múltiplos do pedido, que ainda se aceita para os
 * limites caírem sobre linhas de controlo que já lá estão; acima disto as
 * faixas são iguais e os limites levam linhas de controlo próprias. */
const SNAP_MAX = 1.7

/** Uma faixa da ponta com menos do que isto de linhas (s), mudanças de linha
 * incluídas, não fica com um voo seu: as linhas passam para a faixa vizinha. */
const MIN_STRIP_FLIGHT_S = 300

/** Duas partes de uma faixa a mais do que isto uma da outra (os braços de uma
 * área côncava) não partilham voos. */
const PART_GAP_M = 800

/** O raio de voo mais pequeno a que se corta (m): duas linhas com 100 m úteis,
 * o seu prolongamento e o seu troço de controlo. Com um alcance visual mais
 * curto do que isto (mais a zona) o preflight avisa. */
const MIN_FLIGHT_RADIUS_M = 150

/** Folga numérica de uma comparação de comprimentos (m). */
const EPS_M = 1e-3

/**
 * O raio (m) que um voo pode ter: o alcance visual menos o da zona de
 * descolagem. Com ele há um sítio, o centro do menor círculo, de onde o voo se
 * vê inteiro do pior ponto da zona (a regra das bases, takeoffZones.js).
 * @param {number|null} vlosM
 * @param {number} [zoneRadiusM]
 * @returns {number|null} null sem alcance visual conhecido
 */
export function flightRadiusFor(vlosM, zoneRadiusM = DEFAULT_ZONE_RADIUS_M) {
  return vlosM > 0 ? Math.max(MIN_FLIGHT_RADIUS_M, vlosM - zoneRadiusM) : null
}

/**
 * O comprimento automático mais longo (m): 1,5 × o alcance visual, e nunca
 * mais do que o lado comprido de um bloco 2:1 que caiba no círculo de um voo,
 * com a margem dos limites e o prolongamento nas duas pontas.
 * @param {number|null} vlosM
 * @param {{zoneRadiusM?: number, overshootM?: number}} [reach]
 */
function lengthCap(vlosM, { zoneRadiusM = DEFAULT_ZONE_RADIUS_M, overshootM = 0 } = {}) {
  const r = flightRadiusFor(vlosM, zoneRadiusM)
  if (r == null) return Infinity
  const inside = (4 / Math.sqrt(5)) * r - 2 * (STRIP_OVERLAP_M + Math.max(0, overshootM))
  return Math.min(1.5 * vlosM, Math.max(CONTROL_MIN_M, inside))
}

/**
 * O comprimento L dos blocos ao longo das linhas: o escrito à mão, ou o do
 * lado do quadrado que cabe numa bateria (squareSideWithBaseTransit), ×√2
 * nos blocos rectangulares (proporção 2:1, a mesma área, menos viragens).
 * Com linhas de controlo, o automático é um múltiplo do seu intervalo, para
 * os limites das faixas caírem sobre elas com faixas iguais.
 * @param {{blockShape?: string, blockLengthAuto?: boolean, blockLengthM?: number}} split
 * @param {number|null} squareSideM
 * O automático não passa de lengthCap: do centro do bloco vêem-se os extremos.
 * O escrito à mão não passa da faixa mais comprida (longestStripFor).
 * @param {number|null} [tieEveryM] intervalo das linhas de controlo (m)
 * @param {number|null} [vlosM] alcance visual (m)
 * @param {{zoneRadiusM?: number, overshootM?: number}} [reach] raio da zona de
 *   descolagem e prolongamento das linhas
 * @returns {number|null}
 */
export function blockLengthFor(split, squareSideM, tieEveryM = null, vlosM = null, reach = {}) {
  if (split?.blockLengthAuto === false && split.blockLengthM > 0)
    return Math.min(split.blockLengthM, longestStripFor(vlosM, reach) ?? Infinity)
  if (!(squareSideM > 0)) return null
  const cap = lengthCap(vlosM, reach)
  const L = Math.min(cap, split?.blockShape === 'square' ? squareSideM : squareSideM * Math.SQRT2)
  if (tieEveryM > 0) {
    const n = Math.min(Math.round(L / tieEveryM), Math.floor(cap / tieEveryM))
    // um múltiplo muito abaixo do que a bateria dá custa voos: fica o
    // comprimento calculado, e os limites levam controlo próprio
    if (Math.max(1, n) * tieEveryM <= cap && Math.max(1, n) * tieEveryM >= 0.75 * L)
      return Math.max(1, n) * tieEveryM
  }
  return Math.max(50, Math.round(L / 10) * 10)
}

/**
 * A faixa mais comprida que se admite (m): o comprimento automático mais longo
 * (lengthCap), com os 10 % de folga das faixas. Vale para a faixa inteira, a
 * união dos seus pedaços. Null sem alcance visual conhecido.
 * @param {number|null} vlosM
 * @param {{zoneRadiusM?: number, overshootM?: number}} [reach]
 */
export function longestStripFor(vlosM, reach = {}) {
  return vlosM > 0 ? 1.1 * lengthCap(vlosM, reach) : null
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
 * cabeça e as linhas de controlo no fim, inteiras, como estavam. A elas
 * juntam-se as dos limites que não caem sobre nenhuma e, por faixa, os
 * troços que dão dois cruzamentos aos pedaços que ficaram com menos
 * (extraControlColumns, #141). `strips` diz, por faixa, os índices dos seus
 * pedaços e das linhas de controlo que cruzam duas ou mais das suas linhas;
 * as partes de uma faixa muito afastadas (os braços de uma área côncava)
 * são faixas à parte. Uma área que cabe numa faixa, ou um
 * plano com waypoints densificados ou células, volta como veio.
 * @param {any} plan plano de área (withCalibration), sem perLine
 * @param {{stripM: number|null, maxM?: number|null, flightRadiusM?: number|null, overshootM?: number, tieEveryM?: number|null,
 *   tieCorners?: boolean,
 *   speed: number, lineChangeS?: number|null, waypointStops?: string,
 *   keepOut?: number[][][]|null}} o `maxM`: a faixa mais comprida admitida
 *   (longestStripFor); `flightRadiusM`: o raio de um voo (flightRadiusFor), para
 *   a faixa que leva a figura de calibração; `keepOut`: anéis [lon, lat] em
 *   que nenhuma linha de controlo nova pode entrar
 */
export function cutIntoStrips(
  plan,
  {
    stripM,
    maxM = null,
    flightRadiusM = null,
    overshootM = 0,
    tieEveryM = null,
    tieCorners = true,
    speed,
    lineChangeS = null,
    waypointStops,
    keepOut = null,
  },
) {
  if (!plan || plan.error || plan.perLine || plan.cellPlans || !(stripM > 0)) return plan
  const cal = plan.calLines > 0 ? plan.calLines : 0
  const tieFrom = Number.isInteger(plan.tieStartLine) ? plan.tieStartLine : plan.lines.length
  const survey = plan.lines.slice(cal, tieFrom)
  const ties = plan.lines.slice(tieFrom)
  const withTies = tieEveryM > 0 && ties.length > 0
  if (survey.length === 0) return plan
  const o = Math.max(0, overshootM)
  const m = STRIP_OVERLAP_M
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
  const n0 = Math.max(1, Math.ceil(span / stripM - 0.1), maxM > 0 ? Math.ceil(span / maxM) : 1)
  if (n0 <= 1 || span < 2 * minPiece) return plan

  // as linhas de controlo no referencial das faixas: a posição e o troço
  // útil na perpendicular
  const columns = (withTies ? ties : []).map((t) => {
    const a = xy(t[0])
    const b = xy(t[1])
    const lo = Math.min(wOf(a), wOf(b))
    const hi = Math.max(wOf(a), wOf(b))
    return { x: (uOf(a) + uOf(b)) / 2, ya: lo + o, yb: hi - o }
  })
  // limites das faixas sobre linhas de controlo (stripBounds): só as que
  // cruzam quase todas as linhas que se cortariam aí. Um troço dos cantos
  // cruza meia dúzia, e as outras ficavam cortadas sem controlo (#141)
  const covers = (u) => {
    let cut = 0
    let hit = 0
    for (const r of rows) {
      if (u < r.c0 + minPiece || u > r.c1 - minPiece) continue
      cut += 1
      if (columns.some((c) => Math.abs(c.x - u) < 1 && r.w >= c.ya - 0.1 && r.w <= c.yb + 0.1))
        hit += 1
    }
    return cut < 2 || hit >= 0.9 * cut
  }
  const tieU = columns.map((c) => c.x).filter(covers)
  // As linhas de controlo estão onde estão (centradas na área): se nenhuma
  // escolha dá faixas até 15 % acima do comprimento pedido, acrescenta-se
  // uma faixa
  const longestOf = (b) => {
    const ends = [U0, ...b, U1]
    return Math.max(...ends.slice(1).map((u, i) => u - ends[i]))
  }
  const limit = maxM > 0 ? Math.min(SNAP_MAX * stripM, maxM) : SNAP_MAX * stripM
  /** Os limites com `from` faixas ou mais; com `even`, sempre faixas iguais. */
  const boundsFrom = (from, even = false) => {
    /** @type {number[]|null} */
    let bounds = null
    for (let n = from; n <= from + 3; n++) {
      const b = stripBounds(U0, U1, n, tieU, minPiece)
      if (!b) break
      bounds = b
      if (longestOf(b) <= 1.15 * stripM) break
    }
    // sem limites desses que dêem o comprimento pedido, faixas iguais: cada
    // limite fica na linha de controlo mais próxima, se a houver a um décimo
    // da faixa, ou leva uma sua
    if (!even && bounds && longestOf(bounds) <= limit) return bounds
    const w = span / from
    const equal = Array.from({ length: from - 1 }, (_, j) => U0 + (j + 1) * w)
    bounds = equal.map((u) => {
      const near = tieU.filter((t) => Math.abs(t - u) <= w / 10)
      return near.length ? near.reduce((a, b) => (Math.abs(b - u) < Math.abs(a - u) ? b : a)) : u
    })
    return longestOf(bounds) > limit ? equal : bounds
  }
  let bounds = []
  let edges = []
  let nStrips = 0
  // até onde vai cada faixa com os pedaços que já lhe couberam: um pedaço que a
  // passe só entra se a faixa INTEIRA ficar dentro do máximo. Linha a linha,
  // uma crescia para um lado e outra para o outro, e a faixa passava dele
  /** @type {number[][]} */
  let reachOf = []
  const spanWith = (k, lo, hi) => Math.max(reachOf[k][1], hi) - Math.min(reachOf[k][0], lo)
  const fitsIn = (k, lo, hi) => !(maxM > 0) || spanWith(k, lo, hi) <= maxM + EPS_M
  const extend = (k, lo, hi) => {
    reachOf[k] = [Math.min(reachOf[k][0], lo), Math.max(reachOf[k][1], hi)]
  }

  // os pedaços de cada linha, por faixa; um pedaço com menos do que o troço
  // mínimo dentro da sua faixa junta-se ao vizinho da mesma linha
  const at = (u, w) => geo(e[0] * u + nrm[0] * w, e[1] * u + nrm[1] * w)
  // a faixa que fica com uma linha inteira que sai de uma faixa da ponta
  // (`gone`); a mesma se, com ela, passasse do que o alcance visual admite
  const moved = (k, r) => {
    const to = k === 0 ? 1 : k - 1
    return fitsIn(to, r.c0, r.c1) ? to : k
  }
  /**
   * @typedef {{seg: number[][], w: number, lo: number, hi: number, dir: number, row: number}} Piece
   * @param {Set<string>} gone "linha|faixa": os pedaços que saem de uma faixa da ponta
   * @returns {Piece[][]}
   */
  const assign = (gone) => {
    /** @type {Piece[][]} */
    const byStrip = Array.from({ length: nStrips }, () => [])
    reachOf = byStrip.map((_, k) => [Math.max(U0, edges[k]), Math.min(U1, edges[k + 1])])
    rows.forEach((r, row) => place(r, row, gone, byStrip))
    return byStrip
  }
  const place = (r, row, gone, byStrip) => {
    const whole = (k) => {
      const to = gone.has(`${row}|${k}`) ? moved(k, r) : k
      extend(to, r.c0, r.c1)
      byStrip[to].push({ seg: r.seg, w: r.w, lo: r.c0, hi: r.c1, dir: r.dir, row })
    }
    if (r.short) {
      const mid = (r.c0 + r.c1) / 2
      const k = edges.findIndex((x, i) => i > 0 && mid < x) - 1
      return whole(Math.max(0, k))
    }
    let parts = []
    for (let k = 0; k < nStrips; k++) {
      const lo = Math.max(r.c0, edges[k])
      const hi = Math.min(r.c1, edges[k + 1])
      if (hi > lo) parts.push({ k, lo, hi })
    }
    // junta os pedaços curtos ao vizinho (o de antes, ou o de depois)
    while (parts.length > 1) {
      const i = parts.findIndex((p) => !p.done && p.hi - p.lo < minPiece)
      if (i < 0) break
      const j = i > 0 ? i - 1 : i + 1
      const into = parts[j]
      // se a faixa ficasse maior do que o alcance visual admite, o pedaço
      // curto cresce até ao mínimo à custa do vizinho (#155)
      const more = minPiece - (parts[i].hi - parts[i].lo)
      const joins = fitsIn(into.k, Math.min(into.lo, parts[i].lo), Math.max(into.hi, parts[i].hi))
      if (!joins && into.hi - into.lo - more >= minPiece) {
        if (j < i) {
          into.hi -= more
          parts[i].lo = into.hi
        } else {
          into.lo += more
          parts[i].hi = into.lo
        }
        // o mínimo ao milímetro, para o arredondamento não o repetir
        parts[i].done = true
        extend(parts[i].k, parts[i].lo, parts[i].hi)
        continue
      }
      into.lo = Math.min(into.lo, parts[i].lo)
      into.hi = Math.max(into.hi, parts[i].hi)
      extend(into.k, into.lo, into.hi)
      parts = parts.filter((_, q) => q !== i)
    }
    // O pedaço da ponta de uma linha que, na sua faixa, só cruza a linha de
    // controlo do limite não se corta: a linha voa-se inteira com a faixa
    // vizinha, onde cruza o limite e a coluna seguinte. Cortado, pedia um troço
    // de controlo só seu, fora da malha e desencontrado das colunas.
    if (withTies)
      for (const first of [true, false]) {
        if (parts.length < 2) break
        const i = first ? 0 : parts.length - 1
        const p = parts[i]
        const into = parts[first ? 1 : i - 1]
        const bound = first ? p.hi : p.lo
        const lo = first ? p.lo : p.lo - m
        const hi = first ? p.hi + m : p.hi
        const second = columns.some(
          (c) =>
            Math.abs(c.x - bound) >= CONTROL_SEP_M &&
            c.x >= lo + CONTROL_END_MARGIN_M &&
            c.x <= hi - CONTROL_END_MARGIN_M &&
            r.w >= c.ya - 0.1 &&
            r.w <= c.yb + 0.1,
        )
        // (até onde o alcance visual admite: acima disso fica o troço próprio)
        const tooLong = !fitsIn(into.k, Math.min(into.lo, p.lo), Math.max(into.hi, p.hi))
        if ((second && !gone.has(`${row}|${p.k}`)) || tooLong) continue
        into.lo = Math.min(into.lo, p.lo)
        into.hi = Math.max(into.hi, p.hi)
        extend(into.k, into.lo, into.hi)
        parts = parts.filter((_, q) => q !== i)
      }
    if (parts.length === 1) return whole(parts[0].k)
    for (const p of parts) {
      // o troço útil passa a margem para lá de um limite interior
      const lo = p.lo > r.c0 ? Math.max(r.c0, p.lo - m) : p.lo
      const hi = p.hi < r.c1 ? Math.min(r.c1, p.hi + m) : p.hi
      const a = at(lo - o, r.w)
      const b = at(hi + o, r.w)
      byStrip[p.k].push({ seg: r.dir > 0 ? [a, b] : [b, a], w: r.w, lo, hi, dir: r.dir, row })
    }
  }
  // O que sobra numa faixa da ponta, parte a parte (as partes afastadas não
  // partilham voos, routeStrip): com menos de MIN_STRIP_FLIGHT_S de linhas
  // não vale uma descolagem, e essas linhas voam-se inteiras com a vizinha.
  const linesS = (list) =>
    list.reduce((sum, p) => sum + (p.hi - p.lo) / speed + (lineChangeS ?? 0), 0)
  /** Os pedaços com estes limites, sem o que não vale uma descolagem. */
  const cutAt = (b) => {
    bounds = b
    edges = [-Infinity, ...bounds, Infinity]
    nStrips = edges.length - 1
    let byStrip = assign(new Set())
    if (!(withTies && speed > 0)) return byStrip
    /** @type {Set<string>} */
    const gone = new Set()
    for (const k of nStrips > 2 ? [0, nStrips - 1] : [0])
      for (const part of partsOf(byStrip[k]))
        if (linesS(part) < MIN_STRIP_FLIGHT_S) for (const p of part) gone.add(`${p.row}|${k}`)
    if (gone.size) byStrip = assign(gone)
    // com duas faixas, a outra só depois: as duas não se desfazem uma na outra
    if (nStrips === 2 && byStrip[0].length) {
      for (const part of partsOf(byStrip[1]))
        if (linesS(part) < MIN_STRIP_FLIGHT_S) for (const p of part) gone.add(`${p.row}|1`)
      byStrip = assign(gone)
    }
    return byStrip
  }
  const widest = () => Math.max(...reachOf.map(([lo, hi]) => hi - lo))
  let byStrip = cutAt(boundsFrom(n0))
  // uma faixa ainda para lá do máximo corta-se: o mesmo número de faixas mas
  // iguais, que deixam folga para os pedaços que lhes juntam, ou mais uma
  const over = () => maxM > 0 && widest() > maxM + EPS_M
  for (let n = n0; over() && n <= n0 + 6; n++) {
    if (n > n0) byStrip = cutAt(boundsFrom(n))
    if (over()) byStrip = cutAt(boundsFrom(n, true))
  }

  const cals = plan.lines.slice(0, cal)
  const pieces = []
  const strips = []
  // uma linha de controlo nova, em u, sobre as linhas entre wa e wb: o útil
  // tem o mínimo do processamento e meio espaçamento para cada lado
  const keep = (keepOut ?? []).map((r) => r.map((p) => [uOf(xy(p)), wOf(xy(p))]))
  const barrier = keep.length ? (u, w0, w1) => keep.some((r) => crossesRing(r, u, w0, w1)) : null
  const tail = CONTROL_MIN_M / 2 + o
  const added = []
  const addColumn = (u, wa, wb) => {
    const pad = Math.max(CONTROL_PAD_M, (CONTROL_MIN_M - (wb - wa)) / 2)
    columns.push({ x: u, ya: wa - pad, yb: wb + pad })
    added.push([at(u, wa - pad - o), at(u, wb + pad + o)])
  }
  const spacingW = medianGap(rows.map((r) => r.w)) || span
  if (withTies) {
    // os limites sem linha de controlo levam a sua, por troços contíguos
    // (o de uma faixa que ficou sem linhas já não corta nada)
    for (const u of bounds.filter(
      (_, j) =>
        byStrip.slice(0, j + 1).some((l) => l.length) && byStrip.slice(j + 1).some((l) => l.length),
    )) {
      if (tieU.some((t) => Math.abs(t - u) < 1)) continue
      const ws = rows
        .filter((r) => u >= r.c0 + CONTROL_END_MARGIN_M && u <= r.c1 - CONTROL_END_MARGIN_M)
        .map((r) => r.w)
        .sort((p, q) => p - q)
      let run = []
      const close = () => {
        // junto de uma zona a coluna encurta, em vez de se perder inteira
        while (run.length > 1 && barrier?.(u, run[0] - tail, run[0])) run.shift()
        while (run.length > 1 && barrier?.(u, run[run.length - 1], run[run.length - 1] + tail))
          run.pop()
        if (run.length > 1) addColumn(u, run[0], run[run.length - 1])
        run = []
      }
      for (const w of ws) {
        const last = run[run.length - 1]
        if (run.length && (w - last > 1.6 * spacingW || barrier?.(u, last, w))) close()
        run.push(w)
      }
      close()
    }
    // a malha das linhas de controlo: a mais comprida é sempre das regulares
    const main = columns
      .slice(0, ties.length)
      .reduce((a, c) => (!a || c.yb - c.ya > a.yb - a.ya ? c : a), null)
    const grid = main ? { x0: main.x, step: tieEveryM } : null
    // e, faixa a faixa, os pedaços com menos de dois cruzamentos
    for (const list of tieCorners ? byStrip : []) {
      const lanes = lanesOf(list)
      const own = columns.filter(
        (c) =>
          list.filter(
            (p) =>
              c.x >= p.lo + CONTROL_END_MARGIN_M - 0.1 &&
              c.x <= p.hi - CONTROL_END_MARGIN_M + 0.1 &&
              p.w >= c.ya &&
              p.w <= c.yb,
          ).length >= 2,
      )
      const extra = extraControlColumns(
        // com uma fila vazia em cada vão: sem ela a coluna saltava-o (#152)
        rowsOf(lanes, spacingW),
        own,
        {
          minLen: CONTROL_MIN_M - 0.1,
          endMargin: CONTROL_END_MARGIN_M - 0.1,
          minSep: CONTROL_SEP_M,
          grid,
          barrier,
          tail,
        },
      )
      for (const c of extra) addColumn(c.x, c.ya, c.yb)
    }
  }

  const parts = withFigure(
    byStrip.flatMap((list) => routeStrip(list, spacingW)),
    cals,
    flightRadiusM,
  )
  for (const part of parts) {
    const from = cal + pieces.length
    pieces.push(...part)
    strips.push({
      lines: Array.from({ length: part.length }, (_, i) => from + i),
      ties: [],
      // o comprimento real, para o painel (o pedido pode não caber, #141)
      lengthM: Math.max(...part.map((s) => shortDistM(s[0], s[1]) - 2 * o)),
    })
  }
  ties.push(...added)
  // a coluna de um limite, ou a de uma faixa, pode ficar por cima de troços
  // que já lá estavam: voam-se num só, no lugar do primeiro (#198)
  if (withTies) {
    const whole = ties.map((t, i) => ({
      i,
      x: columns[i].x,
      lo: Math.min(...t.map((p) => wOf(xy(p)))),
      hi: Math.max(...t.map((p) => wOf(xy(p)))),
    }))
    const joined = joinControls(whole, {
      xTol: CONTROL_SAME_COLUMN_M,
      gap: CONTROL_JOIN_M,
      eps: 0.5,
      barrier,
    }).map(({ x, lo, hi, parts }) => {
      const i = Math.min(...parts.map((p) => p.i))
      if (parts.length === 1) return { i, seg: ties[i] }
      const up = wOf(xy(ties[i][1])) >= wOf(xy(ties[i][0]))
      return { i, seg: up ? [at(x, lo), at(x, hi)] : [at(x, hi), at(x, lo)] }
    })
    ties.splice(0, ties.length, ...joined.sort((a, b) => a.i - b.i).map((j) => j.seg))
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
    // linhas do levantamento, antes de partidas
    surveyRows: survey.length,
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

/** A mediana das distâncias entre filas vizinhas (m); 0 com uma só. */
function medianGap(ws) {
  const s = [...ws].sort((a, b) => a - b)
  const gaps = s
    .slice(1)
    .map((w, i) => w - s[i])
    .filter((g) => g > 1)
    .sort((a, b) => a - b)
  return gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0
}

/** O troço vertical em u, de w0 a w1, toca o interior do anel [[u, w], ...]? */
function crossesRing(ring, u, w0, w1) {
  const cuts = []
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[j]
    const [x2, y2] = ring[i]
    if (x1 > u !== x2 > u) cuts.push(y1 + ((u - x1) * (y2 - y1)) / (x2 - x1))
  }
  cuts.sort((a, b) => a - b)
  for (let i = 0; i + 1 < cuts.length; i += 2) if (cuts[i + 1] > w0 && cuts[i] < w1) return true
  return false
}

/**
 * Os pedaços de uma faixa em partes: os que estão a PART_GAP_M ou menos uns
 * dos outros, em cadeia (as partes de routeStrip, pela distância).
 * @template {{w: number, lo: number, hi: number}} T
 * @param {T[]} list
 * @returns {T[][]}
 */
function partsOf(list) {
  const gap = (a, b) => Math.hypot(Math.max(0, a.lo - b.hi, b.lo - a.hi), a.w - b.w)
  /** @type {T[][]} */
  const parts = []
  for (const p of list) {
    const near = parts.filter((g) => g.some((q) => gap(p, q) <= PART_GAP_M))
    const rest = parts.filter((g) => !near.includes(g))
    parts.splice(0, parts.length, ...rest, [...near.flat(), p])
  }
  return parts
}

/** Os pedaços de uma faixa por fila (a mesma linha do levantamento), por ordem. */
function lanesOf(list) {
  const lanes = []
  for (const p of [...list].sort((a, b) => a.w - b.w || a.lo - b.lo)) {
    const last = lanes[lanes.length - 1]
    if (last && Math.abs(last.w - p.w) < 1) last.items.push(p)
    else lanes.push({ w: p.w, items: [p] })
  }
  return lanes
}

/** As filas [w, [[lo, hi], ...]], com uma vazia onde falta uma linha. */
function rowsOf(lanes, spacingW) {
  const rows = []
  lanes.forEach((l, i) => {
    if (i > 0 && l.w - lanes[i - 1].w > 1.6 * spacingW) rows.push([l.w - spacingW / 2, []])
    rows.push([l.w, l.items.map((p) => [p.lo, p.hi])])
  })
  return rows
}

/**
 * A ordem de voo dos pedaços de uma faixa, com a decomposição em regiões do
 * plano (sweepRoute.js) sobre os pedaços: a ordem do plano inteiro, cortada,
 * dava ligações a atravessar a faixa e linhas seguidas no mesmo sentido.
 * Devolve uma lista de segmentos por parte: as partes a mais de PART_GAP_M
 * uma da outra não partilham voos.
 */
function routeStrip(list, spacingW) {
  if (list.length === 0) return []
  const lanes = lanesOf(list)
  const rows = rowsOf(lanes, spacingW)
  const regions = findRegions(rows, { minOverlap: MIN_STRIP_OVERLAP_M })
  // partes: regiões ligadas, ou a menos de PART_GAP_M
  const box = regions.map(({ passes }) => [
    Math.min(...passes.map((p) => p.x0)),
    passes[0].y,
    Math.max(...passes.map((p) => p.x1)),
    passes[passes.length - 1].y,
  ])
  const gap = (a, b) =>
    Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]))
  const part = regions.map((_, i) => i)
  const find = (i) => (part[i] === i ? i : (part[i] = find(part[i])))
  regions.forEach((_, i) => {
    for (let j = 0; j < i; j++)
      if (regions[i].touches.has(j) || gap(box[i], box[j]) <= PART_GAP_M) part[find(i)] = find(j)
  })
  const groups = new Map()
  regions.forEach((_, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), i]))
  const byKey = new Map(list.map((p) => [`${p.lo}|${laneW(lanes, p)}`, p]))
  return [...groups.values()].map((ids) => {
    // só pelo comprimento: evitar cada saída da área dava ligações de quilómetros
    // a meio de um voo, e uma faixa já é estreita
    return routeRegions(ids.map((id) => regions[id])).map(({ y, from, to }) => {
      const p = byKey.get(`${Math.min(from, to)}|${y}`)
      return p.dir === (to >= from ? 1 : -1) ? p.seg : [p.seg[1], p.seg[0]]
    })
  })
}

/**
 * As faixas com a que voa a figura de calibração à cabeça. Se a figura não cabe
 * num voo com as primeiras linhas da primeira faixa, vai primeiro a que tem
 * linhas mais perto dela, a começar por esse lado. Se não cabe com nenhuma,
 * ficam como estavam e a figura faz um voo só seu (splitIntoBlocks): o ponto é
 * o que o operador marcou, e não se muda.
 * @param {number[][][][]} parts
 * @param {number[][][]} cals
 * @param {number|null} radiusM
 */
function withFigure(parts, cals, radiusM) {
  if (cals.length === 0 || !(radiusM > 0)) return parts
  // três linhas: as que as linhas nos dois sentidos pedem (withReciprocal)
  const size = (part) => enclosingRadius([...cals, ...part.slice(0, 3)].flat())
  if (size(parts[0]) <= radiusM) return parts
  const best = parts
    .flatMap((part, k) => [
      { k, part },
      { k, part: part.map(([a, b]) => [b, a]).reverse() },
    ])
    .map((c) => ({ ...c, r: size(c.part) }))
    .reduce((a, c) => (c.r < a.r - EPS_M ? c : a))
  return best.r <= radiusM ? [best.part, ...parts.filter((_, k) => k !== best.k)] : parts
}

const laneW = (lanes, p) => lanes.find((l) => l.items.includes(p)).w

/**
 * O que um corte dá ao nivelamento: os cruzamentos de cada linha com o
 * controlo do seu voo (até dois, que é o que conta, e a 10 m ou mais do
 * extremo da linha) e as linhas repetidas.
 */
function levelling(cut, overshootM) {
  let crossings = 0
  let repeats = 0
  const seen = new Set()
  for (const b of cut) {
    const from = b.controlFrom ?? b.lines.length
    const survey = b.lines.slice(0, from)
    const controls = b.lines.slice(from)
    for (const s of survey) {
      if (seen.has(s)) repeats += 1
      seen.add(s)
      let n = 0
      for (const c of controls) {
        n += controlHits(c, [s], overshootM + CONTROL_END_MARGIN_M)
        if (n >= 2) break
      }
      crossings += Math.min(2, n)
    }
  }
  return { crossings, repeats }
}

/**
 * O corte por tempo útil de uma faixa com os voos equilibrados: o corte
 * guloso enche os voos pela ordem e deixa o último com o que sobra (duas
 * linhas, num voo de 9 min). Com o mesmo número de voos, procura-se o
 * tempo útil mais curto que ainda o dá, e os voos ficam parecidos. Um corte
 * que perca cruzamentos ou linhas repetidas não serve: com pouco tempo o
 * corte larga linhas de controlo que na bateria a sério cabiam (#141).
 * @param {any} sub
 * @param {Record<string, any>} opts
 */
function balanced(sub, opts) {
  const cut = splitIntoBlocks(sub, opts)
  if (!cut || cut.length < 2 || !(opts.batteryMin > 0)) return cut
  const k = cut.length
  const base = levelling(cut, opts.overshootM ?? 0)
  // as linhas nos dois sentidos: a passagem normal no primeiro voo, com a outra
  // (que é o segundo, se a figura de calibração voa sozinha)
  const inFirst = (c) => {
    const last = sub.lines[sub.calLines - 1]
    const head = c.find((b) => b.lines.includes(last)) ?? c[0]
    return (sub.keepFirst ?? []).filter((s) => head.lines.includes(s)).length
  }
  const pairs = inFirst(cut)
  const keeps = (c) => {
    const q = levelling(c, opts.overshootM ?? 0)
    return q.crossings >= base.crossings && q.repeats >= base.repeats && inFirst(c) >= pairs
  }
  let lo = 0.3
  let hi = 1
  let best = cut
  for (let it = 0; it < 10; it++) {
    const f = (lo + hi) / 2
    const c = splitIntoBlocks(sub, { ...opts, batteryMin: opts.batteryMin * f })
    if (c && c.length === k && keeps(c)) {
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
 * do plano inteiro, para a tabela das linhas. Um voo só leva linhas da sua
 * faixa: duas faixas sem nenhum controlo em comum ficam por ligar, e o
 * preflight avisa (flightGroups).
 * @param {any} plan plano com `strips` (cutIntoStrips)
 * @param {Record<string, any>} opts as opções de splitIntoBlocks (modo
 *   'battery'), e `flightRadiusM`, o raio que um voo pode ter (flightRadiusFor)
 */
export function stripBlocks(plan, { flightRadiusM = null, ...opts }) {
  const inSight =
    flightRadiusM > 0 ? (lines) => enclosingRadius(lines.flat()) <= flightRadiusM + EPS_M : null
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
  const cutStrip = (s, k) => {
    const idx = [
      ...(k === 0 ? Array.from({ length: cal }, (_, i) => i) : []),
      ...s.lines,
      ...s.ties,
    ]
    const nCal = k === 0 ? cal : 0
    const sub = {
      lines: idx.map((i) => plan.lines[i]),
      calLines: nCal,
      ...(k === 0 && plan.calFigure != null ? { calFigure: plan.calFigure } : {}),
      ...(k === 0 && plan.reciprocalOf
        ? { keepFirst: plan.reciprocalOf.map((i) => plan.lines[i]) }
        : {}),
      ...(s.ties.length ? { tieStartLine: nCal + s.lines.length } : {}),
    }
    const subOpts = {
      ...opts,
      mode: 'battery',
      inSight,
      // uma faixa de um só voo não é a missão inteira: leva o controlo
      // cortado, como as outras
      clipSingle: strips.length > 1,
    }
    return (balanced(sub, subOpts) ?? []).map((b) => ({
      ...b,
      strip: k + 1,
      ...(Array.isArray(b.controlPlanLines)
        ? { controlPlanLines: b.controlPlanLines.map((i) => idx[i]) }
        : {}),
    }))
  }
  const out = strips.flatMap(cutStrip).map((b, i) => ({ ...b, id: i + 1 }))
  return out.length ? out : null
}

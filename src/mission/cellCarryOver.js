/**
 * Mosaico refeito: o que o operador escolheu célula a célula — a base
 * atribuída à mão e as células desactivadas — passa para as células novas
 * por sobreposição. O
 * mosaico refaz-se ao mudar o ângulo das faixas, o lado, a orientação, o
 * tempo útil ou a área; sem isto, cada uma destas mudanças deitava fora as
 * escolhas do operador em silêncio. Lógica pura.
 *
 * Regra:
 *  1. Mesma área? A área nova tem de cobrir pelo menos metade da MENOR das
 *     duas áreas (contornos exteriores, sem buracos). Abaixo disso a área
 *     foi substituída — um desenho ou uma importação noutro sítio — e nada
 *     passa. Uma área deslocada inteira (todos os vértices com o mesmo
 *     deslocamento, ±1 m: a pega de mover; também uma cópia exacta noutro
 *     sítio) é a mesma área, e as células
 *     antigas acompanham o deslocamento antes da comparação.
 *  2. Cada célula nova herda a base escolhida à mão da célula antiga que cobre
 *     pelo menos metade da sua área (no máximo uma, porque as antigas não se
 *     sobrepõem). Sem essa célula fica com a atribuição automática.
 *  3. Uma célula nova fica desactivada quando as antigas desactivadas, todas
 *     somadas, a cobrem em OFF_MIN_FRACTION (#193: uma a uma, quatro
 *     desactivadas debaixo de uma nova maior voltavam a ligar-se). O que não
 *     passa inteiro mede-se nos dois sentidos (`backM2`, `takenM2`), para o
 *     cartão da divisão o dizer.
 *     Num corte por linhas os contornos dos voos sobrepõem-se (a segunda grelha
 *     passa por cima da primeira) e contam as linhas em comum: a célula nova
 *     herda da antiga que voa mais de metade do comprimento das suas linhas
 *     (matchLines, #202). Os ficheiros anteriores, sem linhas, comparam-se
 *     pelos contornos. A figura de calibração não conta: a base é das linhas, e o
 *     voo que só a leva a ela não dá nem herda nenhuma (#268).
 *  4. Uma atribuição manual que nenhuma célula nova herdou perdeu-se e é
 *     contada (`lost`), para o painel das bases o dizer.
 *
 * Células `{ id, ring }` em [lon, lat], anéis abertos ou fechados, e num corte
 * por linhas também `lines`, os extremos de cada uma, e `nadirFrom`, o índice
 * da primeira linha da passagem nadir, e `controlFrom`, o da primeira de controlo do
 * magnetómetro (blockCells, baseLayout.js). Os ids
 * são os de quem chama: índice da célula para as desactivadas, id do bloco
 * para as atribuições (chaves em texto no mapa `manual`).
 */
import * as turf from '@turf/turf'
import { M_PER_DEG_LAT, metersPerDegLonSafe } from '../utils/units.js'
import {
  CARRY_LEAD_M,
  CARRY_MIN_FRACTION,
  OFF_MIN_FRACTION,
  OFF_WHOLE_TOL,
  SAME_AREA_MIN_FRACTION,
  SHIFT_TOL_M,
  SAME_GRID_COS,
  TWO_GRIDS_FRACTION,
  LONE_LINE_HALF_M,
  PARALLEL_COS,
  SAME_ROW_GAP_M,
} from './limits/division.js'

export {
  CARRY_MIN_FRACTION,
  OFF_MIN_FRACTION,
  OFF_WHOLE_TOL,
  SAME_AREA_MIN_FRACTION,
} from './limits/division.js'

/**
 * @typedef {{id: any, ring: number[][], lines?: number[][][], nadirFrom?: number,
 *   controlFrom?: number}} Cell
 */

const isPoint = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])

/** Anel aberto, só com vértices válidos (o fecho repetido sai). */
function openRing(ring) {
  const r = (Array.isArray(ring) ? ring : []).filter(isPoint)
  if (r.length >= 2) {
    const a = r[0]
    const b = r[r.length - 1]
    if (a[0] === b[0] && a[1] === b[1]) return r.slice(0, -1)
  }
  return r
}

/**
 * Deslocamento [dLon, dLat] que leva o anel antigo ao novo quando a área foi
 * movida inteira (mesmos vértices, todos com o mesmo deslocamento, ±1 m);
 * null quando não é uma translação. Levada para longe ao norte ou ao sul sem
 * mudar de tamanho em metros (areaTransform.js), a longitude estica: o
 * deslocamento traz também o factor e a longitude a partir da qual se conta.
 */
export function areaShift(oldRing, newRing) {
  const a = openRing(oldRing)
  const b = openRing(newRing)
  if (a.length < 3 || a.length !== b.length) return null
  const mLon = metersPerDegLonSafe(a[0][1])
  const d = a.map((p, i) => [b[i][0] - p[0], b[i][1] - p[1]])
  const mean = [
    d.reduce((s, v) => s + v[0], 0) / d.length,
    d.reduce((s, v) => s + v[1], 0) / d.length,
  ]
  const off = (v) => Math.hypot((v[0] - mean[0]) * mLon, (v[1] - mean[1]) * M_PER_DEG_LAT)
  if (d.every((v) => off(v) <= SHIFT_TOL_M)) return mean
  const mid = (r, k) => r.reduce((s, p) => s + p[k], 0) / r.length
  const k = metersPerDegLonSafe(mid(a, 1)) / metersPerDegLonSafe(mid(b, 1))
  const metric = [...mean, k, mid(a, 0)]
  const at = shiftRing(a, metric)
  const near = (p, q) =>
    Math.hypot((p[0] - q[0]) * mLon, (p[1] - q[1]) * M_PER_DEG_LAT) <= SHIFT_TOL_M
  return at.every((p, i) => near(p, b[i])) ? metric : null
}

/**
 * Anel deslocado de `shift` = [dLon, dLat], ou com [factor, longitude] a mais (areaShift).
 * @param {number[][]} ring
 * @param {number[]} shift
 */
export function shiftRing(ring, shift) {
  const dx = shift?.[0] ?? 0
  const dy = shift?.[1] ?? 0
  if (dx === 0 && dy === 0) return ring
  const [, , k = 1, x0 = 0] = shift
  return ring.map((p) => [k === 1 ? p[0] + dx : x0 + (p[0] - x0) * k + dx, p[1] + dy])
}

/**
 * Célula deslocada de `shift`, com as linhas.
 * @template {Cell} T
 * @param {T} cell
 * @param {number[]} shift
 * @returns {T}
 */
export function shiftCell(cell, shift) {
  const out = { ...cell, ring: shiftRing(cell.ring, shift) }
  if (cell.lines) out.lines = cell.lines.map((l) => shiftRing(l, shift))
  return out
}

/** Área (m², sempre positiva) de um polígono local [[x, y], ...]. */
function shoelace(pts) {
  let s = 0
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++)
    s += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1])
  return Math.abs(s) / 2
}

/** Área (m²) de um contorno [lon, lat]. */
export function ringAreaM2(ring) {
  const r = openRing(ring)
  return r.length < 3 ? 0 : shoelace(r.map(localFrame(r[0][1])))
}

/** Sinal da área (positivo = anti-horário). */
function signedArea(pts) {
  let s = 0
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++)
    s += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1]
  return s / 2
}

/** Polígono convexo (vértices colineares aceites)? */
function isConvex(pts) {
  let sign = 0
  const n = pts.length
  for (let i = 0; i < n; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % n]
    const c = pts[(i + 2) % n]
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
    if (Math.abs(cr) < 1e-6) continue
    const s = Math.sign(cr)
    if (sign === 0) sign = s
    else if (s !== sign) return false
  }
  return true
}

/**
 * Sutherland–Hodgman: `subject` (qualquer) recortado por `clip` (convexo).
 * A área do resultado é a da intersecção, mesmo com o sujeito côncavo.
 */
function clipConvex(subject, clip) {
  const c = signedArea(clip) < 0 ? [...clip].reverse() : clip
  let out = subject
  for (let i = 0; i < c.length && out.length > 0; i++) {
    const a = c[i]
    const b = c[(i + 1) % c.length]
    const inside = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0
    const cut = (p, q) => {
      const dx = q[0] - p[0]
      const dy = q[1] - p[1]
      const den = (b[0] - a[0]) * dy - (b[1] - a[1]) * dx
      if (den === 0) return p
      const t = ((a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0])) / -den
      return [p[0] + t * dx, p[1] + t * dy]
    }
    const input = out
    out = []
    for (let k = 0; k < input.length; k++) {
      const p = input[k]
      const q = input[(k + 1) % input.length]
      const pin = inside(p)
      const qin = inside(q)
      if (pin) out.push(p)
      if (pin !== qin) out.push(cut(p, q))
    }
  }
  return out
}

/** Área em comum (m²) de dois anéis [lon, lat] abertos; turf só quando nenhum é convexo. */
function overlapM2(a, b, frame) {
  const la = a.map(frame)
  const lb = b.map(frame)
  if (isConvex(lb)) return shoelace(clipConvex(la, lb))
  if (isConvex(la)) return shoelace(clipConvex(lb, la))
  try {
    const pa = turf.polygon([[...a, a[0]]])
    const x = turf.intersect(turf.featureCollection([pa, turf.polygon([[...b, b[0]]])]))
    // turf.area dá m² geodésicos: a fracção de `a` passa para a escala local
    return x ? (turf.area(x) / turf.area(pa)) * shoelace(la) : 0
  } catch {
    return 0 // geometria degenerada: sem sobreposição
  }
}

/**
 * Quanto duas áreas têm a mesma forma e a mesma orientação: a parte comum
 * sobre a união, de 0 a 1, com as duas centradas no mesmo ponto e à mesma
 * área. O sítio e o tamanho não contam.
 * @param {number[][]} ringA
 * @param {number[][]} ringB
 */
export function shapeMatch(ringA, ringB) {
  const a = openRing(ringA)
  const b = openRing(ringB)
  if (a.length < 3 || b.length < 3) return 0
  const frame = localFrame(b[0][1])
  const unit = (ring) => {
    const [x0, y0] = ring[0]
    const pts = ring.map(frame)
    const s = signedArea(pts)
    if (!(Math.abs(s) > 0)) return null
    // o centro de massa, a partir do primeiro vértice (sem perda de precisão)
    const o = frame([x0, y0])
    let cx = 0
    let cy = 0
    const rel = pts.map((p) => [p[0] - o[0], p[1] - o[1]])
    for (let i = 0, j = rel.length - 1; i < rel.length; j = i++) {
      const k = rel[j][0] * rel[i][1] - rel[i][0] * rel[j][1]
      cx += (rel[j][0] + rel[i][0]) * k
      cy += (rel[j][1] + rel[i][1]) * k
    }
    cx /= 6 * s
    cy /= 6 * s
    // para uma área de 1 km², à volta do primeiro vértice de b
    const k = 1000 / Math.sqrt(Math.abs(s))
    return rel.map(([x, y]) => [
      b[0][0] + ((x - cx) * k) / metersPerDegLonSafe(b[0][1]),
      b[0][1] + ((y - cy) * k) / M_PER_DEG_LAT,
    ])
  }
  const [ua, ub] = [unit(a), unit(b)]
  if (!ua || !ub) return 0
  const common = overlapM2(ua, ub, frame)
  const union = shoelace(ua.map(frame)) + shoelace(ub.map(frame)) - common
  return union > 0 ? common / union : 0
}

function bboxOf(ring) {
  let b = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of ring)
    b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]
  return b
}
const bboxesMeet = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]

/** Projecção local em metros à volta da latitude `lat0`. */
function localFrame(lat0) {
  const mLon = metersPerDegLonSafe(lat0)
  return (p) => [p[0] * mLon, p[1] * M_PER_DEG_LAT]
}

/**
 * A área nova é a mesma que a antiga (regra 1)? Devolve também o
 * deslocamento a aplicar às células antigas (0 quando a área não se moveu
 * inteira).
 * @returns {{same: boolean, shift: number[], fraction: number}}
 */
export function sameArea(oldRing, newRing) {
  const a0 = openRing(oldRing)
  const b = openRing(newRing)
  if (a0.length < 3 || b.length < 3) return { same: false, shift: [0, 0], fraction: 0 }
  const shift = areaShift(a0, b)
  if (shift) return { same: true, shift, fraction: 1 }
  let fraction = 0
  if (bboxesMeet(bboxOf(a0), bboxOf(b))) {
    const frame = localFrame(b[0][1])
    const la = a0.map(frame)
    const lb = b.map(frame)
    if (isConvex(la) || isConvex(lb)) {
      const small = Math.min(shoelace(la), shoelace(lb))
      fraction = small > 0 ? overlapM2(a0, b, frame) / small : 0
    } else {
      // duas áreas côncavas: tudo medido pelo turf, para a fracção ser coerente
      try {
        const pa = turf.polygon([[...a0, a0[0]]])
        const pb = turf.polygon([[...b, b[0]]])
        const x = turf.intersect(turf.featureCollection([pa, pb]))
        const small = Math.min(turf.area(pa), turf.area(pb))
        fraction = x && small > 0 ? turf.area(x) / small : 0
      } catch {
        fraction = 0
      }
    }
  }
  return { same: fraction >= SAME_AREA_MIN_FRACTION, shift: [0, 0], fraction }
}

/**
 * Célula antiga de que cada célula nova herda (regra 2): a que cobre pelo
 * menos metade da sua área.
 * @param {Array<{id: any, ring: number[][]}>} oldCells
 * @param {Array<{id: any, ring: number[][]}>} newCells
 * @param {{shift?: number[]}} [opts]
 * @returns {Map<string, string>} id novo → id antigo (em texto)
 */
export function matchCells(oldCells, newCells, { shift = [0, 0] } = {}) {
  const out = new Map()
  const olds = (oldCells ?? [])
    .map((c) => ({ id: String(c.id), ring: shiftRing(openRing(c.ring), shift) }))
    .filter((c) => c.ring.length >= 3)
    .map((c) => ({ ...c, bbox: bboxOf(c.ring) }))
  if (olds.length === 0) return out
  const frame = localFrame(olds[0].ring[0][1])
  for (const cell of newCells ?? []) {
    const ring = openRing(cell?.ring)
    if (ring.length < 3) continue
    const area = shoelace(ring.map(frame))
    if (!(area > 0)) continue
    const bbox = bboxOf(ring)
    let best = null
    let bestFrac = CARRY_MIN_FRACTION - 1e-9
    for (const o of olds) {
      if (!bboxesMeet(bbox, o.bbox)) continue
      const frac = overlapM2(ring, o.ring, frame) / area
      if (frac > bestFrac) {
        bestFrac = frac
        best = o.id
      }
    }
    if (best !== null) out.set(String(cell.id), best)
  }
  return out
}

/** As linhas de uma célula em metros: ponto de partida, direcção e comprimento. */
function localLines(cell, frame) {
  const out = []
  cell.lines.forEach((l, i) => {
    const a = frame(l[0])
    const b = frame(l[1])
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (len > 0)
      out.push({
        a,
        len,
        u: [(b[0] - a[0]) / len, (b[1] - a[1]) / len],
        nadir: Number.isInteger(cell.nadirFrom) && i >= cell.nadirFrom,
      })
  })
  return out
}
const cosOf = (p, q) => Math.abs(p.u[0] * q.u[0] + p.u[1] * q.u[1])

/** Metade do espaçamento das linhas de uma célula (a mediana), ou null com uma só. */
function halfSpacing(lines) {
  const gaps = []
  lines.forEach((p, i) => {
    let best = Infinity
    lines.forEach((q, j) => {
      if (i === j || p.nadir !== q.nadir || cosOf(p, q) < PARALLEL_COS) return
      const d = Math.abs((q.a[0] - p.a[0]) * p.u[1] - (q.a[1] - p.a[1]) * p.u[0])
      // (os troços de uma linha partida estão na mesma recta)
      if (d > SAME_ROW_GAP_M && d < best) best = d
    })
    if (Number.isFinite(best)) gaps.push(best)
  })
  if (gaps.length === 0) return null
  gaps.sort((x, y) => x - y)
  return gaps[Math.floor(gaps.length / 2)] / 2
}

/** O troço [de, até] (m) da linha `p` na faixa de meia largura `h` da linha `q`, ou null. */
function insideStrip(p, q, h) {
  let from = 0
  let to = p.len
  const dx = p.a[0] - q.a[0]
  const dy = p.a[1] - q.a[1]
  // ao longo e através de `q`
  const axes = [
    [dx * q.u[0] + dy * q.u[1], p.u[0] * q.u[0] + p.u[1] * q.u[1], 0, q.len],
    [dx * q.u[1] - dy * q.u[0], p.u[0] * q.u[1] - p.u[1] * q.u[0], -h, h],
  ]
  for (const [at, step, min, max] of axes) {
    if (Math.abs(step) < 1e-9) {
      if (at < min || at > max) return null
      continue
    }
    const t0 = (min - at) / step
    const t1 = (max - at) / step
    from = Math.max(from, Math.min(t0, t1))
    to = Math.min(to, Math.max(t0, t1))
    if (from >= to) return null
  }
  return [from, to]
}

/** Comprimento da união de troços [de, até]. */
function unionM(parts) {
  parts.sort((x, y) => x[0] - y[0])
  let total = 0
  let end = -Infinity
  for (const [a, b] of parts) {
    if (b <= end) continue
    total += b - Math.max(a, end)
    end = b
  }
  return total
}

const hasLines = (c) => Array.isArray(c?.lines) && c.lines.length > 0

/** Os lados da figura de calibração do magnetómetro (calibrationLegs). */
const FIGURE_LEGS = 8

/**
 * As linhas do voo começam pela figura de calibração? O oito voa duas vezes o lado
 * comum, o primeiro e o quinto, no mesmo sentido, e vira para lados opostos depois
 * dele (calibrationLegs). Nenhum voo de linhas começa assim. Vê-se pela geometria
 * porque uma disposição gravada antes do #268 não o diz.
 */
function startsWithFigure(lines) {
  if (lines.length < FIGURE_LEGS) return false
  const same = (p, q) => p[0] === q[0] && p[1] === q[1]
  if (!same(lines[0][0], lines[4][0]) || !same(lines[0][1], lines[4][1])) return false
  const frame = localFrame(lines[0][0][1])
  const [common, right, left] = [0, 1, 5].map((i) => {
    const [a, b] = lines[i].map(frame)
    return [b[0] - a[0], b[1] - a[1]]
  })
  const cos = (u, v) => (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v))
  return cos(right, left) < -PARALLEL_COS && Math.abs(cos(common, right)) < SAME_GRID_COS
}

/**
 * As células sem a figura de calibração, e sem o voo que só a leva a ela: uma base à
 * mão é das linhas do levantamento (#268). Com ela, a base do antigo primeiro voo
 * passava também para o da figura, ou para um voo pequeno por baixo dela.
 * @template {Cell} T
 * @param {T[]} cells
 * @returns {T[]}
 */
function withoutFigure(cells) {
  return cells.flatMap((c) => {
    if (!hasLines(c) || !startsWithFigure(c.lines)) return [c]
    const lines = c.lines.slice(FIGURE_LEGS)
    const rest = { ...c, lines }
    if (Number.isInteger(c.controlFrom)) rest.controlFrom = c.controlFrom - FIGURE_LEGS
    return lines.length ? [rest] : []
  })
}

/**
 * Dos voos do magnetómetro, só as linhas do levantamento. As de controlo cortam-se ao
 * tamanho de cada voo e não dizem de quem ele é; e estão muito mais longe umas das
 * outras: num voo de duas ou três linhas o espaçamento era o delas, a faixa de cada
 * linha tapava os voos ao lado, e eles herdavam a base (#268). Vêm no fim de cada voo
 * (`controlFrom`), e numa disposição gravada, que não o diz, são as atravessadas.
 * @param {Array<{id: string, lines: any[], controlFrom?: number}>} flights
 */
function surveyOnly(flights) {
  const all = flights.flatMap((c) => c.lines)
  const longest = all.reduce((m, l) => (l.len > m.len ? l : m), all[0])
  return flights.map((c) => {
    const lines = Number.isInteger(c.controlFrom)
      ? c.lines.slice(0, c.controlFrom)
      : c.lines.filter((l) => cosOf(l, longest) >= SAME_GRID_COS)
    return lines.length ? { ...c, lines } : c
  })
}

/**
 * Voo antigo de que cada voo novo herda, pelas linhas (regra 2): o que voava
 * mais de metade do comprimento das suas. Uma linha antiga vale pela faixa
 * de um espaçamento à volta dela, para o espaçamento e o ângulo poderem mudar.
 * Com duas grelhas no corte novo só contam as linhas da mesma direcção, e a
 * passagem nadir, que repete as linhas da primeira, só conta consigo.
 * @param {Cell[]} olds as que interessam, com linhas
 * @param {Cell[]} news com linhas
 * @param {number[]} shift
 * @returns {Map<string, string>} id novo → id antigo (em texto)
 */
function matchLines(olds, news, shift) {
  const out = new Map()
  const frame = localFrame(news[0].lines[0][0][1])
  const control = news.some((c) => Number.isInteger(c.controlFrom))
  const read = (cells) => {
    const flights = cells.map((c) => ({
      id: String(c.id),
      lines: localLines(c, frame),
      controlFrom: c.controlFrom,
    }))
    return control ? surveyOnly(flights) : flights
  }
  const from = read(olds.map((c) => shiftCell(c, shift)))
  const to = read(news)
  const halves = from.map((c) => halfSpacing(c.lines))
  const known = [...halves, ...to.map((c) => halfSpacing(c.lines))].find((h) => h !== null)

  const all = to.flatMap((c) => c.lines)
  const longest = all.reduce((m, l) => (l.len > m.len ? l : m), all[0])
  const sum = (ls) => ls.reduce((s, l) => s + l.len, 0)
  const twoGrids =
    sum(all.filter((l) => cosOf(l, longest) < SAME_GRID_COS)) >= TWO_GRIDS_FRACTION * sum(all)

  for (const { id, lines } of to) {
    const total = sum(lines)
    let best = null
    // (mais de metade: com metade certa e linhas repetidas entre voos, o outro voo
    // antigo tinha tantas ou mais, e um ficheiro só traz os que têm base à mão)
    let bestM = CARRY_MIN_FRACTION * total + CARRY_LEAD_M
    from.forEach((o, k) => {
      const h = halves[k] ?? known ?? LONE_LINE_HALF_M
      let m = 0
      for (const p of lines) {
        const parts = []
        for (const q of o.lines) {
          if (p.nadir !== q.nadir) continue
          if (twoGrids && cosOf(p, q) < SAME_GRID_COS) continue
          const s = insideStrip(p, q, h)
          if (s) parts.push(s)
        }
        m += unionM(parts)
      }
      if (m > bestM) {
        bestM = m
        best = o.id
      }
    })
    if (best !== null) out.set(id, best)
  }
  return out
}

/**
 * As células novas que ficam desactivadas (regra 3) e a área que muda de
 * estado: `backM2`, desactivada antes e que volta a ser voada; `takenM2`,
 * voada antes (ou área nova) e que deixa de o ser. `whole`: a escolha passou
 * inteira, a menos de OFF_WHOLE_TOL da célula mais pequena das que contam (as
 * desactivadas antes e as novas por cima delas).
 * @param {object} args
 * @param {number[][]|null} args.oldRing contorno da área do mosaico antigo
 * @param {number[][]|null} args.newRing contorno da área do mosaico novo
 * @param {Array<{id: any, ring: number[][]}>|null} args.oldCells
 * @param {Array<{id: any, ring: number[][]}>|null} args.newCells
 * @param {Iterable<any>|null} args.disabled ids antigos desactivados
 * @returns {{disabled: Set<any>, backM2: number, takenM2: number, whole: boolean}}
 */
export function carryDisabled({ oldRing, newRing, oldCells, newCells, disabled }) {
  const out = { disabled: new Set(), backM2: 0, takenM2: 0, whole: true }
  const off = new Set([...(disabled ?? [])].map(String))
  const olds = (oldCells ?? []).filter((c) => off.has(String(c.id)))
  if (olds.length === 0 || !newCells?.length) return out
  // noutra área nada passa, e o que as duas têm em comum volta a ser voado
  const { same, shift } = sameArea(oldRing, newRing)
  const { cover, minOldM2 } = coverOf(olds, newCells, shift)
  let cellM2 = minOldM2
  for (const { cell, areaM2, coveredM2 } of cover) {
    if (same && coveredM2 >= (OFF_MIN_FRACTION - 1e-9) * areaM2) {
      out.disabled.add(cell.id)
      out.takenM2 += areaM2 - coveredM2
    } else out.backM2 += coveredM2
    // (as que só se tocam numa aresta não contam)
    if (coveredM2 > OFF_WHOLE_TOL * areaM2) cellM2 = Math.min(cellM2, areaM2)
  }
  out.whole = cover.length === 0 || Math.max(out.backM2, out.takenM2) <= OFF_WHOLE_TOL * cellM2
  return out
}

/**
 * Quanto de cada célula nova está debaixo das antigas, todas somadas, e a área
 * da mais pequena das antigas (Infinity sem nenhuma).
 */
function coverOf(oldCells, newCells, shift) {
  const olds = oldCells
    .map((c) => shiftRing(openRing(c.ring), shift))
    .filter((r) => r.length >= 3)
    .map((ring) => ({ ring, bbox: bboxOf(ring) }))
  if (olds.length === 0) return { cover: [], minOldM2: Infinity }
  const frame = localFrame(olds[0].ring[0][1])
  const minOldM2 = olds.reduce((m, o) => {
    const a = shoelace(o.ring.map(frame))
    return a > 0 ? Math.min(m, a) : m
  }, Infinity)
  const out = []
  for (const cell of newCells) {
    const ring = openRing(cell?.ring)
    const areaM2 = ring.length >= 3 ? shoelace(ring.map(frame)) : 0
    if (!(areaM2 > 0)) continue
    const bbox = bboxOf(ring)
    let coveredM2 = 0
    for (const o of olds) if (bboxesMeet(bbox, o.bbox)) coveredM2 += overlapM2(ring, o.ring, frame)
    out.push({ cell, areaM2, coveredM2: Math.min(areaM2, coveredM2) })
  }
  return { cover: out, minOldM2 }
}

/**
 * Escolhas do mosaico antigo passadas para o novo.
 * @param {object} args
 * @param {number[][]|null} args.oldRing contorno da área do mosaico antigo
 * @param {number[][]|null} args.newRing contorno da área do mosaico novo
 * @param {Cell[]|null} args.oldCells
 * @param {Cell[]|null} args.newCells
 * @param {Iterable<any>} [args.disabled] ids antigos desactivados
 * @param {Record<string, string>} [args.manual] id antigo → id da base
 * @returns {{disabled: Set<any>, manual: Record<string, string>, lost: number,
 *   sameArea: boolean}} `disabled` com os ids novos (tal como vêm em `newCells`)
 */
export function carryOverCells({
  oldRing,
  newRing,
  oldCells: savedCells,
  newCells: cellsNow,
  disabled = [],
  manual = {},
}) {
  const oldCells = Array.isArray(savedCells) ? withoutFigure(savedCells) : null
  const newCells = Array.isArray(cellsNow) ? withoutFigure(cellsNow) : null
  const oldIds = new Set((oldCells ?? []).map((c) => String(c.id)))
  const manualOld = Object.entries(manual ?? {}).filter(([k]) => oldIds.has(String(k)))
  const off = [...(disabled ?? [])].filter((k) => oldIds.has(String(k)))
  /** @type {Record<string, string>} */
  const map = {}
  const none = { disabled: new Set(), manual: map, lost: manualOld.length, sameArea: false }
  if (!oldCells || !newCells) return none
  if (manualOld.length === 0 && off.length === 0) return { ...none, sameArea: true }
  const area = sameArea(oldRing, newRing)
  if (!area.same) return none
  const only = new Set(manualOld.map(([k]) => String(k)))
  const olds = oldCells.filter((c) => only.has(String(c.id)))
  // dois cortes por linhas comparam-se pelas linhas; o resto pelos contornos
  const parent =
    olds.length > 0 && newCells.length > 0 && olds.every(hasLines) && newCells.every(hasLines)
      ? matchLines(olds, newCells, area.shift)
      : matchCells(olds, newCells, { shift: area.shift })
  const byOld = new Map(manualOld.map(([k, v]) => [String(k), v]))
  const inherited = new Set()
  for (const cell of newCells) {
    const p = parent.get(String(cell.id))
    if (p === undefined) continue
    map[String(cell.id)] = byOld.get(p)
    inherited.add(p)
  }
  const lost = manualOld.filter(([k]) => !inherited.has(String(k))).length
  const outOff = carryDisabled({ oldRing, newRing, oldCells, newCells, disabled: off }).disabled
  return { disabled: outOff, manual: map, lost, sameArea: true }
}

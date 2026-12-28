// Os waypoints de uma rota: as fotos, as paragens e os intervalos de disparo.
import * as turf from '@turf/turf'
import { stepsFor } from './separate.js'
import { TRIGGER_LINK_SPACINGS, TRIGGER_LINK_MIN_M } from '../../mission/limits/exporting.js'

/**
 * B: pontos de uma passagem a passos iguais ≤ `intervalM`: n = max(1,
 * ceil(len/intervalM)) passos de len/n, extremos incluídos (n+1 pontos).
 * Interpolação linear no referencial rodado (passagens horizontais ou
 * verticais, logo equidistantes em metros). É a regra que garante que duas
 * fotos consecutivas nunca ficam mais afastadas do que o intervalo calculado
 * da sobreposição frontal. `steps`: quantos passos, quando já se sabe (photoPass).
 */
export function passPoints(a, b, intervalM, steps = null) {
  const lenM = turf.distance(a, b, { units: 'meters' })
  const n = steps ?? (intervalM > 0 ? stepsFor(lenM, intervalM) : 1)
  const pts = []
  for (let i = 0; i <= n; i++) {
    const f = i / n
    pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
  }
  return pts
}

/**
 * B: concatenação de `perLine`/`perWaypoint` de vários sub-planos voados em
 * sequência (dupla grelha, células): os índices de perWaypoint deslocam-se
 * pela contagem de waypoints dos sub-planos anteriores. Devolve {} quando
 * nenhum sub-plano traz acções por waypoint (modo distância intacto).
 */
export function concatPerWaypoint(parts) {
  if (!parts.some((p) => p?.perLine)) return {}
  const perLine = []
  const perWaypoint = []
  let offset = 0
  for (const p of parts) {
    perLine.push(...(p.perLine ?? p.lines.map(() => 2)))
    const pw = p.perWaypoint ?? []
    pw.forEach((e, i) => {
      perWaypoint[offset + i] = e
    })
    offset += p.waypoints.length
  }
  return { perLine, perWaypoint }
}

export const TRIGGER_MODES = ['distance', 'time', 'waypoint']

/** B: projectos antigos ou valores inválidos carregam em disparo por distância */
export function normalizeTriggerMode(value) {
  return TRIGGER_MODES.includes(value) ? value : 'distance'
}

/** Paragem nos waypoints: só nos cantos das faixas, ou em todos. */

/** Projectos antigos e valores inválidos carregam com paragem só nos cantos. */
export function normalizeWaypointStops(value) {
  return value === 'all' ? 'all' : 'corners'
}

/**
 * Pontos de passagem (sem paragem) de uma rota de faixas: todos menos os
 * cantos — primeiro e último waypoint de cada faixa. `perLine[i]` é o
 * número de waypoints do grupo da faixa i; com seguimento de terreno os
 * primeiros `perLink[i]` são pontos da ligação que conduz a ela, e o início
 * da faixa vem a seguir. Devolve null com 'all' ou sem pontos intermédios —
 * e a exportação fica então igual à de sempre. Com 'marks' (a L3, #77), os
 * waypoints com um marcador da nuvem de pontos em `perWaypoint` também
 * param; sem `perWaypoint`, todos param. `exitCount`: os pontos depois da última
 * linha, por onde o voo contorna uma zona a caminho da base; só o último pára.
 */
export function passThroughFor(
  perLine,
  perLink = null,
  policy = 'corners',
  perWaypoint = null,
  exitCount = 0,
) {
  const marks = policy === 'marks' && Array.isArray(perWaypoint)
  if ((policy !== 'corners' && !marks) || !Array.isArray(perLine)) return null
  const out = []
  let offset = 0
  let any = false
  perLine.forEach((n, i) => {
    const start = offset + (perLink?.[i] ?? 0)
    const end = offset + n - 1
    for (let k = offset; k <= end; k++) {
      out[k] = k !== start && k !== end && !(marks && perWaypoint[k]?.pointCloud)
      if (out[k]) any = true
    }
    offset += n
  })
  for (let k = 0; k < exitCount; k++) {
    out[offset + k] = k < exitCount - 1
    if (out[offset + k]) any = true
  }
  return any ? out : null
}

/** Ligação entre faixas acima disto quebra o grupo de disparo (areaExport, contagem de fotos). */
export function triggerMaxLinkM(spacingM) {
  return Math.max(
    TRIGGER_LINK_SPACINGS * (Number.isFinite(spacingM) ? spacingM : 0),
    TRIGGER_LINK_MIN_M,
  )
}

/**
 * Intervalos de waypoints [início, fim] em que o disparo automático
 * (distância ou tempo) deve estar activo.
 *
 * A serpentina liga o fim de cada linha ao início da seguinte, e o grupo de
 * disparo cobria a rota inteira: em cada ligação continuava a fotografar.
 * Numa viragem normal isso é um par de fotos a mais na berma; numa ligação
 * LONGA — através de uma concavidade, entre as duas grelhas da dupla grelha,
 * entre células — são dezenas de fotos fora da área, e com terrain follow a
 * alturas de trânsito, que só pesam no processamento. Quebra-se o intervalo
 * onde a ligação excede `maxLinkM`; os pontos que o terrain follow inseriu
 * nessa ligação (`perLink`, contados no início da linha seguinte) ficam de
 * fora. Sem quebra, o intervalo continua pelas viragens curtas, como sempre.
 *
 * `lines` em ordem de voo (cada uma um segmento ou uma polilinha);
 * `perLine` waypoints por linha (2 por omissão); `perLink` pontos de
 * ligação no início de cada linha (0 por omissão).
 */
export function triggerRangesForLines(
  lines,
  perLine,
  perLink,
  { maxLinkM } = /** @type {{maxLinkM?: number}} */ ({}),
) {
  const ranges = []
  if (!Array.isArray(lines)) return ranges
  const limit = Number.isFinite(maxLinkM) && maxLinkM > 0 ? maxLinkM : Infinity
  let idx = 0
  let start = 0
  let prevEnd = null
  lines.forEach((seg, i) => {
    const n = perLine?.[i] ?? 2
    if (!(n > 0) || !Array.isArray(seg) || seg.length < 2) return
    const link = perLink?.[i] ?? 0
    const a = seg[0]
    const b = seg[seg.length - 1]
    // os pontos antes da primeira linha contornam uma zona: não disparam
    if (!prevEnd) start = idx + link
    else if (turf.distance(prevEnd, a, { units: 'meters' }) > limit) {
      if (idx - 1 >= start) ranges.push([start, idx - 1])
      start = idx + link
    }
    idx += n
    prevEnd = b
  })
  if (idx - 1 >= start) ranges.push([start, idx - 1])
  return ranges
}

/**
 * As fotografias que saem com disparo por distância ou por tempo dentro dos
 * grupos `ranges` (triggerRangesForLines): uma no arranque de cada grupo e
 * outra a cada `stepM` da rota que se voa. A rota é a do ficheiro: com
 * alturas nos waypoints, o comprimento é o 3D.
 * @param {number[][]} waypoints [lon, lat(, h)]
 * @param {number[][]} ranges [i0, i1] inclusive
 * @param {number} stepM
 * @returns {number}
 */
export function photosInRanges(waypoints, ranges, stepM) {
  if (!(stepM > 0)) return 0
  let n = 0
  for (const [i0, i1] of ranges) {
    let m = 0
    for (let i = i0; i < i1; i++) m += legM(waypoints[i], waypoints[i + 1])
    n += Math.floor((m + 1e-3) / stepM) + 1
  }
  return n
}

/** O comprimento de um troço (m), com o desnível quando os dois pontos têm altura. */
export function legM(a, b) {
  const flat = turf.distance([a[0], a[1]], [b[0], b[1]], { units: 'meters' })
  const dh = b[2] - a[2]
  return Number.isFinite(dh) ? Math.hypot(flat, dh) : flat
}

/**
 * R2.10: para planos com grelha nadir no fim, devolve por bloco o índice
 * LOCAL da linha onde o nadir começa: null (bloco sem linhas nadir), 0
 * (bloco inteiramente nadir) ou 0<k<n (misto — rodar o gimbal a −90 no
 * primeiro waypoint dessa linha). `blockLineCounts` pela ordem de voo.
 */
export function nadirLineLocalPerBlock(blockLineCounts, nadirStartLine) {
  if (nadirStartLine == null) return blockLineCounts.map(() => null)
  let global = 0
  return blockLineCounts.map((count) => {
    const local = nadirStartLine - global
    global += count
    if (local >= count) return null
    return Math.max(0, local)
  })
}

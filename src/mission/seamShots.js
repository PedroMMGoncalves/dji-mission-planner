/**
 * As fotografias de cada linha nos voos por células (quadrícula e bateria), com disparo por
 * distância ou por tempo. O disparo seguia pelas viragens e a última foto de uma linha
 * calhava em qualquer sítio, até um passo antes do fim. Onde outro voo continua a linha
 * juntavam-se duas faltas dessas: até dois passos sem fotografias, e a sobreposição frontal
 * que se pede não estava lá. Agora cada linha tem o seu grupo de disparo, com as fotografias
 * centradas nela: falta no máximo meio passo em cada ponta, e um passo na junta.
 *
 * A rota não muda: nem o tamanho, nem o tempo, nem as linhas. Só entra um ponto de passagem
 * em cada linha, onde o disparo começa. Lógica pura.
 */
import { legM } from '../utils/geo.js'
import { MIN_WAYPOINT_DIST_M } from './limits/terrain.js'

/** Onde o disparo de uma linha começa: um waypoint que já lá está, ou um novo depois de `i`. */
function shutterStart(pts, stepM) {
  const at = [0]
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + legM(pts[i - 1], pts[i]))
  const total = at[at.length - 1]
  /** A maior das duas faltas, no princípio e no fim da linha (m). */
  const lack = (m) => {
    const left = total - m + 1e-3
    return Math.max(m, left - Math.floor(left / stepM) * stepM)
  }
  const apart = MIN_WAYPOINT_DIST_M + 0.05
  let best = { i: 0, m: 0, isNew: false, lack: lack(0) }
  const consider = (i, m, isNew) => {
    const l = lack(m)
    if (l < best.lack - 1e-3) best = { i, m, isNew, lack: l }
  }
  const ideal = (total - Math.floor((total + 1e-3) / stepM) * stepM) / 2
  for (let i = 0; i + 1 < pts.length && at[i] < stepM; i++) {
    if (i > 0) consider(i, at[i], false)
    // um ponto novo, à distância que a DJI pede dos dois vizinhos
    const [lo, hi] = [at[i] + apart, at[i + 1] - apart]
    if (lo <= hi) consider(i, Math.min(hi, Math.max(lo, ideal)), true)
  }
  const { i, m, isNew } = best
  if (!isNew) return { i, point: null }
  const t = (m - at[i]) / (at[i + 1] - at[i])
  return { i, point: pts[i].map((v, k) => v + (pts[i + 1][k] - v) * t) }
}

/** Um voo com o disparo de cada linha centrado nela. */
function centred(flight, stepM) {
  const { lines, waypoints, perLink = null, perWaypoint = null, nadirMarkerAt = null } = flight
  const perLine = flight.perLine ?? lines.map(() => 2)
  const out = []
  const actions = perWaypoint ? [] : null
  const triggerRanges = []
  const newPoints = []
  const counts = []
  let marker = nadirMarkerAt
  let from = 0
  const copy = (k) => {
    if (actions && perWaypoint[k]) actions[out.length] = perWaypoint[k]
    if (k === nadirMarkerAt) marker = out.length
    out.push(waypoints[k])
  }
  perLine.forEach((n, l) => {
    const link = perLink?.[l] ?? 0
    const pts = waypoints.slice(from + link, from + n)
    const at = pts.length > 1 ? shutterStart(pts, stepM) : null
    const first = out.length
    let start = null
    for (let k = 0; k < n; k++) {
      copy(from + k)
      if (!at || k !== link + at.i) continue
      start = out.length - 1
      if (at.point) {
        start = out.length
        newPoints.push(start)
        out.push(at.point)
      }
    }
    if (start != null) triggerRanges.push([start, out.length - 1])
    counts.push(out.length - first)
    from += n
  })
  // os pontos depois da última linha: o caminho para a base
  for (; from < waypoints.length; from++) copy(from)
  return {
    ...flight,
    waypoints: out,
    perLine: counts,
    triggerRanges,
    newPoints,
    ...(actions ? { perWaypoint: actions } : {}),
    ...(marker != null ? { nadirMarkerAt: marker } : {}),
  }
}

/**
 * Os voos como vão para os ficheiros, com `triggerRanges` (os grupos de disparo) e
 * `newPoints` (os waypoints que entraram). Só mudam os de uma missão dividida em células; os
 * outros, e os que não disparam por distância nem por tempo, ficam como estão.
 * @template T
 * @param {T} flights voos (planBlocks, ou os do seguimento de terreno), ou null
 * @param {number|null|undefined} stepM o passo entre fotos que se obtém (photoPace); null
 *   sem câmara ou com uma foto por waypoint
 * @returns {T}
 */
export function seamShots(flights, stepM) {
  if (!Array.isArray(flights) || flights.length < 2 || !(stepM > 0)) return flights
  return /** @type {any} */ (flights.map((f) => (f.cellRing ? centred(f, stepM) : f)))
}

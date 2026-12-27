// Waypoints seguidos com a distância que a DJI pede: as pontas das linhas de uma rota.
import { MIN_WAYPOINT_DIST_M, WAYPOINT_DIST_EPS_M } from '../../mission/limits/terrain.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../units.js'
import { shortDistM } from './distance.js'

/** Dois waypoints seguidos com a distância que a DJI pede, em planta. */
export const farApart = (p, q) => shortDistM(p, q) >= MIN_WAYPOINT_DIST_M - WAYPOINT_DIST_EPS_M

/**
 * Quantos passos iguais fazem `lenM` sem passar de `stepM`. Com um passo que a DJI
 * aceita, os que cabem com MIN_WAYPOINT_DIST_M cada um: 5 m a 2,3 m são dois passos de
 * 2,5 m e não três de 1,7 m. Um passo pedido mais curto fica como está, e é o preflight
 * que o diz: alargá-lo aqui era tirar sobreposição sem ninguém saber.
 * @param {number} lenM
 * @param {number} stepM
 */
export function stepsFor(lenM, stepM) {
  const n = Math.max(1, Math.ceil(lenM / stepM - 1e-9))
  if (stepM < MIN_WAYPOINT_DIST_M) return n
  return Math.max(1, Math.min(n, Math.floor(lenM / MIN_WAYPOINT_DIST_M + 1e-9)))
}

/** Quantos pontos cabem numa volta com MIN_WAYPOINT_DIST_M de corda entre eles. */
export const maxPointsPerTurn = (radiusM) =>
  Math.floor(Math.PI / Math.asin(Math.min(1, MIN_WAYPOINT_DIST_M / (2 * radiusM))) + 1e-9)

/** A linha (os seus waypoints) com uma ponta levada para `to`, e os do meio a acompanhar. */
function stretched(pts, from, to) {
  const last = pts.length - 1
  const fixed = from === 0 ? last : 0
  const [ax, ay] = pts[fixed]
  const [dx, dy] = [pts[from][0] - ax, pts[from][1] - ay]
  const len2 = dx * dx + dy * dy
  return pts.map((p, i) => {
    if (i === from) return to
    if (i === fixed) return p
    const t = ((p[0] - ax) * dx + (p[1] - ay) * dy) / len2
    return [ax + (to[0] - ax) * t, ay + (to[1] - ay) * t, ...p.slice(2)]
  })
}

/** Os pontos seguidos de uma linha continuam como estavam, ou com a distância pedida. */
const keepsApart = (before, after) =>
  after.every(
    (p, i) =>
      i === 0 ||
      farApart(after[i - 1], p) ||
      shortDistM(before[i - 1], before[i]) <= shortDistM(after[i - 1], p),
  )

/**
 * A ponta `from` de uma linha a MIN_WAYPOINT_DIST_M do ponto `p`, ao longo da própria
 * linha: para dentro dela ou, com `outwards`, para fora.
 */
export function movedEnd(pts, from, p, outwards) {
  const s = pts[from]
  const far = pts[from === 0 ? pts.length - 1 : 0]
  const kx = metersPerDegLon((s[1] + p[1]) / 2)
  const [ux, uy] = [(far[0] - s[0]) * kx, (far[1] - s[1]) * M_PER_DEG_LAT]
  const len = Math.hypot(ux, uy)
  const [wx, wy] = [(s[0] - p[0]) * kx, (s[1] - p[1]) * M_PER_DEG_LAT]
  const along = (wx * ux + wy * uy) / len
  const root = Math.sqrt(along * along - wx * wx - wy * wy + MIN_WAYPOINT_DIST_M ** 2)
  const t = (outwards ? -along - root : -along + root) / len
  if (t >= 1) return null
  return stretched(pts, from, [s[0] + (far[0] - s[0]) * t, s[1] + (far[1] - s[1]) * t])
}

/** Uma linha mais curta do que o mínimo cresce até ele, metade para cada lado. */
export function longEnough(pts) {
  const [a, b] = [pts[0], pts[pts.length - 1]]
  const len = shortDistM(a, b)
  if (!(len > 0) || farApart(a, b)) return pts
  const k = (MIN_WAYPOINT_DIST_M / len - 1) / 2
  const [dx, dy] = [(b[0] - a[0]) * k, (b[1] - a[1]) * k]
  return stretched(stretched(pts, 0, [a[0] - dx, a[1] - dy]), pts.length - 1, [
    b[0] + dx,
    b[1] + dy,
  ])
}

/**
 * As linhas de uma rota (cada uma com os seus waypoints) sem pontas a menos de
 * MIN_WAYPOINT_DIST_M: a aeronave salta o segundo de dois waypoints mais perto do que
 * isso, e entrava na linha pelo sítio errado. Só mexe em pontas, ao longo da própria
 * linha e menos de duas vezes essa distância: o início da linha seguinte para dentro
 * dela, que a anterior passa ali ao lado; senão o fim da anterior; e só se nenhuma tiver
 * comprimento para isso, o início para fora.
 * @param {number[][][]} lines
 * @returns {number[][][]} a própria lista, se nada muda
 */
export function separateLines(lines) {
  let changed = false
  const out = []
  for (const own of lines) {
    let line = longEnough(own)
    const prev = out[out.length - 1]
    if (prev && !farApart(prev[prev.length - 1], line[0])) {
      const end = prev[prev.length - 1]
      const inwards = movedEnd(line, 0, end, false)
      const back = () => movedEnd(prev, prev.length - 1, line[0], false)
      if (inwards && keepsApart(line, inwards)) line = inwards
      else {
        const shorter = back()
        if (shorter && keepsApart(prev, shorter)) out[out.length - 1] = shorter
        else line = movedEnd(line, 0, end, true) ?? line
      }
    }
    if (line !== own || out[out.length - 1] !== prev) changed = true
    out.push(line)
  }
  return changed ? out : lines
}

/**
 * Um plano (lines, waypoints, perLine) com as pontas separadas (separateLines); os
 * waypoints são os mesmos, e as acções ficam nos seus.
 * @param {{lines: number[][][], waypoints: number[][], perLine?: number[]|null}} plan
 */
export function separatePlan(plan) {
  let at = 0
  const own = plan.lines.map((l, i) => {
    const n = plan.perLine?.[i] ?? l.length
    at += n
    return plan.waypoints.slice(at - n, at)
  })
  const apart = separateLines(own)
  if (apart === own) return plan
  return {
    ...plan,
    lines: plan.lines.map((l, i) =>
      apart[i] === own[i] ? l : [apart[i][0], apart[i][apart[i].length - 1]],
    ),
    waypoints: apart.flat(),
  }
}

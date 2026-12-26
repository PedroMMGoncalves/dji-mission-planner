/**
 * Geometria plana em metros locais. É de propósito independente da do motor
 * (src/utils/geo.js): uma verificação feita com a função que se quer verificar
 * dava sempre certo.
 */
import { metros } from './formas.mjs'

/** Distância de um ponto a um segmento. */
export function distSegmento(p, a, b) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const L = dx * dx + dy * dy
  const t = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

/** O ponto está dentro do anel (par ou ímpar). */
export function dentro(p, anel) {
  let c = false
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [a, b] = [anel[i], anel[j]]
    if (a[1] > p[1] !== b[1] > p[1]) {
      if (p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c
    }
  }
  return c
}

/** Quanto um ponto está fora do anel (0 se dentro). */
export function distanciaFora(p, anel) {
  if (dentro(p, anel)) return 0
  let d = Infinity
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    d = Math.min(d, distSegmento(p, anel[j], anel[i]))
  }
  return d
}

/** A rota em metros, com um ponto a cada `passo` metros: as ligações contam. */
export function rotaAmostrada(waypoints, passo = 15) {
  const q = waypoints.map(metros)
  const pts = [q[0]]
  for (let i = 1; i < q.length; i++) {
    const [a, b] = [q[i - 1], q[i]]
    const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / passo))
    for (let s = 1; s <= k; s++) {
      pts.push([a[0] + ((b[0] - a[0]) * s) / k, a[1] + ((b[1] - a[1]) * s) / k])
    }
  }
  return pts
}

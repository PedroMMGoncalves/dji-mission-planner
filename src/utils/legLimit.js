/**
 * Troços compridos de mais para a DJI. Uma rota com mais de 2000 m entre dois waypoints
 * seguidos pode ser recusada ao carregar no comando (nota da versão 6.2.0 do UgCS, Outubro
 * de 2026, e a FAQ do Mobile SDK da DJI): põem-se pontos pelo meio, em linha recta e à
 * altura do troço, onde a aeronave passa sem parar. O percurso, a distância e o tempo são
 * os mesmos. Só acontece no ficheiro: o plano fica com os seus waypoints. Lógica pura.
 */
import { MAX_LEG_M } from '../mission/limits/exporting.js'
import { shortDistM } from './geo/distance.js'

/** O rumo a uma fracção `t` do caminho mais curto de `a` para `b` (graus). */
const headingBetween = (a, b, t) => {
  const turn = ((((b - a) % 360) + 540) % 360) - 180
  return (((a + turn * t) % 360) + 360) % 360
}

/**
 * Os parâmetros da exportação sem nenhum troço acima de MAX_LEG_M, com todos os índices de
 * waypoints acertados. O mesmo objecto quando não há nada a partir.
 * @template {any} T
 * @param {T} params os de exportWPMLKmz
 * @returns {T}
 */
export function withinLegLimit(params) {
  const { waypoints, altitude, perWaypoint, passThrough, triggerRanges, surveyRange } =
    /** @type {any} */ (params)
  const pieces = waypoints.map((p, i) =>
    i === 0 ? 1 : Math.max(1, Math.ceil(shortDistM(waypoints[i - 1], p) / MAX_LEG_M)),
  )
  if (pieces.every((n) => n === 1)) return params

  const out = []
  const marks = []
  const pass = []
  /** Onde ficou cada waypoint do plano. */
  const at = []
  waypoints.forEach((b, i) => {
    const a = waypoints[i - 1]
    for (let k = 1; k < pieces[i]; k++) {
      const t = k / pieces[i]
      const mid = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      if (a[2] != null || b[2] != null) {
        const [ha, hb] = [a[2] ?? altitude, b[2] ?? altitude]
        mid.push(ha + (hb - ha) * t)
      }
      // com o rumo marcado nas duas pontas, a meio vai a meio caminho entre eles
      const [from, to] = [perWaypoint?.[i - 1]?.heading, perWaypoint?.[i]?.heading]
      if (from != null && to != null)
        marks[out.length] = { heading: Math.round(headingBetween(from, to, t)) % 360 }
      pass[out.length] = true
      out.push(mid)
    }
    at.push(out.length)
    if (perWaypoint?.[i] != null) marks[out.length] = perWaypoint[i]
    if (passThrough?.[i] != null) pass[out.length] = passThrough[i]
    out.push(b)
  })
  const moved = (range) => range.map((i) => at[i])
  return /** @type {any} */ ({
    .../** @type {any} */ (params),
    waypoints: out,
    passThrough: pass,
    ...(marks.length ? { perWaypoint: marks } : {}),
    ...(triggerRanges ? { triggerRanges: triggerRanges.map(moved) } : {}),
    ...(surveyRange ? { surveyRange: moved(surveyRange) } : {}),
  })
}

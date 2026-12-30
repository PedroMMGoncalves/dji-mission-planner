/**
 * Alturas de um levantamento magnético sobre o relevo (#140): o que se
 * planeou de facto em cada linha, para a tabela das linhas, e a diferença de
 * altura entre as linhas e as linhas de controlo onde se cruzam, para o
 * preflight. Uma diferença de altura no cruzamento é uma diferença de campo
 * proporcional à anomalia, que o nivelamento não corrige. Lógica pura.
 */
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import {
  CROSSING_LIMIT_MIN_M,
  CROSSING_LIMIT_FRAC,
  MAG_TOLERANCE_DIVISOR,
  MAG_MIN_TOLERANCE_M,
} from './limits/controlLines.js'
import { CLEARANCE_WARN_M, LOW_FLIGHT_SLACK_M } from './limits/preflight.js'
import { CHECK_STEP_M } from './limits/terrain.js'

/** Diferença de altura nos cruzamentos que se avisa: 10 % da altura, 2 m no mínimo. */
export const crossingLimitM = (altitudeM) =>
  Math.max(CROSSING_LIMIT_MIN_M, CROSSING_LIMIT_FRAC * (altitudeM > 0 ? altitudeM : 0))

/**
 * Tolerância do seguimento de terreno com o magnetómetro: a pedida, sem
 * passar de um vigésimo da altura nem de espaçamento/2π (a condição de Reid,
 * 1980, r·Δh < 0,5 com r no número de onda de Nyquist), e nunca abaixo de
 * 1 m. Com 5 m de tolerância a 15 m do solo a altura variava um terço. Um
 * vigésimo e não um décimo: num cruzamento contam as duas linhas, cada uma
 * com a sua tolerância, e a soma tem de caber em crossingLimitM (#155).
 * @param {number} toleranceM
 * @param {{altitudeM: number, spacingM: number}} o
 */
export function magToleranceM(toleranceM, { altitudeM, spacingM }) {
  const caps = [toleranceM]
  if (altitudeM > 0) caps.push(altitudeM / MAG_TOLERANCE_DIVISOR)
  if (spacingM > 0) caps.push(spacingM / (2 * Math.PI))
  return Math.max(MAG_MIN_TOLERANCE_M, Math.round(Math.min(...caps) * 10) / 10)
}

/**
 * A folga ao solo abaixo da qual se avisa num levantamento magnético que segue o terreno:
 * a que a altura pedida e a tolerância já deixam, com LOW_FLIGHT_SLACK_M para o que a
 * amostragem do relevo não apanha, e nunca acima da de sempre (CLEARANCE_WARN_M). Voa-se
 * a 10–15 m por norma, e o aviso dos 15 m saía em todos; o que interessa é o voo passar
 * mais baixo do que se pediu.
 * @param {{altitudeM: number, toleranceM: number}} o a tolerância com que a rota se fez
 */
export const magClearanceFloorM = ({ altitudeM, toleranceM }) =>
  Math.min(CLEARANCE_WARN_M, Math.max(0, altitudeM - toleranceM - LOW_FLIGHT_SLACK_M))

/**
 * Os waypoints de cada linha de um voo (sem os da ligação que a antecede).
 * @param {{waypoints?: number[][], perLine?: number[], perLink?: number[]}|null} tf
 *   um bloco de `blocks3`, ou o resultado de planTerrainFollow sem divisão
 * @returns {number[][][]}
 */
export function lineProfiles(tf) {
  const out = []
  let at = 0
  ;(tf?.perLine ?? []).forEach((n, i) => {
    out.push(tf.waypoints.slice(at + (tf.perLink?.[i] ?? 0), at + n))
    at += n
  })
  return out
}

/**
 * Altura planeada sobre o terreno no troço útil de cada linha do voo.
 * @param {any} tf ver lineProfiles
 * @param {{elevationAt: (lon: number, lat: number) => number|null, refElev: number,
 *   overshootM?: number, stepM?: number, calLines?: number}} o `calLines`: as
 *   primeiras linhas são a figura de calibração, que não tem prolongamento
 * @returns {Array<{min: number, mean: number, max: number}|null>}
 */
export function lineHeights(
  tf,
  { elevationAt, refElev, overshootM = 0, stepM = CHECK_STEP_M, calLines = 0 },
) {
  if (typeof elevationAt !== 'function' || !Number.isFinite(refElev)) return []
  return lineProfiles(tf).map((pts, line) => {
    if (pts.length < 2) return null
    const kx = metersPerDegLon(pts[0][1])
    const len = (a, b) => Math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * M_PER_DEG_LAT)
    let total = 0
    for (let i = 1; i < pts.length; i++) total += len(pts[i - 1], pts[i])
    const cut = line >= calLines && total > 2 * overshootM ? overshootM : 0
    let min = Infinity
    let max = -Infinity
    let sum = 0
    let n = 0
    let from = 0
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]
      const b = pts[i]
      const L = len(a, b)
      const k = Math.max(1, Math.ceil(L / stepM))
      for (let j = i === 1 ? 0 : 1; j <= k; j++) {
        const t = j / k
        const s = from + L * t
        // (uma linha com menos do que um passo de troço útil mede-se a meio)
        const mid = total - 2 * cut < 2 * stepM && Math.abs(s - total / 2) <= stepM
        if (!mid && (s < cut - 1e-6 || s > total - cut + 1e-6)) continue
        const g = elevationAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        if (!Number.isFinite(g)) continue
        const h = refElev + a[2] + (b[2] - a[2]) * t - g
        min = Math.min(min, h)
        max = Math.max(max, h)
        sum += h
        n += 1
      }
      from += L
    }
    return n > 0 ? { min, mean: sum / n, max } : null
  })
}

/** Altura (relativa) de um perfil na fracção `f` do caminho entre os seus extremos. */
function heightAt(pts, f, kx) {
  const a = pts[0]
  const b = pts[pts.length - 1]
  const dx = (b[0] - a[0]) * kx
  const dy = (b[1] - a[1]) * M_PER_DEG_LAT
  const L2 = dx * dx + dy * dy || 1
  const pos = (p) => ((p[0] - a[0]) * kx * dx + (p[1] - a[1]) * M_PER_DEG_LAT * dy) / L2
  for (let i = 1; i < pts.length; i++) {
    const s0 = pos(pts[i - 1])
    const s1 = pos(pts[i])
    if (f <= s1 || i === pts.length - 1) {
      const t = s1 > s0 ? Math.min(1, Math.max(0, (f - s0) / (s1 - s0))) : 0
      return pts[i - 1][2] + (pts[i][2] - pts[i - 1][2]) * t
    }
  }
  return b[2]
}

/**
 * A maior diferença de altura entre uma linha e uma linha de controlo do
 * mesmo voo onde se cruzam, e quantos cruzamentos passam de `limitM`.
 * @param {Array<{tf: any, controlFrom: number|null, calLines?: number}>} flights
 * @param {number} limitM
 * @param {{across?: boolean}} [o] `across`: o controlo voa-se noutros voos do que as linhas
 *   (divisão por área); comparam-se todos, cada um com a cota da sua base (`refElev`)
 * @returns {{maxM: number, n: number, total: number}|null} null sem cruzamentos
 */
export function crossingHeights(flights, limitM, { across = false } = {}) {
  let maxM = 0
  let n = 0
  let total = 0
  const parts = (flights ?? [])
    .filter((f) => f.controlFrom != null)
    .map(({ tf, controlFrom, calLines = 0 }) => {
      const ref = across ? (tf.refElev ?? 0) : 0
      const prof = lineProfiles(tf).map((p) => (ref ? p.map(([x, y, h]) => [x, y, h + ref]) : p))
      return {
        survey: prof.slice(calLines, Math.max(calLines, controlFrom)).filter((p) => p.length > 1),
        controls: prof.slice(controlFrom).filter((p) => p.length > 1),
      }
    })
  const groups = across
    ? [
        {
          survey: parts.flatMap((p) => p.survey),
          controls: parts.flatMap((p) => p.controls),
        },
      ]
    : parts
  for (const { survey, controls } of groups) {
    if (!survey.length || !controls.length) continue
    const kx = metersPerDegLon(survey[0][0][1])
    const vec = (p) => {
      const e = p[p.length - 1]
      return [(e[0] - p[0][0]) * kx, (e[1] - p[0][1]) * M_PER_DEG_LAT]
    }
    for (const c of controls) {
      const dc = vec(c)
      for (const s of survey) {
        const ds = vec(s)
        const den = ds[0] * dc[1] - ds[1] * dc[0]
        if (Math.abs(den) < 1e-6) continue
        const w = [(c[0][0] - s[0][0]) * kx, (c[0][1] - s[0][1]) * M_PER_DEG_LAT]
        const fs = (w[0] * dc[1] - w[1] * dc[0]) / den
        const fc = (w[0] * ds[1] - w[1] * ds[0]) / den
        if (fs < 0 || fs > 1 || fc < 0 || fc > 1) continue
        const d = Math.abs(heightAt(s, fs, kx) - heightAt(c, fc, kx))
        total += 1
        if (d > limitM) n += 1
        if (d > maxM) maxM = d
      }
    }
  }
  return total > 0 ? { maxM, n, total } : null
}

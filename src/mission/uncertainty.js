/**
 * Incerteza propagada nas grandezas apresentadas: a altura AGL real de cada
 * foto não é a nominal — o posicionamento (GNSS ou RTK) erra na vertical e
 * na horizontal, e sem seguimento de terreno o relevo dentro da área faz a
 * altura variar com a cota. GSD, pegada e sobreposições passam a ser
 * intervalos [pior, melhor], calculados por propagação de intervalos (sem
 * hipótese de distribuição): os extremos das entradas dão os extremos das
 * saídas, porque todas as funções são monótonas no domínio de trabalho.
 * Também o arrastamento por movimento (blur) a um tempo de exposição dado.
 * Puro; ver docs/METODOS.md, secção 2.
 */
import { computeFootprint, computeGSD } from '../utils/geo.js'
import { routeClearance } from './clearance.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import {
  CHECK_MAX_SAMPLES,
  MAX_SEGMENT_M,
  MIN_WAYPOINT_DIST_M,
  WAYPOINT_DIST_EPS_M,
  CLIMB_MIN_RUN_M,
} from './limits/terrain.js'
import { MIN_FRONT_OVERLAP_PCT, MIN_SIDE_OVERLAP_PCT } from './limits/preflight.js'

export { MIN_WAYPOINT_DIST_M } from './limits/terrain.js'
export { MIN_FRONT_OVERLAP_PCT, MIN_SIDE_OVERLAP_PCT } from './limits/preflight.js'

/** Tempos de exposição de referência para o arrastamento (s). */
export const EXPOSURES_S = [1 / 1000, 1 / 500]

const clampPct = (v) => Math.max(0, Math.min(100, v))

/**
 * Intervalo da elevação do terreno ao longo do plano, relativo à referência
 * (base ou primeiro waypoint): quanto o terreno sobe/desce face ao ponto
 * de descolagem. Amostra até `maxSamples` waypoints, uniformemente.
 * @returns {{minM: number, maxM: number, samples: number}|null}
 */
export function terrainReliefRange(waypoints, elevationAt, refPt, { maxSamples = 400 } = {}) {
  if (!Array.isArray(waypoints) || waypoints.length === 0 || typeof elevationAt !== 'function')
    return null
  const ref = refPt ? elevationAt(refPt[0], refPt[1]) : null
  if (!Number.isFinite(ref)) return null
  const step = Math.max(1, Math.ceil(waypoints.length / maxSamples))
  let minM = Infinity
  let maxM = -Infinity
  let samples = 0
  for (let i = 0; i < waypoints.length; i += step) {
    const w = waypoints[i]
    const z = elevationAt(w[0], w[1])
    if (!Number.isFinite(z)) continue
    const d = z - ref
    if (d < minM) minM = d
    if (d > maxM) maxM = d
    samples += 1
  }
  return samples > 0 ? { minM, maxM, samples } : null
}

/**
 * A menor e a maior altura sobre o terreno ao longo das linhas, como se voam.
 * @param {number[][][]} tracks linhas [[lon, lat, cota absoluta], ...] (flownTracks)
 * @param {(lon: number, lat: number) => number|null} elevationAt
 * @param {number} stepM
 * @returns {{minM: number, maxM: number}|null} null sem relevo debaixo de nenhuma
 */
export function aglAlongLines(tracks, elevationAt, stepM) {
  // uma só rota, sem os troços entre linhas
  const breaks = []
  let n = 0
  for (const l of tracks) {
    breaks.push(n)
    n += l.length
  }
  const c = routeClearance(tracks.flat(), {
    elevationAt,
    refElev: 0,
    breaks,
    stepM,
    maxSamples: CHECK_MAX_SAMPLES,
  })
  return c && { minM: c.minM, maxM: c.maxM }
}

/**
 * Intervalos de AGL, GSD, pegada e sobreposições.
 * @param {object} c
 * @param {object} c.sensor sensor resolvido (resolveSensor)
 * @param {number} c.altitude altura nominal (m)
 * @param {number} [c.gimbalPitch]
 * @param {number} c.spacing espaçamento entre faixas (m)
 * @param {number|null} c.interval intervalo entre fotos (m)
 * @param {{verticalM: number, horizontalM: number, mode?: string}} c.posError erro de posicionamento
 * @param {{minM: number, maxM: number}|null} [c.relief] relevo relativo à referência (sem seguimento)
 * @param {{minM: number, maxM: number}|null} [c.agl] altura sobre o terreno medida ao longo
 *   das linhas (aglAlongLines): com ela, o relevo e a tolerância já lá estão
 * @param {boolean} [c.terrainFollow] seguimento de terreno activo
 * @param {number} [c.toleranceM] tolerância vertical do seguimento
 */
export function uncertaintyIntervals(c) {
  const H = c.altitude
  const sv = Math.max(0, c.posError?.verticalM ?? 0)
  const sh = Math.max(0, c.posError?.horizontalM ?? 0)
  let aglLo
  let aglHi
  let reliefTerm = 0
  if (c.agl) {
    reliefTerm = c.terrainFollow ? 0 : c.agl.maxM - c.agl.minM
    aglLo = c.agl.minM - sv
    aglHi = c.agl.maxM + sv
  } else if (c.terrainFollow) {
    const tol = Math.max(0, c.toleranceM ?? 0)
    aglLo = H - tol - sv
    aglHi = H + tol + sv
  } else if (c.relief) {
    // terreno a subir face à descolagem reduz a AGL; a descer aumenta-a
    reliefTerm = Math.max(0, c.relief.maxM) + Math.max(0, -c.relief.minM)
    aglLo = H - Math.max(0, c.relief.maxM) - sv
    aglHi = H - Math.min(0, c.relief.minM) + sv
  } else {
    aglLo = H - sv
    aglHi = H + sv
  }
  aglLo = Math.max(1, aglLo)
  aglHi = Math.max(aglLo, aglHi)
  const fpLo = computeFootprint(c.sensor, aglLo)
  const fpHi = computeFootprint(c.sensor, aglHi)
  const pitch = c.gimbalPitch ?? -90
  const gsdLo = computeGSD(c.sensor, aglLo, pitch)
  const gsdHi = computeGSD(c.sensor, aglHi, pitch)
  // pior caso: pegada menor (AGL baixa) e passo maior (erro horizontal a
  // afastar duas fotos ou duas faixas consecutivas)
  const front =
    c.interval != null && fpLo.along
      ? [
          clampPct(100 * (1 - (c.interval + sh) / fpLo.along)),
          clampPct(100 * (1 - Math.max(0, c.interval - sh) / fpHi.along)),
        ]
      : null
  const side =
    c.spacing != null && fpLo.across
      ? [
          clampPct(100 * (1 - (c.spacing + sh) / fpLo.across)),
          clampPct(100 * (1 - Math.max(0, c.spacing - sh) / fpHi.across)),
        ]
      : null
  return {
    agl: [aglLo, aglHi],
    gsd: gsdLo != null && gsdHi != null ? [gsdLo, gsdHi] : null,
    footprintAcross: fpLo.across != null ? [fpLo.across, fpHi.across] : null,
    footprintAlong: fpLo.along != null ? [fpLo.along, fpHi.along] : null,
    front,
    side,
    inputs: {
      verticalM: sv,
      horizontalM: sh,
      mode: c.posError?.mode ?? 'gnss',
      reliefTerm,
      terrainFollow: Boolean(c.terrainFollow),
    },
    belowMinimum: Boolean(
      (front && front[0] < MIN_FRONT_OVERLAP_PCT) || (side && side[0] < MIN_SIDE_OVERLAP_PCT),
    ),
  }
}

/**
 * Arrastamento por movimento: deslocação da imagem no solo durante a
 * exposição, em cm e em píxeis do GSD nominal.
 * @returns {Array<{exposureS: number, blurCm: number, blurPx: number|null}>}
 */
export function motionBlur({ speed, gsdCm, exposures = EXPOSURES_S }) {
  if (!(speed > 0)) return []
  return exposures.map((exposureS) => {
    const blurCm = speed * exposureS * 100
    return { exposureS, blurCm, blurPx: gsdCm > 0 ? blurCm / gsdCm : null }
  })
}

/**
 * Verificação segmento a segmento da rota exportada: waypoints demasiado
 * próximos (`duplicates`: a menos de MIN_WAYPOINT_DIST_M em 3D, que a aeronave
 * salta), troços
 * demasiado longos e taxa de subida acima da aeronave. Corre sobre a
 * geometria que sai no KMZ, em todos os modos.
 * @param {number[][]} waypoints [lon, lat, h?]
 * @param {{speed?: number, maxClimbMS?: number, maxDescentMS?: number|null,
 *   maxSegmentM?: number, breaks?: number[]|null}} [opts] `breaks`: índices i cujo
 *   troço i−1 → i não se voa (cada bloco descola da sua base); `maxDescentMS`:
 *   limite das descidas (sem ele, o de subida)
 */
export function routeChecks(
  waypoints,
  {
    speed = 0,
    maxClimbMS = 5,
    maxDescentMS = null,
    maxSegmentM = MAX_SEGMENT_M,
    breaks = null,
  } = {},
) {
  // as descidas contra o próprio limite (M2-T13): o M300 desce mais devagar
  // do que sobe
  const descentLimit = Number.isFinite(maxDescentMS) && maxDescentMS > 0 ? maxDescentMS : maxClimbMS
  const out = { duplicates: [], longSegments: [], climb: [] }
  if (!Array.isArray(waypoints) || waypoints.length < 2) return out
  const mLat = M_PER_DEG_LAT
  const shortestM = MIN_WAYPOINT_DIST_M - WAYPOINT_DIST_EPS_M
  // troços que não se voam: o início de cada bloco com base própria
  const skip = breaks ? new Set(breaks) : null
  for (let i = 1; i < waypoints.length; i++) {
    if (skip?.has(i)) continue
    const a = waypoints[i - 1]
    const b = waypoints[i]
    const mLon = metersPerDegLon((a[1] + b[1]) / 2)
    const d = Math.hypot((b[0] - a[0]) * mLon, (b[1] - a[1]) * mLat)
    if (Math.hypot(d, (b[2] ?? 0) - (a[2] ?? 0)) < shortestM) out.duplicates.push(i)
    if (d > maxSegmentM) out.longSegments.push({ at: i, lengthM: d })
    if (a[2] != null && b[2] != null && speed > 0 && d > CLIMB_MIN_RUN_M) {
      const dt = d / speed
      const rate = Math.abs(b[2] - a[2]) / dt
      const limit = b[2] >= a[2] ? maxClimbMS : descentLimit
      if (rate > limit) out.climb.push({ at: i, rateMS: rate, dh: b[2] - a[2], lengthM: d })
    }
  }
  return out
}

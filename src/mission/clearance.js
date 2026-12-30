/**
 * Folga ao solo de uma rota exportável.
 *
 * Amostra o relevo ao longo de cada segmento (passo `stepM`, como o
 * seguimento de terreno) e devolve a pior folga: altura absoluta menos
 * terreno. As alturas dos waypoints são relativas e a absoluta é
 * `refElev + h` — a mesma convenção do perfil e do 3D. Uma folga negativa
 * significa que a rota entra no relevo: é um bloqueio do preflight, não um
 * número vermelho num painel que ninguém abriu.
 */
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import {
  TERRAIN_STEP_M,
  ROUTE_MAX_SAMPLES,
  CHECK_STEP_M,
  CHECK_MAX_SAMPLES,
  GLOBAL_TERRAIN_RESOLUTION_M,
  TERRAIN_MIN_STEP_M,
  RETURN_STEP_M,
  RETURN_RAYS_PER_FLIGHT,
} from './limits/terrain.js'

/**
 * O passo (m) com que se verifica a rota que se exporta: metade da resolução do
 * relevo, até CHECK_STEP_M; aos 40 m do perfil a folga validava-se contra si própria
 * (M2-T2), e os buracos de menos de 40 m passavam entre duas amostras (#139).
 * @param {number|null|undefined} resolutionM
 */
export const checkStepM = (resolutionM) =>
  Math.min(
    CHECK_STEP_M,
    Math.max(
      TERRAIN_MIN_STEP_M,
      (Number.isFinite(resolutionM) && resolutionM > 0
        ? resolutionM
        : GLOBAL_TERRAIN_RESOLUTION_M) / 2,
    ),
  )

/**
 * Percorre a rota a passos de `stepM` (limitado a `maxSamples` no total) e
 * chama `cb(lon, lat, index, t)` em cada ponto: `index` é o waypoint de
 * chegada do segmento e `t` a fracção percorrida nele. Partilhado pela
 * folga ao solo e pela cota de referência, para amostrarem o mesmo relevo.
 * `breaks` (opcional): índices i cujo troço i−1 → i não se voa (início de
 * um bloco que descola da sua base); o waypoint i é amostrado sozinho.
 */
export function forEachRouteSample(
  waypoints,
  { stepM = TERRAIN_STEP_M, maxSamples = ROUTE_MAX_SAMPLES, breaks = null } = {},
  cb,
) {
  if (!Array.isArray(waypoints) || waypoints.length === 0) return
  const skip = breaks ? new Set(breaks) : null
  const mLon = metersPerDegLon(waypoints[0][1])
  const segLen = (a, b) => Math.hypot((b[0] - a[0]) * mLon, (b[1] - a[1]) * M_PER_DEG_LAT)
  let totalM = 0
  for (let i = 1; i < waypoints.length; i++)
    if (!skip?.has(i)) totalM += segLen(waypoints[i - 1], waypoints[i])
  // passo efectivo: nunca mais de maxSamples ao todo, nem menos do que stepM
  const step = Math.max(stepM, totalM / Math.max(1, maxSamples - waypoints.length))
  cb(waypoints[0][0], waypoints[0][1], 0, 0)
  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1]
    const b = waypoints[i]
    if (skip?.has(i)) {
      cb(b[0], b[1], i, 1)
      continue
    }
    const n = Math.max(1, Math.ceil(segLen(a, b) / step))
    for (let k = 1; k <= n; k++) {
      const t = k / n
      cb(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, i, t)
    }
  }
}

/**
 * Cota mínima e máxima do relevo debaixo da rota. É daqui que sai a cota
 * de referência conservadora quando não há base (referenceElevation).
 * @returns {{minM: number, maxM: number, samples: number, noData: number}|null}
 */
export function terrainRangeAlong(
  waypoints,
  { elevationAt, stepM = TERRAIN_STEP_M, maxSamples = ROUTE_MAX_SAMPLES, breaks = null },
) {
  if (typeof elevationAt !== 'function') return null
  let minM = Infinity
  let maxM = -Infinity
  let samples = 0
  let noData = 0
  forEachRouteSample(waypoints, { stepM, maxSamples, breaks }, (lon, lat) => {
    const g = elevationAt(lon, lat)
    if (!Number.isFinite(g)) {
      noData++
      return
    }
    samples++
    if (g < minM) minM = g
    if (g > maxM) maxM = g
  })
  return samples > 0 ? { minM, maxM, samples, noData } : null
}

/**
 * Amostras da rota SEM relevo (M2-T1 da revisão da matemática): um tile em
 * falta ou uma zona sem dados do MDT dentro da caixa carregada. A cobertura
 * media-se por caixa, o seguimento de terreno atravessava o buraco à cota
 * do último ponto válido e a folga ao solo saltava a amostra: uma colina de
 * 80 m num buraco de 250 m passava com a folga «60 m» e −10 m reais. O
 * preflight bloqueia com `noData > 0`.
 * @param {number[][]} waypoints
 * @param {{elevationAt: (lon: number, lat: number) => number|null, stepM?: number,
 *   maxSamples?: number, breaks?: number[]|null}} opts
 * @returns {{samples: number, noData: number, at: {lon: number, lat: number, index: number}|null}|null}
 */
export function terrainHolesAlong(
  waypoints,
  { elevationAt, stepM = CHECK_STEP_M, maxSamples = CHECK_MAX_SAMPLES, breaks = null },
) {
  if (typeof elevationAt !== 'function' || !Array.isArray(waypoints) || waypoints.length === 0)
    return null
  let samples = 0
  let noData = 0
  let at = null
  forEachRouteSample(waypoints, { stepM, maxSamples, breaks }, (lon, lat, i) => {
    if (Number.isFinite(elevationAt(lon, lat))) samples++
    else {
      noData++
      if (!at) at = { lon, lat, index: i }
    }
  })
  return { samples, noData, at }
}

/**
 * Folga ao solo da rota: a menor (e onde) e a maior altura acima do solo.
 * @param {number[][]} waypoints [lon, lat, alturaRelativa]
 * @param {{elevationAt: (lon: number, lat: number) => number|null, refElev: number,
 *   stepM?: number, maxSamples?: number, breaks?: number[]|null}} opts `breaks`: troços
 *   que não se voam (forEachRouteSample)
 * @returns {{minM: number, maxM: number, at: {lon: number, lat: number, index: number},
 *   samples: number, noData: number}|null} null quando não há relevo em nenhum ponto amostrado
 */
export function routeClearance(
  waypoints,
  { elevationAt, refElev, stepM = TERRAIN_STEP_M, maxSamples = ROUTE_MAX_SAMPLES, breaks = null },
) {
  if (!Array.isArray(waypoints) || waypoints.length === 0) return null
  if (typeof elevationAt !== 'function' || !Number.isFinite(refElev)) return null
  const altOf = (w) => refElev + (Number.isFinite(w[2]) ? w[2] : 0)
  let minM = Infinity
  let maxM = -Infinity
  let at = null
  let samples = 0
  let noData = 0
  forEachRouteSample(waypoints, { stepM, maxSamples, breaks }, (lon, lat, i, t) => {
    const g = elevationAt(lon, lat)
    if (!Number.isFinite(g)) {
      noData++
      return
    }
    samples++
    const za = altOf(waypoints[Math.max(0, i - 1)])
    const zb = altOf(waypoints[i])
    const agl = za + (zb - za) * t - g
    if (agl > maxM) maxM = agl
    if (agl < minM) {
      minM = agl
      at = { lon, lat, index: i }
    }
  })
  // maxM: a maior altura acima do solo da rota (nota da categoria aberta)
  return at ? { minM, maxM, at, samples, noData } : null
}

/**
 * Folga ao solo dos trânsitos entre a base e a rota (M2-T3 da revisão da
 * matemática), que o KMZ voa com `flyToWaylineMode` «safely»: a aeronave
 * sobe no ponto de descolagem à altura relativa do 1.º waypoint — ou à de
 * segurança da descolagem, se for maior — e voa na horizontal até ele; no
 * fim regressa em linha recta à maior entre a altura do último waypoint e
 * a de regresso (RTH). Nenhum destes troços estava no relevo: uma lomba
 * entre a base e a área era atravessada 20 m abaixo do topo sem nenhum
 * número o mostrar. As alturas são relativas a `refElev` (a cota da base).
 * @param {number[]} basePoint [lon, lat]
 * @param {number[][]} waypoints [lon, lat, alturaRelativa] da rota desse voo
 * @param {{elevationAt: (lon: number, lat: number) => number|null, refElev: number,
 *   takeOffSecurityHeightM?: number, rthHeightM?: number, stepM?: number}} opts
 * @returns {{minM: number, at: {lon: number, lat: number, leg: 'out'|'back'}, samples: number,
 *   noData: number, outHeightM: number, backHeightM: number}|null}
 */
export function transitClearance(
  basePoint,
  waypoints,
  { elevationAt, refElev, takeOffSecurityHeightM = 0, rthHeightM = 0, stepM = CHECK_STEP_M },
) {
  if (typeof elevationAt !== 'function' || !Number.isFinite(refElev)) return null
  if (!Array.isArray(basePoint) || !Number.isFinite(basePoint[0]) || !Number.isFinite(basePoint[1]))
    return null
  const wps = (waypoints ?? []).filter(
    (w) => Array.isArray(w) && Number.isFinite(w[0]) && Number.isFinite(w[1]),
  )
  if (wps.length === 0) return null
  const first = wps[0]
  const last = wps[wps.length - 1]
  const hOf = (w) => (Number.isFinite(w[2]) ? w[2] : 0)
  const outH = Math.max(hOf(first), takeOffSecurityHeightM)
  const backH = Math.max(hOf(last), rthHeightM)
  /** @type {Array<['out'|'back', number[][]]>} */
  const legs = [
    [
      'out',
      [
        [basePoint[0], basePoint[1], outH],
        [first[0], first[1], outH],
      ],
    ],
    [
      'back',
      [
        [last[0], last[1], backH],
        [basePoint[0], basePoint[1], backH],
      ],
    ],
  ]
  let worst = null
  let samples = 0
  let noData = 0
  for (const [leg, route] of legs) {
    const r = routeClearance(route, { elevationAt, refElev, stepM })
    // sem relevo em nenhum ponto da perna: a perna inteira é um buraco
    const holes = r ?? terrainHolesAlong(route, { elevationAt, stepM })
    samples += holes?.samples ?? 0
    noData += holes?.noData ?? 0
    if (r && (!worst || r.minM < worst.minM))
      worst = { minM: r.minM, at: { lon: r.at.lon, lat: r.at.lat, leg } }
  }
  if (!worst && noData === 0) return null
  return {
    ...(worst ?? { minM: null, at: null }),
    samples,
    noData,
    outHeightM: outH,
    backHeightM: backH,
  }
}

/**
 * Folga ao solo do regresso à base a partir de qualquer ponto da rota
 * (#139): por perda de sinal ou bateria baixa a aeronave regressa a direito
 * de onde estiver, à maior entre a sua altura e a de regresso (RTH), e não
 * só do último waypoint. A rota amostra-se em `maxRays` pontos, no máximo,
 * e de cada um a recta até à base.
 * @param {number[]} basePoint [lon, lat]
 * @param {number[][]} waypoints [lon, lat, alturaRelativa] da rota desse voo
 * @param {{elevationAt: (lon: number, lat: number) => number|null, refElev: number,
 *   rthHeightM: number, stepM?: number, maxRays?: number}} opts
 * @returns {{minM: number|null, needM: number|null, rthM: number,
 *   at: {lon: number, lat: number}|null, noData: number}|null}
 *   `needM`, o ponto mais alto do relevo debaixo desses regressos, relativo
 *   à base; `at`, de onde parte o pior regresso
 */
export function returnClearance(
  basePoint,
  waypoints,
  { elevationAt, refElev, rthHeightM, stepM = CHECK_STEP_M, maxRays = RETURN_RAYS_PER_FLIGHT[1] },
) {
  if (typeof elevationAt !== 'function' || !Number.isFinite(refElev)) return null
  if (!Number.isFinite(basePoint?.[0]) || !Number.isFinite(basePoint?.[1])) return null
  if (!Array.isArray(waypoints) || waypoints.length === 0) return null
  const kx = metersPerDegLon(basePoint[1])
  let minM = Infinity
  let needM = -Infinity
  let at = null
  let noData = 0
  const hOf = (w) => (Number.isFinite(w[2]) ? w[2] : 0)
  forEachRouteSample(waypoints, { stepM: RETURN_STEP_M, maxSamples: maxRays }, (lon, lat, i, t) => {
    const a = hOf(waypoints[Math.max(0, i - 1)])
    const h = Math.max(rthHeightM, a + (hOf(waypoints[i]) - a) * t)
    const dx = basePoint[0] - lon
    const dy = basePoint[1] - lat
    const n = Math.max(1, Math.ceil(Math.hypot(dx * kx, dy * M_PER_DEG_LAT) / stepM))
    for (let k = 0; k <= n; k++) {
      const g = elevationAt(lon + (dx * k) / n, lat + (dy * k) / n)
      if (!Number.isFinite(g)) {
        noData += 1
        continue
      }
      if (g - refElev > needM) needM = g - refElev
      const agl = refElev + h - g
      if (agl < minM) {
        minM = agl
        at = { lon, lat }
      }
    }
  })
  return at || noData > 0
    ? {
        minM: at ? minM : null,
        needM: at ? needM : null,
        rthM: rthHeightM,
        at,
        noData,
      }
    : null
}

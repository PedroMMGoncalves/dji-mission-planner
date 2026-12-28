import * as turf from '@turf/turf'
import {
  computeFootprint,
  computeGSD,
  longestEdgeBearing,
  ringToPolygon,
  routeStats,
  turnCostS,
} from './geo.js'
import {
  NO_CAMERA_POINTS,
  CIRCULAR_LIMITS,
  MIN_RADIUS_M,
  MAX_RADIUS_M,
  RADIUS_STEP_M,
  MAX_CIRCLES,
  MIN_POINTS_PER_CIRCLE,
  MAX_POINTS_PER_CIRCLE,
} from '../mission/limits/modes.js'
import { MIN_WAYPOINT_DIST_M } from '../mission/limits/terrain.js'
import { blockWorstTransitM } from '../mission/takeoffZones.js'
import { maxPointsPerTurn } from './geo/separate.js'

export {
  MIN_RADIUS_M,
  MAX_RADIUS_M,
  RADIUS_STEP_M,
  MAX_CIRCLES,
  MIN_POINTS_PER_CIRCLE,
  MAX_POINTS_PER_CIRCLE,
} from '../mission/limits/modes.js'

/**
 * MODO CIRCULAR («circlegrammetry»): a área coberta por uma grelha de
 * círculos sobrepostos, cada um voado com a câmara oblíqua apontada ao seu
 * centro. Geometria de Bilodeau, Esau, MacDonald e Farooque (ISPRS Open J.
 * Photogramm. Remote Sens. 18, 2025), tal como o UgCS a planeia:
 *
 *  - raio R fixo, altura independente do raio, pitch do gimbal fixo;
 *  - sobreposição p entre círculos vizinhos -> passo entre centros
 *    s = 2R(1 - p); grelha de ceil(L/s) x ceil(W/s) centros, centrada na
 *    caixa da área alinhada com a aresta mais longa, a sair da fronteira;
 *  - uma fiada voada de cada vez, em serpentina; o sentido de rotação
 *    alterna por fiada (horário numa, anti-horário na seguinte);
 *  - cada círculo entra pelo ponto virado ao círculo anterior, dá a volta
 *    completa e sai pelo mesmo ponto para o círculo seguinte: a ligação
 *    entre círculos da mesma fiada mede exactamente s.
 *
 * Em cada waypoint o rumo aponta ao centro e dispara-se uma fotografia; o
 * ponto de fecho repete a posição de entrada sem foto. Alturas relativas ao
 * ponto de descolagem, como o resto da app; o seguimento de terreno é
 * aplicado por waypoint (applyCircularTerrain), sem densificação, para as
 * acções de foto não mudarem de índice.
 */

export const DEFAULT_CIRCULAR_CONFIG = {
  radiusM: 30, // raio recomendado pelo UgCS e usado no estudo
  overlapPct: 50, // sobreposição entre círculos vizinhos (50 % recomendado)
  gimbalPitch: -45, // 45 graus, o valor do estudo; o UgCS aceita 45 a 70
  speedMS: 8,
  angleDeg: null, // null = fiadas alinhadas com a aresta mais longa da área
  // A missão circular não tem geometria própria (usa o polígono da área):
  // só existe no projecto quando o operador a escolheu, ao abrir o
  // separador. Sem isto, qualquer área gerava uma missão circular que o
  // resumo do projecto somava sem ninguém a ter pedido.
  enabled: false,
  // altura e sobreposição frontal próprias (true), ou as do separador Área
  ownParams: false,
  altitude: 100,
  frontOverlap: 80,
}

const num = (v, [lo, hi], dflt) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt)

/** Normaliza uma configuração guardada num projecto: campos em falta e lixo caem nos defaults. */
export function normalizeCircularConfig(stored) {
  const d = { ...DEFAULT_CIRCULAR_CONFIG }
  if (!stored || typeof stored !== 'object') return d
  return {
    radiusM: num(stored.radiusM, [MIN_RADIUS_M, MAX_RADIUS_M], d.radiusM),
    overlapPct: num(stored.overlapPct, CIRCULAR_LIMITS.overlapPct, d.overlapPct),
    gimbalPitch: num(stored.gimbalPitch, CIRCULAR_LIMITS.gimbalPitch, d.gimbalPitch),
    speedMS: num(stored.speedMS, CIRCULAR_LIMITS.speedMS, d.speedMS),
    angleDeg: Number.isFinite(stored.angleDeg) ? ((stored.angleDeg % 180) + 180) % 180 : null,
    enabled: stored.enabled === true,
    ownParams: stored.ownParams === true,
    altitude: num(stored.altitude, CIRCULAR_LIMITS.altitude, d.altitude),
    frontOverlap: num(stored.frontOverlap, CIRCULAR_LIMITS.frontOverlap, d.frontOverlap),
  }
}

/**
 * Distância entre fotos consecutivas ao longo de um círculo: a corda entre
 * pontos, 2R·sin(π/n). É esta, a dividir pela velocidade, que o obturador
 * tem de acompanhar, e não o intervalo das grelhas da área.
 */
export function circlePhotoSpacingM(stats) {
  const r = stats?.radiusM
  const n = stats?.pointsPerCircle
  if (!(r > 0) || !(n > 1)) return null
  return 2 * r * Math.sin(Math.PI / n)
}

/* --------------------------- referencial local -------------------------- */

// metros por grau no elipsoide WGS84 à latitude dada (série clássica,
// erro < 1 cm/km); a constante esférica dava 0,7 % de erro a 40° N
const mPerDegLat = (lat) => {
  const f = (lat * Math.PI) / 180
  return 111132.954 - 559.822 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f)
}
const mPerDegLon = (lat) => {
  const f = (lat * Math.PI) / 180
  return 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f) + 0.118 * Math.cos(5 * f)
}

/** Referencial em metros centrado em `origin`, com o eixo u ao longo do rumo `angleDeg`. */
function localFrame(origin, angleDeg) {
  const th = (angleDeg * Math.PI) / 180
  const sin = Math.sin(th)
  const cos = Math.cos(th)
  const kx = mPerDegLon(origin[1])
  const ky = mPerDegLat(origin[1])
  const toUV = ([lon, lat]) => {
    const dx = (lon - origin[0]) * kx
    const dy = (lat - origin[1]) * ky
    return [dx * sin + dy * cos, dx * cos - dy * sin]
  }
  const toLonLat = ([u, v]) => {
    const dx = u * sin + v * cos
    const dy = u * cos - v * sin
    return [origin[0] + dx / kx, origin[1] + dy / ky]
  }
  return { toUV, toLonLat }
}

/** Passo entre centros vizinhos (m): s = 2R(1 - p). */
export const circleStepM = (radiusM, overlapPct) =>
  2 * radiusM * (1 - num(overlapPct, CIRCULAR_LIMITS.overlapPct, 0) / 100)

/**
 * Grelha de centros para a área: passo s = 2R(1 - p), caixa alinhada com
 * `angleDeg` (ou a aresta mais longa), grelha centrada e a sair da
 * fronteira. Devolve os centros pela ORDEM DE VOO (fiadas em serpentina),
 * com o sentido de rotação de cada um, e a extensão para fora da área em
 * cada eixo (o «overshoot» que o artigo mede).
 */
export function circularGrid(ring, { radiusM, overlapPct, angleDeg = null }) {
  if (!ring || ring.length < 3) return { error: 'invalid-area' }
  if (!(radiusM > 0)) return { error: 'invalid-radius' }
  const stepM = circleStepM(radiusM, overlapPct)
  const angle = Number.isFinite(angleDeg) ? angleDeg : (longestEdgeBearing(ring) ?? 0)
  const origin = turf.centroid(ringToPolygon(ring)).geometry.coordinates
  const { toUV, toLonLat } = localFrame(origin, angle)
  const uv = ring.map(toUV)
  const us = uv.map((q) => q[0])
  const vs = uv.map((q) => q[1])
  const uMin = Math.min(...us)
  const uMax = Math.max(...us)
  const vMin = Math.min(...vs)
  const vMax = Math.max(...vs)
  const lengthM = uMax - uMin
  const widthM = vMax - vMin
  // N = ceil(L / s) x ceil(W / s), a fórmula (2) do artigo; uma área mais
  // estreita do que um passo leva uma fiada
  const cols = Math.max(1, Math.ceil(lengthM / stepM - 1e-9))
  const rows = Math.max(1, Math.ceil(widthM / stepM - 1e-9))
  const count = cols * rows
  if (count > MAX_CIRCLES) return { error: 'too-many-circles', count, cols, rows }
  const u0 = (uMin + uMax) / 2 - ((cols - 1) * stepM) / 2
  const v0 = (vMin + vMax) / 2 - ((rows - 1) * stepM) / 2
  const centres = []
  for (let j = 0; j < rows; j++) {
    const clockwise = j % 2 === 0
    for (let k = 0; k < cols; k++) {
      // serpentina: fiadas ímpares voadas ao contrário
      const i = clockwise ? k : cols - 1 - k
      centres.push({
        lonLat: toLonLat([u0 + i * stepM, v0 + j * stepM]),
        col: i,
        row: j,
        clockwise,
      })
    }
  }
  // até onde os círculos saem da caixa da área, de cada lado
  const extensionAlongM = Math.max(0, ((cols - 1) * stepM) / 2 + radiusM - lengthM / 2)
  const extensionAcrossM = Math.max(0, ((rows - 1) * stepM) / 2 + radiusM - widthM / 2)
  return {
    centres,
    cols,
    rows,
    count,
    stepM,
    angleDeg: angle,
    lengthM,
    widthM,
    extensionAlongM,
    extensionAcrossM,
  }
}

/**
 * O tempo sobe em degraus com a sobreposição (cada círculo a mais é um
 * degrau) e, dentro de um degrau, mais sobreposição significa menos
 * extensão para fora da área. Daí a regra do artigo: escolher a maior
 * sobreposição que não acrescenta um círculo. Devolve, para o raio dado, o
 * intervalo de sobreposições que mantém o número de círculos actual.
 */
export function overlapAdvice(ring, { radiusM, overlapPct, angleDeg = null }) {
  const g = circularGrid(ring, { radiusM, overlapPct, angleDeg })
  if (g.error) return null
  const D = 2 * radiusM
  // mesmo número de colunas enquanto s >= L / cols  <=>  p <= 1 - L / (D cols)
  const maxByCols = 1 - g.lengthM / (D * g.cols)
  const maxByRows = 1 - g.widthM / (D * g.rows)
  const maxPct = Math.max(0, Math.floor(100 * Math.min(maxByCols, maxByRows)))
  // menos círculos abaixo de: s > L / (cols - 1)  <=>  p < 1 - L / (D (cols - 1))
  const minByCols = g.cols > 1 ? 1 - g.lengthM / (D * (g.cols - 1)) : -Infinity
  const minByRows = g.rows > 1 ? 1 - g.widthM / (D * (g.rows - 1)) : -Infinity
  const minRaw = Math.max(minByCols, minByRows)
  const minPct = Number.isFinite(minRaw) ? Math.max(0, Math.ceil(100 * minRaw)) : 0
  return { count: g.count, cols: g.cols, rows: g.rows, minPct, maxPct: Math.max(minPct, maxPct) }
}

/**
 * Círculos a mais (#169): o menor raio que dá um plano, em múltiplos de
 * RADIUS_STEP_M dentro do intervalo do campo. O número de círculos nunca sobe
 * com o raio, e a procura é por bissecção na própria grelha; o raio achado
 * passa depois pelo plano inteiro, para o que se propõe dar mesmo um plano.
 * Com `radiusM` null nenhum raio serve, e `error` diz porquê: nem o maior
 * cabe, ou o plano tem outro erro que o raio não resolve.
 * @param {number[][]} ring
 * @param {any} opts as opções de generateCircularPlan (o raio é ignorado)
 * @returns {{radiusM: number|null, circleCount: number|null, stepM: number|null,
 *   error: string|null}}
 */
export function suggestCircleRadius(ring, opts) {
  const none = (error) => ({ radiusM: null, circleCount: null, stepM: null, error })
  const gridError = (k) => circularGrid(ring, { ...opts, radiusM: k * RADIUS_STEP_M }).error
  let lo = MIN_RADIUS_M / RADIUS_STEP_M
  let hi = MAX_RADIUS_M / RADIUS_STEP_M
  const atMax = gridError(hi)
  if (atMax) return none(atMax)
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (gridError(mid)) lo = mid + 1
    else hi = mid
  }
  const radiusM = hi * RADIUS_STEP_M
  // com o mínimo de fotos por círculo: a sobreposição entre fotos não muda os
  // círculos nem os erros, e assim escrever noutro campo não espera pelo plano
  const plan = generateCircularPlan(ring, { ...opts, radiusM, frontOverlapPct: 0 })
  if (plan.error) return none(plan.error)
  return {
    radiusM,
    circleCount: plan.stats.circleCount,
    stepM: plan.stats.stepM,
    error: null,
  }
}

/* ----------------------------- plano de voo ----------------------------- */

/**
 * @param {number[][]} ring polígono da área [[lon, lat], ...]
 * @param {object} opts
 * @param {any} [opts.sensor] sensor resolvido (resolveSensor) ou null
 * @param {number} opts.radiusM raio dos círculos
 * @param {number} opts.overlapPct sobreposição entre círculos vizinhos (%)
 * @param {number} opts.altitude altura relativa de voo (m)
 * @param {number} [opts.gimbalPitch=-45] pitch do gimbal, fixo em todos os pontos
 * @param {number} [opts.frontOverlapPct=80] sobreposição entre fotos consecutivas ao longo do círculo
 * @param {number} [opts.speed=8] velocidade (m/s)
 * @param {number|null} [opts.angleDeg=null] rumo das fiadas; null = aresta mais longa
 * @param {number[][][]|null} [opts.holes=null] anéis interiores (só para a área em ha)
 * @returns {{error?: string, count?: number, cols?: number, rows?: number, waypoints?: any[],
 *   perWaypoint?: any[], circles?: any[], turnMode?: string, stats?: any}} `{error}` quando os
 *   parâmetros não permitem um plano
 */
export function generateCircularPlan(ring, opts) {
  const {
    sensor = null,
    radiusM,
    overlapPct,
    altitude,
    gimbalPitch = -45,
    frontOverlapPct = 80,
    speed = 8,
    angleDeg = null,
    holes = null,
  } = opts ?? {}
  if (!ring || ring.length < 3) return { error: 'invalid-area' }
  if (!(radiusM > 0)) return { error: 'invalid-radius' }
  if (!(altitude > 0)) return { error: 'invalid-altitude' }
  const grid = circularGrid(ring, { radiusM, overlapPct, angleDeg })
  if (grid.error) return grid

  // Fotos por círculo pelo BORDO DISTANTE da pegada (M2-E5 da revisão da
  // matemática): a câmara aponta ao centro e a pegada roda em torno dele —
  // o bordo distante, à distância ρ_far do centro, é o que mais anda entre
  // fotos. Com a meia-abertura vertical v = atan(sH/2f), o bordo distante
  // toca o chão a D_far = H / tan(|p| − v) do ponto nadir, à distância
  // oblíqua t_far = H / sin(|p| − v), com a largura w_far = t_far · sW / f;
  // ρ_far = |D_far − R| e o passo angular é Δθ = (1 − o) · w_far / ρ_far. A
  // corda à distância do eixo óptico media o deslocamento do drone e não a
  // pegada: 12 pontos e 66 % reais para 80 % pedidos (P1 a 60 m, −45°, R
  // 30). Com |p| ≤ v o topo da imagem é céu: recusa-se. Sem câmara, 24 por
  // volta.
  const pitchRad = (Math.abs(num(gimbalPitch, CIRCULAR_LIMITS.gimbalPitch, -45)) * Math.PI) / 180
  const rangeM = altitude / Math.sin(pitchRad)
  const fp = sensor?.type === 'camera' ? computeFootprint(sensor, rangeM) : null
  let nPts = NO_CAMERA_POINTS
  let reachM = 2 * radiusM
  if (fp) {
    const halfV = Math.atan(sensor.sensorHeight / (2 * sensor.focalLength))
    if (pitchRad <= halfV + 1e-9) return { error: 'pitch-too-shallow' }
    const dFar = altitude / Math.tan(pitchRad - halfV)
    const tFar = altitude / Math.sin(pitchRad - halfV)
    const wFar = (tFar * sensor.sensorWidth) / sensor.focalLength
    const rhoFar = Math.max(1, Math.abs(dFar - radiusM))
    const dTheta = Math.max(1e-6, ((1 - frontOverlapPct / 100) * wFar) / rhoFar)
    nPts = Math.ceil((2 * Math.PI) / dTheta)
    // só por arredondar não ficam duas fotos mais perto do que a DJI aceita
    if (2 * radiusM * Math.sin(Math.min(Math.PI, dTheta) / 2) >= MIN_WAYPOINT_DIST_M)
      nPts = Math.min(nPts, maxPointsPerTurn(radiusM))
    // até onde a pegada chega, medido do centro do círculo
    reachM = Math.max(reachM, rhoFar + wFar / 2)
  }
  nPts = Math.min(MAX_POINTS_PER_CIRCLE, Math.max(MIN_POINTS_PER_CIRCLE, nPts))
  // a corda voada entre fotos: o que o obturador tem de acompanhar
  const chordM = 2 * radiusM * Math.sin(Math.PI / nPts)

  // Círculos que não vêem a área (M2-E10): a grelha cobre a caixa alinhada
  // com as fiadas e num L ou num triângulo até 21 % dos círculos ficavam a
  // mais de 2R da área; descartam-se os centros a mais do que o alcance da
  // pegada (e nunca menos de 2R) da área, mantendo a serpentina
  const areaPoly = ringToPolygon(ring)
  const outlineLine = turf.lineString([...ring, ring[0]])
  const centres = grid.centres.filter(
    (c) =>
      turf.booleanPointInPolygon(turf.point(c.lonLat), areaPoly) ||
      turf.pointToLineDistance(turf.point(c.lonLat), outlineLine, { units: 'meters' }) <= reachM,
  )
  if (centres.length === 0) return { error: 'invalid-area' }
  const pitch = Math.round(num(gimbalPitch, CIRCULAR_LIMITS.gimbalPitch, -45))
  const h = Math.round(altitude * 10) / 10

  const waypoints = []
  const perWaypoint = []
  const circles = []
  const norm = (b) => ((b % 360) + 360) % 360
  centres.forEach((c, k) => {
    const centre = c.lonLat
    // entrada virada ao círculo anterior; o primeiro entra pelo lado oposto
    // ao segundo, para a ligação ao longo da fiada medir sempre um passo
    let entry = 0
    if (k > 0) entry = turf.bearing(centre, centres[k - 1].lonLat)
    else if (centres.length > 1) entry = turf.bearing(centre, centres[1].lonLat) + 180
    const step = (c.clockwise ? 360 : -360) / nPts
    const start = waypoints.length
    for (let i = 0; i <= nPts; i++) {
      const brg = norm(entry + (i % nPts) * step)
      const pos = turf.destination(centre, radiusM, brg > 180 ? brg - 360 : brg, {
        units: 'meters',
      }).geometry.coordinates
      const heading = norm(Math.round(turf.bearing(pos, centre)))
      waypoints.push([pos[0], pos[1], h])
      // o ponto de fecho (i === nPts) repete a entrada sem fotografia
      // sem câmara, sem fotos (o painel já contava 0)
      perWaypoint.push({
        heading,
        gimbalPitch: pitch,
        actions: i < nPts && sensor?.type === 'camera' ? ['takePhoto'] : [],
      })
    }
    circles.push({
      index: k + 1,
      centre,
      row: c.row,
      col: c.col,
      clockwise: c.clockwise,
      start,
      count: nPts + 1,
    })
  })

  // uma inversão à saída e outra à entrada de cada ligação entre círculos
  const { pathLengthM, flightTimeS } = routeStats(waypoints, {
    speed,
    turns: 2 * (circles.length - 1),
  })
  let areaHa = 0
  try {
    areaHa = turf.area(ringToPolygon(ring, holes)) / 1e4
  } catch {
    areaHa = turf.area(ringToPolygon(ring)) / 1e4
  }
  return {
    waypoints,
    perWaypoint,
    circles,
    turnMode: 'toPointAndPassWithContinuityCurvature',
    stats: {
      circleCount: circles.length,
      cols: grid.cols,
      rows: grid.rows,
      pointsPerCircle: nPts,
      waypointCount: waypoints.length,
      // sem câmara (LiDAR) não há fotografias
      photoCount: sensor?.type === 'camera' ? circles.length * nPts : 0,
      // círculos da grelha que não viam a área, descartados
      discardedCount: grid.centres.length - circles.length,
      radiusM,
      overlapPct: num(overlapPct, CIRCULAR_LIMITS.overlapPct, 0),
      stepM: grid.stepM,
      angleDeg: grid.angleDeg,
      extensionAlongM: grid.extensionAlongM,
      extensionAcrossM: grid.extensionAcrossM,
      gimbalPitch: pitch,
      rangeM,
      chordM,
      gsdCm: sensor?.type === 'camera' ? computeGSD(sensor, altitude, pitch) : null,
      areaHa,
      pathLengthM,
      flightTimeS,
    },
  }
}

/**
 * Seguimento de terreno por waypoint: altura = AGL + (cota do ponto - cota
 * de referência). Sem densificação, para os índices das acções de foto
 * ficarem iguais. Pontos fora do relevo mantêm a AGL. Devolve os waypoints
 * novos e as estatísticas de rota em 3D (comprimento e tempo).
 */
export function applyCircularTerrain(plan, { elevationAt, refElev, agl, speed }) {
  if (!plan?.waypoints?.length || typeof elevationAt !== 'function') return null
  // sem cota de referência não há alturas relativas: erro, nunca alturas planas
  if (!Number.isFinite(refElev)) return { error: 'ref-outside-terrain' }
  const elev = plan.waypoints.map(([lon, lat]) => elevationAt(lon, lat))
  // Um ponto sem relevo (fora do MDT, ou um pixel sem dados) não pode ficar
  // à altura plana: numa encosta ficaria abaixo do chão, e a verificação de
  // folga não o vê. Usa a cota mais alta do seu círculo, que o põe mais
  // alto e nunca mais baixo. Um círculo sem relevo nenhum é erro.
  const circles = plan.circles?.length ? plan.circles : [{ start: 0, count: plan.waypoints.length }]
  let missing = 0
  let emptyCircles = 0
  for (const c of circles) {
    let top = -Infinity
    for (let i = c.start; i < c.start + c.count; i++)
      if (Number.isFinite(elev[i]) && elev[i] > top) top = elev[i]
    if (!Number.isFinite(top)) {
      emptyCircles += 1
      continue
    }
    for (let i = c.start; i < c.start + c.count; i++)
      if (!Number.isFinite(elev[i])) {
        elev[i] = top
        missing += 1
      }
  }
  if (emptyCircles > 0) return { error: 'terrain-nodata', emptyCircles }
  const waypoints = plan.waypoints.map(([lon, lat], i) => [
    lon,
    lat,
    Math.round((agl + elev[i] - refElev) * 10) / 10,
  ])
  const { pathLengthM, flightTimeS } = routeStats(waypoints, {
    speed,
    turns: 2 * ((plan.circles?.length ?? 1) - 1),
  })
  return { waypoints, missing, pathLengthM, flightTimeS, refElev }
}

/**
 * Blocos por círculos inteiros: o bloco fecha quando o círculo seguinte
 * não cabe no tempo útil da bateria. Cada bloco leva os waypoints e o
 * perWaypoint da sua fatia, a duração própria e o trânsito. Sem tempo
 * útil, um bloco.
 *
 * O encaixe usa o mesmo modelo de §9A que o tempo do bloco: o deslocamento
 * mais duas inversões (`v/1,7`) por círculo que se junta — o fim do
 * círculo anterior e a entrada neste —, mais o trânsito (M2-E1 da revisão
 * da matemática: só com o deslocamento, cada bloco passava o tempo útil em
 * 11–77 % consoante a velocidade, e o painel dizia «N blocos por bateria»).
 *
 * O trânsito é o do relatório e do preflight (blockWorstTransitM): do pior
 * ponto da zona da base ao primeiro ponto do bloco, e do ÚLTIMO de volta.
 * Contava-se duas vezes a ida, sem o raio da zona, e um bloco que acabava
 * longe da base passava o tempo útil. Essa conta continua a fechar o bloco
 * quando dá mais: as divisões que já cabiam ficam como estavam, e os seus
 * ficheiros também.
 * @param {any} plan generateCircularPlan
 * @param {number[][]|null} waypoints os do plano (ou os 3D do seguimento de terreno)
 * @param {{usableS?: number|null, speed: number, basePoint?: number[]|null,
 *   zoneRadiusM?: number}} opts `zoneRadiusM`: o raio efectivo da zona da base
 */
export function circularBlocks(
  plan,
  waypoints,
  { usableS = null, speed, basePoint = null, zoneRadiusM = 0 },
) {
  if (!plan?.circles?.length) return []
  const wps = waypoints ?? plan.waypoints
  const timeOf = (from, to) => routeStats(wps.slice(from, to), { speed, turns: 0 }).flightTimeS ?? 0
  const turnS = turnCostS(speed)
  const hasBase =
    Array.isArray(basePoint) && Number.isFinite(basePoint[0]) && Number.isFinite(basePoint[1])
  const zone = hasBase && speed > 0 ? { point: basePoint, radiusM: zoneRadiusM } : null
  const transitOf = (start, end) =>
    zone ? blockWorstTransitM(zone, wps[start], wps[end - 1]) / speed : 0
  // duas vezes a ida: só para não juntar o que antes se separava
  const twiceOutS = (start) =>
    zone
      ? (2 * turf.distance(basePoint, [wps[start][0], wps[start][1]], { units: 'meters' })) / speed
      : 0
  const blocks = []
  let cur = null
  const close = () => {
    if (!cur) return
    const slice = wps.slice(cur.start, cur.end)
    const r = routeStats(slice, { speed, turns: 2 * (cur.circles.length - 1) })
    blocks.push({
      id: blocks.length + 1,
      waypoints: slice,
      perWaypoint: plan.perWaypoint.slice(cur.start, cur.end),
      circles: cur.circles,
      lengthM: r.pathLengthM,
      timeS: r.flightTimeS ?? 0,
      durationS: r.flightTimeS ?? null,
      transitS: transitOf(cur.start, cur.end),
    })
    cur = null
  }
  for (const c of plan.circles) {
    const end = c.start + c.count
    // tempo do círculo mais, com bloco aberto, a ligação que o precede e as
    // duas inversões
    const addS = cur ? timeOf(cur.end - 1, end) + 2 * turnS : timeOf(c.start, end)
    if (cur && usableS != null) {
      const transitS = Math.max(cur.twiceOutS, transitOf(cur.start, end))
      if (cur.timeS + transitS + addS > usableS) close()
    }
    if (!cur)
      cur = {
        start: c.start,
        end,
        circles: [c.index],
        timeS: timeOf(c.start, end),
        twiceOutS: twiceOutS(c.start),
      }
    else {
      cur.end = end
      cur.circles.push(c.index)
      cur.timeS += addS
    }
  }
  close()
  return blocks
}

// O sensor: a pegada, o GSD, o espaçamento, a densidade LiDAR e o intervalo das fotos.
import { sensorCaps } from '../../data/sensorTypes.js'
import {
  GAP_MIN_WIDTH_M,
  MIN_LIDAR_SIDE_OVERLAP_PCT,
  SWEEP_TOL_FRAC,
} from '../../mission/limits/lidar.js'
import { GSD_MIN_PITCH_DEG } from '../../mission/limits/preflight.js'

/**
 * Normalises the selected payload into a single "sensor" object:
 * { type: 'camera'|'lidar', sensorWidth, sensorHeight, focalLength, imageWidth, fov }
 * Catalog payloads carry their own optics/beam geometry; the CUSTOM payload
 * (type 'custom') reads them from the user-edited customSensor instead. A
 * lidar payload flies with its working FOV (effectiveFov) when one is set.
 */
export function resolveSensor(payload, customSensor) {
  if (payload.type === 'camera') {
    return {
      type: 'camera',
      sensorWidth: payload.sensorWidth,
      sensorHeight: payload.sensorHeight,
      focalLength: payload.focalLength,
      imageWidth: payload.imageWidth,
    }
  }
  if (payload.type === 'lidar') {
    // um LiDAR que grava a nuvem de pontos (a L3) leva a calibração do IMU,
    // que muda a forma da rota e o tempo de cada voo (sensorParams)
    return payload.pointCloud
      ? {
          type: 'lidar',
          fov: payload.effectiveFov ?? payload.fov,
          pointCloud: {
            imuCalibration: payload.imuCalibration !== false,
            calibration: payload.acquisition?.wpml?.calibration ?? null,
            lineExtensionM: payload.acquisition?.wpml?.lineExtensionM ?? 0,
          },
        }
      : { type: 'lidar', fov: payload.effectiveFov ?? payload.fov }
  }
  // sem óptica nem feixe: as linhas espaçam-se à mão
  if (sensorCaps(payload.type).noOptics) return { type: payload.type }
  if (customSensor.mode === 'lidar') {
    return { type: 'lidar', fov: customSensor.fov }
  }
  return {
    type: 'camera',
    sensorWidth: customSensor.sensorWidth,
    sensorHeight: customSensor.sensorHeight,
    focalLength: customSensor.focalLength,
    imageWidth: customSensor.imageWidth,
  }
}

/**
 * Pegada no chão (footprint) a uma dada altitude AGL.
 *
 * Câmara (modelo pin-hole):
 *   largura no chão = altitude × (dimensão do sensor / distância focal)
 *   - across = transversal à direção de voo (usa a largura do sensor)
 *   - along  = na direção de voo (usa a altura do sensor)
 *
 * LiDAR (por FOV): faixa = 2 × altitude × tan(FOV/2); não existe "along".
 */
export function computeFootprint(sensor, altitude) {
  // um sensor geofísico não tem pegada: o espaçamento é o escrito pelo operador
  if (sensorCaps(sensor.type).noOptics) return { across: null, along: null }
  if (sensor.type === 'lidar') {
    const fovRad = (sensor.fov * Math.PI) / 180
    return { across: 2 * altitude * Math.tan(fovRad / 2), along: null }
  }
  return {
    across: (altitude * sensor.sensorWidth) / sensor.focalLength,
    along: (altitude * sensor.sensorHeight) / sensor.focalLength,
  }
}

/**
 * GSD em cm/píxel (apenas câmaras). Com gimbal oblíquo o alcance ao centro
 * do quadro é o inclinado — altitude / sin(|pitch|) — pelo que a −60° o GSD
 * real é ~15% pior do que o nadir (R2.4). Abaixo de 20° de |pitch| o
 * conceito de GSD deixa de ser útil (quase-horizonte): devolve null e a
 * interface mostra n/a. O espaçamento e o intervalo de disparo continuam
 * nadir-based — decisão deliberada, documentada no cálculo do espaçamento.
 */
export function computeGSD(sensor, altitude, gimbalPitchDeg = -90) {
  if (sensor.type !== 'camera' || !sensor.imageWidth) return null
  const absPitch = Math.abs(gimbalPitchDeg)
  if (absPitch < GSD_MIN_PITCH_DEG) return null
  const slantRange = altitude / Math.sin((Math.min(90, absPitch) * Math.PI) / 180)
  return (sensor.sensorWidth * slantRange * 100) / (sensor.focalLength * sensor.imageWidth)
}

/** Distância entre faixas a partir da pegada transversal e da sobreposição lateral. */
export function lineSpacing(footprintAcross, sideOverlapPct) {
  return footprintAcross * (1 - sideOverlapPct / 100)
}

/**
 * Os impulsos por segundo que caem na faixa de trabalho. O sensor varre sempre o seu
 * ângulo todo: um FOV de trabalho mais estreito aproveita só a parte da faixa que fica
 * dentro dele, tan(trabalho/2) / tan(FOV/2), e os pontos de fora não contam. null sem taxa.
 * @param {{maxPrr?: number, fov?: number, effectiveFov?: number}|null|undefined} payload
 * @returns {number|null}
 */
export function workingPrr(payload) {
  if (!(payload?.maxPrr > 0)) return null
  const { maxPrr, fov, effectiveFov } = payload
  if (!(effectiveFov > 0) || !(effectiveFov < fov)) return maxPrr
  const tanHalf = (deg) => Math.tan((deg * Math.PI) / 360)
  return (maxPrr * tanHalf(effectiveFov)) / tanHalf(fov)
}

/**
 * LiDAR ground point density (T2.1), pts/m2:
 *   density = PRR / (speed x swath), PRR being the pulses inside the swath (workingPrr)
 * Use the single-return PRR as a conservative figure — multi-echo returns
 * raise it. In the side-overlap band two adjacent passes cover the same
 * ground, doubling the density. Returns { single, overlap } or null when
 * any input is missing/non-positive.
 *
 * `passes`: as grelhas voadas (lidarPasses): a média soma-as todas (#176).
 *
 * `runs`: por grelha, os grupos de linhas vizinhas que o plano tem (lineRuns). Num
 * sítio nunca passam mais faixas de uma grelha do que linhas ela lá tem: uma missão
 * de uma só linha leva uma passagem, seja qual for a sobreposição. Sem plano (null),
 * contas para uma área com linhas de sobra.
 *
 * `minimum`: o menos que leva o chão entre linhas, longe da orla da área: as
 * faixas de cada grelha que lá passam sempre (`sweeps`), vezes `single`,
 * vezes `minimumShare`, a parte de `single` que fica no pior sítio (na L3, das
 * curvas da DJI; docs/METODOS.md, secção 2). É uma estimativa. null quando não se sabe,
 * e `minimumWhy` diz porquê: 'profile' (o fabricante não diz como os pontos se
 * distribuem na faixa), 'overlap' (menos de 20 % de sobreposição lateral) ou 'terrain'
 * (a sobreposição só desce de 20 % no relevo, lidarDensityOverTerrain).
 * @param {{prr: any, speed: any, swathM: any, spacingM?: any, passes?: number,
 *   minimumShare?: any, runs?: LineRun[][]|null}} o
 */
export function lidarPointDensity({
  prr,
  speed,
  swathM,
  spacingM = null,
  passes = 1,
  minimumShare = null,
  runs = null,
}) {
  if (!(prr > 0) || !(speed > 0) || !(swathM > 0)) return null
  const single = prr / (speed * swathM)
  const spaced = Number.isFinite(spacingM) && spacingM > 0
  const grids = runs ?? Array(passes).fill(ENDLESS)
  // a média da área: cada ponto do chão é varrido por faixa/espaçamento passagens
  // (M2-G11: a «dupla» entre parênteses só coincide com ela a 50 %), até às linhas que há
  const mean = spaced
    ? single * grids.reduce((s, grid) => s + meanSweeps(grid, swathM / spacingM), 0)
    : null
  const everywhere = spaced ? sweepsEverywhere(swathM, spacingM) : null
  const known = minimumShare > 0 && everywhere != null
  const sweeps = grids.map((grid) => Math.min(everywhere ?? 0, ...grid.map((r) => r.lines)))
  return {
    single,
    overlap: 2 * single,
    mean,
    minimum: known ? sweeps.reduce((s, n) => s + n, 0) * minimumShare * single : null,
    minimumWhy: known ? null : minimumShare > 0 ? 'overlap' : 'profile',
    sweeps: known ? Math.min(...sweeps) : null,
  }
}

/** @typedef {{lines: number, lengthM: number}} LineRun linhas vizinhas, lado a lado, e o que medem */
/** Uma grelha com linhas de sobra. */
const ENDLESS = [{ lines: Infinity, lengthM: 1 }]

/** As passagens de uma grelha em média, com os grupos pesados pelo que as linhas medem. */
function meanSweeps(grid, ratio) {
  const total = grid.reduce((s, r) => s + r.lengthM, 0)
  return grid.reduce((s, r) => s + r.lengthM * Math.min(ratio, r.lines), 0) / total
}

/**
 * Quantas faixas de uma grelha passam em todo o chão entre linhas: 1 até 50 %
 * de sobreposição, 2 a partir daí, 3 a partir de 67 %. Uma tira com menos de
 * 1 m não conta, como na cobertura: 3 cm de erro na altura não tiram uma
 * passagem a uma missão a 50 %. Com faixas estreitas a tira é uma fracção delas
 * (SWEEP_TOL_FRAC), para 49 % não contarem como 50 a baixa altura. null abaixo de 20 %:
 * o chão de uma só faixa chega à borda dela, onde a densidade não se conhece.
 */
function sweepsEverywhere(swathM, spacingM) {
  const tolM = Math.min(GAP_MIN_WIDTH_M, SWEEP_TOL_FRAC * swathM)
  const ratio = (swathM + tolM) / spacingM + 1e-9
  return ratio * (1 - MIN_LIDAR_SIDE_OVERLAP_PCT / 100) < 1 ? null : Math.floor(ratio)
}

/** A faixa mais estreita com que passam `n` em todo o lado (o inverso de sweepsEverywhere). */
const swathForSweeps = (n, spacingM) =>
  Math.max(n * spacingM - GAP_MIN_WIDTH_M, (n * spacingM) / (1 + SWEEP_TOL_FRAC))

/**
 * A densidade com `minimum` medido sobre o relevo: `range`, [menor, maior] em
 * pts/m², com a faixa mais estreita e a mais larga (`swathM`, lidarCoverage).
 * Numa faixa mais larga cada passagem rende menos, mas numa mais estreita pode
 * faltar uma: entre as duas procuram-se também as larguras em que o número de
 * passagens muda. `fewer`: as faixas que passam no pior sítio (`n`) e as da altura
 * pedida, ou do melhor sítio (`of`), quando são menos. Onde a sobreposição desce de 20 %
 * o mínimo não se sabe. A média não entra: fica a da altura pedida. Sem faixas medidas, a
 * nominal.
 * @param {any} nominal lidarPointDensity
 * @param {{prr: any, speed: any, swathM: number[]|null, spacingM: any, passes?: number,
 *   minimumShare?: any, runs?: LineRun[][]|null}} o os dados de `nominal`, com as duas
 *   faixas em `swathM`
 */
export function lidarDensityOverTerrain(nominal, { swathM, ...o }) {
  if (nominal?.minimumWhy === 'profile' || !(swathM?.[0] > 0)) return nominal
  const at = (m) => lidarPointDensity({ ...o, swathM: m })
  const found = [at(swathM[0]), at(swathM[1])]
  if (found.some((d) => d?.minimum == null))
    return { ...nominal, minimum: null, minimumWhy: nominal.minimumWhy ?? 'terrain', sweeps: null }
  const to = sweepsEverywhere(swathM[1], o.spacingM)
  for (let n = sweepsEverywhere(swathM[0], o.spacingM) + 1; n <= to; n++) {
    // aqui passam n faixas; um nada mais estreita, n − 1
    const m = swathForSweeps(n, o.spacingM)
    found.push(at(m), at(m * (1 - 1e-7)))
  }
  const values = found.map((d) => d.minimum)
  const sweeps = found.map((d) => d.sweeps)
  const [n, of] = [Math.min(...sweeps), Math.max(nominal.sweeps ?? 0, ...sweeps)]
  return {
    ...nominal,
    range: [Math.min(...values), Math.max(...values)],
    fewer: n < of ? { n, of } : null,
  }
}

/**
 * Quantas vezes o LiDAR passa sobre a área: a dupla grelha são duas, e a
 * passagem nadir é uma terceira igual à primeira — o feixe aponta sempre a
 * pique, e o que ela dá são mais pontos.
 */
export const lidarPasses = (params) => (params?.crosshatch ? (params.includeNadir ? 3 : 2) : 1)

/** Distância entre disparos a partir da pegada longitudinal e da sobreposição frontal. */
export function photoInterval(footprintAlong, frontOverlapPct) {
  if (footprintAlong == null) return null
  return footprintAlong * (1 - frontOverlapPct / 100)
}

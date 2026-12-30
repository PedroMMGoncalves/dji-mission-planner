/**
 * O grupo «Qualidade» do painel de métricas, por separador: o GSD (com o
 * intervalo da incerteza só na área), a pegada, o espaçamento, o intervalo
 * de disparo, a velocidade e a densidade LiDAR do modo aberto — nunca os da
 * grelha da área noutro separador. O corredor tem tudo à sua altura, com o
 * gimbal nadir; o circular só o GSD à inclinação do gimbal e a corda entre
 * fotos ao longo do círculo; a face e a órbita têm o GSD no próprio plano
 * (stats.gsdCm) e nenhuma das outras. Lógica pura.
 */
import { computeFootprint, computeGSD, lineSpacing } from '../utils/geo.js'
import { corridorDensity } from './lidarDensity.js'

/**
 * @typedef {object} QualityStats
 * @property {number|null} gsd cm/px ao centro da imagem (null sem câmara)
 * @property {number|null} gsdOblique o das passagens oblíquas, quando `gsd` é o da passagem nadir
 * @property {number} gimbalPitch inclinação a que o GSD está calculado
 * @property {any|null} uncertainty intervalos [pior, melhor] (só na área)
 * @property {{across: number, along: number|null}|null} footprint pegada no solo
 * @property {number|null} spacing espaçamento entre faixas ou passagens (m)
 * @property {number|null} interval intervalo de disparo (m)
 * @property {number|null} intervalS segundos do disparo por tempo (só na área)
 * @property {boolean} intervalLimited o intervalo é o que a câmara dá, e não o pedido
 *   (photoPace.js)
 * @property {boolean} intervalManual intervalo escrito pelo piloto (só na área)
 * @property {string|null} triggerMode 'distance' | 'time' | 'waypoint'
 * @property {number|null} speed m/s
 * @property {any|null} pointDensity densidade LiDAR (lidarPointDensity)
 */

/** Nenhuma métrica de qualidade própria: a face e a órbita (o GSD vem do plano). */
const NONE = Object.freeze({
  gsd: null,
  gsdOblique: null,
  gimbalPitch: -90,
  uncertainty: null,
  footprint: null,
  spacing: null,
  interval: null,
  intervalS: null,
  intervalManual: false,
  intervalLimited: false,
  triggerMode: null,
  speed: null,
  pointDensity: null,
})

/**
 * @param {string} missionMode separador aberto
 * @param {object} c
 * @param {{gsd?: number|null, gsdOblique?: number|null, gsdPitch?: number, uncertainty?: any, footprint?: any,
 *   spacing?: number|null, intervalS?: number|null, intervalManual?: boolean,
 *   pace?: import('./photoPace.js').PhotoPace|null, triggerMode?: string|null, speed?: number|null,
 *   pointDensity?: any, photoCount?: any}} c.area as métricas da grelha da área (useAreaParams), tal como
 *   estavam, com os intervalos da incerteza (usePreflight)
 * @param {any} c.sensor sensor resolvido (resolveSensor)
 * @param {any} [c.payload] payload activo com a afinação (withAcquisition), para a densidade LiDAR
 * @param {{altitude: number, sideOverlap: number, photoStepM: number|null,
 *   photoLimited?: boolean, byPoint?: boolean}|null} [c.corridorFlight]
 *   altura, sobreposição lateral e intervalo que o corredor usa (useCorridorMission)
 * @param {number|null} [c.corridorSpeed]
 * @param {any} [c.corridorStats] as stats do plano do corredor (null sem plano): as passagens que tem
 * @param {{altitude: number}|null} [c.circularFlight] altura que o circular usa
 * @param {number} [c.circularPitch] inclinação do gimbal do circular
 * @param {any} [c.circularStats] stats do plano circular (gsdCm, gimbalPitch, chordM)
 * @param {any} [c.circularPace] o passo entre fotos no círculo (photoPace)
 * @param {number|null} [c.circularSpeed]
 * @returns {QualityStats}
 */
export function qualityStatsFor(
  missionMode,
  {
    area,
    sensor,
    payload = null,
    corridorFlight = null,
    corridorSpeed = null,
    corridorStats = null,
    circularFlight = null,
    circularPitch = -45,
    circularStats = null,
    circularPace = null,
    circularSpeed = null,
  },
) {
  if (missionMode === 'area') {
    const lapse = area.photoCount?.everyS > 0 ? area.photoCount : null
    return {
      gsd: area.gsd ?? null,
      gsdOblique: area.gsdOblique ?? null,
      gimbalPitch: area.gsdPitch ?? -90,
      uncertainty: area.uncertainty ?? null,
      footprint: area.footprint ?? null,
      spacing: area.spacing ?? null,
      // o que a câmara dá: com o pedido, um aviso de 0,3 s ao lado de 85 %
      interval: area.pace?.stepM ?? (lapse ? lapse.everyS * lapse.speed : null),
      // (as fotos RGB da L3 vão por tempo, com os segundos do ficheiro)
      intervalS: lapse
        ? lapse.everyS
        : area.pace?.limited
          ? area.pace.stepM / area.speed
          : (area.intervalS ?? null),
      intervalManual: !lapse && Boolean(area.intervalManual),
      intervalLimited: Boolean(area.pace?.limited),
      triggerMode: lapse ? 'time' : (area.triggerMode ?? null),
      speed: area.speed ?? null,
      pointDensity: area.pointDensity ?? null,
    }
  }
  if (missionMode === 'corridor' && corridorFlight && sensor) {
    // as mesmas contas de generateCorridorPlan: pegada à altura do corredor,
    // espaçamento pela sobreposição lateral dele; o disparo é por
    // distância ou por waypoint, ao intervalo automático (null com LiDAR: não há disparo)
    const altitude = corridorFlight.altitude
    const footprint = computeFootprint(sensor, altitude)
    const spacing = lineSpacing(footprint.across, corridorFlight.sideOverlap)
    const lidar = sensor.type === 'lidar'
    return {
      gsd: computeGSD(sensor, altitude, -90),
      gsdOblique: null,
      gimbalPitch: -90,
      uncertainty: null,
      footprint,
      spacing,
      interval: lidar ? null : (corridorFlight.photoStepM ?? null),
      intervalS: null,
      intervalManual: false,
      intervalLimited: Boolean(corridorFlight.photoLimited),
      triggerMode: corridorFlight.byPoint ? 'waypoint' : 'distance',
      speed: corridorSpeed,
      pointDensity:
        lidar && payload?.maxPrr
          ? corridorDensity({
              payload,
              speed: corridorSpeed,
              acrossM: footprint.across,
              spacingM: spacing,
              stats: corridorStats,
            })
          : null,
    }
  }
  if (missionMode === 'circular' && sensor) {
    // o GSD do plano (à inclinação do gimbal, no eixo óptico) e a corda
    // entre fotos ao longo do círculo, que é o que o obturador acompanha;
    // sem plano ainda, o GSD à altura e à inclinação pedidas
    const camera = sensor.type === 'camera'
    const pitch = circularStats?.gimbalPitch ?? Math.round(circularPitch)
    const gsd = circularStats
      ? (circularStats.gsdCm ?? null)
      : circularFlight
        ? computeGSD(sensor, circularFlight.altitude, pitch)
        : null
    return {
      ...NONE,
      gsd: camera ? gsd : null,
      gimbalPitch: pitch,
      interval: camera ? (circularPace?.stepM ?? circularStats?.chordM ?? null) : null,
      intervalLimited: Boolean(circularPace?.limited),
      // uma foto por waypoint: a corda entre pontos não se corta à décima, como o intervalo
      triggerMode: 'waypoint',
      speed: circularSpeed,
    }
  }
  return NONE
}

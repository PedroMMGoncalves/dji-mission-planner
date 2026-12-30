/**
 * A face e a órbita: das configurações ao plano e aos parâmetros do KMZ. O painel
 * (useFaceMission, useOrbitMission) e a conta dos voos feitos (modeFlights.js) usam as
 * mesmas. Lógica pura.
 */
import * as turf from '@turf/turf'
import { generateFacePlan } from '../utils/faceMode.js'
import { nearestBase } from './bases.js'
import { faceExportParams, orbitExportParams } from './exportParams.js'
import { shotPitches } from './gimbal.js'
import { pacedOrbit } from './modePace.js'
import { planForTakeoff } from './takeoffRef.js'

/** Várias inclinações: as escritas ou as por omissão, no intervalo do gimbal. */
const shotsOf = (config, wpml) =>
  config.capture === 'multi' ? shotPitches(config.multiPitches, wpml?.gimbalPitchRange) : null

/** O plano da face; null sem o pé dela ou sem câmara. */
export function facePlanOf(config, { sensor, wpml }) {
  if (!config.baseline || sensor.type !== 'camera') return null
  return generateFacePlan(config.baseline, {
    sensor,
    faceHeightM: config.heightM,
    standoffM: config.standoffM,
    side: config.side,
    verticalOverlapPct: config.verticalOverlapPct,
    horizontalOverlapPct: config.horizontalOverlapPct,
    gimbalPitch: config.gimbalPitch,
    // a velocidade é um parâmetro explícito da fachada — o tempo estimado
    // usa exactamente o valor que a exportação escreve
    speed: config.speedMS,
    extendEnds: config.extendEnds,
    hoverS: config.hoverS,
    shots: shotsOf(config, wpml),
  })
}

/** Os parâmetros do KMZ da face, com a descolagem dada (takeoffReference); null sem plano. */
export function faceParamsOf(plan, config, { takeoff = null, bases, ...o }) {
  if (!plan || plan.error) return null
  return faceExportParams(
    /** @type {any} */ ({
      ...o,
      plan: planForTakeoff(plan, takeoff),
      speed: config.speedMS,
      gimbalPitch: config.gimbalPitch,
      from: { bases, base: takeoff?.base },
    }),
  )
}

/**
 * O rumo do POI para a base mais próxima, onde a órbita começa (M2-E13): com a aproximação
 * «safely» (sobe e segue a direito até ao 1.º waypoint), começar sempre a norte punha a
 * perna de aproximação a atravessar um alvo alto quando a base está a sul. Sem base, a norte.
 */
export function orbitStartDeg(poi, bases) {
  const base = poi ? nearestBase(bases, [poi]) : null
  if (!base?.point) return 0
  return ((Math.round(turf.bearing(poi, base.point)) % 360) + 360) % 360
}

/** O plano da órbita à velocidade que a câmara acompanha (pacedOrbit); null sem POI. */
export function orbitPacedOf(config, { sensor, wpml, payload, minSpeed, startBearingDeg }) {
  if (!config.poi) return null
  const opts = {
    sensor: sensor.type === 'camera' ? sensor : null,
    radiusM: config.radiusM,
    levels: {
      count: config.levelCount,
      startM: config.levelStartM,
      stepM: config.levelStepM,
    },
    horizontalOverlapPct: config.horizontalOverlapPct,
    poiHeightM: config.poiHeightM,
    clockwise: config.clockwise,
    speed: config.speedMS,
    capture: config.capture,
    shots: shotsOf(config, wpml),
    hoverS: config.hoverS,
    startBearingDeg,
  }
  return pacedOrbit(config.poi, opts, { payload, minSpeed })
}

/** Os parâmetros do KMZ da órbita; `several`: um ficheiro por nível, da mesma base. */
export const orbitParamsOf = (plan, { takeoff = null, several = false, bases, ...o }) =>
  orbitExportParams(
    /** @type {any} */ ({
      ...o,
      plan: planForTakeoff(plan, takeoff),
      from: { bases, base: takeoff?.base, several },
    }),
  )

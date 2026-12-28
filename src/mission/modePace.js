/**
 * O corredor, o circular e a órbita à velocidade que a câmara acompanha
 * (cameraSpeed, photoPace.js), a partir da escrita: a velocidade que se voa, o passo
 * entre fotos a ela e, no circular e na órbita, o plano. A da área é areaFlight
 * (areaPipeline/options.js). Lógica pura.
 */
import { circlePhotoSpacingM, generateCircularPlan } from '../utils/circular.js'
import { triggerParamValue } from '../utils/exporters.js'
import { generateOrbitPlan } from '../utils/orbit.js'
import { cameraPace, cameraSpeed, withPhotoPace } from './photoPace.js'

/** @typedef {{payload: any, minSpeed?: number}} Camera `minSpeed`: a da aeronave (m/s) */

/**
 * @param {{intervalM: number|null, alongM: number|null, speed: number, sensorType: string,
 *   byPoint?: boolean, stops?: boolean} & Camera} o `intervalM`: o da sobreposição frontal;
 *   `byPoint`: uma foto por waypoint; `stops`: a parar em todos
 */
export function pacedCorridor({
  intervalM,
  alongM,
  speed: asked,
  sensorType,
  byPoint = false,
  stops = false,
  payload,
  minSpeed,
}) {
  if (sensorType !== 'camera') return { speed: asked, pace: null }
  // por distância, o ficheiro leva o intervalo à décima
  const askedM = byPoint || !intervalM ? intervalM : triggerParamValue(intervalM)
  const speed = cameraSpeed({ askedM, speed: asked, payload, minSpeed, stops })
  return { speed, pace: cameraPace({ askedM, speed, askedSpeed: asked, payload, alongM, stops }) }
}

/**
 * Um plano com uma foto em cada ponto da volta: os pontos não dependem da velocidade, só
 * o tempo, e por isso o passo sai do plano à velocidade escrita.
 * @param {(speed: number) => any} planAt
 * @param {(plan: any) => number|null} stepOf os metros entre fotos; null sem elas
 * @param {number} asked
 * @param {Camera} camera
 */
function pacedPlan(planAt, stepOf, asked, { payload, minSpeed }) {
  const plan = planAt(asked)
  const askedM = plan && !plan.error ? stepOf(plan) : null
  if (!(askedM > 0)) return { speed: asked, pace: null, plan }
  const speed = cameraSpeed({ askedM, speed: asked, payload, minSpeed })
  const pace = cameraPace({ askedM, speed, askedSpeed: asked, payload })
  return { speed, pace, plan: withPhotoPace(speed === asked ? plan : planAt(speed), pace) }
}

/**
 * @param {number[][]} ring
 * @param {any} opts os de generateCircularPlan, com a velocidade escrita
 * @param {Camera} camera
 */
export const pacedCircular = (ring, opts, camera) =>
  pacedPlan(
    (speed) => generateCircularPlan(ring, { ...opts, speed }),
    // ao longo do círculo (a corda entre pontos), e não o intervalo das linhas da área
    (plan) => (opts.sensor?.type === 'camera' ? circlePhotoSpacingM(plan.stats) : null),
    opts.speed,
    camera,
  )

/**
 * Com várias inclinações a aeronave pára em cada ponto, e em vídeo não há fotos (M2-E6).
 * @param {number[]} poi
 * @param {any} opts os de generateOrbitPlan, com a velocidade escrita
 * @param {Camera} camera
 */
export const pacedOrbit = (poi, opts, camera) =>
  pacedPlan(
    (speed) => generateOrbitPlan(poi, { ...opts, speed }),
    ({ stats: s }) =>
      opts.sensor?.type === 'camera' && s.capture === 'photo' && s.pointsPerOrbit > 0
        ? 2 * s.radiusM * Math.sin(Math.PI / s.pointsPerOrbit)
        : null,
    opts.speed,
    camera,
  )

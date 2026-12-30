/**
 * O que a câmara consegue: entre duas fotos tem de passar o intervalo mínimo
 * dela (`minTriggerS`). Quando o plano pede mais, voa-se mais devagar
 * (`cameraSpeed`): a velocidade escrita fica como está, e a que se voa, que vai
 * para o ficheiro e para todas as contas, é a que a câmara acompanha.
 *
 * Só fica acima do que ela dá quando nem a velocidade mínima da aeronave chega,
 * ou quando não se sabe o intervalo da câmara (a «Personalizada»). Aí as fotos
 * saem de `minS · v` em `minS · v` metros, por mais curto que seja o intervalo do
 * ficheiro: o que se mostra — intervalo, sobreposição, número de fotos — é o que
 * se obtém, com um aviso. Uma aeronave que pára em cada foto tem o tempo que for
 * preciso. Lógica pura.
 */
import { shortDistM } from '../utils/geo/distance.js'
import { fileNumber } from '../utils/units.js'
import { DEFAULT_MIN_TRIGGER_S } from './limits/exporting.js'

/** O intervalo mínimo entre fotos de um payload (s). */
export const minTriggerOf = (payload) => payload?.minTriggerS ?? DEFAULT_MIN_TRIGGER_S

/** O intervalo mínimo da câmara é conhecido, e a velocidade pode segui-lo. */
const knowsTrigger = (payload) => payload?.minTriggerS > 0

/**
 * A velocidade a que se voa (m/s): a pedida ou, se a câmara não a acompanha, a maior
 * que acompanha, por defeito à décima e nunca abaixo da mínima.
 * @param {{askedM: number|null|undefined, speed: number, payload: any, minSpeed?: number,
 *   stops?: boolean, timed?: boolean}} o `askedM`: os metros entre fotos que se querem;
 *   `stops`: pára em cada foto; `timed`: disparo por tempo, que o ficheiro leva em
 *   segundos por defeito à décima (1,25 s de mínimo pedem 1,3 s)
 * @returns {number}
 */
export function cameraSpeed({
  askedM,
  speed,
  payload,
  minSpeed = 1,
  stops = false,
  timed = false,
}) {
  if (stops || !knowsTrigger(payload) || !(askedM > 0) || !(speed > 0)) return speed
  const needS = timed ? Math.ceil(payload.minTriggerS * 10 - 1e-9) / 10 : payload.minTriggerS
  if (askedM / speed >= needS - 1e-9) return speed
  const kept = Math.floor((askedM / needS) * 10 + 1e-10) / 10
  return Math.min(speed, Math.max(minSpeed, kept))
}

/**
 * @typedef {{speed: number, asked: number, minS: number}} SpeedLowered a velocidade que se
 *   voa, a pedida, e o intervalo da câmara que a baixou
 */
/**
 * @typedef {object} PhotoPace
 * @property {number} askedM o passo entre fotos que o ficheiro pede (m)
 * @property {number} stepM o que a câmara dá (m)
 * @property {number} minStepM o menor passo que a câmara acompanha a esta velocidade (m); 0
 *   se a aeronave pára em cada foto
 * @property {boolean} limited manda a câmara, e não o ficheiro
 * @property {number} share a parte das fotos pedidas que sai (1 sem limite)
 * @property {number|null} overlapPct sobreposição frontal que resulta, com a pegada dada
 * @property {SpeedLowered|null} lowered a velocidade baixou, e chegou para a câmara acompanhar
 * @property {{actualS: number, minS: number, maxSpeed: number, speed: number, stepM: number,
 *   overlapPct: number|null, atMin: boolean}|null} warn o aviso: com `atMin` já se voa à
 *   velocidade mínima; sem ele, as duas saídas são a velocidade máxima para o que se pediu,
 *   ou o que se obtém a esta
 */

/**
 * @param {{askedM: number|null|undefined, speed: number, minS: number, alongM?: number|null,
 *   stops?: boolean, askedSpeed?: number, atMin?: boolean}} o `alongM`: a pegada ao longo da
 *   rota; `stops`: a aeronave pára em cada ponto de foto; `askedSpeed`: a velocidade
 *   escrita, se `speed` já é a que a câmara deixa; `atMin`: abaixo de `speed` não se voa
 * @returns {PhotoPace|null} null sem disparo
 */
export function photoPace({
  askedM,
  speed,
  minS,
  alongM = null,
  stops = false,
  askedSpeed = speed,
  atMin = false,
}) {
  if (!(askedM > 0)) return null
  const actualS = speed > 0 ? askedM / speed : Infinity
  const limited = !stops && actualS < minS - 1e-9
  const stepM = limited ? minS * speed : askedM
  const overlapPct = alongM > 0 ? Math.max(0, 100 * (1 - stepM / alongM)) : null
  return {
    askedM,
    stepM,
    minStepM: stops || !(speed > 0) ? 0 : minS * speed,
    limited,
    share: askedM / stepM,
    overlapPct,
    lowered: !limited && speed < askedSpeed ? { speed, asked: askedSpeed, minS } : null,
    warn: limited
      ? {
          actualS,
          minS,
          // por defeito à décima: a velocidade que se propõe já não avisa
          maxSpeed: Math.floor((askedM / minS) * 10 + 1e-6) / 10,
          speed,
          stepM,
          overlapPct,
          atMin,
        }
      : null,
  }
}

/**
 * photoPace com a câmara de um payload, à velocidade que cameraSpeed deu: se ainda
 * assim manda a câmara, é porque já se voa à mínima.
 * @param {{askedM: number|null|undefined, speed: number, askedSpeed?: number, payload: any,
 *   alongM?: number|null, stops?: boolean}} o
 */
export const cameraPace = ({ payload, ...o }) =>
  photoPace({ ...o, minS: minTriggerOf(payload), atMin: knowsTrigger(payload) })

/**
 * Os valores do aviso do intervalo como se escrevem, no painel e no preflight.
 * @param {NonNullable<PhotoPace['warn']>} w
 */
export const paceText = (w) => ({
  s: w.actualS.toFixed(2),
  min: w.minS.toFixed(1),
  vmax: String(fileNumber(w.maxSpeed)),
  v: String(fileNumber(w.speed)),
  m: w.stepM.toFixed(1),
  pct: w.overlapPct == null ? '' : String(Math.round(w.overlapPct)),
})

/**
 * Os da velocidade que baixou.
 * @param {SpeedLowered} l
 */
export const loweredText = (l) => ({
  v: String(fileNumber(l.speed)),
  asked: String(fileNumber(l.asked)),
  min: l.minS.toFixed(1),
})

/** As fotografias de cada linha, com uma por waypoint. */
function* linePhotos(/** @type {any} */ plan) {
  let at = 0
  for (const count of plan.perLine) {
    const from = at
    at += count
    yield plan.waypoints
      .slice(from, at)
      .filter((_, k) => plan.perWaypoint[from + k]?.actions?.includes('takePhoto'))
  }
}

/**
 * O passo entre fotografias que se voa com uma por waypoint: cada linha divide-se em passos
 * iguais, que não passam do intervalo pedido mas ficam mais curtos do que ele.
 * @param {any[]} plans o plano, ou os voos em que se dividiu
 * @returns {{minM: number, maxM: number}|null} o menor e o maior, dentro de cada linha; null
 *   sem pontos de fotografia
 */
export function flownPhotoSteps(plans) {
  let [minM, maxM] = [Infinity, 0]
  for (const plan of plans) {
    if (!plan?.perLine || !plan.perWaypoint) continue
    for (const photos of linePhotos(plan))
      for (let i = 1; i < photos.length; i++) {
        const m = shortDistM(photos[i - 1], photos[i])
        minM = Math.min(minM, m)
        maxM = Math.max(maxM, m)
      }
  }
  return maxM > 0 ? { minM, maxM } : null
}

/**
 * As linhas de uma foto por waypoint onde duas fotografias seguidas ficam mais perto do que
 * a câmara acompanha: linhas curtas com uma zona a não sobrevoar em cada ponta, de que as
 * fotografias não podem passar (photoPass). Medido nos pontos que se voam.
 * @param {any} plan
 * @param {number} [minStepM] o menor passo que a câmara acompanha; 0 se a aeronave pára
 * @returns {{n: number, stepM: number}|null} quantas, e o menor passo delas
 */
export function tightPhotoLines(plan, minStepM = 0) {
  if (!(minStepM > 0) || !plan?.perLine || !plan.perWaypoint) return null
  let [n, stepM] = [0, Infinity]
  for (const photos of linePhotos(plan)) {
    const least = Math.min(...photos.slice(1).map((p, i) => shortDistM(photos[i], p)))
    // (um centímetro é das contas)
    if (!(least < minStepM - 0.01)) continue
    n += 1
    stepM = Math.min(stepM, least)
  }
  return n ? { n, stepM } : null
}

/**
 * Um plano com uma foto por ponto (órbita, circular), com as fotos que saem.
 * @template {any} T
 * @param {T} plan
 * @param {PhotoPace|null} pace
 * @returns {T}
 */
export function withPhotoPace(plan, pace) {
  const p = /** @type {any} */ (plan)
  if (!pace?.limited || !p || p.error || !(p.stats?.photoCount > 0)) return plan
  return {
    ...p,
    stats: { ...p.stats, photoCount: Math.ceil(p.stats.photoCount * pace.share - 1e-9) },
  }
}

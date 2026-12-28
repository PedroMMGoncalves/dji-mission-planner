/**
 * O que a câmara consegue: entre duas fotos tem de passar o intervalo mínimo
 * dela (`minTriggerS`), e a voar mais depressa do que ele deixa as fotos saem
 * de `minS · v` em `minS · v` metros, por mais curto que seja o intervalo do
 * ficheiro. O ficheiro leva o que se pediu; o que se mostra — intervalo,
 * sobreposição, número de fotos, espaço no cartão — é o que se obtém. Uma
 * aeronave que pára em cada foto tem o tempo que for preciso. Lógica pura.
 */
import { DEFAULT_MIN_TRIGGER_S } from './limits/exporting.js'

/** O intervalo mínimo entre fotos de um payload (s). */
export const minTriggerOf = (payload) => payload?.minTriggerS ?? DEFAULT_MIN_TRIGGER_S

/**
 * @typedef {object} PhotoPace
 * @property {number} askedM o passo entre fotos que o ficheiro pede (m)
 * @property {number} stepM o que a câmara dá (m)
 * @property {boolean} limited manda a câmara, e não o ficheiro
 * @property {number} share a parte das fotos pedidas que sai (1 sem limite)
 * @property {number|null} overlapPct sobreposição frontal que resulta, com a pegada dada
 * @property {{actualS: number, minS: number, maxSpeed: number, speed: number, stepM: number,
 *   overlapPct: number|null}|null} warn o aviso, com as duas saídas: a velocidade máxima
 *   para o que se pediu, ou o que se obtém a esta
 */

/**
 * @param {{askedM: number|null|undefined, speed: number, minS: number, alongM?: number|null,
 *   stops?: boolean}} o `alongM`: a pegada ao longo da rota; `stops`: a aeronave pára em
 *   cada ponto de foto
 * @returns {PhotoPace|null} null sem disparo
 */
export function photoPace({ askedM, speed, minS, alongM = null, stops = false }) {
  if (!(askedM > 0)) return null
  const actualS = speed > 0 ? askedM / speed : Infinity
  const limited = !stops && actualS < minS - 1e-9
  const stepM = limited ? minS * speed : askedM
  const overlapPct = alongM > 0 ? Math.max(0, 100 * (1 - stepM / alongM)) : null
  return {
    askedM,
    stepM,
    limited,
    share: askedM / stepM,
    overlapPct,
    warn: limited
      ? {
          actualS,
          minS,
          // por defeito à décima: a velocidade que se propõe já não avisa
          maxSpeed: Math.floor((askedM / minS) * 10 + 1e-6) / 10,
          speed,
          stepM,
          overlapPct,
        }
      : null,
  }
}

/**
 * Os valores do aviso do intervalo como se escrevem, no painel e no preflight.
 * @param {NonNullable<PhotoPace['warn']>} w
 */
export const paceText = (w) => ({
  s: w.actualS.toFixed(2),
  min: w.minS.toFixed(1),
  vmax: w.maxSpeed.toFixed(1),
  v: w.speed.toFixed(1),
  m: w.stepM.toFixed(1),
  pct: w.overlapPct == null ? '' : String(Math.round(w.overlapPct)),
})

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

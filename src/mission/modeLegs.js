/**
 * O que cada ficheiro dos outros modos (corredor, circular, face e órbita) voa entre a base e
 * a rota: de onde descola, a que cota se referem as suas alturas e com que altura nominal sai,
 * que entra na de regresso. É a mesma verificação dos voos da área (transitLegs.js), ficheiro
 * a ficheiro. Lógica pura.
 */
import { orbitLevelsToBlocks } from '../utils/orbit.js'
import { planForTakeoff } from './takeoffRef.js'

/**
 * @typedef {import('./transitLegs.js').TransitLeg} TransitLeg
 * @typedef {Omit<TransitLeg, 'basePoint'|'refElev'> & {basePoint: number[]|null,
 *   refElev: number|null}} ModeFile `basePoint`: null quando não se sabe de onde se descola;
 *   `refElev`: null sem relevo
 */

const isBase = (ref) => ref?.mode === 'base' && !ref.error && Number.isFinite(ref.refElev)

/** A altura nominal que a face e a órbita escrevem: a da passagem ou do nível mais alto. */
const topHeightM = (plan) => {
  const heights = plan?.stats?.heights
  return Array.isArray(heights) && heights.length ? Math.round(heights[heights.length - 1]) : 0
}

/**
 * Os ficheiros que o separador exporta. Na face e na órbita só há base com a descolagem numa
 * delas: no chão do alvo, as alturas contam-se dali e não se sabe de onde a aeronave vem.
 * @param {string} mode
 * @param {{view3d: {waypoints: number[][], refElev: number|null}|null, corridorFlights?: any[]|null,
 *   corridorBase?: any, corridorReference?: any, corridorAltitudeM?: number,
 *   circularBlocks?: any[]|null, circularBase?: any, circularReference?: any,
 *   circularAltitudeM?: number, plan?: any, takeoff?: any}} o `view3d`: a rota que se exporta
 *   (activeRoute); `plan` e `takeoff`: os da face ou da órbita (takeoffReference)
 * @returns {ModeFile[]}
 */
export function modeFiles(mode, o) {
  const { view3d } = o
  if (!view3d?.waypoints?.length) return []
  if (mode === 'corridor' && o.corridorFlights?.length) {
    const altitudeM = o.corridorAltitudeM ?? 0
    return o.corridorFlights
      .filter((f) => f.route?.waypoints?.length)
      .map((f) => ({
        flight: f.label,
        basePoint: f.base?.point ?? null,
        baseOutside: Boolean(f.reference?.baseOutside),
        refElev: f.reference?.elev ?? null,
        altitudeM,
        waypoints: f.route.waypoints.map(([lon, lat, h]) => [lon, lat, h ?? altitudeM]),
      }))
  }
  const whole = { flight: null, refElev: view3d.refElev, waypoints: view3d.waypoints }
  if (mode === 'corridor')
    return [
      {
        ...whole,
        basePoint: o.corridorBase?.point ?? null,
        baseOutside: Boolean(o.corridorReference?.baseOutside),
        altitudeM: o.corridorAltitudeM ?? 0,
      },
    ]
  if (mode === 'circular') {
    const own = {
      refElev: view3d.refElev,
      basePoint: o.circularBase?.point ?? null,
      baseOutside: Boolean(o.circularReference?.baseOutside),
      altitudeM: Math.round(o.circularAltitudeM ?? 0),
    }
    // a rota inteira num só KMZ tem a ida do primeiro bloco e a volta do último
    return o.circularBlocks?.length > 1
      ? o.circularBlocks.map((b, i) => ({ ...own, flight: String(i + 1), waypoints: b.waypoints }))
      : [{ ...whole, ...own }]
  }
  if (mode !== 'face' && mode !== 'orbit') return []
  return [
    {
      ...whole,
      basePoint: isBase(o.takeoff) ? (o.takeoff.base?.point ?? null) : null,
      altitudeM: topHeightM(planForTakeoff(o.plan, o.takeoff)),
    },
  ]
}

/**
 * Os que se podem verificar contra o relevo: com base e com a cota de referência.
 * @param {ModeFile[]} files
 * @returns {TransitLeg[]}
 */
export const filesFromBase = (files) =>
  /** @type {TransitLeg[]} */ (files.filter((f) => f.basePoint && Number.isFinite(f.refElev)))

/**
 * Os ficheiros de «Um KMZ por nível» da órbita, com a base de descolagem escolhida. Cada
 * nível acaba antes do ponto em que começou: a volta não é a da órbita inteira.
 * @param {any} plan a órbita, com as alturas acima do chão do alvo
 * @param {any} takeoff takeoffReference
 * @returns {TransitLeg[]} vazio sem base, em vídeo ou com um só nível
 */
export function orbitLevelLegs(plan, takeoff) {
  if (!plan || plan.error || plan.stats?.capture === 'video' || !(plan.perLevel?.length > 1))
    return []
  if (!isBase(takeoff) || !takeoff.base?.point) return []
  const flown = planForTakeoff(plan, takeoff)
  return orbitLevelsToBlocks(flown).map((b) => ({
    flight: String(b.id),
    basePoint: takeoff.base.point,
    refElev: takeoff.refElev,
    altitudeM: topHeightM(flown),
    waypoints: b.waypoints,
  }))
}

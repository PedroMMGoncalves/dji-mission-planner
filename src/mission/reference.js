/**
 * Cota de referência das alturas relativas.
 *
 * O WPML exporta alturas relativas ao ponto de descolagem; para o perfil de
 * elevação, a vista 3D, a folga ao solo E as alturas do seguimento de
 * terreno é preciso assumir a cota desse ponto. A cadeia é:
 *
 *   base marcada com relevo → cota MÍNIMA do relevo debaixo da rota → nenhuma
 *
 * A mínima, e não a máxima nem o primeiro waypoint, porque a altura real
 * acima do solo em cada ponto é
 *   AGL real = AGL planeado + (cota real da descolagem − cota assumida)
 * e, descolando em qualquer ponto da área, a cota real é ≥ mínima: o termo
 * é ≥ 0 e o drone voa mais alto do que o planeado, nunca mais baixo. O
 * primeiro waypoint não tem essa propriedade (descolar num vale abaixo dele
 * punha a rota mais baixa do que a verificação de folga dizia), e 0 m —
 * o que acontecia com a base fora do relevo — punha o voo debaixo da terra.
 *
 * A conservadora paga em GSD quando a descolagem é acima da mínima; é a
 * base marcada que recupera a precisão, e o preflight lembra-o quando o
 * desnível da área torna a diferença relevante.
 */
import { terrainRangeAlong } from './clearance.js'
import { computeTakeoffZone } from './takeoffZones.js'

/**
 * Zona de descolagem de uma base de referência das rotas únicas (corredor,
 * circular), com o raio e o desnível do equipamento (`zoneConfig`) e o raio
 * próprio da base quando o tem; null sem relevo, sem base ou com a base fora
 * do relevo.
 * @param {number[]|null|undefined} basePoint
 * @param {{elevationAt?: ((lon: number, lat: number) => number|null)|null,
 *   zoneConfig?: {radiusM: number, maxReliefM: number}|null, baseRadiusM?: number|null}} opts
 * @returns {import('./takeoffZones.js').TakeoffZone|null}
 */
export function baseZoneFor(basePoint, { elevationAt, zoneConfig = null, baseRadiusM = null }) {
  if (!zoneConfig || typeof elevationAt !== 'function') return null
  if (!Array.isArray(basePoint) || !Number.isFinite(basePoint[0]) || !Number.isFinite(basePoint[1]))
    return null
  const z = computeTakeoffZone(basePoint, {
    elevationAt,
    radiusM: Number.isFinite(baseRadiusM) && baseRadiusM > 0 ? baseRadiusM : zoneConfig.radiusM,
    maxReliefM: zoneConfig.maxReliefM,
  })
  return z && !('error' in z) ? z : null
}

/**
 * Cota de referência das alturas relativas e o relevo sob a rota. `zone` é a
 * zona da base (baseZoneFor) quando a rota descola de uma base com cota
 * própria — juntada pelos hooks de corredor e circular, não aqui.
 * @typedef {{elev: number|null, source: 'base'|'area-min'|null, baseOutside: boolean,
 *   terrainMin: number|null, terrainMax: number|null, reliefM: number|null, zone?: any}} Reference
 */

/**
 * A cota comum da missão de área (useAreaMission e planFromProject): com voos
 * por base, a mais baixa das deles (cada voo tem a sua, `blockRefs`); numa rota
 * única, a da zona da base de referência; senão a mínima da área, também com um
 * voo de calibração que tem a sua cota (`common` a null).
 *
 * Com voos (`blocks`), a mínima é a do relevo debaixo da rota de cada um: a ligação do fim de
 * um ao princípio do seguinte, na rota composta, ninguém a voa, e um vale ali mudava a altura
 * de todos.
 * @param {{elevationAt?: ((lon: number, lat: number) => number|null)|null,
 *   waypoints: number[][]|null, blocks?: {waypoints: number[][]}[]|null, blockRefs?: {common: number|null}|null,
 *   refBase?: {id: string, point: number[]}|null, zones?: Record<string, any>}} args
 * @returns {(Omit<Reference, 'source'> & {source: Reference['source']|'bases'})|null}
 */
export function areaReference({
  elevationAt,
  waypoints: route,
  blocks = null,
  blockRefs = null,
  refBase = null,
  zones = {},
}) {
  if (typeof elevationAt !== 'function' || !route?.length) return null
  const { waypoints, breaks } = blocks?.length ? flownParts(blocks) : { waypoints: route }
  const area = referenceElevation({ elevationAt, basePoint: null, waypoints, breaks })
  if (blockRefs?.common != null)
    return { ...area, elev: blockRefs.common, source: 'bases', baseOutside: false }
  if (!refBase) return area
  const z = zones[refBase.id]
  if (z && !z.error)
    return { ...area, elev: z.refElev, source: 'base', baseOutside: false, zone: z }
  // fora do relevo: a mínima da área, e o aviso de sempre
  return referenceElevation({ elevationAt, basePoint: refBase.point, waypoints, breaks })
}

/** Os pontos de todos os voos, e onde começa cada um (forEachRouteSample). */
function flownParts(blocks) {
  const waypoints = []
  const breaks = []
  for (const b of blocks) {
    if (waypoints.length > 0) breaks.push(waypoints.length)
    for (const w of b.waypoints) waypoints.push(w)
  }
  return { waypoints, breaks }
}

/**
 * @param {{elevationAt?: ((lon: number, lat: number) => number|null)|null,
 *   basePoint?: number[]|null, waypoints?: number[][]|null, breaks?: number[]|null}} args
 *   `breaks`: os troços que não se voam (forEachRouteSample)
 * @returns {Reference}
 */
export function referenceElevation({ elevationAt, basePoint, waypoints, breaks = null }) {
  const none = {
    elev: null,
    source: null,
    baseOutside: false,
    terrainMin: null,
    terrainMax: null,
    reliefM: null,
  }
  if (typeof elevationAt !== 'function') return none
  const range = terrainRangeAlong(waypoints ?? [], { elevationAt, breaks })
  const terrain = range
    ? { terrainMin: range.minM, terrainMax: range.maxM, reliefM: range.maxM - range.minM }
    : { terrainMin: null, terrainMax: null, reliefM: null }
  const atBase =
    Array.isArray(basePoint) && Number.isFinite(basePoint[0]) && Number.isFinite(basePoint[1])
      ? elevationAt(basePoint[0], basePoint[1])
      : null
  if (Number.isFinite(atBase))
    return { ...terrain, elev: atBase, source: 'base', baseOutside: false }
  const baseOutside = Array.isArray(basePoint)
  if (range) return { ...terrain, elev: range.minM, source: 'area-min', baseOutside }
  return { ...none, baseOutside }
}

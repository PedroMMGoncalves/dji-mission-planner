/**
 * O relevo debaixo da missão dos pontos de inspecção, que sai num ficheiro seu e não passa
 * pelo preflight: as pernas entre pontos, a ida da base ao primeiro, a volta do último e o
 * regresso a meio, com as contas e os limites dos voos da área (clearance.js,
 * transitLegs.js). As alturas são as que cada ponto leva, acima da base mais próxima deles;
 * sem base, acima da cota mais baixa debaixo da rota. Lógica pura.
 */
import { DEFAULT_TAKEOFF_SECURITY_HEIGHT_M, defaultRthHeightM } from '../utils/exporters.js'
import { inspectionToWaypoints } from '../utils/inspect.js'
import { checkStepM, routeClearance, terrainHolesAlong } from './clearance.js'
import { CLEARANCE_WARN_M } from './limits/preflight.js'
import { CHECK_MAX_SAMPLES, RETURN_MIN_STEP_M } from './limits/terrain.js'
import { baseZoneFor, referenceElevation } from './reference.js'
import { worstReturn, worstTransit } from './transitLegs.js'

/**
 * @typedef {{level: 'block'|'warn', key: string, params: Record<string, any>,
 *   place: 'bases'|'safety'|null}} InspectIssue `place`: o sítio onde se resolve; null quando é
 *   na própria lista de pontos
 */

const round1 = (v) => Math.round(v * 10) / 10

/**
 * @param {any[]} points os da lista, pela ordem de voo
 * @param {{base: any|null, elevationAt: ((lon: number, lat: number) => number|null)|null,
 *   resolutionM?: number|null, zoneConfig?: any, altitudeM?: number, safety?: any}} o
 *   `altitudeM`: a altura nominal do ficheiro, que entra no RTH
 * @returns {InspectIssue[]} os bloqueios primeiro; vazio sem relevo ou com menos de dois pontos
 */
export function inspectRelief(
  points,
  { base, elevationAt, resolutionM = null, zoneConfig = null, altitudeM = 0, safety = null },
) {
  const { waypoints } = inspectionToWaypoints(points)
  if (waypoints.length < 2 || typeof elevationAt !== 'function') return []
  const ref = referenceElevation({ elevationAt, basePoint: base?.point ?? null, waypoints })
  const zone = baseZoneFor(base?.point, { elevationAt, zoneConfig, baseRadiusM: base?.radiusM })
  const refElev = zone?.refElev ?? ref.elev
  if (!Number.isFinite(refElev)) return []
  const stepM = checkStepM(resolutionM)
  const out = []
  const add = (level, key, params, place = null) =>
    out.push({ level, key: `cp.inspect.${key}`, params, place })

  /* ---- as pernas entre pontos ---- */
  const name = (i) => points[i]?.label || String(i + 1)
  const holes = terrainHolesAlong(waypoints, { elevationAt, stepM })
  if (holes?.noData > 0) add('block', 'holes', {}, null)
  const route = routeClearance(waypoints, {
    elevationAt,
    refElev,
    stepM,
    maxSamples: CHECK_MAX_SAMPLES,
  })
  if (route && route.minM < CLEARANCE_WARN_M) {
    const { index } = route.at
    const params = {
      m: round1(Math.abs(route.minM)),
      a: name(Math.max(0, index - 1)),
      b: name(Math.max(1, index)),
    }
    if (route.minM < 0) add('block', 'collision', params)
    else add('warn', 'low', params)
  }
  if (!base?.point) return out.sort(blocksFirst)

  /* ---- a ida, a volta e o regresso a meio ---- */
  const legs = [
    {
      basePoint: base.point,
      refElev,
      flight: null,
      altitudeM,
      baseOutside: ref.baseOutside,
      waypoints,
    },
  ]
  const rthHeightOf = (tecto) =>
    Number.isFinite(safety?.rthHeightM) ? safety.rthHeightM : defaultRthHeightM(tecto)
  const label = base.label ?? ''
  const transit = worstTransit(legs, {
    elevationAt,
    takeOffSecurityHeightM: safety?.takeOffSecurityHeightM ?? DEFAULT_TAKEOFF_SECURITY_HEIGHT_M,
    rthHeightOf,
    stepM,
  })
  if (transit?.noData > 0)
    add(ref.baseOutside ? 'warn' : 'block', 'transitHoles', { base: label }, 'bases')
  if (Number.isFinite(transit?.minM) && transit.minM < CLEARANCE_WARN_M) {
    const back = transit.at.leg === 'back'
    const params = {
      base: label,
      m: round1(Math.abs(transit.minM)),
      h: Math.round(back ? transit.backHeightM : transit.outHeightM),
    }
    // a volta passa à altura de regresso; a ida, à do primeiro ponto ou à de segurança
    const place = back ? 'safety' : 'bases'
    const leg = back ? 'back' : 'out'
    if (transit.minM < 0) add('block', `${leg}Collision`, params, place)
    else add('warn', `${leg}Low`, params, place)
  }
  const back = worstReturn(legs, {
    elevationAt,
    rthHeightOf,
    stepM: Math.max(RETURN_MIN_STEP_M, stepM),
  })
  // calado quando a volta do último ponto já o diz
  const said = transit?.at?.leg === 'back' && transit.minM < CLEARANCE_WARN_M
  if (!said && Number.isFinite(back?.minM) && back.minM < CLEARANCE_WARN_M)
    add(
      'warn',
      back.minM < 0 ? 'returnCollision' : 'returnLow',
      {
        m: round1(Math.abs(back.minM)),
        rth: Math.round(back.rthM),
        need: Math.ceil((back.needM + CLEARANCE_WARN_M) / 5) * 5,
      },
      'safety',
    )
  return out.sort(blocksFirst)
}

const blocksFirst = (a, b) => Number(b.level === 'block') - Number(a.level === 'block')

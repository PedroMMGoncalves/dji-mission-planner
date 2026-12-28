/**
 * Corredor partido em voos: o eixo corta-se em troços de igual comprimento
 * e cada troço é um corredor com o seu plano. As passagens prolongam-se
 * meia pegada nas pontas (M2-E12), pelo que troços vizinhos se sobrepõem
 * uma pegada inteira no corte. O número de troços é o mínimo para cada voo
 * caber no tempo útil da bateria, com 5 % de margem para as subidas do
 * seguimento de terreno. Sem base marcada, a deslocação não entra na conta;
 * com uma ou mais, cada voo cabe com a ida e a volta à sua
 * (corridorFlightsForBases). Lógica pura.
 */
import * as turf from '@turf/turf'
import { generateCorridorPlan } from '../utils/corridor.js'
import { nearestBase } from './bases.js'
import { corridorRouteWithTerrain, planCorridorTerrain } from './corridorTerrain.js'
import { baseZoneFor, referenceElevation } from './reference.js'
import {
  CORRIDOR_BASE_HALVINGS,
  CORRIDOR_SPLIT_MARGIN,
  MAX_CORRIDOR_FLIGHTS,
} from './limits/modes.js'

export { MAX_CORRIDOR_FLIGHTS, CORRIDOR_SPLIT_MARGIN } from './limits/modes.js'

/**
 * O eixo cortado em `n` troços de igual comprimento (polilinhas [lon, lat]).
 * @param {number[][]} axis
 * @param {number} n
 * @returns {number[][][]}
 */
export function splitAxis(axis, n) {
  const line = turf.lineString(axis)
  const lenKm = turf.length(line, { units: 'kilometers' })
  if (!(lenKm > 0) || !(n > 1)) return [axis]
  const out = []
  for (let k = 0; k < n; k++) {
    const piece = turf.lineSliceAlong(line, (lenKm * k) / n, (lenKm * (k + 1)) / n, {
      units: 'kilometers',
    }).geometry.coordinates
    out.push(piece)
  }
  return out
}

/**
 * Os voos do corredor: `{ flights: [{ label, axis, plan }], whole }`, com um
 * só voo quando o corredor inteiro cabe na bateria (ou sem tempo útil), ou
 * `{ error }`.
 * @param {number[][]} axis eixo do corredor
 * @param {any} options as opções de generateCorridorPlan
 * @param {{usableS: number|null, labelPrefix?: string}} opts tempo útil por voo (s)
 */
export function planCorridorFlights(axis, options, { usableS, labelPrefix = 'C' }) {
  const whole = generateCorridorPlan(axis, options)
  if (!whole || whole.error) return { error: whole?.error ?? 'no-plan', whole }
  const label = (i) => `${labelPrefix}-${i + 1}`
  const one = { flights: [{ label: label(0), axis, plan: whole }], whole }
  if (!(usableS > 0)) return one
  const limit = usableS * CORRIDOR_SPLIT_MARGIN
  if (whole.stats.flightTimeS <= limit) return one
  let n = Math.max(2, Math.ceil(whole.stats.flightTimeS / limit))
  while (n <= MAX_CORRIDOR_FLIGHTS) {
    const axes = splitAxis(axis, n)
    const plans = axes.map((a) => generateCorridorPlan(a, options))
    const bad = plans.find((p) => !p || p.error)
    if (bad) return { error: bad?.error ?? 'split-failed', whole }
    const worst = Math.max(...plans.map((p) => p.stats.flightTimeS))
    if (worst <= limit) {
      return { flights: axes.map((a, i) => ({ label: label(i), axis: a, plan: plans[i] })), whole }
    }
    // as viragens nas pontas de cada troço crescem com o número de troços:
    // salta para a estimativa seguinte, nunca menos de um
    n = Math.max(n + 1, Math.ceil((n * worst) / limit))
  }
  return { error: 'too-many-flights', whole }
}

/**
 * A divisão com bases marcadas: cada voo tem de caber com a ida e a volta à base de onde sai.
 * Se os voos que há já cabem, ficam os mesmos. Senão experimentam-se troços iguais, um a mais
 * de cada vez, e, em alternativa, cortar ao meio só os voos que não cabem; vale a que deixa
 * tudo a caber com menos voos. A base de cada voo depende de onde se corta: por isso se corta
 * primeiro, e se mede depois cada troço da base que lhe calha.
 *
 * Cortar mais não aproxima a base: um troço a que ela não chega fica inteiro, com o aviso do
 * preflight. Nenhum troço fica abaixo de um quarto dos que haveria sem base
 * (CORRIDOR_BASE_HALVINGS), e a divisão nunca passa de MAX_CORRIDOR_FLIGHTS.
 * @param {number[][]} axis o eixo inteiro
 * @param {Array<{label: string, axis: number[][], plan: any}>} current planCorridorFlights
 * @param {any} options as opções de generateCorridorPlan
 * @param {{usableS: number|null, transitOf: (waypoints: number[][]) => number,
 *   timesS?: number[]|null, labelPrefix?: string}} opts `transitOf`: a ida e a volta (s), da base
 *   de onde sai um voo com estes waypoints; `timesS`: o tempo de cada voo de `current` tal como
 *   se exporta, com o seguimento de terreno
 * @returns {Array<{label: string, axis: number[][], plan: any}>} `current`, se nada muda
 */
export function corridorFlightsForBases(
  axis,
  current,
  options,
  { usableS, transitOf, timesS = null, labelPrefix = 'C' },
) {
  if (!(usableS > 0) || !current?.length) return current
  const flatS = (plan) => plan.stats.flightTimeS
  const realS = (i) => timesS?.[i] ?? flatS(current[i].plan)
  const fitsNow = current.map((f, i) => realS(i) + transitOf(f.plan.waypoints) <= usableS)
  if (fitsNow.every(Boolean)) return current
  // o que o relevo alonga a rota, que nos cortes novos ainda não se sabe
  const climb = Math.max(1, ...current.map((f, i) => realS(i) / flatS(f.plan)))
  const limit = usableS * CORRIDOR_SPLIT_MARGIN
  const cut = (/** @type {number[][]} */ a) => {
    const plan = generateCorridorPlan(a, options)
    if (!plan || plan.error) return null
    return { axis: a, plan, fits: flatS(plan) * climb + transitOf(plan.waypoints) <= limit }
  }

  const parts = 2 ** CORRIDOR_BASE_HALVINGS
  const halved = (piece, left) => {
    if (piece.fits || left === 0) return [piece]
    const two = splitAxis(piece.axis, 2).map(cut)
    if (two.some((p) => !p)) return [piece]
    const out = two.flatMap((p) => halved(p, left - 1))
    return out.some((p) => p.fits) ? out : [piece]
  }
  const byHalves = current.flatMap((f, i) =>
    halved({ axis: f.axis, plan: f.plan, fits: fitsNow[i] }, CORRIDOR_BASE_HALVINGS),
  )
  const all = byHalves.every((p) => p.fits)

  // troços iguais: só com menos voos do que as metades, se elas já resolvem
  const most = Math.min(
    MAX_CORRIDOR_FLIGHTS,
    all ? byHalves.length : 2 * current.length + 2,
    parts * current.length,
  )
  let equal = null
  let worst = 0
  for (let n = current.length + 1; n <= most && !equal; n++) {
    const axes = splitAxis(axis, n)
    // começa-se pelo sítio do eixo onde o corte anterior não coube
    const first = Math.min(n - 1, Math.floor(worst * n))
    const order = [first, ...axes.keys()].filter((k, i) => i === 0 || k !== first)
    const pieces = []
    for (const k of order) {
      const p = cut(axes[k])
      if (!p?.fits) {
        worst = (k + 0.5) / n
        break
      }
      pieces[k] = p
    }
    if (Object.keys(pieces).length === n) equal = pieces
  }
  const best = equal ?? byHalves
  if (best.length === current.length || best.length > MAX_CORRIDOR_FLIGHTS) return current
  return best.map((p, i) => ({ label: `${labelPrefix}-${i + 1}`, axis: p.axis, plan: p.plan }))
}

/**
 * Cada voo com a sua base (a mais próxima do troço), a cota de referência
 * (a zona da base, senão a mínima do relevo debaixo do troço, como o
 * corredor de um só voo), o seguimento de terreno e a rota final; e a rota
 * de todos junta para a vista 3D e as verificações: alturas na cota comum (a
 * menor das referências), `breaks` onde começa cada voo (o salto entre voos
 * não se voa), as acções por waypoint nos índices da rota junta.
 * @param {Array<{label: string, axis: number[][], plan: any}>} flights
 * @param {{bases?: any[], elevationAt?: ((lon: number, lat: number) => number|null)|null,
 *   zoneConfig?: any, terrainFollow?: {enabled?: boolean, tolerance?: number}|null,
 *   terrainData?: any, altitude: number, speed: number,
 *   waypointStops?: 'corners'|'all'}} c
 */
export function corridorFlightRoutes(flights, c) {
  const {
    bases = [],
    elevationAt = null,
    zoneConfig = null,
    terrainFollow = null,
    terrainData = null,
    altitude,
    speed,
    waypointStops = 'corners',
  } = c
  const routes = flights.map((f) => {
    const base = nearestBase(bases, f.plan.waypoints)
    let reference = null
    if (typeof elevationAt === 'function') {
      const ref = referenceElevation({
        elevationAt,
        basePoint: base?.point ?? null,
        waypoints: f.plan.waypoints,
      })
      const zone = base
        ? baseZoneFor(base.point, { elevationAt, zoneConfig, baseRadiusM: base.radiusM })
        : null
      reference = zone
        ? { ...ref, elev: zone.refElev, source: 'base', baseOutside: false, zone }
        : ref
    }
    let terrain = null
    if (terrainFollow?.enabled) {
      if (!terrainData) terrain = { error: 'terrain-not-loaded' }
      else {
        try {
          terrain = planCorridorTerrain(terrainData, f.plan, {
            refElev: reference?.elev ?? null,
            agl: altitude,
            toleranceM: terrainFollow.tolerance,
            speed,
            waypointStops,
          })
        } catch (err) {
          terrain = { error: err?.message ?? 'terrain-failed' }
        }
      }
    }
    const tfOk = terrain && !terrain.error ? terrain : null
    return { ...f, base, reference, terrain, route: corridorRouteWithTerrain(f.plan, f.plan, tfOk) }
  })
  const refs = routes.map((r) => r.reference?.elev).filter((v) => Number.isFinite(v))
  const common = refs.length ? Math.min(...refs) : null
  const waypoints = []
  const breaks = []
  const perWaypoint = []
  let anyAction = false
  for (const r of routes) {
    const dh = common != null && Number.isFinite(r.reference?.elev) ? r.reference.elev - common : 0
    if (waypoints.length > 0) breaks.push(waypoints.length)
    const offset = waypoints.length
    r.route.waypoints.forEach((w, k) => {
      waypoints.push([w[0], w[1], (Number.isFinite(w[2]) ? w[2] : altitude) + dh])
      const pw = r.route.perWaypoint?.[k]
      if (pw) {
        perWaypoint[offset + k] = pw
        anyAction = true
      }
    })
  }
  return {
    routes,
    combined: { waypoints, breaks, perWaypoint: anyAction ? perWaypoint : null, refElev: common },
  }
}

/**
 * O que liga os voos do magnetómetro quando a sobreposição entre voos e as linhas de controlo
 * já estão ligadas e o preflight ainda os dá por separados (#155), para o botão do aviso.
 *
 * Numa área estreita com as linhas em diagonal, ou nas pontas de uma côncava, o controlo de
 * um voo pode não cruzar nenhuma linha do vizinho. Mais linhas repetidas não resolvem: não há
 * linha comum aos dois lados do limite. Resolvem mais linhas de controlo ou, onde nenhuma
 * chega, outra direcção das linhas. Cada proposta é planeada com o motor da aplicação e vista
 * pelo preflight (areaTrial.js): só se propõe a que liga todos os voos sem trazer nenhum
 * bloqueio, de preferência a que também não traz avisos; se todas os trouxerem, a que traz
 * menos, e diz-se quais. Lógica pura.
 */
import { findOptimalDirection } from '../utils/geo.js'
import { withSafeElevation } from '../utils/terrain.js'
import { computeZones } from './baseLayout.js'
import { defaultAircraftEquipment } from './equipment.js'
import { DEFAULT_ZONE_RADIUS_M } from './limits/bases.js'
import { LINK_CONTROL_STEPS, LINK_MAX_LINES, MIN_STRIKE_ANGLE_DEG } from './limits/controlLines.js'
import { areaTrial } from './areaTrial.js'
import { angleToStrike, flightGroups, lineTable } from './magnetometer.js'
import { planMissionFromProject } from './planFromProject.js'
import { createViewshedRun, viewshedsByBlock } from './viewshedPlan.js'

/**
 * @typedef {{patch: Record<string, any>, every: number, corners: boolean, angle: number|null,
 *   flights: number, timePct: number, warns: string[]}} LinkProposal
 *   `patch`: os parâmetros a mudar; `every`: o intervalo do controlo; `corners`: com os troços
 *   dos cantos, que não estavam; `angle`: a direcção nova, ou null se é o controlo que
 *   muda; `timePct`: o tempo de voo a mais, em %, com as manobras e as deslocações;
 *   `warns`: os avisos que traz (LINK_WARNINGS), nenhum se houver como
 */

/**
 * Como o botão chama aos avisos que uma proposta pode trazer (`preflight.act.linkWarn.*`). Um
 * aviso sem nome aqui não se podia dizer, e a proposta que o traga não se mostra.
 * @type {Array<[string, RegExp]>}
 */
export const LINK_WARNINGS = [
  ['lines', /^mag-few-lines$/],
  ['battery', /^(battery(-block(-base)?)?|mag-cal(-file)?-battery)$/],
  ['control', /^(mag-flight-no-control|mag-control-(few|wide))$/],
  ['short', /^(mag-short-lines|route-long-segment)$/],
  ['crossing', /^mag-crossing-height$/],
  ['climb', /^route-(climb|descent)-rate$/],
  [
    'sight',
    /^(block-vlos(-zone|-detour|-split)?|route-vlos(-split)?|vlos-(no-base|zone-short)|mag-cal-(base-)?vlos)$/,
  ],
  ['view', /^block-viewshed$/],
  ['radio', /^block-radio$/],
  ['clearance', /^(clearance-low.*|agl-cap|transit-low|return-low|mag-cal-file(-transit)?-low)$/],
  ['return', /^return-(collision|holes)$/],
  ['relief', /^no-base-relief$/],
  ['zones', /^(nofly-.*|takeoff-other-.*|mag-cal-file-n.*)$/],
  ['waypoints', /^waypoints-many$/],
  ['oblique', /^mag-lines-oblique$/],
  ['reciprocal', /^mag-reciprocal-.*$/],
]
const warningName = (code) => LINK_WARNINGS.find(([, re]) => re.test(code))?.[0] ?? null

/** O controlo mais apertado, do que menos tempo acrescenta para o que mais acrescenta. */
function controlTries(every, corners) {
  const steps = [...new Set(LINK_CONTROL_STEPS.map((k) => Math.max(2, Math.floor(every * k))))]
  const tighter = steps.filter((n) => n < every).map((n) => ({ magControlEvery: n }))
  if (corners) return tighter
  const also = [{}, ...tighter].map((p) => ({ ...p, magCornerControl: true }))
  // com os cantos, cada intervalo custa mais do que o seguinte sem eles
  return [...tighter.slice(0, 2), ...also.slice(0, 2), ...tighter.slice(2), ...also.slice(2)]
}

/** As direcções a experimentar: a óptima e a perpendicular, sem deixar as estruturas de través. */
function angleTries(project, params, spacingM) {
  const best = findOptimalDirection(project.ring, spacingM)
  if (best == null) return []
  return [best, best + 90]
    .map((a) => Math.round(a) % 180)
    .filter((a) => a !== params.angle % 180)
    .filter(
      (a) =>
        !params.magStrikeOn || angleToStrike(a, params.magStrikeDeg || 0) >= MIN_STRIKE_ANGLE_DEG,
    )
    .map((angle) => ({ angle }))
}

/**
 * O mesmo aviso num grau mais leve: trocar o pior por ele é uma melhoria, e não um aviso novo.
 * @type {Record<string, string>}
 */
const MILDER = {
  'mag-control-few': 'mag-control-wide',
  'block-vlos': 'block-vlos-split',
  'route-vlos': 'route-vlos-split',
}

/** Os itens do preflight de um nível que `next` tem a mais do que `now`, pelo código. */
export function newCodes(level, now, next) {
  const count = (items) => {
    /** @type {Map<string, number>} */
    const n = new Map()
    for (const i of items) if (i.level === level) n.set(i.code, (n.get(i.code) ?? 0) + 1)
    return n
  }
  const had = count(now)
  const has = count(next)
  const upTo = (n, code) => (n.get(code) ?? 0) + (n.get(MILDER[code]) ?? 0)
  return [...has.keys()].filter((code) => upTo(has, code) > upTo(had, code))
}

/** Os itens de um plano, com as bacias de visão, que se calculam em fatias. */
function* withSight(trial, late) {
  const { jobs, options } = trial.sight
  if (!jobs.length) return trial.items()
  const run = createViewshedRun(jobs, /** @type {any} */ (options))
  while (!run.step(late)) yield
  return trial.items(viewshedsByBlock(jobs, run.results).byBlock)
}

/**
 * A procura, uma etapa de cada vez: entre planos, e a meio das bacias de visão, devolve a vez
 * a quem chama, para a interface não parar.
 * @param {any} project projecto normalizado (o de planMissionFromProject)
 * @param {Parameters<typeof planMissionFromProject>[1] & {check?: any,
 *   sight?: import('./areaTrial.js').TrialContext['sight']}} [ctx] `check`: o relevo carregado,
 *   quando não é o do seguimento (desligado, o plano não o conta); `sight`: as bacias de visão
 * @param {() => boolean} [late] é altura de devolver a vez
 * @returns {Generator<void, LinkProposal|null, void>}
 */
export function* linkFlightsSteps(project, ctx = {}, late = () => false) {
  const { check = ctx.terrain ?? null, sight, ...opts } = ctx
  const at = (patch) => {
    const m = planMissionFromProject({ ...project, params: { ...project.params, ...patch } }, opts)
    const plan = m.planOk
    if (!plan || plan.lines.length > LINK_MAX_LINES) return null
    const { blocks } = m
    const groups =
      blocks?.length > 1
        ? flightGroups(lineTable(plan, { blocks, overshootM: m.params.overshoot })).length
        : 1
    return { m, groups, flights: blocks?.length || 1 }
  }
  const now = at({})
  if (!now || now.groups < 2) return null
  const { params, spacingM } = now.m
  const every = params.magControlEvery
  if (!(every > 0) || !(params.magOverlapLines > 0)) return null
  const bases = project.bases ?? []
  const zoneRadiusM = opts.zoneRadiusM ?? DEFAULT_ZONE_RADIUS_M
  const context = {
    ...{ bases, zoneRadiusM, sight, safety: project.safety ?? null },
    zones:
      opts.zones ??
      computeZones(bases, { elevationAt: check?.elevationAt ?? null, radiusM: zoneRadiusM }),
    vlosM: opts.vlosM ?? defaultAircraftEquipment(now.m.aircraft).vlosM,
    terrain: check ? withSafeElevation(check) : null,
    terrainFollow: { tolerance: 5, enabled: false, ...project.terrainFollow },
  }
  yield
  const before = areaTrial(now.m, context)
  const plain = before.items()
  /** @type {ReturnType<typeof plain.slice>|null} */
  let seen = null
  yield
  /** @type {Array<{magControlEvery?: number, magCornerControl?: boolean, angle?: number}>} */
  const tries = [
    ...controlTries(every, Boolean(params.magCornerControl)),
    ...angleTries(project, params, spacingM),
  ]
  /** @type {LinkProposal|null} */
  let best = null
  for (const patch of tries) {
    const next = at(patch)
    yield
    if (next?.groups !== 1) continue
    const trial = areaTrial(next.m, context)
    const quick = trial.items()
    if (newCodes('block', plain, quick).length > 0) continue
    // as bacias de visão são o que mais demora: só com o resto em ordem
    seen ??= yield* withSight(before, late)
    const items = yield* withSight(trial, late)
    const names = newCodes('warn', seen, items).map(warningName)
    if (names.includes(null)) continue
    const warns = /** @type {string[]} */ ([...new Set(names)])
    if (best && best.warns.length <= warns.length) continue
    best = {
      patch,
      every: patch.magControlEvery ?? every,
      corners: Boolean(patch.magCornerControl),
      angle: patch.angle ?? null,
      flights: next.flights,
      timePct: Math.round((trial.flownS / before.flownS - 1) * 100),
      warns,
    }
    if (warns.length === 0) return best
    yield
  }
  return best
}

/**
 * A mudança que liga todos os voos, ou null: não falta nada, uma das duas ligações está
 * desligada (o texto do aviso di-lo), ou nada do que se experimenta resolve sem trazer um
 * bloqueio. De uma vez só: a interface usa linkFlightsSteps.
 * @param {any} project
 * @param {Parameters<typeof linkFlightsSteps>[1]} [ctx]
 * @returns {LinkProposal|null}
 */
export function linkFlights(project, ctx) {
  const steps = linkFlightsSteps(project, ctx)
  for (;;) {
    const { done, value } = steps.next()
    if (done) return value ?? null
  }
}

/**
 * «Propor bases»: as voltas de createProposalPass (baseSites.js) que forem precisas, e a
 * melhor delas.
 *
 *  1. Os sítios planos (SITE_MIN_ZONE_FRAC do raio do equipamento), a partir das bases
 *     que há.
 *  2. Só se ainda ficarem voos mal vistos, os sítios com uma zona mais pequena
 *     (SITE_SMALL_ZONE_M): em relevo inclinado quase não há sítios planos, e a voar baixo
 *     os poucos que há não vêem os voos.
 *
 * Uma proposta anterior de onde os voos já se vêem mal (mudou a altura, o relevo ou a
 * divisão) refaz-se: as bases dela e os voos que lhes deu largam-se. As que o operador
 * marcou, ou arrastou, e as de onde já se voou ficam; largam-se também os voos mal vistos
 * que ela prendeu às bases marcadas, se o operador não atribuiu nenhum depois (`mapProposed`). Se refazer não der melhor, fica o
 * que havia.
 *
 * Compara-se com as bacias finas do painel e do preflight (baseSight.js): menos voos fora
 * do alcance, menos voos com aviso, menos bases, e mais à vista.
 */
import { computeZones, layoutBlocks } from './baseLayout.js'
import { createSightCheck, sightWarned } from './baseSight.js'
import { createProposalPass } from './baseSites.js'
import { SITE_FRAC_TOL, SITE_SMALL_HIGHPOINTS, SITE_SMALL_ZONE_M } from './limits/bases.js'

/**
 * As bases e as atribuições sem as da proposta anterior.
 * @param {any[]} bases
 * @param {Record<string, string>} manual
 * @param {any} layout layoutBlocks delas
 * @param {any[]} flights
 * @param {Record<string, any>} [zones]
 * @param {Set<any>} [warned] os voos que se vêem mal
 */
export function withoutProposed(bases, manual, layout, flights, zones = {}, warned = new Set()) {
  const loose = new Set(
    flights.filter((b) => !b.fixed && warned.has(b.id)).map((b) => String(b.id)),
  )
  const flown = new Set(flights.filter((b) => b.fixed).map((b) => layout?.byBlock[b.id]?.baseId))
  const gone = new Set(
    bases.filter((b) => b.proposed && !b.moved && !flown.has(b.id)).map((b) => b.id),
  )
  return {
    gone,
    // (uma base nova pode ficar com o id de uma que se larga)
    zones: Object.fromEntries(Object.entries(zones).filter(([id]) => !gone.has(id))),
    bases: bases.filter((b) => !gone.has(b.id)),
    manual: Object.fromEntries(
      Object.entries(manual).filter(([k, id]) => !gone.has(id) && !loose.has(k)),
    ),
  }
}

/** A nota de uma disposição, da parte que mais pesa para a que menos pesa. */
const better = (a, b) => {
  for (const k of ['far', 'warned', 'bases']) if (a[k] !== b[k]) return a[k] < b[k]
  return a.hidden < b.hidden - SITE_FRAC_TOL
}

/**
 * @param {Parameters<typeof createProposalPass>[0] & {mapProposed?: boolean}} args
 *   `mapProposed`: as atribuições (`manual`) são todas de uma proposta, nenhuma do operador
 * @returns {import('./baseSites.js').BaseProposalRun}
 */
export function createBaseProposalRun(args) {
  const { blocks, bases = [], zones = {}, manual = {}, vlosM, terrain, altitudeM = 0 } = args
  const { defaultRadiusM, maxReliefM } = args
  const elevationAt = typeof terrain?.elevationAt === 'function' ? terrain.elevationAt : null
  const flights = (blocks ?? []).filter((b) => !b.calibrationOnly)
  // sem relevo não há vista para comparar: a proposta de sempre, numa volta
  if (!elevationAt || !Number.isFinite(altitudeM) || !flights.length)
    return createProposalPass(args)

  const { sightCheck = createSightCheck, terrainFollow = false } = args
  const sight = sightCheck({
    elevationAt,
    altitudeM,
    terrainFollow,
    eyeHeightM: args.eyeHeightM,
    antennaHeightM: args.antennaHeightM,
    obstacleM: Number.isFinite(terrain?.obstacleM) ? terrain.obstacleM : 0,
    resolutionM: Number.isFinite(terrain?.resolutionM) ? terrain.resolutionM : 0,
  })
  const small = { minZoneM: SITE_SMALL_ZONE_M, highPerBlock: SITE_SMALL_HIGHPOINTS }
  /** @type {Array<{over: any, replaced: number}>} voltas por dar */
  const queue = []
  /** @type {any} a disposição que se está a ver */
  let look = null
  /** @type {any} a volta em curso */
  let pass = null
  /** @type {any} */
  let turn = null
  /** @type {any} */
  let best = null
  let turns = 0
  /** @type {any[]} as voltas dadas */
  const given = []
  let triedSmall = false
  let over = false

  const lookAt = (list, own, res = null, replaced = 0) => {
    const known = new Set(bases.map((b) => b.id))
    const fresh = res ? list.filter((b) => !known.has(b.id) || b.proposed) : []
    const all = {
      ...zones,
      ...computeZones(fresh, { elevationAt, radiusM: defaultRadiusM, maxReliefM }),
    }
    const layout = layoutBlocks({
      blocks: flights,
      bases: list,
      zones: all,
      manual: own,
      vlosM,
      defaultRadiusM,
      elevationAt,
    })
    const jobs = sight.jobs(flights, list, all, layout)
    sight.ask(jobs)
    look = { layout, jobs, res, replaced }
  }
  const scoreOf = ({ layout, jobs }) => {
    // (um voo fora do alcance conta-se uma vez)
    const near = jobs.filter((j) => layout.byBlock[j.blockId]?.withinVlos)
    const seen = near.map((j) => sight.of(j))
    return {
      far: flights.filter((b) => !layout?.byBlock[b.id]?.withinVlos).length,
      warned: seen.filter(sightWarned).length,
      bases: (layout?.bases ?? []).filter((b) => b.blockIds.length).length,
      hidden: seen.reduce((s, v) => s + (v?.hidden ?? 0), 0),
    }
  }
  const nextTurn = () => {
    turn = queue.shift() ?? null
    if (!turn) {
      over = true
      return
    }
    turns++
    given.push(turn)
    pass = createProposalPass({ ...args, ...turn.over })
  }
  const seenAll = () => {
    const done = look
    look = null
    const score = scoreOf(done)
    if (!done.res) {
      // o que há: refaz-se a proposta anterior se algum voo se vê mal
      const bad = args.mapProposed
        ? done.jobs.filter((j) => sightWarned(sight.of(j))).map((j) => j.blockId)
        : []
      const free = withoutProposed(bases, manual, done.layout, flights, zones, new Set(bad))
      queue.push({ over: {}, replaced: 0 })
      if (free.gone.size && (score.warned || score.far)) {
        const { gone, ...over } = free
        queue.push({ over, replaced: gone.size })
      }
      return nextTurn()
    }
    if (!best || better(score, best.score))
      best = {
        score,
        res: { ...done.res, replaced: done.replaced, stillWarned: score.warned },
      }
    if (!queue.length && best.score.warned && !triedSmall) {
      triedSmall = true
      for (const t of [...given]) queue.push({ ...t, over: { ...t.over, ...small } })
    }
    return nextTurn()
  }
  const work = (shouldYield) => {
    if (look) {
      if (sight.step()) seenAll()
      return
    }
    if (pass) {
      if (!pass.step(shouldYield)) return
      const res = pass.result()
      pass = null
      if (res) lookAt(res.bases, res.blockBase, res, turn.replaced)
      else nextTurn()
      return
    }
    if (bases.length) lookAt(bases, manual)
    else {
      queue.push({ over: {}, replaced: 0 })
      nextTurn()
    }
  }
  return {
    done: () => over,
    step(shouldYield) {
      while (!over) {
        work(shouldYield)
        if (!over && shouldYield()) return false
      }
      return true
    },
    // cada volta come metade do que falta: a barra nunca anda para trás
    progress() {
      if (over) return 1
      if (!turns) return 0
      const start = 1 - 0.5 ** (turns - 1)
      return start + (1 - start) * 0.5 * (pass ? pass.progress() : 1)
    },
    result: () => (over ? (best?.res ?? null) : null),
  }
}

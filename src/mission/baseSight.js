/**
 * Como cada voo se vê da sua base, para a proposta de bases (#269): a mesma bacia de
 * visão do painel, do mapa e do preflight (viewshedPlan.js: os mesmos trabalhos, a
 * mesma grelha, a mesma procura do olho na zona) e o mesmo limiar dos avisos
 * (VIEWSHED_WARN_FRAC), para a proposta ver exactamente o que o operador lê.
 */
import { VIEWSHED_WARN_FRAC } from './limits/sight.js'
import { SITE_FRAC_TOL } from './limits/bases.js'
import { createViewshedRun, viewSummary, viewshedJobs } from './viewshedPlan.js'

/**
 * @typedef {object} Sight
 * @property {number} hidden    fracção do voo atrás do relevo
 * @property {number} radioOnly fracção à vista, com o rádio em risco
 * @property {number} fail      fracção com o rádio em risco (também a tapada)
 */

/**
 * O que os avisos vêem de um resumo de bacia; null sem veredicto.
 * @param {any} summary viewSummary
 * @returns {Sight|null}
 */
export function sightOf(summary) {
  if (!summary || summary.status !== 'ok' || !(summary.total > 0)) return null
  return {
    hidden: summary.hiddenFrac,
    radioOnly: summary.radioOnlyFrac,
    fail: summary.radioFail / summary.total,
  }
}

/** O preflight dá aviso (de vista ou de rádio), e não só nota. */
export const sightWarned = (s) =>
  s != null && (s.hidden >= VIEWSHED_WARN_FRAC || s.radioOnly >= VIEWSHED_WARN_FRAC)

/**
 * `a` é melhor do que `b`, que tem aviso: ou o aviso acaba, ou melhora a vista ou o
 * rádio sem piorar o outro.
 * @param {Sight|null} a
 * @param {Sight|null} b
 */
export function sightBetter(a, b) {
  if (!a || !b || !sightWarned(b)) return false
  if (!sightWarned(a)) return true
  const dh = b.hidden - a.hidden
  const df = b.fail - a.fail
  return dh >= -SITE_FRAC_TOL && df >= -SITE_FRAC_TOL && (dh > SITE_FRAC_TOL || df > SITE_FRAC_TOL)
}

/**
 * Bacias finas em passos, guardadas pela chave do trabalho: a mesma base vista duas
 * vezes calcula-se uma.
 * @param {{elevationAt: (lon: number, lat: number) => number|null, altitudeM: number,
 *   terrainFollow: boolean, eyeHeightM: number, antennaHeightM: number, obstacleM: number,
 *   resolutionM: number}} ctx
 */
export function createSightCheck(ctx) {
  /** @type {Map<string, any>} */
  const results = new Map()
  /** @type {import('./viewshedPlan.js').ViewshedRun|null} */
  let run = null
  let asked = 0
  return {
    /**
     * Os trabalhos dos voos de uma disposição (layoutBlocks).
     * @param {any[]} blocks
     * @param {any[]} bases
     * @param {Record<string, any>} zones
     * @param {any} layout
     */
    jobs: (blocks, bases, zones, layout) => viewshedJobs({ ...ctx, blocks, bases, zones, layout }),
    /**
     * O trabalho de um voo visto de um ponto com a sua zona (computeTakeoffZone).
     * @param {any} block
     * @param {number[]} point
     * @param {any} zone
     */
    jobAt(block, point, zone) {
      const layout = {
        hasBases: true,
        order: [block.id],
        byBlock: { [block.id]: { baseId: 'site', refElev: zone?.refElev } },
      }
      const bases = [{ id: 'site', point }]
      return viewshedJobs({ ...ctx, blocks: [block], bases, zones: { site: zone }, layout })[0]
    },
    /** @param {import('./viewshedPlan.js').ViewshedJob[]} jobs */
    ask(jobs) {
      const todo = jobs.filter((j) => !results.has(j.key))
      asked = todo.length
      run = todo.length ? createViewshedRun(todo, ctx) : null
    },
    /** Um passo pequeno; true quando já não falta nenhum. */
    step() {
      if (!run) return true
      if (!run.step(() => true)) return false
      for (const [k, v] of run.results) results.set(k, v)
      run = null
      return true
    },
    /** Parte feita do que se pediu (0..1). */
    progress: () => (run ? run.results.size / asked : 1),
    /** @param {import('./viewshedPlan.js').ViewshedJob|undefined} job */
    of: (job) => (job ? sightOf(viewSummary(results.get(job.key))) : null),
  }
}

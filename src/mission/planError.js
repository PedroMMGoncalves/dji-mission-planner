/**
 * O erro de um plano em texto, um só sítio para todos os modos (#171): o
 * painel e o preflight dizem a mesma frase, com as variáveis
 * preenchidas. Antes cada um traduzia o código à sua maneira, e o preflight
 * mostrava «Demasiados círculos ({n}, máximo {max})». Um erro novo com
 * variáveis acrescenta-as aqui; tests/unit/erros-plano.test.mjs percorre os
 * códigos de todos os motores.
 */
import { AREA_MIN_M2, AREA_MIN_WIDTH_M } from './limits/geometry.js'
import { MAX_CIRCLES } from '../utils/circular.js'

const PLAN_PREFIX = {
  area: 'cp.area.planError.',
  corridor: 'co.err.',
  circular: 'ci.err.',
  face: 'fp.error.',
  orbit: 'orb.err.',
}

const TERRAIN_PREFIX = {
  area: 'cp.terrain.err.',
  corridor: 'co.terrain.err.',
  circular: 'ci.terrain.err.',
}

/** A tradução, ou o código quando não a há. */
function text(t, key, code, vars) {
  const msg = t(key, vars)
  return msg === key ? String(code) : msg
}

/**
 * O texto do erro de um plano, ou null sem erro.
 * @param {string} mode 'area' | 'corridor' | 'circular' | 'face' | 'orbit'
 * @param {{error?: string, count?: number, cells?: number[]}|null|undefined} plan
 * @param {(key: string, vars?: Record<string, any>) => string} t
 * @returns {string|null}
 */
export function planErrorText(mode, plan, t) {
  const code = plan?.error
  if (!code) return null
  // a chave das faixas a mais é anterior às outras da área
  const key =
    mode === 'area' && code === 'too-many-lines'
      ? 'cp.area.tooManyLines'
      : `${PLAN_PREFIX[mode]}${code}`
  return text(t, key, code, {
    n: plan.count ?? '',
    max: MAX_CIRCLES,
    minM2: AREA_MIN_M2,
    minWidthM: AREA_MIN_WIDTH_M,
    cells: (plan.cells ?? []).join(', '),
  })
}

/**
 * O texto do erro do seguimento de terreno (área, corredor, circular), ou
 * null sem erro.
 * @param {string} mode
 * @param {{error?: string, detail?: string, emptyCircles?: number}|null|undefined} res
 * @param {(key: string, vars?: Record<string, any>) => string} t
 * @returns {string|null}
 */
export function followErrorText(mode, res, t) {
  const code = res?.error
  if (!code) return null
  return text(t, `${TERRAIN_PREFIX[mode]}${code}`, code, {
    msg: res.detail ?? '',
    n: res.emptyCircles ?? '',
  })
}

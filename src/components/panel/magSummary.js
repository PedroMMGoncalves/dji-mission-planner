// Os resumos dos grupos do cartão 3 com o magnetómetro, quando estão fechados: só os
// valores alterados face aos predefinidos; sem alterações, um texto vazio. Lógica pura.
import { DEFAULT_PARAMS, DEFAULT_TERRAIN_FOLLOW } from '../../mission/defaults.js'

/** @typedef {(key: string, vars?: Record<string, any>) => string} T */

const list = (parts) => parts.filter(Boolean).join(' · ')
const changed = (params, ...keys) => keys.some((k) => params[k] !== DEFAULT_PARAMS[k])

/** «Calcular altura e espaçamento». @param {T} t @param {any} params */
export const designSummary = (t, params) =>
  changed(params, 'magMinSourceM') ? t('cp.mag.sumSource', { m: params.magMinSourceM }) : ''

/** «Alinhar com estruturas ou um lado»: a direcção está à vista no cartão. @param {T} t @param {any} params */
export const orientationSummary = (t, params) =>
  params.magStrikeOn ? t('cp.mag.sumStrike', { deg: params.magStrikeDeg }) : ''

/**
 * «Linhas de controlo, margem e tempos» (a gaveta).
 * @param {T} t
 * @param {any} params
 * @param {{enabled: boolean, tolerance: number}} terrainFollow
 */
export function controlLinesSummary(t, params, terrainFollow) {
  const p = params
  const is = (...keys) => changed(p, ...keys)
  return list([
    is('magControlEvery') &&
      (p.magControlEvery > 0
        ? t('cp.mag.sumControl', { n: p.magControlEvery })
        : t('cp.mag.sumNoControl')),
    p.magControlEvery > 0 && is('magCornerControl') && t('cp.mag.sumCorners'),
    is('magOverlapLines') && t('cp.mag.sumOverlap', { n: p.magOverlapLines }),
    is('magReciprocal') && t('cp.mag.sumReciprocal'),
    p.magMargin && t('cp.mag.sumMargin', { m: p.magMarginM }),
    is('magCutS') && t('cp.mag.sumCut', { s: p.magCutS }),
    terrainFollow.enabled &&
      terrainFollow.tolerance !== DEFAULT_TERRAIN_FOLLOW.tolerance &&
      t('cp.mag.sumTolerance', { m: terrainFollow.tolerance }),
    p.magCalibration &&
      is('magCalSideM', 'magCalHeightM') &&
      t('cp.mag.sumCal', { l: p.magCalSideM, h: p.magCalHeightM }),
    is('magLineChangeS') && t('cp.mag.sumLineChange', { s: p.magLineChangeS }),
    is('magOverheadMin') && t('cp.mag.sumOverhead', { min: p.magOverheadMin }),
    is('magGroundMin') && t('cp.mag.sumGround', { min: p.magGroundMin }),
  ])
}

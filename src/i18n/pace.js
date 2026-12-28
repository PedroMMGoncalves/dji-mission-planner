/**
 * O que se diz da câmara e da velocidade por baixo dos campos de voo, nos quatro modos
 * com disparo (photoPace.js).
 */
import { loweredText, paceText } from '../mission/photoPace.js'

/** @typedef {(key: string, vars?: Record<string, any>) => string} T */

/**
 * O aviso das fotos que a câmara não acompanha: sem pegada ao longo da rota (órbita,
 * circular), em metros entre fotos.
 * @param {T} t
 * @param {NonNullable<import('../mission/photoPace.js').PhotoPace['warn']>} warn
 */
export function paceWarning(t, warn) {
  const vars = paceText(warn)
  if (warn.overlapPct == null)
    return warn.atMin ? t('cp.flight.triggerMinStep', vars) : t('cp.flight.triggerFastStep', vars)
  return warn.atMin ? t('cp.flight.triggerMin', vars) : t('cp.flight.triggerFast', vars)
}

/**
 * A velocidade que se voa, quando a câmara a baixou.
 * @param {T} t
 * @param {import('../mission/photoPace.js').SpeedLowered} lowered
 */
export const speedLoweredText = (t, lowered) => t('cp.flight.speedLowered', loweredText(lowered))

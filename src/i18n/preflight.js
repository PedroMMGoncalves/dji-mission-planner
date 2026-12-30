/**
 * A frase de um item do preflight. As que começam por contar uma coisa têm
 * singular (`preflight.<código>One`, por `tCount`): «1 voo excede», e não
 * «1 voos excedem». Lógica pura.
 */
import { tCount } from './format.js'

/** Os códigos com singular próprio; a contagem é o param `n`. */
export const COUNTED_ITEMS = [
  'area-parts-left',
  'base-zone-partial',
  'corridor-uncovered',
  'mag-cal-file-transit-holes',
  'mag-control-few',
  'mag-control-wide',
  'mag-few-lines',
  'mag-short-lines',
  'nofly-crossed',
  'nofly-crossed-flat',
  'nofly-crossed-mode',
  'nofly-transit-mode',
  'nofly-zones',
  'nofly-zones-away',
  'nofly-zones-checked',
  'route-climb-rate',
  'route-climb-rate-face',
  'route-climb-rate-orbit',
  'route-descent-rate',
  'route-duplicate-waypoint',
  'route-duplicate-waypoint-circular',
  'route-duplicate-waypoint-corridor',
  'route-duplicate-waypoint-face',
  'route-duplicate-waypoint-orbit',
  'shutter-short-line',
  'transit-holes',
  'vlos-no-base',
  'vlos-no-base-circular',
  'vlos-no-base-corridor',
  'vlos-no-base-grid',
  'vlos-zone-short',
]

/**
 * @param {(key: string, vars?: Record<string, any>) => string} t
 * @param {{code: string, params?: Record<string, any>}} item
 */
export function preflightText(t, { code, params }) {
  return COUNTED_ITEMS.includes(code)
    ? tCount(t, `preflight.${code}`, params?.n, params)
    : t(`preflight.${code}`, params)
}

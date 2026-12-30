/**
 * A frase de um item do preflight. As que começam por contar uma coisa têm
 * singular (`preflight.<código>One`, por `tCount`): «1 voo excede», e não
 * «1 voos excedem». Lógica pura.
 */
import { tCount } from './format.js'

/** Os códigos com singular próprio; a contagem é o param `n`. */
export const COUNTED_ITEMS = [
  'base-zone-partial',
  'corridor-uncovered',
  'mag-cal-file-transit-holes',
  'mag-control-few',
  'mag-few-lines',
  'transit-holes',
  'vlos-no-base',
  'vlos-no-base-circular',
  'vlos-no-base-corridor',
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

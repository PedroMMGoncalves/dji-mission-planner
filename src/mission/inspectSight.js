/**
 * O alcance visual da missão dos pontos de inspecção, que sai num ficheiro seu e não
 * passa pelo preflight: a mesma conta do `route-vlos` com base, e do `vlos-no-base` sem
 * ela. Lógica pura.
 */
import { shownOver } from '../data/drones.js'
import { flightsOutOfSight } from './cellSight.js'

/**
 * @param {number[][]} route os pontos, pela ordem de voo
 * @param {{base: {label?: string}|null, worstM: number|null, vlosM: number|null,
 *   zoneRadiusM?: number}} o `base`: aquela de onde se descola, null sem nenhuma; `worstM`: do
 *   pior ponto da zona dela ao ponto mais afastado
 * @returns {{key: string, params: Record<string, any>, base: boolean}|null} a frase do aviso;
 *   null se a rota se vê inteira, ou sem alcance conhecido
 */
export function inspectSight(route, { base, worstM, vlosM, zoneRadiusM }) {
  if (!route?.length || !(vlosM > 0)) return null
  const vlos = Math.round(vlosM)
  if (base)
    return worstM > vlosM
      ? {
          key: 'cp.inspect.vlos',
          params: { m: shownOver(worstM, vlosM), vlos, base: base.label ?? '' },
          base: true,
        }
      : null
  const out = flightsOutOfSight([{ waypoints: route }], { vlosM, zoneRadiusM })
  return out
    ? {
        key: 'cp.inspect.vlosNoBase',
        params: {
          m: shownOver(out.worstM, out.allowedM),
          vlos,
          zone: Math.round(vlosM - out.allowedM),
          r: Math.round(out.allowedM),
        },
        base: false,
      }
    : null
}

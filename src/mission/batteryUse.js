/**
 * O uso das baterias numa divisão: o tempo de cada voo contra o tempo útil. Lógica
 * pura, lida pela divisão (areaPipeline/batteryDivision.js) e pelo cartão das
 * baterias (batteryPlan.js).
 */
import { OVER_USABLE_TOL_S } from './limits/battery.js'

const fin = (v) => typeof v === 'number' && Number.isFinite(v)

/** O tempo de bateria de um voo (s): a rota, o tempo fixo e o trânsito (opsSummary). */
export function flightBatteryS(b, info = null) {
  const transit = fin(info?.transitS)
    ? info.transitS
    : fin(b.selfTransitS)
      ? b.selfTransitS
      : fin(b.transitS)
        ? b.transitS
        : 0
  return (fin(b.timeS) ? b.timeS : 0) + transit + (fin(b.overheadS) ? b.overheadS : 0)
}

/**
 * O uso das baterias numa divisão: quantos voos, a parte média do tempo útil
 * que voam, o que fica por usar, os que o passam e os hectares por bateria.
 * @param {any[]|null|undefined} blocks
 * @param {Record<string, any>|null|undefined} byBlock layoutBlocks().byBlock
 * @param {number} usableS
 * @param {number|null} [areaHa] área da missão; sem ela, a soma dos blocos
 * @returns {{flights: number, usedFrac: number, unusedS: number, over: number,
 *   worstFrac: number, totalS: number, areaHa: number, haPerBattery: number}|null}
 */
export function batteryUse(blocks, byBlock, usableS, areaHa = null) {
  if (!Array.isArray(blocks) || blocks.length === 0 || !(usableS > 0)) return null
  let used = 0
  let totalS = 0
  let over = 0
  let worst = 0
  let ha = 0
  for (const b of blocks) {
    const s = flightBatteryS(b, byBlock?.[b.id])
    used += Math.min(s, usableS)
    totalS += s
    worst = Math.max(worst, s)
    // meio segundo de folga: o corte enche a bateria até ao limite
    if (s > usableS + OVER_USABLE_TOL_S) over += 1
    ha += fin(b.areaHa) ? b.areaHa : 0
  }
  const flights = blocks.length
  const total = fin(areaHa) && areaHa > 0 ? areaHa : ha
  return {
    flights,
    usedFrac: used / (flights * usableS),
    unusedS: flights * usableS - used,
    over,
    worstFrac: worst / usableS,
    totalS,
    areaHa: total,
    haPerBattery: total / flights,
  }
}

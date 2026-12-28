/**
 * Intervalo de disparo da área: o automático, pela pegada ao longo da faixa
 * e pela sobreposição frontal, ou o que o piloto escreve, em metros
 * (disparo por distância ou por waypoint) ou em segundos (por tempo,
 * convertido com a velocidade). O intervalo em metros é o que o plano, as
 * fotos no mapa e na vista 3D, as estatísticas e os avisos usam; os
 * segundos são os que vão para o ficheiro no disparo por tempo; e a
 * sobreposição frontal que daí resulta é a que o painel mostra com o
 * intervalo manual. Lógica pura.
 */
import { photoInterval } from '../utils/geo.js'
import { triggerParamValue, triggerSecondsFor } from '../utils/exporters.js'
import { clampParam } from './defaults.js'

/**
 * @param {{footprintAlong: number|null, frontOverlapPct: number, triggerMode: string,
 *   intervalMode?: string, manualIntervalM?: number, manualIntervalS?: number,
 *   speed: number, heldM?: number|null}} p `heldM`: os metros entre fotos a manter, quando a
 *   velocidade baixou para a câmara os acompanhar (os segundos escritos eram poucos)
 * @returns {{intervalM: number|null, autoIntervalM: number|null, seconds: number|null,
 *   writtenM: number|null, manual: boolean, frontOverlapPct: number|null}} `writtenM`: o
 *   passo que o ficheiro dá, em metros, com o arredondamento dele (à décima de metro ou
 *   de segundo)
 */
export function triggerInterval({
  footprintAlong,
  frontOverlapPct,
  triggerMode,
  intervalMode = 'auto',
  manualIntervalM,
  manualIntervalS,
  speed,
  heldM = null,
}) {
  const autoIntervalM = photoInterval(footprintAlong, frontOverlapPct)
  const manual = intervalMode === 'manual'
  let intervalM = autoIntervalM
  let seconds = null
  if (manual && triggerMode === 'time' && heldM > 0) {
    intervalM = heldM
  } else if (manual && triggerMode === 'time') {
    const s = clampParam('manualIntervalS', Number(manualIntervalS))
    seconds = Number.isFinite(s) ? triggerParamValue(s) : null
    intervalM = seconds != null && speed > 0 ? seconds * speed : null
  } else if (manual) {
    const m = clampParam('manualIntervalM', Number(manualIntervalM))
    // o valor que vai para o ficheiro (por defeito à décima): o plano usa o mesmo
    intervalM = Number.isFinite(m) ? triggerParamValue(m) : null
  }
  if (triggerMode === 'time' && seconds == null) seconds = triggerSecondsFor(intervalM, speed)
  const frontOverlap =
    footprintAlong > 0 && intervalM > 0 ? 100 * (1 - intervalM / footprintAlong) : null
  let writtenM = null
  if (intervalM > 0) {
    if (triggerMode === 'time') writtenM = seconds != null ? seconds * speed : null
    else writtenM = triggerMode === 'waypoint' ? intervalM : triggerParamValue(intervalM)
  }
  return { intervalM, autoIntervalM, seconds, writtenM, manual, frontOverlapPct: frontOverlap }
}

/**
 * O disparo como se escreve no ecrã e no papel: o valor do ficheiro, por defeito à
 * décima (5,49 m são 5,4), e não um arredondamento. Por waypoint é a distância entre os
 * pontos, que o ficheiro leva inteira.
 * @param {string|undefined} triggerMode 'distance' | 'time' | 'waypoint'
 * @param {{intervalM: number|null, speed?: number, seconds?: number|null}} o
 */
export function triggerText(triggerMode, { intervalM, speed = 0, seconds = null }) {
  if (!Number.isFinite(intervalM) || !(Number(intervalM) > 0)) return '—'
  if (triggerMode === 'time') {
    const s = seconds ?? triggerSecondsFor(Number(intervalM), speed)
    return s == null ? '—' : `${s.toFixed(1)} s`
  }
  const m = triggerMode === 'waypoint' ? Number(intervalM) : triggerParamValue(intervalM)
  return `${m.toFixed(1)} m`
}

/**
 * O que os mapas desenham do voo de calibração do magnetómetro: a figura, por cima das
 * linhas, dos waypoints e das cores das bases, com cor, traço e nome próprios. Há uma marca
 * assim que há ponto de calibração, também quando a figura não vai na missão. Lógica pura.
 */
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import { calibrationPlace, figureLines } from './calibrationFlight.js'

/**
 * Abaixo deste tamanho no ecrã (px) a figura já não se lê, e o mapa mostra um símbolo no
 * centro dela.
 */
export const MARK_MIN_PX = 34

/**
 * @typedef {{legs: number[][][], out: boolean, id: any, flight: string|null, center: number[],
 *   top: number[]}} CalibrationMark
 *   `out`: a figura não vai na missão; `id` e `flight`: o voo só dela, e o rótulo dele (null
 *   se vai com as linhas); `top`: o meio do lado de cima, onde o nome assenta
 */

/**
 * @param {{calibration: any, plan: any, blocks?: any[]|null, byBlock?: Record<any, any>|null}} o
 *   `calibration`: calibrationFor; `byBlock`: layoutBlocks
 * @returns {CalibrationMark|null} null sem ponto de calibração
 */
export function calibrationMark({ calibration, plan, blocks = null, byBlock = null }) {
  if (!calibration?.legs?.length) return null
  const place = calibrationPlace(plan, calibration)
  const out = place !== 'apart' && place !== 'lines'
  const own = out ? null : blocks?.find((b) => b.calibrationOnly)
  // um voo de calibração já feito fica onde se voou, e não onde o ponto está agora
  const legs = own?.lines?.length ? own.lines : calibration.legs
  const [xs, ys] = [0, 1].map((k) => legs.flat().map((p) => p[k]))
  const mid = (v) => (Math.min(...v) + Math.max(...v)) / 2
  return {
    legs,
    out,
    id: own?.id ?? null,
    flight: own ? String(byBlock?.[own.id]?.flightLabel || own.id) : null,
    center: [mid(xs), mid(ys)],
    top: [mid(xs), Math.max(...ys)],
  }
}

/** A que distância (m) um waypoint da rota é o do extremo de uma perna. */
const SAME_M = 1

/**
 * As pernas da figura na vista 3D, com a altura (m, acima da cota de referência da rota) a
 * que a rota passa em cada extremo; null onde ela lá não passa (a figura fora da missão).
 * @param {CalibrationMark} mark
 * @param {number[][]|null|undefined} waypoints os da vista 3D: [lon, lat, altura]
 * @returns {Array<Array<[number, number, number|null]>>}
 */
export function calibrationLegs3d(mark, waypoints) {
  const heightAt = (/** @type {number[]} */ [lon, lat]) => {
    if (mark.out) return null
    const kx = metersPerDegLon(lat)
    const w = waypoints?.find(
      (p) => Math.hypot((p[0] - lon) * kx, (p[1] - lat) * M_PER_DEG_LAT) < SAME_M,
    )
    return Number.isFinite(w?.[2]) ? w[2] : null
  }
  return mark.legs.map((l) => [l[0], l[l.length - 1]].map((p) => [p[0], p[1], heightAt(p)]))
}

/**
 * O nome da figura num mapa: «Calibração · A-1», ou que está fora da missão.
 * @param {(key: string, vars?: any) => string} t
 * @param {CalibrationMark} mark
 */
export const calibrationName = (t, { out, flight }) =>
  [t('map.calibration'), out ? t('map.calibrationOut') : flight].filter(Boolean).join(' · ')

/**
 * O caminho seguido do plano, que o mapa desenha a tracejado por baixo das linhas. Um voo de
 * calibração à parte não se liga à área: descola e aterra no sítio dele, e o traço entre os dois
 * era uma ligação que ninguém voa.
 * @param {any} flown o plano, ou o voo único com o controlo cortado
 * @param {any[]|null} blocks
 * @param {((a: number[], b: number[]) => number[][])|null} detour o contorno de uma ligação
 * @returns {number[][]}
 */
export function joinedPath(flown, blocks, detour) {
  const apart = blocks?.some((b) => b.calibrationOnly) ? figureLines(flown) : 0
  if (!detour && !apart) return flown.waypoints
  const lines = flown.lines.slice(apart)
  return lines.flatMap((seg, i) => [
    ...(detour && i > 0 ? detour(lines[i - 1][lines[i - 1].length - 1], seg[0]) : []),
    ...seg,
  ])
}

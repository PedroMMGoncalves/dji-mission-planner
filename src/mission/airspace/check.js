/**
 * O que há no espaço aéreo num ponto ou numa missão: as zonas da ANAC em vigor e a
 * capitania da orla marítima. Não diz que se pode voar: diz o que esta cópia tem.
 * Lógica pura.
 */
import { CAPITANIAS } from '../../data/capitanias.js'
import {
  AAN_OLD_H,
  COAST_NEAR_M,
  COPY_OLD_H,
  PERMANENT_DAYS,
  RIVER_NEAR_M,
} from '../limits/airspace.js'
import { boxOf, nearLines, touchesAreas, touchesCircle } from './shape.js'

/**
 * @typedef {import('./anac.js').Zone} Zone
 * @typedef {import('./shape.js').Footprint} Footprint
 * @typedef {Record<string, {at: number[], areas: number[][][][], rios: number[][][],
 *   orla?: number[][][][]}>} CoastAreas `orla`: a faixa de terra que conta, para o mapa
 */

/** Da mais grave para a mais leve: a ordem de tudo o que se mostra. */
export const ZONE_TYPES = /** @type {const} */ ([
  'prohibited',
  'restricted',
  'authorization',
  'conditional',
  'info',
])
const rank = (z) => ZONE_TYPES.indexOf(z.type)

const DAY_MS = 86400000
const ms = (iso, fallback) => (iso ? Date.parse(iso) : fallback)

/**
 * Se a zona vigora: 'now', 'later' (ainda não começou) ou 'past'. As horas do dia não
 * contam: mostram-se, e quem planeia não sabe a que horas vai voar.
 * @param {Zone} zone
 * @param {number} now
 */
export function zoneState(zone, now) {
  if (!zone.periods.length) return 'now'
  const spans = zone.periods.map((p) => [ms(p.from, -Infinity), ms(p.to, Infinity)])
  if (spans.some(([a, b]) => a <= now && now <= b)) return 'now'
  return spans.some(([a]) => a > now) ? 'later' : 'past'
}

/** Se vigora nalguma hora desse dia («2027-01-10», no fuso de quem vê). */
export function zoneOnDay(/** @type {Zone} */ zone, /** @type {string} */ day) {
  const [y, m, d] = day.split('-').map(Number)
  const [from, to] = [new Date(y, m - 1, d).getTime(), new Date(y, m - 1, d + 1).getTime()]
  return (
    !zone.periods.length ||
    zone.periods.some((p) => ms(p.from, -Infinity) < to && ms(p.to, Infinity) > from)
  )
}

/** As que contam: nesse dia ou, sem dia escolhido, em vigor ou por começar. */
export const zoneCounts = (zone, now, day = '') =>
  day ? zoneOnDay(zone, day) : zoneState(zone, now) !== 'past'

/** [m] Até que altura a zona se voa sem pedir nada; null se não o diz. */
export function heightLimitM(/** @type {Zone} */ zone) {
  const said = zone.message.pt.match(/^Cat\.? Aberta:? ate (\d+) ?mSFC/i)
  return said ? Number(said[1]) : null
}

/** Uma reserva com datas à vista, ou uma zona de sempre. */
export const isTemporary = (/** @type {Zone} */ zone) =>
  zone.periods.length > 0 &&
  zone.periods.every((p) => ms(p.to, Infinity) - ms(p.from, -Infinity) < PERMANENT_DAYS * DAY_MS)

/** Se a zona toca o que se verifica. @param {Zone} zone @param {Footprint} what */
export const zoneTouches = (zone, what) =>
  zone.circle
    ? touchesCircle(what, zone.circle.center, zone.circle.radiusM)
    : zone.areas
      ? touchesAreas(what, zone.areas)
      : false

/**
 * As zonas que tocam o que se verifica, em vigor ou por começar, da mais grave para a
 * mais leve. Com a altura máxima do voo, as que só começam por cima dela ficam de fora;
 * nas que contam do nível do mar não se arrisca.
 * @param {Footprint} what
 * @param {Zone[]} zones
 * @param {{now: number, day?: string, maxAglM?: number|null}} o
 */
export function zonesAt(what, zones, { now, day = '', maxAglM = null }) {
  return zones
    .filter(
      (z) =>
        !z.national &&
        zoneCounts(z, now, day) &&
        !(maxAglM != null && z.ref === 'AGL' && z.lowerM > maxAglM) &&
        zoneTouches(z, what),
    )
    .sort((a, b) => rank(a) - rank(b))
}

/** As capitanias da orla onde cai o que se verifica. @param {Footprint} what @param {CoastAreas|null} coast */
export const capitaniasAt = (what, coast) =>
  coast
    ? CAPITANIAS.filter((c) => {
        const own = coast[c.id]
        return (
          own &&
          (touchesAreas(what, own.areas, COAST_NEAR_M) || nearLines(what, own.rios, RIVER_NEAR_M))
        )
      })
    : []

/** Só um ponto. @returns {Footprint} */
export const pointFootprint = (p) => ({ lines: [[p]], rings: [] })

/**
 * O que a missão ocupa: a área desenhada, as rotas (cada voo a sua) e as bases.
 * @param {{ring?: number[][]|null, routes?: number[][][], points?: number[][]}} o
 * @returns {Footprint|null} null sem nada
 */
export function missionFootprint({ ring = null, routes = [], points = [] }) {
  const lines = [...routes.filter((r) => r.length), ...points.map((p) => [p])]
  const rings = ring && ring.length >= 3 ? [ring] : []
  return lines.length || rings.length ? { lines, rings } : null
}

/** A caixa do que se verifica, para o mapa o enquadrar. @param {Footprint} what */
export const footprintBox = (what) => boxOf([...what.lines.flat(), ...what.rings.flat()])

/** A idade da cópia, em horas. */
export const copyAgeH = (copy, now) => (now - Date.parse(copy.at)) / 3600000
export const copyIsOld = (copy, now) => copyAgeH(copy, now) > COPY_OLD_H
/** Sem a lista da AAN, ou com uma antiga: podem faltar interdições. `undefined`: ainda a ler. */
export const aanIsMissing = (aan, now) => aan === null || (!!aan && copyAgeH(aan, now) > AAN_OLD_H)

/**
 * O pior que há num sítio, para a frase de cima: 'prohibited', 'restricted', 'authorization',
 * 'conditional', 'coast' ou 'none'.
 */
export function worstOf(zones, capitanias) {
  const top = zones[0]?.type
  if (top && top !== 'info') return top
  return capitanias.length ? 'coast' : 'none'
}

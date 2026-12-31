/**
 * O espaço aéreo no preflight: um aviso por zona da ANAC que a missão toca e um por
 * capitania, e uma nota quando a cópia falta ou é antiga. Nunca bloqueia: a autorização
 * pode já existir, e quem voa é que sabe. Lógica pura; os textos vêm de fora.
 */
import { aanIsMissing, capitaniasAt, copyIsOld, zonesAt } from './check.js'

/** O código de cada aviso, no preflight (src/mission/preflightActions.js). */
export const AIRSPACE_CODES = {
  prohibited: 'airspace-prohibited',
  restricted: 'airspace-restricted',
  authorization: 'airspace-authorization',
  conditional: 'airspace-conditional',
  notam: 'airspace-notam',
  coast: 'airspace-coast',
  know: 'airspace-know',
  unread: 'airspace-unread',
  old: 'airspace-old',
  aan: 'airspace-aan',
  aanUnread: 'airspace-aan-unread',
}
const C = AIRSPACE_CODES

/**
 * O que a missão toca.
 * @param {import('./shape.js').Footprint|null} what
 * @param {{zones: import('./anac.js').Zone[],
 *   coast: import('./check.js').CoastAreas|null, now: number}} air
 * @param {number|null} [maxAglM]
 */
export function missionAirspace(what, { zones, coast, now }, maxAglM = null) {
  if (!what) return null
  return {
    what,
    zones: zonesAt(what, zones, { now, maxAglM }),
    capitanias: capitaniasAt(what, coast),
  }
}

/**
 * @param {ReturnType<typeof missionAirspace>} found
 * @param {{status: string, copy: import('./anac.js').AirspaceCopy|null,
 *   aan?: import('./aan.js').AanCopy|null, now: number}} air
 * @param {{zone: (z: import('./anac.js').Zone) => {name: string, what: string},
 *   capitania: (c: import('../../data/capitanias.js').Capitania) => {name: string, what: string},
 *   when: (iso: string) => string}} say
 */
export function airspaceItems(found, { status, copy, aan, now }, say) {
  if (!found) return []
  const item = (level, code, params = {}) => ({
    level: /** @type {'warn'|'info'} */ (level),
    code,
    params,
  })
  const rules = found.zones.filter((z) => z.type !== 'info')
  const know = found.zones.filter((z) => z.type === 'info')
  return [
    ...rules.map((z) => item('warn', C[z.group === 'notam' ? 'notam' : z.type], say.zone(z))),
    ...found.capitanias.map((c) => item('warn', C.coast, say.capitania(c))),
    ...(know.length
      ? [
          item('info', C.know, {
            names: [...new Set(know.map((z) => say.zone(z).name))].join(', '),
          }),
        ]
      : []),
    ...(status === 'failed' ? [item('info', C.unread)] : []),
    ...(copy && copyIsOld(copy, now) ? [item('info', C.old, { when: say.when(copy.at) })] : []),
    ...(aanIsMissing(aan, now) ? [item('info', C.aan)] : []),
    ...(aan?.unread.length ? [item('info', C.aanUnread, { names: aan.unread.join(', ') })] : []),
  ]
}

/**
 * As interdições temporárias que a AAN publica (aan.pt, «Restrições ou Proibições de Carácter
 * Permanente e Conjuntural»): festas, provas, incêndios. O ficheiro da ANAC não as traz todas.
 * A página é uma tabela escrita à mão: uma linha que não se perceba vai para `unread` com o
 * nome, para se dizer, e nunca passa por espaço livre. Lógica pura.
 */
import { AAN_ZONE_BY } from '../../data/autoridades.js'

export const AAN_VERSION = 1

/**
 * @typedef {import('./anac.js').Zone} Zone
 * @typedef {{v: number, at: string, zones: Zone[], unread: string[]}} AanCopy
 */

const FT = 0.3048
const NM = 1852

const ENTITIES = { nbsp: ' ', ndash: '-', mdash: '-', amp: '&', lt: '<', gt: '>', quot: '"' }

/** Sem os comentários que o Word lá deixa; um por fechar leva o resto da página consigo. */
const withoutComments = (html) => {
  const [first, ...rest] = html.split('<!--')
  return first + rest.map((x) => (x.includes('-->') ? x.slice(x.indexOf('-->') + 3) : '')).join('')
}

/** O texto de uma célula, sem etiquetas. */
const text = (html) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (all, name) => ENTITIES[name.toLowerCase()] ?? all)
    .replace(/[\u00a0\u200b\s]+/g, ' ')
    .trim()

const MONTHS = [
  ['JAN'],
  ['FEV', 'FEB'],
  ['MAR'],
  ['ABR', 'APR'],
  ['MAI', 'MAY'],
  ['JUN'],
  ['JUL'],
  ['AGO', 'AUG'],
  ['SET', 'SEP'],
  ['OUT', 'OCT'],
  ['NOV'],
  ['DEZ', 'DEC'],
]

/** [ms] Quanto a hora de Lisboa está à frente da UTC nesse instante. */
function lisbonAhead(ms) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Lisbon',
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    })
      .formatToParts(ms)
      .map((x) => [x.type, Number(x.value)]),
  )
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms
}

/** «30DEZ26 18:00 31DEZ26 18:00», em ms UTC; sem hora, o princípio ou o fim do dia. */
function instants(said, end) {
  const found = [
    ...said.toUpperCase().matchAll(/(\d{1,2}) ?([A-Z]{3}) ?(\d{2})(?!\d)(?: (\d{2})[:H](\d{2}))?/g),
  ]
  const left = said
    .toUpperCase()
    .replace(/(\d{1,2}) ?([A-Z]{3}) ?(\d{2})(?!\d)(?: (\d{2})[:H](\d{2}))?/g, '')
  if (!found.length || /[\dA-Z]/.test(left)) return null
  const all = found.map(([, d, m, y, h, min]) => {
    const month = MONTHS.findIndex((names) => names.includes(m))
    if (month < 0) return NaN
    return h == null
      ? Date.UTC(2000 + Number(y), month, Number(d) + (end ? 1 : 0))
      : Date.UTC(2000 + Number(y), month, Number(d), Number(h), Number(min))
  })
  return all.every(Number.isFinite) ? all : null
}

/**
 * A página não diz se as horas são UTC ou de Lisboa. No Inverno é o mesmo; no Verão conta-se
 * a hora a mais, dos dois lados.
 */
function periodsOf(fromSaid, toSaid) {
  const [from, to] = [instants(fromSaid, false), instants(toSaid, true)]
  if (!from || !to || from.length !== to.length) return null
  if (from.some((a, i) => a >= to[i])) return null
  return from.map((a, i) => ({
    from: new Date(a - Math.max(0, lisbonAhead(a))).toISOString(),
    to: new Date(to[i]).toISOString(),
  }))
}

const degrees = (dms, size) =>
  Number(dms.slice(0, size)) +
  Number(dms.slice(size, size + 2)) / 60 +
  Number(dms.slice(size + 2)) / 3600
const round = (x) => Number(x.toFixed(5))

/** «384305N 0090926W». */
const POINT = /(\d{6}) ?N ?(\d{7}) ?W/g

function shapeOf(said) {
  const points = [...said.matchAll(POINT)].map(([, lat, lon]) => [
    round(-degrees(lon, 3)),
    round(degrees(lat, 2)),
  ])
  if (!points.length || points.some(([x, y]) => x < -35 || x > -6 || y < 29 || y > 43)) return null
  const radius = /([\d.,]+) ?(NM|KM|M) DE RAIO/i.exec(said)
  if (radius) {
    const unit = { NM, KM: 1000, M: 1 }[radius[2].toUpperCase()]
    const radiusM = Math.round(Number(radius[1].replace(',', '.')) * unit)
    return points.length === 1 && radiusM > 0 ? { circle: { center: points[0], radiusM } } : null
  }
  // uma coordenada solta: só se aceita a longitude do primeiro ponto, que o último repete
  const alone = said.replace(POINT, '|').match(/\d{6,7} ?[NW]/g) ?? []
  const last = [...said.matchAll(POINT)].at(-1)
  if (alone.length && !(alone.length === 1 && alone[0].replace(' ', '') === `${last[2]}W`))
    return null
  // fecha um contorno quando volta ao primeiro ponto; a seguir pode vir outro
  const areas = []
  let ring = []
  for (const p of points) {
    ring.push(p)
    if (ring.length > 3 && p[0] === ring[0][0] && p[1] === ring[0][1]) {
      areas.push([ring])
      ring = []
    }
  }
  if (ring.length > 2) areas.push([[...ring, ring[0]]])
  else if (ring.length) return null
  return { areas }
}

function heightOf(said) {
  const all = [...said.matchAll(/(\d+) ?P[ÉE]S ?(AGL|AMSL)/gi)]
  const top = all.at(-1)
  return top
    ? { upperM: Math.round(Number(top[1]) * FT), ref: /AGL/i.test(top[2]) ? 'AGL' : 'AMSL' }
    : { upperM: null, ref: 'AGL' }
}

const SMALL = new Set(['da', 'de', 'do', 'das', 'dos', 'e'])
const title = (s) =>
  s
    .toLowerCase()
    .split(' ')
    .map((w) => (SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')

const EVENTS = {
  DECIR: { pt: 'combate a incêndios', en: 'wildfire fighting' },
  'EVENTO SOCIAL': { pt: 'evento social', en: 'social event' },
  'EVENTO CULTURAL': { pt: 'evento cultural', en: 'cultural event' },
  'EVENTO DESPORTIVO': { pt: 'evento desportivo', en: 'sports event' },
}

/** Uma linha da tabela: a zona, ou null se não se percebe. @returns {Zone|null} */
function zoneOf([event, place, said, , from, to, notam]) {
  const shape = shapeOf(said)
  const periods = periodsOf(from, to)
  if (!place || !shape || !periods) return null
  const number = /[A-Z]\d{4}\/\d{2}/.exec(notam)?.[0]
  const name = title(place)
  // uma interdição diz que não se voa; uma reserva (os drones do Estado que vigiam os
  // incêndios) só diz que o espaço está reservado
  const banned = /INTERDI[ÇC][ÃA]O|N[ÃA]O S[ÃA]O PERMITIDOS/i.test(said)
  const known = EVENTS[event.toUpperCase()] ?? { pt: event.toLowerCase(), en: event.toLowerCase() }
  return /** @type {Zone} */ ({
    id: `aan:${number ?? place}:${periods[0].from}`,
    name: banned
      ? { pt: `${name}, interdição temporária`, en: `${name}, temporary restriction` }
      : { pt: `${name}, reserva temporária`, en: `${name}, temporary reservation` },
    type: banned ? 'prohibited' : 'conditional',
    group: 'notam',
    lowerM: 0,
    ...heightOf(said),
    message: known,
    aan: true,
    by: [AAN_ZONE_BY],
    periods,
    notam: [notam, said].filter(Boolean).join(' · '),
    ...shape,
  })
}

/**
 * A tabela da página, em zonas.
 * @param {string} html
 * @param {string} at ISO, quando se leu
 * @returns {AanCopy}
 */
export function readAanPage(html, at) {
  const clean = withoutComments(html)
  const table = [...clean.matchAll(/<table[\s\S]*?<\/table>/gi)]
    .map((m) => m[0])
    .find((x) => /NOTAM/.test(x) && /vig[êe]ncia/i.test(text(x)))
  if (!table) throw new Error('AAN: falta a tabela')
  const rows = [...table.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) =>
    [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => text(c[1])),
  )
  const head = rows.findIndex((r) => r.some((c) => /^NOTAM$/i.test(c)))
  if (head < 0) throw new Error('AAN: outro formato de tabela')
  const zones = []
  const unread = []
  for (const cells of rows.slice(head + 1)) {
    if (!cells.some(Boolean)) continue
    const zone = cells.length === 7 ? zoneOf(/** @type {any} */ (cells)) : null
    if (zone) zones.push(zone)
    else
      unread.push((cells.length === 7 && cells[1] ? title(cells[1]) : cells.join(' ')).slice(0, 80))
  }
  return { v: AAN_VERSION, at, zones, unread }
}

/** Uma cópia lida da rede que tem a forma esperada, ou null. @returns {AanCopy|null} */
export function readAanCopy(data) {
  const ok =
    data?.v === AAN_VERSION &&
    Number.isFinite(Date.parse(data.at)) &&
    Array.isArray(data.unread) &&
    Array.isArray(data.zones) &&
    data.zones.every((z) => z?.id && z.aan && z.name && z.periods?.length && (z.circle || z.areas))
  return ok ? data : null
}

const numberOf = (z) => /[A-Z]\d{4}\/\d{2}/.exec(z.notam ?? '')?.[0]

/** As da AAN que o ficheiro da ANAC ainda não traz. @param {Zone[]} anac @param {AanCopy|null|undefined} aan */
export function onlyAan(anac, aan) {
  const has = new Set(anac.filter((z) => z.group === 'notam').map(numberOf))
  return (aan?.zones ?? []).filter((z) => !numberOf(z) || !has.has(numberOf(z)))
}

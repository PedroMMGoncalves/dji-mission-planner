/**
 * As zonas geográficas da ANAC (ED-318) em formato curto: a cópia que vem com a aplicação
 * (scripts/anac-copia.mjs) ou o ficheiro que se descarrega da ANAC e se abre aqui. O sítio
 * da ANAC não deixa outra página ler o ficheiro directamente. Lógica pura.
 */
import { AZORES_SEA, isAzoresSea } from '../../data/autoridades.js'
import { DRONES_WITH_PERMIT, PLAN_ROUTES } from '../../data/planosNatureza.js'
import { NATIONAL_SPAN_DEG } from '../limits/airspace.js'

export const COPY_VERSION = 1

/**
 * @typedef {{pt: string, en: string}} Text
 * @typedef {'prohibited'|'restricted'|'authorization'|'conditional'|'info'} ZoneType
 * @typedef {'air'|'nature'|'military'|'notam'} ZoneGroup
 * @typedef {{from: string|null, to: string|null, hours?: {from: string, to: string}[]}} ZonePeriod
 *   `hours`: horas UTC «08:00», ou «BMCT»/«EECT» (o crepúsculo civil)
 * @typedef {{name: Text, email?: string, phone?: string, url?: string}} ZoneContact
 * @typedef {{id: string, name: Text, type: ZoneType, group: ZoneGroup, lowerM: number,
 *   upperM: number|null, ref: 'AGL'|'AMSL', message: Text, by: ZoneContact[],
 *   periods: ZonePeriod[], plan?: import('../../data/planosNatureza.js').PlanRoute, notam?: string, national?: true, aan?: true,
 *   circle?: {center: number[], radiusM: number}, areas?: number[][][][]}} Zone
 *   `upperM` null: a altura não vem dita; `aan`: lida na página da AAN (aan.js)
 * @typedef {{v: number, at: string, zones: Zone[]}} AirspaceCopy
 */

const TYPES = {
  PROHIBITED: 'prohibited',
  REQ_AUTHORIZATION: 'authorization',
  CONDITIONAL: 'conditional',
  NO_RESTRICTION: 'info',
}

const clean = (s) =>
  String(s ?? '')
    // o ficheiro traz hífenes opcionais e espaços rígidos no meio dos nomes
    .replace(/\u00ad/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** @returns {Text} */
function text(list) {
  const of = (lang) => clean(list?.find((x) => x?.lang?.toUpperCase().startsWith(lang))?.text)
  const any = clean(list?.[0]?.text)
  const pt = of('PT') || any
  return { pt, en: of('EN') || pt }
}

const metres = (value, uom) => Math.round(Number(value ?? 0) * (/^f/i.test(uom ?? '') ? 0.3048 : 1))

const at = ([lon, lat]) => [Number(Number(lon).toFixed(5)), Number(Number(lat).toFixed(5))]

function shapeOf(geometry) {
  if (geometry?.type === 'Point') {
    const radiusM = Number(geometry.extent?.radius)
    if (!(radiusM > 0)) throw new Error('falta o raio')
    return { circle: { center: at(geometry.coordinates), radiusM } }
  }
  const areas =
    geometry?.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry?.type === 'MultiPolygon'
        ? geometry.coordinates
        : null
  if (!areas?.length) throw new Error(`geometria por tratar: ${geometry?.type}`)
  return { areas: areas.map((rings) => rings.map((ring) => ring.map(at))) }
}

function groupOf(p, notam) {
  if (notam) return 'notam'
  if (p.reason?.includes('NATURE')) return 'nature'
  return /Aeron[áa]utica Nacional/i.test(text(p.zoneAuthority?.[0]?.name).pt) ? 'military' : 'air'
}

function contactOf(a) {
  const phone = clean(a.phone).replace(/[^\d+]/g, '')
  const url = clean(a.siteURL)
  const email = clean(a.email)
  return {
    name: text(a.name),
    ...(/^[^\s@<>"]+@[^\s@<>"]+$/.test(email) ? { email } : {}),
    ...(phone.length >= 9 ? { phone: phone.startsWith('+') ? phone : `+${phone}` } : {}),
    ...(/^https?:\/\/[^\s"<>]+$/.test(url) ? { url } : {}),
  }
}

const clock = (event, time) => (event ? String(event) : String(time ?? '').slice(0, 5))

function periodOf(a) {
  const hours = (a.schedule ?? []).map((s) => ({
    from: clock(s.startEvent, s.startTime),
    to: clock(s.endEvent, s.endTime),
  }))
  return {
    from: a.startDateTime ?? null,
    to: a.endDateTime ?? null,
    ...(hours.length ? { hours } : {}),
  }
}

/** @returns {Zone} */
function zoneOf({ properties: p, geometry }) {
  const type = TYPES[p.type]
  if (!type) throw new Error(`tipo por tratar: ${p.type}`)
  const shape = shapeOf(geometry)
  const layer = geometry.layer ?? {}
  const notam = clean(p.extendedProperties?.notam_inf)
  const lons = (shape.areas ?? []).flatMap((rings) => rings[0].map((q) => q[0]))
  const [west, east] = lons.reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [180, -180])
  return {
    id: String(p.identifier),
    name: text(p.name),
    type: /** @type {ZoneType} */ (type),
    group: groupOf(p, notam),
    lowerM: metres(layer.lower, layer.uom),
    upperM: metres(layer.upper, layer.uom),
    ref: layer.lowerReference === 'AGL' && layer.upperReference === 'AGL' ? 'AGL' : 'AMSL',
    message: text(p.message),
    by: (p.zoneAuthority ?? []).map(contactOf),
    periods: (p.limitedApplicability ?? []).map(periodOf),
    ...(notam ? { notam } : {}),
    // «Condições nacionais»: sem desenho, só a nota
    ...(east - west > NATIONAL_SPAN_DEG ? { national: /** @type {true} */ (true) } : shape),
  }
}

/**
 * O ficheiro ED-318 inteiro em formato curto. Uma zona que não se perceba faz falhar a
 * cópia: uma zona a menos lia-se como espaço livre.
 * @param {any} ed318
 * @param {string} copiedAt ISO
 * @param {number} [least] menos zonas do que isto é um ficheiro incompleto
 * @returns {AirspaceCopy}
 */
export function compactCopy(ed318, copiedAt, least = 200) {
  const features = ed318?.features
  if (!Array.isArray(features) || features.length < least)
    throw new Error(`ficheiro da ANAC com ${features?.length ?? 0} zonas: incompleto`)
  const zones = features.map((f, i) => {
    try {
      return zoneOf(f)
    } catch (err) {
      throw new Error(`zona ${f?.properties?.identifier ?? i}: ${err.message}`)
    }
  })
  return { v: COPY_VERSION, at: copiedAt, zones }
}

/**
 * De quando é um ficheiro da ANAC. O nome traz a hora («… 31122026064521.json»), e alguns
 * telemóveis dão a de abertura como a do ficheiro: conta a mais antiga.
 * @param {{name: string, lastModified: number}} file
 * @param {number} now
 */
export function fileTime({ name, lastModified }, now) {
  const m = /(\d\d)(\d\d)(20\d\d)(\d\d)(\d\d)(\d\d)/.exec(name)
  const named = m ? Date.parse(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:${m[6]}Z`) : NaN
  return Math.min(...[now, lastModified, named].filter((x) => Number.isFinite(x)))
}

/** A mais recente de duas cópias. @param {AirspaceCopy|null} a @param {AirspaceCopy|null} b */
export const newest = (a, b) => (a && b ? (Date.parse(b.at) > Date.parse(a.at) ? b : a) : (a ?? b))

/**
 * O que a zona é, para além do tipo que a ANAC lhe dá. Há «proibidas» que a própria
 * mensagem diz carecerem de autorização da AAN, e áreas protegidas onde o diploma deixa
 * autorizar alguns voos: `restricted`, proibida salvo autorização. Um heliporto que a
 * mensagem interdita à categoria aberta é proibido, como os outros. As áreas marinhas dos
 * Açores têm outra entidade.
 * @param {Zone} z @returns {Zone}
 */
export function reviewed(z) {
  const said = z.message?.pt ?? ''
  if (isAzoresSea(z)) return { ...z, by: [AZORES_SEA] }
  if (z.type === 'authorization' && /^Categoria aberta: todos os voos proibidos/i.test(said))
    return { ...z, type: 'prohibited' }
  if (z.type !== 'prohibited') return z
  if (/carecem de autoriza[cç][aã]o da AAN/i.test(said)) return { ...z, type: 'authorization' }
  if (z.group !== 'nature') return z
  const law = /n\.?º\s*([\d-]+(?:-?[A-Z])?\/\d{2,4})/i.exec(said)?.[1].toUpperCase()
  const plan = (law && PLAN_ROUTES[law]) || (DRONES_WITH_PERMIT.test(z.name.pt) ? 'drones' : null)
  if (!plan) return z
  return { ...z, plan, type: plan === 'none' ? 'prohibited' : 'restricted' }
}

/** Uma cópia lida da rede que tem a forma esperada, com as zonas revistas, ou null. @returns {AirspaceCopy|null} */
export function readCopy(data) {
  const ok =
    data?.v === COPY_VERSION &&
    Number.isFinite(Date.parse(data.at)) &&
    Array.isArray(data.zones) &&
    data.zones.every((z) => z?.id && z.name && z.type && (z.circle || z.areas || z.national))
  return ok ? { ...data, zones: data.zones.map(reviewed) } : null
}

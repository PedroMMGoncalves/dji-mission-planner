/**
 * As frases do espaço aéreo: o nome de uma zona sem códigos, o que pede, até que altura e
 * quando; e o que cada capitania pede. As mensagens da ANAC vêm abreviadas e sem acentos:
 * as que se conhecem escrevem-se por extenso, e as outras ficam como vêm. Lógica pura.
 */
import { READ_ON } from '../data/capitanias.js'
import { heightLimitM, isTemporary, zoneState } from '../mission/airspace/check.js'

/** @typedef {(key: string, vars?: Record<string, any>) => string} T */
/** @typedef {'pt'|'en'} Lang */
/** @typedef {import('../mission/airspace/anac.js').Zone} Zone */
/** @typedef {import('../data/capitanias.js').Capitania} Capitania */

/** As áreas do AIP: a letra do código diz o que são. */
const AIP = {
  D: { pt: 'Zona perigosa', en: 'Danger area' },
  R: { pt: 'Zona restrita', en: 'Restricted area' },
  P: { pt: 'Zona proibida', en: 'Prohibited area' },
  TRA: { pt: 'Reserva temporária', en: 'Temporary reserved area' },
}

const AIR_POLICE = {
  pt: 'Heliporto da Polícia Judiciária',
  en: 'Polícia Judiciária Heliport',
}

/** «LPD53» → «Zona perigosa D53»; «PTZPE0010 - Estuário do Tejo (ZPE)» → «Estuário do Tejo». @param {Zone} z @param {Lang} lang */
export const zoneName = (z, lang) =>
  z.name[lang]
    .replace(/^(PT(ZPE|CON)\d+|LP[A-Z]{2})\s*-\s*/, '')
    .replace(/^LP(D|R|P|TRA)(\d+[A-Z]?)$/, (_, kind, n) => `${AIP[kind][lang]} ${kind}${n}`)
    .replace(/^LP83 — POLÍCIA JUDICIÁRIA HQ \(HLP\)$/, AIR_POLICE[lang])
    // UL: ultraleves
    .replace(/^(.+) UL$/, lang === 'pt' ? '$1 (pista de ultraleves)' : '$1 (microlight field)')
    .replace(/^LPPC\s+(?=[A-Z]\d+\/)/, '')
    .replace(/\s*\((ZPE|SPA)\)$/, '')
    .replace('Área Proíbida', 'área proibida')
    .replace(/ - Área (\d)/, ', área $1')
    .replace(/ - Area (\d)/, ', area $1')
    .replace(' - área proibida', ', área proibida')
    .replace(' - Prohibited Area', ', prohibited area')

/** O nome curto da entidade: «ICNF», «ANAC», «Autoridade Aeronáutica Nacional». */
export const shortName = (/** @type {string} */ name) =>
  name.replace(/^(?=.*[A-Z]{3})([A-Z][A-Z ,-]{2,}?) - .*$/, '$1').trim()

/** Um instante, na hora de quem vê: «31 Dez, 12:00». @param {string} iso @param {Lang} lang */
export function dateTime(iso, lang, withTime = true) {
  const d = new Date(iso)
  const day = d.toLocaleDateString(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  if (!withTime) return day
  const time = d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })
  return `${day}, ${time}`
}

/** @type {[RegExp, string][]} */
const WHO = [
  [/AFIS/i, 'afis'],
  [/Diretor da Pista/i, 'runway'],
  [/Diretor do Heliporto/i, 'heliport'],
  [/Diretor do Aer[oó]dromo/i, 'aerodrome'],
]

/** A mensagem da ANAC, por extenso quando se conhece. @param {T} t @param {Zone} z @param {Lang} lang */
export function zoneMessage(t, z, lang) {
  const pt = z.message.pt
  if (z.aan)
    return z.type === 'prohibited'
      ? t('air.msg.aanBan', { event: z.message[lang] })
      : t('air.msg.aanReserve', { event: z.message[lang] })
  if (z.plan === 'drones') return t('air.plan.drones')
  if (z.plan) return `${asSentence(z.message[lang])} ${t(`air.plan.${z.plan}`)}`
  const upTo = heightLimitM(z)
  if (upTo != null) return t('air.msg.upTo', { m: upTo })
  if (/^CAT Aberta:? Ate a altura obst[aá]culo raio ?75 ?m/i.test(pt)) {
    const who = WHO.find(([re]) => re.test(pt))
    if (who) return t('air.msg.obstacle', { who: t(`air.msg.${who[1]}`) })
  }
  if (OPEN_ONLY.test(pt)) return t('air.msg.openProhibited')
  if (/^Todas as categorias: todos os voos UAS carecem de autoriza[cç][aã]o da AAN/i.test(pt))
    return t('air.msg.aan')
  if (/^RESERVA \(NO FLY ZONE\)/i.test(pt))
    return t('air.msg.reserve', { who: /Contatar a AAN/i.test(pt) ? 'AAN' : 'ANAC' })
  if (/^Consultar a p[aá]gina web/i.test(pt)) return t('air.msg.web')
  return asSentence(z.message[lang])
}

const asSentence = (raw) => (raw && !/[.!?]$/.test(raw) ? `${raw}.` : raw)

const OPEN_ONLY = /^Categoria aberta: todos os voos proibidos/i

/** Se um voo a `h` metros cabe no limite de altura da zona; sem limite nem altura, nada. @param {T} t @param {Zone} z @param {number|null} [h] */
export function zoneFit(t, z, h = null) {
  const m = heightLimitM(z)
  if (m == null || h == null) return ''
  return t(h <= m ? 'air.fits' : 'air.over', { h: Math.round(h), m })
}

/** O que a zona pede, numa linha. @param {T} t @param {Zone} z @param {Lang} lang */
export const zoneAction = (t, z, lang) =>
  z.type === 'prohibited' && OPEN_ONLY.test(z.message.pt)
    ? t('air.do.openProhibited')
    : t(`air.do.${z.type}`, { by: shortName(z.by[0]?.name[lang] ?? 'ANAC') })

/** @param {T} t @param {Zone} z */
export function zoneHeights(t, z) {
  if (z.upperM == null) return t('air.heightsUnsaid')
  if (z.ref === 'AMSL') return t('air.heightsSea', { to: z.upperM })
  return z.lowerM > 0
    ? t('air.heightsFrom', { from: z.lowerM, to: z.upperM })
    : t('air.heights', { to: z.upperM })
}

/** Quando vigora: as datas de uma reserva, as horas, ou «Sempre». @param {T} t @param {Zone} z @param {Lang} lang @param {number} now */
export function zoneWhen(t, z, lang, now) {
  const said = []
  const p =
    z.periods.find((q) => !q.to || Date.parse(q.to) >= now) ?? z.periods[z.periods.length - 1]
  if (p?.from && p.to && (isTemporary(z) || zoneState(z, now) !== 'now'))
    said.push(
      // já começou: interessa até quando
      Date.parse(p.from) <= now && now <= Date.parse(p.to)
        ? t('air.when.until', { to: dateTime(p.to, lang) })
        : t('air.when.span', { from: dateTime(p.from, lang), to: dateTime(p.to, lang) }),
    )
  if (p?.hours?.length)
    said.push(
      p.hours.some((h) => /[A-Z]{4}/.test(h.from + h.to))
        ? t('air.when.daylight')
        : t('air.when.hours', {
            hours: p.hours
              .map((h) => t('air.when.hoursJoin', { from: h.from, to: h.to }))
              .join(t('air.when.and')),
          }),
    )
  return said.length ? said.join(' ') : t('air.when.always')
}

/** Tudo o que a zona pede, para uma frase corrida. @param {T} t @param {Zone} z @param {Lang} lang @param {number} now @param {number|null} [h] a altura do voo */
export const zoneSentence = (t, z, lang, now, h = null) =>
  [
    `${lowerFirst(zoneAction(t, z, lang))}.`,
    zoneMessage(t, z, lang),
    zoneFit(t, z, h),
    zoneHeights(t, z),
  ]
    .concat(isTemporary(z) || z.periods.some((p) => p.hours) ? zoneWhen(t, z, lang, now) : [])
    .filter(Boolean)
    .join(' ')

const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1)

/** Uma zona, para o preflight. @param {T} t @param {Zone} z @param {Lang} lang @param {number} now @param {number|null} [h] a altura do voo */
export const zoneSaid = (t, z, lang, now, h = null) => ({
  name: zoneName(z, lang),
  what: zoneSentence(t, z, lang, now, h),
})

/** O que a capitania pede. @param {T} t @param {Capitania} c */
export const capitaniaAction = (t, c) =>
  c.rule === 'authorization' && c.hours
    ? t('air.coast.authorizationHours', { h: c.hours })
    : t(`air.coast.${c.rule}`, { h: c.hours ?? '' })

/** As condições e o edital de onde vêm. @param {T} t @param {Capitania} c */
export const capitaniaDetail = (t, c) =>
  [
    ...(c.notes ?? []).map((n) => t(`air.note.${n}`)),
    ...(c.rule === 'port' ? [t('air.coast.portOnly')] : []),
    c.edital
      ? t(c.rule === 'ask' ? 'air.coast.silent' : 'air.coast.edital', { n: c.edital })
      : t('air.coast.noEdital'),
  ].join(' ')

/** @param {T} t @param {Lang} lang */
export const readOn = (t, lang) =>
  t('air.coast.read', { date: dateTime(`${READ_ON}T12:00:00Z`, lang, false) })

/** Uma capitania, para o preflight. @param {T} t @param {Capitania} c */
export const capitaniaSaid = (t, c) => ({
  name: t('air.coast.office', { name: c.name }),
  what: `${lowerFirst(capitaniaAction(t, c))}. ${capitaniaDetail(t, c)}`,
})

/**
 * O que há num ponto ou na missão: cada entidade com o que se tem de fazer, até que
 * altura, quando, e como a contactar; no fim, o que é só para saber.
 */
import { capitaniaUrl } from '../../data/capitanias.js'
import { useLang, useT } from '../../i18n.jsx'
import {
  capitaniaAction,
  capitaniaDetail,
  readOn,
  shortName,
  zoneAction,
  zoneHeights,
  zoneMessage,
  zoneName,
  zoneWhen,
} from '../../i18n/airspace.js'
import { worstOf } from '../../mission/airspace/check.js'
import { buttonClass } from '../ui/Button.jsx'

const TONE = {
  prohibited: { bar: 'border-red-400', text: 'text-red-300', head: 'bg-[#2A1216] text-red-200' },
  authorization: {
    bar: 'border-amber-400',
    text: 'text-amber-300',
    head: 'bg-[#2B1F08] text-amber-200',
  },
  conditional: {
    bar: 'border-amber-400',
    text: 'text-amber-300',
    head: 'bg-[#2B1F08] text-amber-200',
  },
  coast: { bar: 'border-cyan-300', text: 'text-cyan-200', head: 'bg-[#0B2530] text-cyan-100' },
  none: { bar: 'border-slate-600', text: 'text-slate-200', head: 'bg-surface text-slate-200' },
}

const LINK = `${buttonClass('secondary', 'md')} min-w-0 max-w-full max-[719px]:h-11`

/** @param {{href: string, label: string, children: any}} props */
const Link = ({ href, label, children }) => (
  <a
    href={href}
    aria-label={label}
    title={label}
    className={LINK}
    {...(/^http/.test(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
  >
    <span className="truncate">{children}</span>
  </a>
)

/** @param {{tone: keyof typeof TONE, title: string, action: string, children: any, links?: any}} props */
const Entry = ({ tone, title, action, children, links = null }) => (
  <li className={`border-l-[3px] pl-3 ${TONE[tone].bar}`}>
    <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
    <p className={`mt-0.5 text-[13px] font-semibold ${TONE[tone].text}`}>{action}</p>
    <div className="mt-0.5 space-y-1 text-[13px] leading-snug text-slate-300">{children}</div>
    {links && <div className="mt-2 flex flex-wrap gap-2">{links}</div>}
  </li>
)

/** @param {{zone: import('../../mission/airspace/anac.js').Zone, now: number}} props */
function ZoneEntry({ zone, now }) {
  const t = useT()
  const lang = /** @type {'pt'|'en'} */ (useLang())
  const by = zone.by[0]
  const who = shortName(by?.name[lang] ?? 'ANAC')
  return (
    <Entry
      tone={/** @type {keyof typeof TONE} */ (zone.type)}
      title={zoneName(zone, lang)}
      action={zoneAction(t, zone, lang)}
      links={
        <>
          {by?.email && (
            <Link href={`mailto:${by.email}`} label={t('air.writeTo', { who, email: by.email })}>
              {by.email}
            </Link>
          )}
          {by?.phone && (
            <Link href={`tel:${by.phone}`} label={t('air.callTo', { who, phone: by.phone })}>
              {t('air.call')}
            </Link>
          )}
          {by?.url && (
            <Link href={by.url} label={t('air.websiteOf', { who })}>
              {t('air.website')}
            </Link>
          )}
        </>
      }
    >
      <p>{zoneMessage(t, zone, lang)}</p>
      <p>
        {zoneHeights(t, zone)} {zoneWhen(t, zone, lang, now)}
      </p>
      {zone.notam && (
        <p className="break-words font-mono text-[11px] leading-normal text-slate-400">
          {zone.notam}
        </p>
      )}
    </Entry>
  )
}

/** @param {{office: import('../../data/capitanias.js').Capitania}} props */
function CoastEntry({ office }) {
  const t = useT()
  const lang = /** @type {'pt'|'en'} */ (useLang())
  const who = t('air.coast.office', { name: office.name })
  return (
    <Entry
      tone="coast"
      title={who}
      action={capitaniaAction(t, office)}
      links={
        <>
          {office.email && (
            <Link
              href={`mailto:${office.email}`}
              label={t('air.writeTo', { who, email: office.email })}
            >
              {office.email}
            </Link>
          )}
          <Link href={capitaniaUrl(office)} label={t('air.coast.pageOf', { who })}>
            {t('air.coast.page')}
          </Link>
        </>
      }
    >
      <p>{capitaniaDetail(t, office)}</p>
      <p className="text-slate-400">
        {t('air.coast.where')} {readOn(t, lang)}
      </p>
    </Entry>
  )
}

/**
 * @param {{zones: import('../../mission/airspace/anac.js').Zone[],
 *   capitanias: import('../../data/capitanias.js').Capitania[], read: boolean, now: number}} props
 *   `read`: as zonas da ANAC leram-se
 */
export default function FoundList({ zones, capitanias, read, now }) {
  const t = useT()
  const lang = /** @type {'pt'|'en'} */ (useLang())
  const worst = worstOf(zones, capitanias)
  const said = worst === 'none' && !read ? 'unread' : worst
  const know = zones.filter((z) => z.type === 'info')
  return (
    <div className="space-y-4">
      <p
        role="status"
        data-testid="airspace-worst"
        className={`rounded-lg px-3 py-2.5 text-sm font-semibold ${TONE[worst].head}`}
      >
        {t(`air.worst.${said}`)}
      </p>
      <ul className="space-y-4">
        {zones
          .filter((z) => z.type !== 'info')
          .map((z) => (
            <ZoneEntry key={z.id} zone={z} now={now} />
          ))}
        {capitanias.map((c) => (
          <CoastEntry key={c.id} office={c} />
        ))}
        <li className="border-l-[3px] border-slate-600 pl-3 text-[13px] leading-snug text-slate-400">
          <h3 className="text-sm font-semibold text-slate-200">{t('air.know')}</h3>
          {know.map((z) => (
            <p key={z.id} className="mt-1">
              {t(z.group === 'nature' ? 'air.know.nature' : 'air.know.aerodrome', {
                name: zoneName(z, lang),
              })}
            </p>
          ))}
          <p className="mt-1">{t('air.national')}</p>
        </li>
      </ul>
    </div>
  )
}

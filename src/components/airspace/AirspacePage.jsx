/**
 * «Espaço aéreo»: o mapa nacional das zonas com voo condicionado, por cima do planeador.
 * À esquerda, a pesquisa, as regiões, o que se mostra, a legenda e a missão aberta; um
 * toque no mapa troca-os pelo que há nesse ponto. Num telemóvel fica por baixo do mapa.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AAN_RESTRICTIONS } from '../../data/autoridades.js'
import { CAPITANIAS } from '../../data/capitanias.js'
import { pageOwnsKey } from '../../hooks/keyLayers.js'
import { useLang, useT } from '../../i18n.jsx'
import { dateTime, zoneName } from '../../i18n/airspace.js'
import {
  aanIsMissing,
  capitaniasAt,
  copyIsOld,
  footprintBox,
  pointFootprint,
  zoneCounts,
  zonesAt,
} from '../../mission/airspace/check.js'
import { boxOf, inAreas } from '../../mission/airspace/shape.js'
import { foldText } from '../../utils/textSearch.js'
import { IconClose } from '../Icons.jsx'
import { drawnZones } from '../map/drawAirspace.js'
import { Button, buttonClass } from '../ui/Button.jsx'
import './airspace.css'
import AirspaceMap from './AirspaceMap.jsx'
import FoundList from './FoundList.jsx'
import { labelPoint } from './labels.js'

const ANAC_URL = 'https://dnt.anac.pt/'
/** O ficheiro oficial: o browser descarrega-o, e abre-se depois na página. */
const ANAC_FILE_URL = 'https://dnt.anac.pt/index.php?action=download-json'
const NOTAM_URL = 'https://ais.nav.pt/'

const REGIONS = {
  mainland: [-9.7, 36.9, -6.1, 42.2],
  azores: [-31.4, 36.8, -24.9, 39.9],
  madeira: [-17.4, 32.3, -16.1, 33.2],
}
const GROUPS = ['air', 'nature', 'military', 'coast', 'notam']
const HITS = 8

const CHIP = 'h-9 rounded-lg border px-3 text-[13px] font-medium transition-colors max-[719px]:h-11'
const chip = (on) =>
  `${CHIP} ${on ? 'border-sky-400 bg-[#16324A] text-sky-100' : 'border-slate-700 text-slate-300 hover:bg-raised'}`

const FIELD =
  'mt-1 block h-11 w-full min-w-0 rounded-lg border border-slate-700 bg-field px-2.5 text-[13px] text-slate-100 focus:border-sky-400'

/** O dia de hoje, no fuso de quem vê: «2026-12-31». */
const today = (now) => new Date(now).toLocaleDateString('sv-SE')

/** Um símbolo da legenda. */
const Sign = ({ children }) => (
  <svg aria-hidden="true" width="26" height="16" viewBox="0 0 26 16" className="flex-none">
    {children}
  </svg>
)

function Legend() {
  const t = useT()
  const rows = [
    [
      'prohibited',
      <rect key="s" x="2" y="2" width="22" height="12" fill="#f8717140" stroke="#f87171" />,
    ],
    [
      'restricted',
      <rect key="s" x="2" y="2" width="22" height="12" fill="#fb923c38" stroke="#fb923c" />,
    ],
    [
      'limited',
      <rect key="s" x="2" y="2" width="22" height="12" fill="#fbbf2418" stroke="#fbbf24" />,
    ],
    [
      'small',
      <g key="s">
        <circle cx="4.5" cy="8" r="3.5" fill="#f87171" />
        <circle cx="13" cy="8" r="3.5" fill="#fb923c" />
        <circle cx="21.5" cy="8" r="3.5" fill="#fbbf24" />
      </g>,
    ],
    ['coast', <path key="s" d="M2 8h22" stroke="#67e8f9" strokeWidth="2" strokeDasharray="4 3" />],
    ['shore', <rect key="s" x="2" y="4" width="22" height="8" fill="#67e8f960" stroke="#67e8f9" />],
    [
      'mission',
      <rect key="s" x="4" y="2" width="18" height="12" fill="#ffffff20" stroke="#f8fafc" />,
    ],
  ]
  return (
    <ul
      aria-label={t('air.legend')}
      className="space-y-2 rounded-xl border border-slate-800 bg-panel p-3.5 text-[13px] text-slate-200"
    >
      {rows.map(([key, sign]) => (
        <li key={String(key)} className="flex items-center gap-3">
          <Sign>{sign}</Sign>
          {t(`air.legend.${key}`)}
        </li>
      ))}
    </ul>
  )
}

/** Os concelhos (CAOP), para a pesquisa e para dizer onde fica um ponto. */
function usePlaces() {
  const [places, setPlaces] = useState(/** @type {{name: string, areas: number[][][][]}[]} */ ([]))
  useEffect(() => {
    let live = true
    fetch(`${import.meta.env.BASE_URL}caop-municipios.json`)
      .then((r) => r.json())
      .then((gj) => {
        if (live)
          setPlaces(
            gj.features.map(({ properties: p, geometry: g }) => ({
              name: p.n,
              areas: g.type === 'Polygon' ? [g.coordinates] : g.coordinates,
            })),
          )
      })
      // sem os concelhos, a pesquisa fica com as zonas
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  return places
}

/** @param {{air: ReturnType<typeof import('../../hooks/useAirspace.js').useAirspace>}} props */
function CopyNote({ air }) {
  const t = useT()
  const lang = /** @type {'pt'|'en'} */ (useLang())
  const { status, copy, aan, offline, mine, now, retry, openFile } = air
  const input = useRef(/** @type {HTMLInputElement|null} */ (null))
  const [said, setSaid] = useState(/** @type {'ok'|'older'|'bad'|null} */ (null))
  return (
    <footer className="mt-auto space-y-2 border-t border-slate-800 pt-3 text-[13px] text-slate-400">
      {status === 'loading' && <p role="status">{t('air.copy.loading')}</p>}
      {status === 'failed' && (
        <p role="alert" className="text-amber-200">
          {t('air.copy.failed')}
        </p>
      )}
      {copy && (
        <p className="text-slate-200" data-testid="airspace-copy">
          {t(mine ? 'air.copy.mine' : 'air.copy', { when: dateTime(copy.at, lang) })}
        </p>
      )}
      {copy && offline && <p className="text-amber-200">{t('air.copy.offline')}</p>}
      {copy && copyIsOld(copy, now) && <p className="text-amber-200">{t('air.copy.old')}</p>}
      {aan && (
        <p className="text-slate-200" data-testid="airspace-aan">
          {t('air.aan', { when: dateTime(aan.at, lang) })}
        </p>
      )}
      {aanIsMissing(aan, now) && <p className="text-amber-200">{t('air.aan.missing')}</p>}
      {!!aan?.unread.length && (
        <p className="text-amber-200">{t('air.aan.unread', { names: aan.unread.join(', ') })}</p>
      )}
      <div className="rounded-lg border border-slate-800 p-3">
        <p>{t('air.file.how')}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <a
            href={ANAC_FILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`${buttonClass()} max-[719px]:h-11`}
          >
            {t('air.file.get')}
          </a>
          <Button className="max-[719px]:h-11" onClick={() => input.current?.click()}>
            {t('air.file.open')}
          </Button>
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            data-testid="airspace-file"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) setSaid(await openFile(file))
            }}
          />
        </div>
        {said && (
          <p
            role={said === 'ok' ? 'status' : 'alert'}
            className={`mt-2 ${said === 'ok' ? 'text-slate-200' : 'text-amber-200'}`}
          >
            {t(
              said === 'ok' ? 'air.file.ok' : said === 'older' ? 'air.file.older' : 'air.file.bad',
            )}
          </p>
        )}
      </div>
      <p>{t('air.copy.confirm')}</p>
      <div className="flex flex-wrap gap-2">
        {(status === 'failed' || offline) && status !== 'loading' && (
          <Button variant="primary" onClick={retry}>
            {t('air.copy.retry')}
          </Button>
        )}
        {[
          [ANAC_URL, 'air.openAnac'],
          [AAN_RESTRICTIONS, 'air.openAan'],
          [NOTAM_URL, 'air.openNotam'],
        ].map(([href, key]) => (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={`${buttonClass()} max-[719px]:h-11`}
          >
            {t(key)}
          </a>
        ))}
      </div>
    </footer>
  )
}

/**
 * @param {{air: ReturnType<typeof import('../../hooks/useAirspace.js').useAirspace>,
 *   mission: ReturnType<typeof import('../../mission/airspace/preflightItems.js').missionAirspace>,
 *   showMission: number, onClose: () => void}} props
 *   `showMission`: muda quando se pede para ver a missão (o botão do preflight)
 */
export default function AirspacePage({ air, mission, showMission, onClose }) {
  const t = useT()
  const lang = /** @type {'pt'|'en'} */ (useLang())
  const { zones, coast, now, status, refresh } = air
  const places = usePlaces()
  const [groups, setGroups] = useState(() => new Set(GROUPS))
  const [query, setQuery] = useState('')
  const missionView = () =>
    mission ? { key: Date.now(), box: footprintBox(mission.what), maxZoom: 15 } : null
  const [view, setView] = useState(
    () => (showMission && missionView()) || { key: 0, box: REGIONS.mainland },
  )
  // o que o painel mostra: um ponto, a missão, ou a pesquisa e a legenda
  const [shown, setShown] = useState(
    /** @type {{point: number[]}|'mission'|null} */ (showMission && mission ? 'mission' : null),
  )
  const [asked, setAsked] = useState(showMission)
  if (asked !== showMission) {
    setAsked(showMission)
    if (mission) {
      setShown('mission')
      setView(/** @type {any} */ (missionView()))
    }
  }
  const point = shown && shown !== 'mission' ? shown.point : null
  // o dia e a altura do voo: vazios, contam todas as que vigoram ou estão por começar
  const [day, setDay] = useState('')
  const [height, setHeight] = useState('')
  const heightM = Number(height) > 0 ? Number(height) : null
  const forFlight = [
    day && dateTime(`${day}T12:00:00`, lang, false),
    heightM != null && t('air.flight.at', { h: heightM }),
  ]
    .filter(Boolean)
    .join(' · ')
  // a zona da lista realçada no mapa; outro ponto, outra lista
  const [picked, setPicked] = useState(/** @type {string|null} */ (null))
  const [pickedIn, setPickedIn] = useState(shown)
  if (pickedIn !== shown) {
    setPickedIn(shown)
    setPicked(null)
  }
  const titleRef = useRef(/** @type {HTMLHeadingElement|null} */ (null))
  const titleId = useId()

  useEffect(refresh, [refresh])
  // ao abrir, e ao trocar o que o painel mostra, o foco vai para o título
  useEffect(() => titleRef.current?.focus({ preventScroll: true }), [shown])
  useEffect(() => {
    const key = (/** @type {KeyboardEvent} */ e) => {
      if (e.key !== 'Escape' || !pageOwnsKey(e)) return
      e.preventDefault()
      if (shown) setShown(null)
      else onClose()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [shown, onClose])

  const found = useMemo(() => {
    if (!point) return null
    const what = pointFootprint(point)
    return { zones: zonesAt(what, zones, { now, day }), capitanias: capitaniasAt(what, coast) }
  }, [point, zones, coast, now, day])
  const place = point ? places.find((p) => inAreas(point, p.areas))?.name : null

  const hits = useMemo(() => {
    const q = foldText(query.trim())
    if (q.length < 2) return []
    const all = [
      ...drawnZones(zones, now, day).map((z) => ({
        key: z.id,
        name: zoneName(z, lang),
        // e o código, para quem o conhece
        code: z.name.pt,
        kind: t(`air.group.${z.group}`),
        at: z.circle ? z.circle.center : labelPoint(z.areas),
        box: z.circle
          ? boxOf([-1, 1].map((s) => z.circle.center.map((v) => v + (s * z.circle.radiusM) / 9e4)))
          : boxOf(z.areas.flatMap((a) => a[0])),
      })),
      ...CAPITANIAS.filter((c) => coast?.[c.id]).map((c) => ({
        key: c.id,
        name: c.name,
        kind: t('air.office'),
        at: coast[c.id].at,
        box: boxOf(coast[c.id].areas.flatMap((a) => a[0])),
      })),
      ...places.map((p) => {
        const at = labelPoint(p.areas)
        // só a parte maior: o Funchal vai até às Selvagens
        const main = p.areas.filter((a) => inAreas(at, [a]))
        return {
          key: `c-${p.name}`,
          name: p.name,
          kind: t('air.place'),
          at,
          box: boxOf(main.flatMap((a) => a[0])),
        }
      }),
    ]
    const start = (h) => (foldText(h.name).startsWith(q) ? 0 : 1)
    return all
      .filter((h) => foldText(`${h.name} ${h.code ?? ''}`).includes(q))
      .sort((a, b) => start(a) - start(b))
      .slice(0, HITS)
  }, [query, zones, coast, places, now, day, lang, t])

  const go = (hit) => {
    setView({ key: Date.now(), box: hit.box })
    setShown({ point: hit.at })
    setQuery('')
  }
  const toggle = (g) =>
    setGroups((s) => {
      const next = new Set(s)
      if (!next.delete(g)) next.add(g)
      return next
    })
  const missionZones = mission?.zones.filter((z) => zoneCounts(z, now, day)) ?? []
  const touched = mission
    ? [
        ...missionZones.filter((z) => z.type !== 'info').map((z) => zoneName(z, lang)),
        ...mission.capitanias.map((c) => t('air.coast.office', { name: c.name })),
      ]
    : []

  return (
    <section
      aria-labelledby={titleId}
      data-testid="airspace-page"
      className="air-page absolute inset-0 z-1100 flex bg-slate-950 text-slate-100 max-[719px]:flex-col-reverse"
    >
      <div className="flex w-[22rem] flex-none flex-col gap-4 overflow-y-auto border-r border-slate-800 p-4 max-[719px]:h-[52%] max-[719px]:w-full max-[719px]:border-r-0 max-[719px]:border-t">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              ref={titleRef}
              tabIndex={-1}
              className="text-lg font-semibold outline-hidden"
            >
              {t(point ? 'air.point' : shown ? 'air.mission' : 'air.title')}
            </h2>
            <p className="text-[13px] text-slate-400" data-testid="airspace-where">
              {point
                ? `${place ? `${place} · ` : ''}${point[1].toFixed(4)}, ${point[0].toFixed(4)}`
                : shown
                  ? null
                  : t('air.hint')}
            </p>
            {shown && forFlight && (
              <p className="text-[13px] font-medium text-sky-200">
                {t('air.flight.for', { flight: forFlight })}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => (shown ? setShown(null) : onClose())}
            aria-label={t(shown ? 'air.point.close' : 'air.close')}
            title={t(shown ? 'air.point.close' : 'air.close')}
            data-testid="airspace-close"
            className={`${buttonClass('ghost', 'icon')} flex-none max-[719px]:h-11 max-[719px]:w-11`}
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>

        {point && found && (
          <FoundList
            {...found}
            read={status === 'ready'}
            now={now}
            heightM={heightM}
            picked={picked}
            onPick={setPicked}
          />
        )}
        {shown === 'mission' && mission && (
          <FoundList
            zones={missionZones}
            heightM={heightM}
            picked={picked}
            onPick={setPicked}
            capitanias={mission.capitanias}
            read={status === 'ready'}
            now={now}
          />
        )}
        {!shown && (
          <>
            <div className="relative">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && hits[0]) go(hits[0])
                  // o primeiro Esc limpa a pesquisa
                  if (e.key === 'Escape' && query) {
                    e.preventDefault()
                    e.stopPropagation()
                    setQuery('')
                  }
                }}
                placeholder={t('air.search')}
                aria-label={t('air.search')}
                className="h-11 w-full rounded-lg border border-slate-700 bg-field px-3 text-[13px] text-slate-100 placeholder:text-slate-400 focus:border-sky-400"
              />
              {query.trim().length >= 2 && (
                <ul
                  data-testid="airspace-hits"
                  className="mt-1.5 overflow-hidden rounded-lg border border-slate-700 bg-panel"
                >
                  {hits.map((h) => (
                    <li key={h.key}>
                      <button
                        type="button"
                        onClick={() => go(h)}
                        className="flex min-h-10 w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] hover:bg-raised"
                      >
                        <span className="min-w-0 flex-1">{h.name}</span>
                        <span className="flex-none text-xs text-slate-400">{h.kind}</span>
                      </button>
                    </li>
                  ))}
                  {hits.length === 0 && (
                    <li className="px-3 py-2.5 text-[13px] text-slate-400">{t('air.noHits')}</li>
                  )}
                </ul>
              )}
            </div>
            <div role="group" aria-label={t('air.region')} className="flex flex-wrap gap-2">
              {Object.entries(REGIONS).map(([key, box]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setView({ key: Date.now(), box })}
                  className={chip(false)}
                >
                  {t(`air.region.${key}`)}
                </button>
              ))}
            </div>
            <div role="group" aria-label={t('air.show')}>
              <p className="mb-2 text-[13px] text-slate-400">{t('air.show')}</p>
              <div className="flex flex-wrap gap-2">
                {GROUPS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={groups.has(g)}
                    onClick={() => toggle(g)}
                    className={chip(groups.has(g))}
                  >
                    {t(`air.group.${g}`)}
                  </button>
                ))}
              </div>
            </div>
            <fieldset data-testid="airspace-flight" className="min-w-0">
              <legend className="mb-2 text-[13px] text-slate-400">{t('air.flight')}</legend>
              <div className="flex gap-2">
                <label className="min-w-0 flex-1 text-[13px] text-slate-300">
                  {t('air.flight.day')}
                  <input
                    type="date"
                    value={day}
                    min={today(now)}
                    onChange={(e) => setDay(e.target.value >= today(now) ? e.target.value : '')}
                    className={`${FIELD} scheme-dark`}
                  />
                </label>
                <label className="w-24 flex-none text-[13px] text-slate-300">
                  {t('air.flight.height')}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={500}
                    value={height}
                    onChange={(e) => setHeight(e.target.value)}
                    className={FIELD}
                  />
                </label>
              </div>
              {day > today(now) && (
                <p className="mt-2 text-[13px] text-slate-400">{t('air.flight.later')}</p>
              )}
            </fieldset>
            <div
              data-testid="airspace-mission"
              className="space-y-2 rounded-xl border border-slate-800 bg-panel p-3.5 text-[13px] text-slate-300"
            >
              <h3 className="text-sm font-semibold text-slate-100">{t('air.mission')}</h3>
              <p>
                {!mission
                  ? t('air.mission.none')
                  : [
                      touched.length && t('air.mission.zones', { names: touched.join(', ') }),
                      // sem as zonas lidas não se diz que não há nenhuma
                      status !== 'ready'
                        ? `${t('air.worst.unread')}.`
                        : !touched.length && t('air.mission.clear'),
                    ]
                      .filter(Boolean)
                      .join(' ')}
              </p>
              {mission && (
                <Button
                  onClick={() => {
                    setShown('mission')
                    setView(/** @type {any} */ (missionView()))
                  }}
                >
                  {t('air.mission.see')}
                </Button>
              )}
            </div>
            <Legend />
          </>
        )}
        <CopyNote air={air} />
      </div>
      <div className="relative min-h-0 min-w-0 flex-1">
        <AirspaceMap
          zones={zones}
          coast={coast}
          groups={groups}
          now={now}
          day={day}
          picked={picked}
          point={point}
          mission={mission?.what ?? null}
          view={view}
          onPoint={(p) => setShown({ point: p })}
        />
      </div>
    </section>
  )
}

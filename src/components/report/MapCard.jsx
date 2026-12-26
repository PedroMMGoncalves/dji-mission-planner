// Relatório da missão: o mapa, a operação e a legenda.
import { tCount } from '../../i18n/format.js'
import { rechargedText, shortHint } from '../../i18n/sets.js'
import { fmtClock, fmtTime } from '../StatsPanel.jsx'
import { fin } from './format.js'
import { BADGE_BG, BASE_COLOR, CANVAS_H, CANVAS_W, GCP_COLOR, LINE_COLOR } from './mapCanvas.js'
import { BaseDot, Card, levelOf, TONE_TEXT, UsefulBar } from './shared.jsx'
import { UI } from './texts.js'

/** O rótulo de um voo como no mapa: pastilha escura com o contorno na cor do bloco. */
function FlightBadge({ label, color }) {
  return (
    <span
      aria-hidden="true"
      className="rep-swatch inline-flex h-6 flex-none items-center rounded-full border-2 px-[7px] text-[11.5px] font-bold tabular-nums text-white"
      style={{ borderColor: color, background: BADGE_BG }}
    >
      {label}
    </span>
  )
}

/** Uma linha da operação: rótulo, valor, a barra (`children`) e uma linha por baixo. */
function OpItem({ label, value, sub = null, tone = 'ok', children = null }) {
  return (
    <div>
      <dt className="text-xs text-slate-400">{label}</dt>
      <dd className={`m-0 mt-0.5 text-[13.5px] font-medium ${TONE_TEXT[tone] ?? ''}`}>{value}</dd>
      {children != null && <dd className="m-0 my-1.5 flex">{children}</dd>}
      {sub != null && <dd className="m-0 text-xs text-slate-400">{sub}</dd>}
    </div>
  )
}

/**
 * O mapa em <canvas> (que o relatório desenha por `canvasRef`), a operação e a legenda.
 * @param {{
 *   withBases: boolean,
 *   nFlights: number,
 *   rows: any,
 *   L: (v: any, vars?: any) => string,
 *   basesText: string,
 *   longest: any,
 *   useful: any,
 *   caption: string,
 *   canvasRef: any,
 *   mapWhat: string,
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   daySheets: any,
 *   anyTransit: boolean,
 *   withText: any,
 *   totalWith: number,
 *   stats: any,
 *   barLabel: (...args: any[]) => any,
 *   worst: any,
 *   vlosM: any,
 *   sheetRows: any,
 *   firstBase: any,
 *   groups: any,
 *   validGcps: any,
 * }} props
 */
export default function MapCard({
  withBases,
  nFlights,
  rows,
  L,
  basesText,
  longest,
  useful,
  caption,
  canvasRef,
  mapWhat,
  t,
  daySheets,
  anyTransit,
  withText,
  totalWith,
  stats,
  barLabel,
  worst,
  vlosM,
  sheetRows,
  firstBase,
  groups,
  validGcps,
}) {
  /* ------------------------------ A operação ------------------------------ */
  // com bases, de que voo a que voo (sem elas os rótulos são 1…N)
  const opFlights = !withBases
    ? String(nFlights)
    : rows.length > 1
      ? L(UI.opRange, {
          lead: L(UI.opIn, { n: nFlights, bases: basesText }),
          first: rows[0].label,
          last: rows[rows.length - 1].label,
        })
      : L(UI.opIn, { n: nFlights, bases: basesText })
  const longestFrac = longest && useful ? longest.totalS / useful : null
  const longestLevel = levelOf(longestFrac)

  return (
    <Card id="rep-mapa" title={L(UI.mapTitle)} note={caption}>
      <div className="rep-map grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_257px]">
        <figure className="m-0 min-w-0">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            role="img"
            aria-label={`${L(UI.mapTitle)}: ${mapWhat}`}
            className="block h-auto w-full rounded-lg bg-surface shadow-[0_0_0_1px_#1C2740]"
          />
        </figure>
        <div className="rep-side flex min-w-0 flex-col gap-3">
          {longest && (
            <div className="rep-box rounded-[10px] border border-slate-800 bg-surface p-3.5">
              <h3 className="m-0 mb-2.5 text-[13.5px] font-semibold">{L(UI.opTitle)}</h3>
              <dl className="m-0 flex flex-col gap-2.5 tabular-nums">
                <OpItem label={t('stats.flights')} value={opFlights} />
                {daySheets && (
                  <OpItem
                    label={t('stats.batteries')}
                    value={tCount(t, 'stats.setsNeeded', daySheets.flights, {
                      n: daySheets.flights,
                    })}
                    tone={daySheets.short ? 'near' : 'ok'}
                    sub={[
                      daySheets.sets != null
                        ? `${L(UI.teamSets, { s: daySheets.sets })}${rechargedText(t, daySheets)}`
                        : L(UI.teamUnknown),
                      daySheets.short ? shortHint(t, daySheets) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  />
                )}
                <OpItem
                  label={L(UI.totalTime)}
                  value={
                    anyTransit
                      ? L(withText, { time: fmtTime(totalWith) })
                      : t('cards.tile.inMission', { time: fmtTime(stats?.flightTimeS) })
                  }
                  sub={
                    anyTransit
                      ? t('cards.tile.inMission', { time: fmtTime(stats?.flightTimeS) })
                      : null
                  }
                />
                <OpItem
                  label={nFlights > 1 ? t('stats.longest') : t('stats.vsBattery')}
                  value={
                    <>
                      {longest.label && nFlights > 1 ? `${longest.label} · ` : ''}
                      {fmtClock(longest.totalS)}
                      {useful ? (
                        <span className="font-normal text-slate-300">
                          {' '}
                          {t('stats.ofUseful', { u: fmtClock(useful) })}
                        </span>
                      ) : null}
                    </>
                  }
                  tone={longestLevel}
                  sub={
                    longestFrac != null
                      ? t('stats.usefulPct', { p: Math.round(longestFrac * 100) })
                      : null
                  }
                >
                  {useful ? (
                    <UsefulBar
                      flightS={longest.flightS}
                      transitS={longest.transitS}
                      usefulS={useful}
                      label={barLabel({ ...longest, label: longest.label ?? '' })}
                    />
                  ) : null}
                </OpItem>
                {worst && fin(vlosM) && (
                  <OpItem
                    label={t('bases.sheet.vlos')}
                    value={L(UI.vlosWorst, {
                      vlos: Math.round(vlosM),
                      worst: Math.round(worst.f.worstVlosM),
                      flight: worst.label,
                    })}
                    tone={sheetRows.some((r) => r.f.withinVlos === false) ? 'near' : 'ok'}
                    sub={
                      sheetRows.some((r) => r.f.withinVlos === false)
                        ? t('bases.sheet.outOfVlos')
                        : null
                    }
                  />
                )}
              </dl>
            </div>
          )}
          <div className="rep-box rounded-[10px] border border-slate-800 bg-surface p-3.5">
            <h3 className="m-0 mb-2.5 text-[13.5px] font-semibold">{L(UI.legendTitle)}</h3>
            <ul className="m-0 flex list-none flex-col gap-[9px] p-0 text-[12.5px] text-slate-200">
              {firstBase && (
                <li className="flex items-center gap-2.5">
                  <span className="rep-swatch inline-flex rounded-full shadow-[0_0_0_2px_#FFFFFF]">
                    <BaseDot
                      label={firstBase.label}
                      color={firstBase.color || BASE_COLOR}
                      size="h-[22px] w-[22px] text-[11px]"
                    />
                  </span>
                  {L(UI.legendBase)}
                </li>
              )}
              {groups.length > 1 ? (
                <li className="flex items-center gap-2.5">
                  <FlightBadge label={groups[0].label} color={groups[0].color} />
                  {L(UI.legendFlight)}
                </li>
              ) : (
                <li className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="rep-swatch h-0.5 w-[34px] flex-none"
                    style={{ background: LINE_COLOR }}
                  />
                  {L(UI.legendLines)}
                </li>
              )}
              <li className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="rep-swatch rep-outline h-0.5 w-[34px] flex-none bg-slate-100"
                />
                {L(UI.legendArea)}
              </li>
              {validGcps.length > 0 && (
                <li className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="rep-swatch ml-[11px] mr-[11px] h-3 w-3 flex-none border border-white"
                    style={{
                      background: `conic-gradient(${GCP_COLOR} 0 25%, #0f172a 25% 50%, ${GCP_COLOR} 50% 75%, #0f172a 75%)`,
                    }}
                  />
                  {L(UI.legendGcp)}
                </li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </Card>
  )
}

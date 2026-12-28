// Relatório da missão: os voos, por base quando as há, e as fichas das bases.
import { heightRange, rangeText } from '../../i18n/format.js'
import { placeBadge, placeName } from '../../i18n/places.js'
import { dayFlightsText, totalTimeNote } from '../../i18n/sets.js'
import { specLine } from '../../i18n/spec.js'
import BaseFieldSheets, { viewCaveatText, viewTerrainText } from '../BaseFieldSheets.jsx'
import { fmtClock, fmtTime } from '../StatsPanel.jsx'
import { Button } from '../ui/Button.jsx'
import { DASH, fin, fmt, fmtKm, fmtMin, minutes, sum } from './format.js'
import { BaseDot, Card, levelOf, TONE_TEXT, UsefulBar } from './shared.jsx'
import { UI } from './texts.js'

/**
 * A tabela dos voos (por base, ou simples sem bases), os dias, o que é comum e as fichas.
 * @param {{
 *   useful: any,
 *   L: (v: any, vars?: any) => string,
 *   usefulOf: (...args: any[]) => any,
 *   pctOf: (...args: any[]) => any,
 *   longest: any,
 *   rows: any,
 *   withBases: boolean,
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   sameTransit: any,
 *   barLabel: (...args: any[]) => any,
 *   sameRequested: any,
 *   viewRow: (...args: any[]) => any,
 *   worst: any,
 *   sheetRows: any,
 *   sheets: any,
 *   basesText: string,
 *   nFlights: number,
 *   anyTransit: boolean,
 *   ops: any,
 *   flightsText: string,
 *   allClean: any,
 *   viewPending: any,
 *   days: any,
 *   sheetsOpen: boolean,
 *   setSheetsOpen: (...args: any[]) => any,
 *   daySheets: any,
 *   done?: Set<string>|null,
 *   lineSurvey: boolean,
 *   areaHa: number|null|undefined,
 * }} props
 */
export default function FlightsCard({
  useful,
  L,
  usefulOf,
  pctOf,
  longest,
  rows,
  withBases,
  t,
  sameTransit,
  barLabel,
  sameRequested,
  viewRow,
  worst,
  sheetRows,
  sheets,
  basesText,
  nFlights,
  anyTransit,
  ops,
  flightsText,
  allClean,
  viewPending,
  days,
  sheetsOpen,
  setSheetsOpen,
  daySheets,
  done = null,
  lineSurvey,
  areaHa,
}) {
  // só a missão de Área tem uma área por voo
  const hasArea = rows.some((r) => fin(r.areaHa))
  // os feitos no registo de voos; sem nenhum, só a contagem
  const nDone = rows.filter((r) => done?.has(r.label)).length
  const flownText = done && L(UI.flownOf, { done: nDone, n: rows.length })
  const stateOf = (r) => nDone > 0 && L(done?.has(r.label) ? UI.flownYes : UI.flownNo)
  /* ---------------------------- A tabela dos voos ---------------------------- */
  const cell = 'px-2.5 py-[7px] align-middle'
  // a base, a zona e a cota: ao meio numa linha, no alto da primeira com várias
  const baseCell = (span) => `px-2.5 py-[7px] ${span > 1 ? 'align-top' : 'align-middle'}`
  // sem bases, uma linha por voo: mais baixa
  const nbCell = 'px-2.5 py-1 align-middle'
  const head = 'px-2.5 py-1.5 text-left align-bottom font-normal leading-tight'
  const headMain = 'rep-wrap block xl:whitespace-nowrap text-xs font-semibold text-slate-300'
  const headSub = 'rep-sub block text-[11.5px] text-slate-400'
  // o cabeçalho de uma coluna: o nome e, por baixo, o que a coluna diz
  const colHead = (main, below = null, right = false) => (
    <th scope="col" className={right ? `${head} text-right` : head}>
      <span className={headMain}>{main}</span>
      {below != null && <span className={headSub}>{below}</span>}
    </th>
  )
  const sub = 'rep-sub block text-xs text-slate-400'
  const timeHead = useful ? L(UI.cTimeUseful, { u: fmtClock(useful) }) : L(UI.cTime)
  const timeCell = (r) => {
    const u = usefulOf(r)
    const pct = pctOf(r)
    const level = u ? levelOf(r.totalS / u) : 'ok'
    const isLongest = r === longest && rows.length > 1
    // sem bases não há deslocação: numa linha, os minutos e a percentagem do útil
    if (!withBases)
      return (
        <span className={`rep-wrap whitespace-nowrap ${TONE_TEXT[level]}`}>
          {[
            `${minutes(r.totalS)} min`,
            pct == null
              ? null
              : isLongest
                ? L(UI.longest, { pct, clock: fmtClock(r.totalS) })
                : `${pct} %`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      )
    // o tempo de voo do bloco, sem a deslocação (o «Tempo (min)» dos blocos);
    // com ele, só a percentagem (o cabeçalho diz «% útil»), para a coluna
    // não roubar largura às outras
    const fly = r.transitS > 0 ? L(UI.flyMin, { min: fmtMin(r.flightS) }) : null
    const subParts = [
      fly,
      pct != null
        ? isLongest
          ? L(UI.longest, { pct, clock: fmtClock(r.totalS) })
          : fly
            ? `${pct} %`
            : t('mp.flight.pct', { p: pct })
        : null,
      sameTransit == null && r.transitS > 0 ? L(UI.transitOf, { min: minutes(r.transitS) }) : null,
    ].filter(Boolean)
    return (
      <span className="rep-time flex min-w-[150px] flex-col gap-0.5">
        <span className="flex h-4 items-center gap-2.5">
          {u ? (
            <UsefulBar flightS={r.flightS} transitS={r.transitS} usefulS={u} label={barLabel(r)} />
          ) : null}
          <span
            className={`flex-none text-right tabular-nums ${u ? 'w-[46px]' : ''} ${TONE_TEXT[level]}`}
          >
            {minutes(r.totalS)} min
          </span>
        </span>
        {subParts.length > 0 && (
          // parte entre as partes e não a meio de uma («2 min de deslocação»)
          <span className={sub}>
            {subParts
              .join(' · ')
              .split(' · ')
              .map((p) => p.replace(/ /g, '\u00a0'))
              .join(' · ')}
          </span>
        )}
      </span>
    )
  }

  // as linhas de cada base juntas (os voos de uma base são seguidos): a
  // base, a zona e a cota uma vez, com as linhas dos voos dela
  const runs = []
  for (const r of rows) {
    const last = runs[runs.length - 1]
    if (last && r.sheet && last.sheet === r.sheet) last.rows.push(r)
    else runs.push({ sheet: r.sheet, rows: [r] })
  }
  const baseGap = () => <td colSpan={3} className="p-0" />

  const baseCells = (sh, span) => {
    const zone = sh.noTerrain ? (
      <span className="block text-amber-300">{t('bases.zoneNoTerrain')}</span>
    ) : sh.calibration || sh.target ? (
      <span className="block">{t(sh.target ? 'bases.targetZone' : 'bases.calZone')}</span>
    ) : sh.reduced ? (
      <>
        {/* «40 m, reduzida» numa linha (no papel parte, se faltar largura) */}
        <span className="rep-wrap block whitespace-nowrap text-amber-300">
          {L(sameRequested == null ? UI.zoneReducedFrom : UI.zoneReduced, {
            r: Math.round(sh.radiusM),
            req: Math.round(sh.requestedRadiusM),
          })}
        </span>
        <span className="rep-wrap block xl:whitespace-nowrap text-xs text-[#D9CBA6]">
          {L(UI.zoneRelief, {
            relief: Math.round(sh.cause?.reliefM ?? 0),
            at: Math.round(sh.cause?.atM ?? 0),
          })}
        </span>
      </>
    ) : (
      <>
        <span className="block">{`${Math.round(sh.radiusM)} m`}</span>
        <span className={sub}>{L(UI.zoneNone)}</span>
      </>
    )
    return (
      <>
        <th
          scope="row"
          rowSpan={span}
          className={`${baseCell(span)} text-left font-normal`}
          data-testid="report-base"
          data-base-label={sh.label}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <BaseDot label={placeBadge(sh)} color={sh.color} />
            <span className="min-w-0">
              <span className="block text-[13.5px] font-semibold">{placeName(t, sh)}</span>
              {sh.links ? (
                <a
                  href={sh.links.https}
                  target="_blank"
                  rel="noreferrer"
                  title={t('bases.sheet.open')}
                  className="rep-wrap block xl:whitespace-nowrap text-xs text-sky-300 no-underline hover:text-sky-200"
                >
                  {sh.coords}
                </a>
              ) : (
                <span className={sub}>{sh.coords || DASH}</span>
              )}
            </span>
          </span>
        </th>
        <td rowSpan={span} className={baseCell(span)}>
          {zone}
        </td>
        <td rowSpan={span} className={baseCell(span)}>
          {sh.refElev != null ? (
            <>
              <span className="block">{`${Math.round(sh.refElev)} m`}</span>
              {!sh.target && (
                <span className={sub}>{L(UI.gainUpTo, { gain: Math.round(sh.gainM ?? 0) })}</span>
              )}
            </>
          ) : (
            DASH
          )}
        </td>
      </>
    )
  }

  const flightBody = runs.map((run) => {
    const entries = run.rows.map((r) => ({ r, view: viewRow(r) }))
    const lines = entries.reduce((n, x) => n + (x.view ? 2 : 1), 0)
    // até três linhas a base ocupa-as todas e sai inteira no papel; com mais,
    // fica na primeira e as outras levam o espaço dela, para o papel poder
    // partir entre os voos (o Chromium não parte as linhas de um rowSpan)
    const span = lines <= 3 ? lines : 1
    const gap = () => (span > 1 ? null : baseGap())
    return (
      <tbody
        key={run.rows[0].key}
        className={`${lines <= 3 ? 'rep-run ' : ''}border-t border-raised`}
      >
        {entries.map(({ r, view }, i) => {
          const isWorst = worst != null && r === worst && sheetRows.length > 1
          const out = r.f && r.f.withinVlos === false
          // as linhas seguintes da mesma base: o traço só nas colunas do voo
          const line = i > 0 ? 'border-t border-raised' : ''
          return [
            <tr
              key={r.key}
              data-testid="report-block-row"
              data-flight={r.label}
              className="rep-row text-[13px] leading-snug tabular-nums"
            >
              {i > 0 ? (
                gap()
              ) : run.sheet ? (
                baseCells(run.sheet, span)
              ) : (
                <td rowSpan={span} colSpan={3} className={`${baseCell(span)} text-slate-400`}>
                  {DASH}
                </td>
              )}
              <td className={`${cell} whitespace-nowrap ${line}`}>
                {r.f?.rthM != null ? `${Math.round(r.f.rthM)} m` : DASH}
              </td>
              <th scope="row" className={`${cell} text-left font-normal ${line}`}>
                <span className="block font-semibold">{r.label}</span>
                {stateOf(r) && (
                  <span data-testid="report-flown" className={sub}>
                    {stateOf(r)}
                  </span>
                )}
                <span className={`rep-wrap xl:whitespace-nowrap ${sub}`}>
                  {hasArea && `${fmt(r.areaHa, 2, 'ha')} · `}
                  {fmtKm(r.routeM)} km
                </span>
                {lineSurvey && (
                  <span className={`rep-wrap xl:whitespace-nowrap ${sub}`}>
                    {L(UI.linesKm, { km: fmtKm(r.linesM) })}
                  </span>
                )}
              </th>
              <td className={`${cell} ${line}`}>{timeCell(r)}</td>
              <td className={`${cell} whitespace-nowrap ${line}`}>
                {r.f?.h1M != null
                  ? `${heightRange(t, r.f.hminM ?? r.f.h1M, r.f.hmaxM ?? r.f.h1M)} m`
                  : DASH}
              </td>
              <td
                className={`${cell} text-right ${line} ${isWorst ? 'font-semibold' : ''} ${out ? 'text-amber-300' : ''}`}
              >
                <span className="whitespace-nowrap">
                  {fin(r.f?.worstVlosM) ? `${Math.round(r.f.worstVlosM)} m` : DASH}
                </span>
                {out && <span className="block text-xs">{t('bases.sheet.outOfVlos')}</span>}
              </td>
            </tr>,
            view ? (
              <tr key={`${r.key}-view`} className="rep-row text-xs">
                {gap()}
                <td
                  colSpan={5}
                  className={`px-2.5 pb-2 pt-0 ${
                    r.f.view.hidden > 0 || r.f.view.radioOnly > 0
                      ? 'text-amber-300'
                      : 'text-slate-300'
                  }`}
                >
                  <span className="text-slate-400">{t('bases.sheet.view')}:</span> {view}
                </td>
              </tr>
            ) : null,
          ]
        })}
      </tbody>
    )
  })

  const refs = sheets.map((x) => x.refElev).filter(fin)
  const rths = sheetRows.map((r) => r.f.rthM).filter(fin)
  const hmins = sheetRows.map((r) => r.f.hminM ?? r.f.h1M).filter(fin)
  const hmaxs = sheetRows.map((r) => r.f.hmaxM ?? r.f.h1M).filter(fin)
  const nReduced = sheets.filter((x) => x.reduced).length
  const range = (list, unit = ' m') =>
    list.length ? `${rangeText(Math.min(...list), Math.max(...list), Math.round)}${unit}` : DASH
  const areaSumHa = sum(rows, (r) => r.areaHa)
  const areaSum = fmt(areaSumHa, 2, 'ha')
  const kmSum = `${fmtKm(sum(rows, (r) => r.routeM))} km`
  const linesSum = lineSurvey ? L(UI.linesKm, { km: fmtKm(sum(rows, (r) => r.linesM)) }) : null
  const totals = (
    <tfoot>
      <tr className="rep-total border-t border-slate-700 bg-sunken text-[13px] leading-snug tabular-nums">
        <td className={cell}>
          <span className="block font-semibold">{L(UI.total)}</span>
          <span className={sub}>
            {`${basesText} · ${nFlights === 1 ? L(UI.setsOne) : L(UI.setsN, { n: nFlights })}`}
          </span>
        </td>
        <td className={`${cell} ${nReduced > 0 ? 'text-amber-300' : 'text-slate-400'}`}>
          {nReduced === 0
            ? L(UI.zonesNone)
            : L(nReduced === 1 ? UI.zonesReducedOne : UI.zonesReduced, { n: nReduced })}
        </td>
        <td className={`${cell} whitespace-nowrap`}>{range(refs)}</td>
        <td className={`${cell} whitespace-nowrap`}>{range(rths)}</td>
        <td className={cell}>
          {hasArea && <span className="block whitespace-nowrap">{areaSum}</span>}
          <span className={`whitespace-nowrap ${sub}`}>{kmSum}</span>
          {linesSum && <span className={`whitespace-nowrap ${sub}`}>{linesSum}</span>}
        </td>
        <td className={cell}>
          {ops && (
            <>
              <span className="block whitespace-nowrap font-semibold">{fmtTime(ops.totalS)}</span>
              <span className={sub}>{totalTimeNote(t, ops)}</span>
              {ops.groundPerFlightS > 0 && (
                <span className={sub}>{L(UI.flownSum, { time: fmtTime(ops.flownS) })}</span>
              )}
            </>
          )}
        </td>
        <td className={`${cell} whitespace-nowrap text-slate-400`}>
          {hmins.length ? `${heightRange(t, Math.min(...hmins), Math.max(...hmaxs))} m` : DASH}
        </td>
        <td className={`${cell} whitespace-nowrap text-right`}>
          {worst ? L(UI.maxVlos, { m: Math.round(worst.f.worstVlosM) }) : DASH}
        </td>
      </tr>
    </tfoot>
  )

  // Sem bases (sem deslocação): uma linha por voo, numa tabela, ou em duas
  // lado a lado com muitos voos (metade em cada uma, pela ordem de voo), e o
  // total numa linha por baixo
  const nbHalves =
    !withBases && rows.length > 12
      ? [rows.slice(0, Math.ceil(rows.length / 2)), rows.slice(Math.ceil(rows.length / 2))]
      : [rows]
  const nbTable = (list, k) => (
    <div key={k} className="rep-scroll overflow-x-auto rounded-[9px] border border-slate-800">
      <table className="rep-table rep-nb w-full border-collapse text-left">
        <caption className="sr-only">
          {nbHalves.length > 1
            ? `${L(UI.flights)} ${list[0].label}–${list[list.length - 1].label}`
            : L(UI.flights)}
        </caption>
        <colgroup>
          {[
            'flight',
            ...(hasArea ? ['area'] : []),
            'dist',
            ...(lineSurvey ? ['dist'] : []),
            'time',
          ].map((c, i) => (
            <col key={i} className={`rep-c-${c}`} />
          ))}
        </colgroup>
        <thead className="bg-sunken">
          <tr>
            {colHead(t('bases.sheet.flight'))}
            {hasArea && colHead(L(UI.cArea))}
            {colHead(L(UI.cDistance), L(UI.cDistanceSub))}
            {lineSurvey && colHead(L(UI.cLines), L(UI.cLinesSub))}
            {colHead(timeHead, useful ? L(UI.cTimeSubPct) : null)}
          </tr>
        </thead>
        <tbody>
          {list.map((r) => (
            <tr
              key={r.key}
              data-testid="report-block-row"
              data-flight={r.label}
              className="rep-row border-t border-raised text-[13px] leading-snug tabular-nums"
            >
              <th scope="row" className={`${nbCell} text-left font-normal`}>
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="rep-swatch inline-block h-2.5 w-2.5 flex-none rounded-full"
                    style={{ backgroundColor: r.color }}
                  />
                  <span className="font-semibold">{r.label}</span>
                  {stateOf(r) && (
                    <span data-testid="report-flown" className="text-xs text-slate-400">
                      {stateOf(r)}
                    </span>
                  )}
                </span>
              </th>
              {hasArea && (
                <td className={`${nbCell} whitespace-nowrap`}>{fmt(r.areaHa, 2, 'ha')}</td>
              )}
              <td className={`${nbCell} whitespace-nowrap`}>{fmtKm(r.routeM)} km</td>
              {lineSurvey && (
                <td className={`${nbCell} whitespace-nowrap`}>{fmtKm(r.linesM)} km</td>
              )}
              <td className={nbCell}>{timeCell(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
  // a área de cada voo é a das suas linhas, e a soma não é a do contorno
  const areaNote = hasArea && fin(areaHa) && Math.abs(areaSumHa - areaHa) >= 0.05 && (
    <p data-testid="report-area-note" className="rep-muted m-0 mt-2 text-xs text-slate-400">
      {L(UI.areaNote, { sum: fmt(areaSumHa, 2), area: fmt(areaHa, 2) })}
    </p>
  )
  const nbTotal = (
    <p className="rep-total rep-box m-0 mt-2 flex flex-wrap gap-x-4 gap-y-1 rounded-[9px] border border-slate-700 bg-sunken px-3 py-2 text-[13px] tabular-nums">
      <span className="font-semibold">{L(UI.total)}</span>
      <span>{flightsText}</span>
      {hasArea && <span>{areaSum}</span>}
      <span>{kmSum}</span>
      {linesSum && <span>{linesSum}</span>}
      {ops && (
        <span>
          <strong className="font-semibold">{fmtTime(ops.totalS)}</strong> {totalTimeNote(t, ops)}
          {ops.groundPerFlightS > 0 && ` · ${L(UI.flownSum, { time: fmtTime(ops.flownS) })}`}
        </span>
      )}
    </p>
  )

  // o que é igual em todos os voos, por cima da tabela
  const common = withBases
    ? [
        sheets[0]?.params ? specLine(t, sheets[0].params) : null,
        sameRequested != null ? L(UI.commonZone, { r: sameRequested }) : null,
        fin(sheets[0]?.takeoffM) ? L(UI.commonTakeoff, { m: sheets[0].takeoffM }) : null,
        L(UI.commonSets),
        sameTransit ? L(UI.commonTransit, { min: sameTransit }) : null,
        allClean ? L(UI.commonView) : viewPending ? L(UI.commonViewPending) : null,
      ].filter(Boolean)
    : []
  const viewTerrain = sheets.find((x) => x.viewTerrain)?.viewTerrain ?? null
  const files = sheetRows.map((r) => r.f.file)
  const filesLine =
    sheetRows.length > 0 && files.every(Boolean)
      ? files.length === 1
        ? L(UI.fileOne, { file: files[0] })
        : L(UI.filesRange, { first: files[0], last: files[files.length - 1] })
      : null

  return (
    <Card
      id="rep-voos"
      title={L(withBases ? UI.flightsByBase : UI.flights)}
      note={[
        withBases
          ? L(UI.flightsNoteBases, { bases: basesText, flights: flightsText })
          : L(UI.flightsNote, { flights: flightsText }),
        flownText,
      ]
        .filter(Boolean)
        .join(' · ')}
      className="rep-flow"
    >
      {days?.length > 1 && (
        <div
          data-testid="report-days"
          className="rep-box mb-3 rounded-[9px] border border-slate-800 bg-sunken px-3.5 py-3"
        >
          <h3 className="m-0 mb-1.5 text-[13.5px] font-semibold">{t('days.title')}</h3>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px] tabular-nums text-slate-200">
            {days.map((d) => (
              <li key={d.day}>
                <strong className="font-semibold text-slate-100">
                  {t('days.day', { d: d.day })}
                </strong>{' '}
                · {dayFlightsText(t, d)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {withBases && (common.length > 0 || viewTerrain || filesLine) && (
        <div className="rep-box mb-3 flex flex-col gap-[5px] rounded-[9px] border border-slate-800 bg-sunken px-3.5 py-3">
          {common.length > 0 && (
            <p className="m-0 text-[13px] leading-normal text-slate-200">
              <strong className="font-semibold text-slate-100">{L(UI.commonLead)}</strong>{' '}
              {common.join(' · ')}.
            </p>
          )}
          {viewTerrain && (
            <p className="rep-muted m-0 text-xs leading-normal text-slate-400">
              {t('bases.view.model', { model: viewTerrainText(t, viewTerrain) })}{' '}
              {viewCaveatText(t, viewTerrain)} {t('bases.view.point')} {t('bases.view.radioRule')}
            </p>
          )}
          {filesLine && (
            <p className="rep-muted m-0 text-xs leading-normal text-slate-400 wrap-anywhere">
              {filesLine}
            </p>
          )}
        </div>
      )}
      {withBases ? (
        <div className="rep-scroll overflow-x-auto rounded-[9px] border border-slate-800">
          <table className="rep-table w-full border-collapse text-left">
            <caption className="sr-only">{L(UI.flightsByBase)}</caption>
            <colgroup>
              {['base', 'zone', 'ref', 'rth', 'flight', 'time', 'heights', 'vlos'].map((c) => (
                <col key={c} className={`rep-c-${c}`} />
              ))}
            </colgroup>
            <thead className="bg-sunken">
              <tr>
                {colHead(L(UI.cBase), L(UI.cBaseSub))}
                {colHead(L(UI.cZone), L(UI.cZoneSub))}
                {colHead(t('bases.sheet.ref'), L(UI.cRefSub))}
                {colHead(L(UI.cRth), L(UI.cRthSub))}
                {colHead(t('bases.sheet.flight'), L(hasArea ? UI.cFlightSub : UI.cFlightSubRoute))}
                {colHead(
                  timeHead,
                  useful
                    ? L(anyTransit ? UI.cTimeSub : UI.cTimeSubPct)
                    : anyTransit
                      ? L(UI.cTimeSubNoUseful)
                      : null,
                )}
                {colHead(t('bases.sheet.heights'), L(UI.cHeightsSub))}
                {colHead(L(UI.cVlos), L(UI.cVlosSub), true)}
              </tr>
            </thead>
            {flightBody}
            {totals}
          </table>
        </div>
      ) : (
        <>
          <div
            className={`grid grid-cols-1 items-start gap-3 ${
              nbHalves.length > 1 ? 'rep-twoup lg:grid-cols-2' : ''
            }`}
          >
            {nbHalves.map(nbTable)}
          </div>
          {nbTotal}
        </>
      )}
      {areaNote}

      {/* as fichas inteiras de cada base (BaseFieldSheets), a um clique */}
      {sheets.length > 0 && (
        <div data-testid="report-bases" className="rep-bases mt-3">
          <div className="no-print flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Button
              variant="secondary"
              size="md"
              aria-expanded={sheetsOpen}
              aria-controls="rep-fichas"
              onClick={() => setSheetsOpen((v) => !v)}
            >
              {sheets.length === 1
                ? L(
                    sheetsOpen
                      ? UI.sheetsHideOne
                      : sheets[0].target
                        ? UI.sheetsShowTarget
                        : sheets[0].calibration
                          ? UI.sheetsShowCal
                          : UI.sheetsShowOne,
                    { label: sheets[0].label },
                  )
                : L(
                    sheetsOpen
                      ? UI.sheetsHide
                      : sheets.some((s) => s.calibration)
                        ? UI.sheetsShowWithCal
                        : UI.sheetsShow,
                    { n: sheets.length },
                  )}
            </Button>
            <span className="text-xs text-slate-400">{L(UI.sheetsHint)}</span>
          </div>
          <div id="rep-fichas" hidden={!sheetsOpen} className="mt-3">
            {sheetsOpen && (
              <>
                <h3 className="m-0 mb-2 text-[13.5px] font-semibold">{t('bases.sheet.title')}</h3>
                <BaseFieldSheets
                  day={daySheets}
                  sheets={sheets}
                  cardClass="rep-base bg-surface"
                  tableClass="rep-sheet-table"
                />
              </>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}

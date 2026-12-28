// Cartão 7 do painel da área: resumo da missão e exportação.
import { rechargedText, totalTimeNote } from '../../i18n/sets.js'
import { tCount } from '../../i18n/format.js'
import { batteryLabel } from '../../mission/equipment.js'
import { FlightExports } from '../BasesPanel.jsx'
import BatterySetsNote from '../BatterySetsNote.jsx'
import { IconDownload } from '../Icons.jsx'
import { Button, buttonClass } from '../ui/Button.jsx'
import { Notice } from '../ui/Notice.jsx'
import { Section } from '../ui/Section.jsx'
import { fmtClock, fmtTime } from './shared.jsx'

/**
 * Cartão 7 do painel: resumo da missão e exportação.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   sec: Function,
 *   exportSummary: string,
 *   exportStatus: any,
 *   summary: any,
 *   ops: any,
 *   totalS: number,
 *   setsCheck: any,
 *   battery: any,
 *   preflightBlockers: string[],
 *   onShowPreflight: (...args: any[]) => any,
 *   perFlight: boolean,
 *   exportFlights: any,
 *   basesPanel: any,
 *   onExportMission: (...args: any[]) => any,
 *   canExportMission: boolean,
 *   exportMissionTitle: string,
 *   exportMissionLabel: string,
 *   exportKml: any,
 * }} props
 */
export default function SummaryCard({
  t,
  sec,
  exportSummary,
  exportStatus,
  summary,
  ops,
  totalS,
  setsCheck,
  battery,
  preflightBlockers,
  onShowPreflight,
  perFlight,
  exportFlights,
  basesPanel,
  onExportMission,
  canExportMission,
  exportMissionTitle,
  exportMissionLabel,
  exportKml,
}) {
  // sem divisão não há conta por blocos (setsCheck): a das Métricas, que é a mesma
  const needed = setsCheck?.flights ?? (summary?.flights ? ops?.needed : null)
  const team = setsCheck ? setsCheck.sets : ops?.sets
  return (
    <Section
      n={7}
      title={t('cards.summary')}
      summary={exportSummary}
      summaryOpen
      status={exportStatus}
      testId="card-resumo"
      {...sec('resumo')}
    >
      <dl data-testid="summary-stats" className="grid grid-cols-2 gap-2">
        {[
          {
            k: t('cards.summary.flights'),
            v: summary?.flights ? String(summary.flights) : '—',
            sub: ops?.base
              ? t('cards.tile.fromBase', { b: ops.base })
              : ops?.bases > 0
                ? tCount(t, 'cards.tile.inBases', ops.bases, { n: ops.bases })
                : null,
          },
          {
            k: t('cards.tile.total'),
            v: fmtTime(totalS),
            sub: [
              totalTimeNote(t, ops),
              Number.isFinite(summary?.timeS)
                ? t('cards.tile.inMission', { time: fmtTime(summary.timeS) })
                : null,
            ]
              .filter(Boolean)
              .join(' · '),
            title: t('stats.totalTimeHint', { note: totalTimeNote(t, ops) }),
          },
          {
            k: t('cards.summary.sets'),
            v: needed > 0 ? String(needed) : '—',
            sub: !(needed > 0)
              ? null
              : team != null
                ? `${tCount(t, 'cards.tile.needed', needed, { s: team })}${rechargedText(t, setsCheck)}`
                : tCount(t, 'cards.tile.neededOnly', needed, {}),
          },
          {
            k: t(Number.isFinite(summary?.marginHa) ? 'stats.areaDrawn' : 'stats.area'),
            v: Number.isFinite(summary?.areaHa) ? `${summary.areaHa.toFixed(2)} ha` : '—',
            sub: [
              Number.isFinite(summary?.marginHa)
                ? t('stats.withMargin', { ha: summary.marginHa.toFixed(2) })
                : null,
              Number.isFinite(summary?.photos)
                ? tCount(t, 'cards.tile.photos', summary.photos, { n: summary.photos })
                : null,
            ]
              .filter(Boolean)
              .join(' · '),
          },
        ].map(({ k, v, sub, title }) => (
          <div
            key={k}
            title={title}
            className="rounded-[9px] border border-slate-800 bg-sunken px-3 py-2.5"
          >
            <dt className="text-xs text-slate-400">{k}</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-100">{v}</dd>
            {sub && <dd className="text-xs leading-snug text-slate-400">{sub}</dd>}
          </div>
        ))}
      </dl>
      {ops?.longest && (
        <div
          data-testid="summary-longest"
          data-tone={ops.level}
          className="rounded-[9px] border border-slate-800 bg-sunken px-3 py-2.5"
        >
          <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
            <span className="text-slate-300">
              {ops.flights > 1 && ops.longest.label
                ? t('stats.longestOf', { label: ops.longest.label })
                : t('stats.longest')}
            </span>
            <span
              className={`font-semibold tabular-nums ${
                ops.level === 'over'
                  ? 'text-red-300'
                  : ops.level === 'near'
                    ? 'text-amber-300'
                    : 'text-slate-100'
              }`}
            >
              {fmtClock(ops.longest.timeS)}
              {ops.usefulS ? (
                <span className="font-normal text-slate-400">
                  {' '}
                  {t('stats.ofUseful', { u: fmtClock(ops.usefulS) })}
                </span>
              ) : null}
            </span>
          </div>
          {/* o que o voo gasta fora da rota (trânsito, descolagem e aterragem), #94 */}
          {ops.longest.routeS > 0 && ops.longest.timeS - ops.longest.routeS >= 1 && (
            <div
              className="mt-0.5 text-right text-[11.5px] tabular-nums text-slate-400"
              data-testid="ops-route-only"
            >
              {t('stats.routeOnly', { r: fmtClock(ops.longest.routeS) })}
            </div>
          )}
          {ops.longestFrac != null && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full ${
                  ops.level === 'over'
                    ? 'bg-red-400'
                    : ops.level === 'near'
                      ? 'bg-amber-400'
                      : 'bg-sky-400'
                }`}
                style={{ width: `${Math.min(100, Math.round(ops.longestFrac * 100))}%` }}
              />
            </div>
          )}
        </div>
      )}
      <BatterySetsNote check={setsCheck} battery={batteryLabel(battery, t)} />
      {preflightBlockers.length > 0 && (
        <Notice tone="error" testId="summary-blockers">
          <p className="font-semibold text-red-200">{t('cards.summary.blocked')}</p>
          {preflightBlockers.map((txt, i) => (
            <p key={i} className="mt-1">
              {txt}
            </p>
          ))}
          {onShowPreflight && (
            <button
              type="button"
              onClick={onShowPreflight}
              className={`${buttonClass('secondary', 'sm')} mt-2`}
            >
              {t('cards.summary.seeAll')}
            </button>
          )}
        </Notice>
      )}
      {perFlight && <FlightExports {...exportFlights} rows={basesPanel.rows} />}
      {/* o par do cabeçalho, igual em tudo: o mesmo nome, a mesma dica, o
          mesmo preflight e o mesmo ficheiro (com vários voos, o ZIP que o
          cabeçalho escreve: a dica diz qual dos de «Exportar voos» é) */}
      {onExportMission && (
        <Button
          variant="primary"
          size="lg"
          data-testid="summary-export-mission"
          onClick={onExportMission}
          disabled={!canExportMission}
          title={exportMissionTitle ?? undefined}
          icon={<IconDownload className="h-[17px] w-[17px]" />}
          className="w-full"
        >
          {exportMissionLabel}
        </Button>
      )}
      {exportKml && (
        <Button
          data-testid="summary-export-area"
          onClick={exportKml.onExport}
          disabled={exportKml.disabled}
          title={exportKml.title}
          icon={<IconDownload />}
          size="field"
          className="w-full"
        >
          {exportKml.label}
        </Button>
      )}
      {exportKml?.notes.length > 0 && (
        <p
          data-testid="summary-export-area-notes"
          className="text-xs leading-relaxed text-amber-300"
        >
          {exportKml.notes.join(' ')}
        </p>
      )}
    </Section>
  )
}

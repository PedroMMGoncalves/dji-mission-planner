// Relatório da missão: a identificação.
import { sensorCaps } from '../../data/sensorTypes.js'
import { viewTerrainText } from '../BaseFieldSheets.jsx'
import { DASH, fin, fmt } from './format.js'
import { UI } from './texts.js'

/**
 * O título do relatório, as contagens do preflight e a identificação da missão.
 * @param {{
 *   L: (v: any, vars?: any) => string,
 *   mode?: string,
 *   counts: any,
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   countBadges: any,
 *   missionName: string,
 *   dateText: string,
 *   droneLabel: string,
 *   declared?: {standIn: string, enums: string, flown: boolean}|null,
 *   camera: any,
 *   sensor: any,
 *   withBases: boolean,
 *   flightsText: string,
 *   basesText: string,
 *   stats: any,
 *   terrainModel: any,
 *   unc: any,
 * }} props
 */
export default function IdentCard({
  L,
  mode = 'area',
  counts,
  t,
  countBadges,
  missionName,
  dateText,
  droneLabel,
  declared = null,
  camera,
  sensor,
  withBases,
  flightsText,
  basesText,
  stats,
  terrainModel,
  unc,
}) {
  return (
    <section
      id="rep-identificacao"
      aria-labelledby="rep-title"
      className="rep-card rounded-xl border border-slate-800 bg-slate-900 px-6 py-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 id="rep-title" className="m-0 text-xl font-semibold tracking-[-0.01em]">
            {L(UI.title)}
          </h1>
          <p className="rep-muted m-0 mt-1 text-[13px] text-slate-400">{L(UI.subtitle)}</p>
        </div>
        {counts && (
          <div className="flex flex-none items-center gap-1.5">
            <span className="mr-0.5 text-xs text-slate-400">{t('preflight.title')}</span>
            {countBadges}
          </div>
        )}
      </div>
      <dl className="rep-ident m-0 mt-4 grid grid-cols-1 gap-x-6 gap-y-3.5 border-t border-slate-800 pt-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [L(UI.mission), missionName || L(UI.untitled)],
          [L(UI.date), dateText],
          [L(UI.platform), droneLabel || DASH],
          ...(camera
            ? [
                [
                  L(sensor?.type === 'camera' ? UI.camera : UI.sensor),
                  sensor?.type === 'camera' && fin(sensor.focalLength)
                    ? `${camera} · ${L(UI.focal, { f: sensor.focalLength })}`
                    : camera,
                ],
              ]
            : []),
          [
            L(UI.mode),
            `${t(mode === 'area' && sensorCaps(sensor?.type).geophysical ? 'mode.geo' : `mode.${mode}`)} · ${withBases ? L(UI.flightsIn, { flights: flightsText, bases: basesText }) : flightsText}`,
          ],
          ...(mode === 'area' || fin(stats?.areaHa)
            ? [
                [
                  t('stats.area'),
                  stats
                    ? [
                        fmt(stats.areaHa, 2, 'ha'),
                        fin(stats.marginHa)
                          ? t('stats.withMargin', { ha: fmt(stats.marginHa, 2) })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : DASH,
                ],
              ]
            : []),
          [
            L(UI.terrain),
            terrainModel
              ? (() => {
                  const x = viewTerrainText(t, terrainModel)
                  return x.charAt(0).toUpperCase() + x.slice(1)
                })()
              : L(UI.noTerrain),
          ],
          ...(unc?.inputs
            ? [[L(UI.positioning), L(unc.inputs.mode === 'rtk' ? UI.posRtk : UI.posGnss)]]
            : []),
        ].map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-slate-400">{k}</dt>
            <dd className="m-0 mt-[3px] text-[13.5px] font-medium tabular-nums wrap-anywhere">
              {v}
            </dd>
          </div>
        ))}
      </dl>
      {declared && (
        <p className="m-0 mt-3 text-xs leading-relaxed" data-testid="rep-declared">
          {t(declared.flown ? 'bases.a4.standInFlown' : 'bases.a4.standInUnflown', declared)}
        </p>
      )}
    </section>
  )
}

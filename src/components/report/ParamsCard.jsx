// Relatório da missão: os parâmetros de voo e as estatísticas.
import { sensorCaps, sensorControls } from '../../data/sensorTypes.js'
import { rangeText } from '../../i18n/format.js'
import { densityMinimumText, fmtTime } from '../StatsPanel.jsx'
import { DASH, fin, fmt, fmtInt, fmtKm } from './format.js'
import { Card } from './shared.jsx'
import { UI } from './texts.js'

/** Linhas rótulo / valor, com uma linha fina por cima de cada uma. */
function KeyRows({ rows }) {
  return (
    <dl className="m-0">
      {rows.map(([label, value, extra]) => (
        <div
          key={label}
          className="rep-kv flex min-h-[38px] items-center justify-between gap-4 border-t border-raised text-[13px]"
        >
          <dt className="text-slate-300">{label}</dt>
          <dd className="m-0 text-right tabular-nums">
            {value}
            {extra != null && extra !== '' && <span className="text-slate-400">{extra}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * Os parâmetros de voo em duas colunas e as estatísticas.
 * @param {{
 *   interval: any,
 *   intervalLimited?: boolean,
 *   p: any,
 *   speed: any,
 *   gsd: any,
 *   gsdOblique?: number|null,
 *   unc: any,
 *   L: (v: any, vars?: any) => string,
 *   terrainFollowOn: boolean,
 *   sensor: any,
 *   pointDensity: any,
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   footprint: any,
 *   spacing: any,
 *   nFlights: number,
 *   stats: any,
 * }} props
 */
export default function ParamsCard({
  interval,
  intervalLimited = false,
  p,
  speed,
  gsd,
  gsdOblique = null,
  unc,
  L,
  terrainFollowOn,
  sensor,
  pointDensity,
  t,
  footprint,
  spacing,
  nFlights,
  stats,
}) {
  // com a câmara a mandar, a frontal é a que se obtém, com a pedida ao lado
  const overlapText =
    intervalLimited && footprint?.along > 0
      ? `${fmt(Math.max(0, 100 * (1 - interval / footprint.along)), 0)} / ${fmt(p.sideOverlap, 0)} % (${t('stats.overlapAsked', { pct: fmt(p.frontOverlap, 0) })})`
      : `${fmt(p.frontOverlap, 0)} / ${fmt(p.sideOverlap, 0)} %`
  const intervalText = !fin(interval)
    ? DASH
    : p.triggerMode === 'time'
      ? speed
        ? `${(interval / speed).toFixed(1)} s`
        : DASH
      : `${interval.toFixed(1)} m`

  // o intervalo [pior, melhor] do GSD só quando, a 2 casas, ainda é um intervalo
  const f2 = (v) => v.toFixed(2)
  const gsdRange = fin(gsd) && unc?.gsd ? rangeText(unc.gsd[0], unc.gsd[1], f2) : null
  // com a passagem nadir extra, as outras duas são oblíquas
  const gsdText =
    fin(gsd) && fin(gsdOblique)
      ? t('stats.gsdBoth', { nadir: f2(gsd), oblique: f2(gsdOblique) })
      : fmt(gsd, 2, 'cm/px')
  const gsdExtra = gsdRange != null && gsdRange !== f2(gsd) ? ` (${gsdRange})` : null
  const paramRows = [
    [L(terrainFollowOn ? UI.pAltitudeTf : UI.pAltitudeRel), fmt(p.altitude, 0, 'm')],
    // um magnetómetro não tem GSD (#108)
    ...(sensorCaps(sensor?.type).noOptics ? [] : [[L(UI.pGsd), gsdText, gsdExtra]]),
    ...(pointDensity
      ? [
          [t('stats.density'), `${Math.round(pointDensity.mean)} pts/m²`],
          [t('stats.densityMin'), `${densityMinimumText(pointDensity)} pts/m²`],
        ]
      : []),
    [L(UI.pSpeed), fmt(p.speed, 1, 'm/s')],
    ...(p.spacingMode === 'manual'
      ? [[L(UI.pManualSpacing), fmt(p.manualSpacing, 1, 'm')]]
      : [[L(UI.pOverlap), overlapText]]),
    ...(unc?.front && unc?.side
      ? [
          [
            t('stats.overlapRange'),
            `${rangeText(unc.front[0], unc.front[1], Math.round)} / ${rangeText(unc.side[0], unc.side[1], Math.round)} %`,
          ],
        ]
      : []),
    ...(footprint && fin(footprint.across)
      ? [
          [
            t('stats.footprint'),
            footprint.along != null
              ? `${footprint.across.toFixed(0)} × ${footprint.along.toFixed(0)} m`
              : t('stats.swath', { v: footprint.across.toFixed(0) }),
          ],
        ]
      : []),
    [L(UI.pSpacing), fmt(spacing, 1, 'm')],
    [
      L(UI.pInterval),
      intervalLimited ? `${intervalText} (${t('stats.intervalLimited')})` : intervalText,
    ],
    [L(UI.pAngle), fin(p.angle) ? `${p.angle.toFixed(0)}°` : DASH],
    [L(UI.pBuffer), fmt(p.bufferPct, 0, '%')],
    // sem gimbal que o ficheiro rode (Mapper+, magnetómetro) não há inclinação a dizer
    ...(sensorControls(sensor).hasGimbal
      ? [[L(UI.pGimbal), fin(p.gimbalPitch) ? `${p.gimbalPitch.toFixed(0)}°` : DASH]]
      : []),
    [L(UI.pCrosshatch), p.crosshatch ? L(UI.yes) : L(UI.no)],
  ]
  const half = Math.ceil(paramRows.length / 2)

  return (
    <Card
      id="rep-parametros"
      title={L(UI.paramsTitle)}
      note={nFlights > 1 ? L(UI.paramsSame) : null}
    >
      <div className="rep-two grid grid-cols-1 gap-x-8 md:grid-cols-2">
        <KeyRows rows={paramRows.slice(0, half)} />
        <KeyRows rows={paramRows.slice(half)} />
      </div>
      {stats ? (
        <dl className="rep-tiles m-0 mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            [t('stats.area'), `${fmt(stats.areaHa, 2)} ha`],
            [t('stats.lines'), fmtInt(stats.lineCount)],
            [t('stats.waypoints'), fmtInt(stats.waypointCount)],
            [t('stats.totalDist'), `${fmtKm(stats.pathLengthM)} km`],
            ...(sensorCaps(sensor?.type).noOptics
              ? []
              : [[t('stats.photos'), fmtInt(stats.photoCount)]]),
            [t('stats.missionTime'), fmtTime(stats.flightTimeS)],
          ].map(([k, v]) => (
            <div
              key={k}
              className="rep-tile min-w-0 rounded-[9px] border border-slate-800 bg-surface px-3 py-2.5"
            >
              <dt className="text-xs text-slate-400">{k}</dt>
              <dd className="m-0 mt-[3px] whitespace-nowrap text-[17px] font-semibold tabular-nums">
                {v}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="m-0 mt-3 text-xs text-slate-400">{L(UI.noStats)}</p>
      )}
    </Card>
  )
}

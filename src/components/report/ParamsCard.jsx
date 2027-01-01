// Relatório da missão: os parâmetros de voo e as estatísticas.
import { heightRange, rangeText } from '../../i18n/format.js'
import {
  calibrationSpecText,
  controlSpecText,
  fovText,
  imuText,
  overlapSpecText,
  pcPhotoText,
  shapeSpecText,
  triggerSpecText,
} from '../../i18n/spec.js'
import { missionTimeOf } from '../../mission/blocks.js'
import { densityMinimumText, fmtTime } from '../StatsPanel.jsx'
import { DASH, fin, fmt, fmtInt, fmtKm } from './format.js'
import { Card } from './shared.jsx'
import { UI } from './texts.js'
import { fileNumber } from '../../utils/units.js'

/** Uma altura ou uma velocidade com as casas do ficheiro. */
const asFlown = (v, unit) => (fin(v) ? `${fileNumber(v)} ${unit}` : DASH)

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
 * Os parâmetros de voo em duas colunas, os do sensor (planSpec), e as estatísticas.
 * @param {{
 *   p: any,
 *   spec: any,
 *   gsd: any,
 *   gsdOblique?: number|null,
 *   unc: any,
 *   L: (v: any, vars?: any) => string,
 *   terrainFollowOn: boolean,
 *   pointDensity: any,
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   footprint: any,
 *   spacing: any,
 *   nFlights: number,
 *   splitText: string|null,
 *   controlText: string|null,
 *   calibrationText: string|null,
 *   stats: any,
 * }} props
 */
export default function ParamsCard({
  p,
  spec,
  gsd,
  gsdOblique = null,
  unc,
  L,
  terrainFollowOn,
  pointDensity,
  t,
  footprint,
  spacing,
  nFlights,
  splitText,
  controlText,
  calibrationText,
  stats,
}) {
  // o intervalo [pior, melhor] do GSD só quando, a 2 casas, ainda é um intervalo
  const f2 = (v) => v.toFixed(2)
  const gsdRange = fin(gsd) && unc?.gsd ? rangeText(unc.gsd[0], unc.gsd[1], f2) : null
  // com a passagem nadir extra, as outras duas são oblíquas
  const gsdText =
    fin(gsd) && fin(gsdOblique)
      ? t('stats.gsdBoth', { nadir: f2(gsd), oblique: f2(gsdOblique) })
      : fmt(gsd, 2, 'cm/px')
  const gsdExtra = gsdRange != null && gsdRange !== f2(gsd) ? ` (${gsdRange})` : null
  const yesNo = (v) => L(v ? UI.yes : UI.no)
  const pct = (v) => fmt(v, 0, '%')
  const angleRow = [L(UI.pAngle), fin(p.angle) ? `${p.angle.toFixed(0)}°` : DASH]
  const spacingRow = [L(UI.pSpacing), fmt(spacing, 1, 'm')]
  const splitRow = [L(UI.pSplit), splitText || DASH]
  const footprintRows =
    footprint && fin(footprint.across)
      ? [
          [
            t('stats.footprint'),
            footprint.along != null
              ? `${footprint.across.toFixed(0)} × ${footprint.along.toFixed(0)} m`
              : t('stats.swath', { v: footprint.across.toFixed(0) }),
          ],
        ]
      : []
  // o que só cada tipo de sensor tem (planSpec): um magnetómetro não tem câmara, e uma L3
  // tem a aquisição e as fotos que o ficheiro lhe dá
  const ofKind = {
    lines: (s) => [
      spacingRow,
      [
        L(UI.pSample),
        s.sampleM != null
          ? L(UI.sample, { m: s.sampleM.toFixed(3), hz: s.sampleHz })
          : L(UI.sampleUnknown),
      ],
      [
        L(UI.pControl),
        [controlSpecText(t, s), s.controlEveryM != null && controlText].filter(Boolean).join(' · '),
      ],
      [L(UI.pOverlapLines), overlapSpecText(t, s)],
      [L(UI.pReciprocal), yesNo(s.reciprocal)],
      [L(UI.pOvershoot), L(UI.overshoot, { m: fmt(s.overshootM, 0, 'm'), s: s.cutS })],
      angleRow,
      [L(UI.pBufferM), s.marginM != null ? fmt(s.marginM, 0, 'm') : L(UI.noMargin)],
      splitRow,
      [
        L(UI.pCalibration),
        [calibrationSpecText(t, s), s.calibration && calibrationText].filter(Boolean).join(' · '),
        null,
        true,
      ],
    ],
    lidar: (s) => [
      ...(pointDensity
        ? [
            [t('stats.density'), `${Math.round(pointDensity.mean)} pts/m²`],
            [
              t('stats.densityMin'),
              densityMinimumText(t, pointDensity),
              pointDensity.minimum == null ? null : ` (${t('stats.densityMinWhere')})`,
            ],
          ]
        : []),
      ...footprintRows,
      ...(s.fov ? [[t('cp.drone.effectiveFov'), fovText(t, s.fov)]] : []),
      spacingRow,
      [L(UI.pSide), pct(s.sidePct)],
      ...(s.acquisition
        ? [
            [t('cp.acq.rate'), t('cp.acq.rateOption', { khz: s.acquisition.rateKhz })],
            [t('cp.acq.returns'), String(s.acquisition.returns)],
            [t('cp.acq.scan'), t(`cp.acq.scan.${s.acquisition.scanMode}`)],
          ]
        : []),
      angleRow,
      [L(UI.pBuffer), pct(p.bufferPct)],
      ...(s.gimbalDeg != null ? [[L(UI.pGimbal), `${s.gimbalDeg.toFixed(0)}°`]] : []),
      [L(UI.pCrosshatch), yesNo(p.crosshatch)],
      splitRow,
      ...(s.acquisition
        ? [
            [L(UI.pPcPhotos), pcPhotoText(t, s.acquisition), null, true],
            [t('cp.acq.imu'), imuText(t, s.acquisition), null, true],
          ]
        : []),
    ],
    photo: (s) => [
      [L(UI.pGsd), gsdText, gsdExtra],
      // com a câmara a mandar, a frontal é a que se obtém, com a pedida ao lado
      [
        L(UI.pOverlap),
        `${fmt(s.frontPct, 0)} / ${pct(s.sidePct)}`,
        s.trigger?.limited
          ? ` (${t('stats.overlapAsked', { pct: fmt(p.frontOverlap, 0) })})`
          : null,
      ],
      ...(unc?.front && unc?.side
        ? [
            [
              t('stats.overlapRange'),
              `${rangeText(unc.front[0], unc.front[1], Math.round)} / ${rangeText(unc.side[0], unc.side[1], Math.round)} %`,
            ],
          ]
        : []),
      ...footprintRows,
      spacingRow,
      [L(UI.pTrigger), triggerSpecText(t, s.trigger)],
      angleRow,
      ...(s.obliqueDeg != null
        ? [[t('cp.orientation.smartOblique'), `${s.obliqueDeg}°`]]
        : [
            [L(UI.pBuffer), pct(p.bufferPct)],
            [L(UI.pGimbal), fin(s.gimbalDeg) ? `${s.gimbalDeg.toFixed(0)}°` : DASH],
            [L(UI.pCrosshatch), yesNo(p.crosshatch)],
          ]),
      splitRow,
    ],
  }
  // nos outros separadores, o que o ficheiro deles leva (modeSpec): a divisão, a margem e o
  // azimute são da área
  const shapeRows = (s) => [
    [L(UI.pShape), shapeSpecText(t, s.shape), null, true],
    ...(s.spacingM != null ? [[L(UI.pSpacing), fmt(s.spacingM, 1, 'm')]] : []),
    ...{
      lines: () => [
        [
          L(UI.pSample),
          s.sampleM != null
            ? L(UI.sample, { m: s.sampleM.toFixed(3), hz: s.sampleHz })
            : L(UI.sampleUnknown),
        ],
      ],
      lidar: () => [
        [L(UI.pSide), pct(s.sidePct)],
        ...(s.acquisition
          ? [
              [t('cp.acq.rate'), t('cp.acq.rateOption', { khz: s.acquisition.rateKhz })],
              [t('cp.acq.returns'), String(s.acquisition.returns)],
              [t('cp.acq.scan'), t(`cp.acq.scan.${s.acquisition.scanMode}`)],
              [L(UI.pPcPhotos), pcPhotoText(t, s.acquisition), null, true],
              [t('cp.acq.imu'), imuText(t, s.acquisition), null, true],
            ]
          : []),
      ],
      photo: () =>
        s.shape.video
          ? [[L(UI.pCapture), t('spec.shape.video')]]
          : [
              [L(UI.pGsd), fmt(s.gsdCm, 2, 'cm/px')],
              s.sidePct == null
                ? [L(UI.pOverlapH), pct(s.frontPct)]
                : [L(UI.pOverlap), `${fmt(s.frontPct, 0)} / ${pct(s.sidePct)}`],
              [L(UI.pTrigger), triggerSpecText(t, s.trigger)],
              ...(s.shape.shots > 1
                ? [[L(UI.pCapture), t('spec.shots', { n: s.shape.shots })]]
                : []),
              ...(fin(s.gimbalDeg) ? [[L(UI.pGimbal), `${s.gimbalDeg.toFixed(0)}°`]] : []),
            ],
    }[s.kind](),
  ]
  const { shape } = spec
  const paramRows = [
    shape && fin(shape.minM)
      ? [L(UI.pHeights), `${heightRange(t, shape.minM, shape.maxM)} m`]
      : [
          L(terrainFollowOn ? UI.pAltitudeTf : UI.pAltitudeRel),
          asFlown(shape ? spec.altitudeM : p.altitude, 'm'),
          spec.followM != null ? ` ±${spec.followM} m` : null,
        ],
    [L(UI.pSpeed), asFlown(shape ? spec.speedMS : p.speed, 'm/s')],
    ...(shape ? shapeRows(spec) : ofKind[spec.kind](spec)),
  ]
  // os textos compridos ocupam a largura toda, por baixo das duas colunas
  const short = paramRows.filter((r) => !r[3])
  const long = paramRows.filter((r) => r[3])
  const half = Math.ceil(short.length / 2)

  return (
    <Card
      id="rep-parametros"
      title={L(UI.paramsTitle)}
      note={nFlights > 1 ? L(UI.paramsSame) : null}
    >
      <div className="rep-two grid grid-cols-1 gap-x-8 md:grid-cols-2">
        <KeyRows rows={short.slice(0, half)} />
        <KeyRows rows={short.slice(half)} />
      </div>
      {long.length > 0 && <KeyRows rows={long} />}
      {stats ? (
        <dl className="rep-tiles m-0 mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ...(!shape || fin(stats.areaHa)
              ? [
                  [
                    t(fin(stats.marginHa) ? 'stats.areaDrawn' : 'stats.area'),
                    `${fmt(stats.areaHa, 2)} ha`,
                  ],
                ]
              : []),
            ...(fin(stats.marginHa)
              ? [[t('stats.areaMargin'), `${fmt(stats.marginHa, 2)} ha`]]
              : []),
            ...(shape ? [] : [[t('stats.lines'), fmtInt(stats.lineCount)]]),
            [t('stats.waypoints'), fmtInt(stats.waypointCount)],
            [t('stats.totalDist'), `${fmtKm(stats.pathLengthM)} km`],
            ...((spec.kind === 'photo' && !shape?.video) || (spec.acquisition && !shape)
              ? [[t('stats.photos'), fmtInt(stats.photoCount)]]
              : []),
            [t('stats.missionTime'), fmtTime(missionTimeOf(stats))],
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

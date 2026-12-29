// O que o cartão 3 mostra com qualquer sensor: os avisos da altura, da velocidade e da rota, as
// direcções das linhas em relação ao bloco e o que saiu do seguimento de terreno.
import { payloadLabel, worstAglShown } from '../../data/drones.js'
import { flightNames, rangeText, tCount } from '../../i18n/format.js'
import { paceWarning, speedLoweredText } from '../../i18n/pace.js'
import { terrainWaypointCount } from '../../mission/blocks.js'
import { errorText } from '../../utils/appError.js'
import { Notice } from '../ui/Notice.jsx'
import { Segmented } from '../ui/Segmented.jsx'

/** Erro do seguimento de terreno (código de useAreaMission) na língua da interface. */
export function followErrorText(res, t) {
  const key = `cp.terrain.err.${res.error}`
  const msg = t(key, { msg: res.detail ?? '' })
  return msg === key ? String(res.error) : msg
}

/**
 * Os avisos e as notas da altura, da velocidade e da rota: sempre à vista, no cartão.
 * @param {{t: import('./magSummary.js').T, tf: boolean, params: any, routeClearance: any, payload: any,
 *   aglWarn: any, triggerWarn: any, speedLowered: any, flownOut: number, waypointWarn: any}} props
 */
export function FlightNotices({
  t,
  tf,
  params,
  routeClearance,
  payload,
  aglWarn,
  triggerWarn,
  speedLowered,
  flownOut,
  waypointWarn,
}) {
  return (
    <>
      {!tf && Number.isFinite(routeClearance?.minM) && Number.isFinite(routeClearance?.maxM) && (
        <p
          data-testid="agl-over-area"
          className={`text-xs leading-relaxed ${
            routeClearance.minM < params.altitude / 2 ? 'text-amber-300' : 'text-slate-400'
          }`}
        >
          {t('cp.flight.aglOverArea', {
            range: rangeText(routeClearance.minM, routeClearance.maxM, Math.round),
          })}
        </p>
      )}
      {params.altitude > 120 && (
        <Notice>
          {t('cp.flight.altWarnPre')} <strong className="text-amber-300">120 m AGL</strong>{' '}
          {t('cp.flight.altWarnPost')}
        </Notice>
      )}
      {aglWarn && (
        <Notice>
          {t('cp.flight.aglCapWarn', {
            payload: payloadLabel(payload, t),
            cap: aglWarn.cap,
            worst: worstAglShown(aglWarn),
          })}
        </Notice>
      )}
      {triggerWarn && <Notice>{paceWarning(t, triggerWarn)}</Notice>}
      {speedLowered && (
        <p className="text-xs leading-relaxed text-slate-300" data-testid="speed-lowered">
          {speedLoweredText(t, speedLowered)}
        </p>
      )}
      {speedLowered && flownOut > 0 && (
        <Notice testId="speed-lowered-flown">
          {tCount(t, 'day.logUnmatched', flownOut, { n: flownOut })}{' '}
          {t('cp.flight.speedLoweredFlown')}
        </Notice>
      )}
      {waypointWarn != null && <Notice>{t('cp.flight.waypointWarn', { n: waypointWarn })}</Notice>}
    </>
  )
}

/**
 * As direcções em relação ao bloco e a que dá menos linhas; `optimalLabel`: o nome desta
 * última (com o magnetómetro, «Menos linhas»).
 * @param {{t: import('./magSummary.js').T, refAzimuth: any, relPressed: Function, onSetAngleRelative: Function,
 *   canOptimize: boolean, onSetAngleOptimal: () => void, optimalLabel: string}} props
 */
export function OrientationPicks({
  t,
  refAzimuth,
  relPressed,
  onSetAngleRelative,
  canOptimize,
  onSetAngleOptimal,
  optimalLabel,
}) {
  return (
    <>
      <Segmented
        label={t('cp.orientation.group')}
        columns="grid-cols-2 lg:grid-cols-4"
        options={[
          {
            value: 'parallel',
            label: t('cp.orientation.parallel'),
            title: t('cp.orientation.relativeTitle'),
            disabled: refAzimuth == null,
            pressed: relPressed(0),
            onClick: () => onSetAngleRelative(0),
          },
          {
            value: 'perpendicular',
            label: t('cp.orientation.perpendicularShort'),
            ariaLabel: t('cp.orientation.perpendicular'),
            title: t('cp.orientation.relativeTitle'),
            disabled: refAzimuth == null,
            pressed: relPressed(90),
            onClick: () => onSetAngleRelative(90),
          },
          {
            value: 'oblique',
            label: '45°',
            ariaLabel: t('cp.orientation.oblique45'),
            title: t('cp.orientation.relativeTitle'),
            disabled: refAzimuth == null,
            pressed: relPressed(45),
            onClick: () => onSetAngleRelative(45),
          },
          {
            value: 'optimal',
            label: optimalLabel,
            title: t('cp.orientation.optimalTitle'),
            disabled: !canOptimize,
            onClick: onSetAngleOptimal,
            className: 'text-sky-300',
          },
        ]}
      />
      {refAzimuth != null && (
        <p className="text-xs leading-relaxed text-slate-400">
          {t('cp.orientation.reference', { deg: Math.round(refAzimuth) })}
        </p>
      )}
    </>
  )
}

/** As cotas e os waypoints que o seguimento de terreno deu, numa frase. */
export const followResultText = (t, res, photoStepM) =>
  t('cp.terrain.result', {
    range: rangeText(res.elevMin, res.elevMax, Math.round),
    // com blocos, só os waypoints dos voos (sem os troços entre blocos)
    n: terrainWaypointCount(res, photoStepM),
    ref: Math.round(res.refElev),
  })

/** Os avisos do seguimento de terreno, um por texto. */
export const followWarnings = (t, res, flightLabelOf) =>
  (res.warnings ?? []).map((w) =>
    errorText(
      w.params?.flights
        ? {
            ...w,
            params: { ...w.params, flights: flightNames(t, w.params.flights.map(flightLabelOf)) },
          }
        : w,
      t,
    ),
  )

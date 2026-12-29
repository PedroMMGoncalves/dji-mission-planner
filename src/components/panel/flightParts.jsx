// O que o cartão 3 mostra com qualquer sensor: os avisos da altura, da velocidade e da rota, a
// direcção das linhas e o que saiu do seguimento de terreno.
import { Fragment, useState } from 'react'
import { payloadLabel, worstAglShown } from '../../data/drones.js'
import { flightNames, rangeText, tCount } from '../../i18n/format.js'
import { paceWarning, speedLoweredText } from '../../i18n/pace.js'
import { wrapAngle } from '../../mission/angles.js'
import { terrainWaypointCount } from '../../mission/blocks.js'
import { errorText } from '../../utils/appError.js'
import NumberInput from '../NumberInput.jsx'
import { RangeInput } from '../RangeInput.jsx'
import { fieldBox, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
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
 * A direcção das linhas, igual com os três sensores: o número, a barra e as direcções em
 * relação ao bloco. Com voos feitos, a barra só se aplica ao largar; até lá, diz-se.
 * @param {{t: import('./magSummary.js').T, params: any, setParam: Function, refAzimuth: any,
 *   relPressed: Function, onSetAngleRelative: Function, canOptimize: boolean,
 *   onSetAngleOptimal: () => void}} props
 */
export function LineDirection({
  t,
  params,
  setParam,
  refAzimuth,
  relPressed,
  onSetAngleRelative,
  canOptimize,
  onSetAngleOptimal,
}) {
  // o ângulo a que vai o cursor, enquanto não se aplica
  const [pendingAngle, setPendingAngle] = useState(/** @type {number|null} */ (null))
  const relative = (value, offset, label, ariaLabel) => ({
    value,
    label,
    ariaLabel,
    title: t('cp.orientation.relativeTitle'),
    disabled: refAzimuth == null,
    pressed: relPressed(offset),
    onClick: () => onSetAngleRelative(offset),
    className: 'min-h-11!',
  })
  return (
    <div
      className="flex flex-col gap-1 border-t border-slate-800 pt-3.5"
      data-testid="line-direction"
    >
      <Help
        about={t('cp.orientation.title')}
        text={
          <>
            <p>{t('cp.orientation.azimuthHint')}</p>
            {refAzimuth != null && (
              <p>{t('cp.orientation.reference', { deg: Math.round(refAzimuth) })}</p>
            )}
          </>
        }
        after={
          <span
            className={`${fieldBox} w-21 flex-none ${pendingAngle == null ? '' : 'border-dashed! border-amber-400!'}`}
          >
            <NumberInput
              className={fieldInput}
              testId="line-angle"
              value={pendingAngle ?? params.angle}
              label={t('cards.lineAzimuth')}
              min={0}
              max={360}
              wrap={wrapAngle}
              onChange={(v) => setParam('angle', v)}
            />
            <span className="flex-none text-xs text-slate-400">°</span>
          </span>
        }
      >
        <span className="flex flex-wrap items-center justify-between gap-x-2">
          <span className="text-[13.5px] text-slate-100">{t('cp.orientation.title')}</span>
          {pendingAngle != null && (
            <span
              className="text-xs font-semibold whitespace-nowrap text-amber-300"
              data-testid="angle-pending"
            >
              {t('cp.orientation.pending')}
            </span>
          )}
        </span>
      </Help>
      <RangeInput
        label={t('cards.lineAzimuth')}
        min={0}
        max={360}
        value={params.angle}
        onChange={(v, keys) => setParam('angle', v, keys ? { run: 'params:angle' } : {})}
        onPending={setPendingAngle}
        className={`h-11 w-full ${pendingAngle == null ? 'accent-sky-400' : 'accent-amber-400!'}`}
      />
      <Segmented
        label={t('cp.orientation.group')}
        columns="grid-cols-2 lg:grid-cols-[1.15fr_1fr_0.6fr_1.4fr]"
        options={[
          relative('parallel', 0, t('cp.orientation.parallel')),
          relative(
            'perpendicular',
            90,
            t('cp.orientation.perpendicularShort'),
            t('cp.orientation.perpendicular'),
          ),
          relative('oblique', 45, '45°', t('cp.orientation.oblique45')),
          {
            value: 'optimal',
            label: t('cp.orientation.optimal'),
            title: t('cp.orientation.optimalTitle'),
            disabled: !canOptimize,
            onClick: onSetAngleOptimal,
            className: 'min-h-11! text-sky-300',
          },
        ]}
      />
    </div>
  )
}

/**
 * O estado do que está noutro sítio, com o que se mudou realçado.
 * @param {{items: import('./flightState.js').StateItem[]}} props
 */
export const StateText = ({ items }) =>
  items.map((it, i) => (
    <Fragment key={it.text}>
      {i > 0 && ' · '}
      <span className={it.changed ? 'text-sky-300' : undefined}>{it.text}</span>
    </Fragment>
  ))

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

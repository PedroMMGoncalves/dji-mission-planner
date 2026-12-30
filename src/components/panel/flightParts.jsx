// O que o cartão 3 mostra com qualquer sensor: os avisos da altura, da velocidade e da rota, a
// direcção das linhas e o que saiu do seguimento de terreno.
import { Fragment, useState } from 'react'
import { payloadLabel, worstAglShown } from '../../data/drones.js'
import { flightNames, rangeText, tCount } from '../../i18n/format.js'
import { paceWarning, speedLoweredText } from '../../i18n/pace.js'
import { wrapAngle } from '../../mission/angles.js'
import { terrainWaypointCount } from '../../mission/blocks.js'
import { useT } from '../../i18n.jsx'
import { errorText } from '../../utils/appError.js'
import NumberInput from '../NumberInput.jsx'
import { RangeInput } from '../RangeInput.jsx'
import { Field, fieldBox, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
import { Notice } from '../ui/Notice.jsx'
import { Segmented } from '../ui/Segmented.jsx'
import { Units } from '../ui/Units.jsx'
import { GroupLabel } from './shared.jsx'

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
          <Units>
            {t('cp.flight.aglOverArea', {
              range: rangeText(routeClearance.minM, routeClearance.maxM, Math.round),
            })}
          </Units>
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
          <Units>{speedLoweredText(t, speedLowered)}</Units>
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
 * O estado do que está noutro sítio, com o que se mudou realçado, e dito a quem não vê a cor.
 * @param {{items: import('./flightState.js').StateItem[]}} props
 */
export function StateText({ items }) {
  const t = useT()
  return items.map((it, i) => (
    <Fragment key={it.text}>
      {i > 0 && ' · '}
      {/* `relative`: o texto escondido fica no sítio, e não estica a página */}
      <span className="relative">
        <span className={it.changed ? 'text-sky-300' : undefined}>
          <Units>{it.text}</Units>
        </span>
        {it.changed && <span className="sr-only"> {t('cards.sum.changed')}</span>}
      </span>
    </Fragment>
  ))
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

/**
 * A margem à volta da área e o prolongamento de cada linha, com câmara ou LiDAR.
 * @param {{t: import('./magSummary.js').T, params: any, setParam: Function, overshootMinM: number,
 *   bufferM: any, buffer: any, blockSizes: any}} props `overshootMinM`: o prolongamento que o
 *   sensor impõe; `bufferM` e `buffer`: a margem em metros, da área ou de cada bloco
 */
export function LineMargins({ t, params, setParam, overshootMinM, bufferM, buffer, blockSizes }) {
  return (
    <div
      className="flex flex-col gap-3 border-t border-slate-800 pt-3.5"
      data-testid="line-margins"
    >
      <div className="flex flex-col gap-1.5">
        <GroupLabel>{t('cp.buffer.title')}</GroupLabel>
        <Segmented
          label={t('cp.buffer.title')}
          value={params.bufferPct}
          onChange={(pct) => setParam('bufferPct', pct)}
          options={[0, 10, 20, 30].map((pct) => ({ value: pct, label: `${pct}%` }))}
        />
        {params.bufferPct > 0 && bufferM > 0 && (
          <p data-testid="buffer-metres" className="text-xs leading-relaxed text-slate-400">
            {/* com a área dividida, a margem é a de cada bloco e os
              vizinhos voam o dobro em comum (cellBuffersM) */}
            {buffer?.cells
              ? t(
                  buffer.blockSideM
                    ? blockSizes
                      ? 'cp.buffer.rects'
                      : 'cp.buffer.blocks'
                    : buffer.mMax - buffer.m >= 1
                      ? 'cp.buffer.cellsRange'
                      : 'cp.buffer.cells',
                  {
                    m: Math.round(buffer.m),
                    m2: Math.round(buffer.mMax),
                    o: Math.round(2 * buffer.m),
                    s: Math.round(buffer.blockSideM ?? 0),
                    pct: params.bufferPct,
                  },
                )
              : t('cp.buffer.metres', { m: Math.round(bufferM), pct: params.bufferPct })}
          </p>
        )}
      </div>
      <Field
        label={t('cp.flight.overshoot')}
        unit="m"
        help={
          <>
            <p>{t('cp.flight.overshootHint')}</p>
            {overshootMinM > 0 && (
              <p data-testid="overshoot-min">{t('cp.flight.overshootMin', { m: overshootMinM })}</p>
            )}
          </>
        }
        className="w-full [&_label]:w-40"
      >
        <NumberInput
          className={fieldInput}
          testId="overshoot"
          value={params.overshoot}
          min={overshootMinM}
          max={100}
          step={5}
          onChange={(v) => setParam('overshoot', Math.max(overshootMinM, Math.min(100, v)))}
        />
      </Field>
    </div>
  )
}

/**
 * O que há a dizer do terreno por baixo de «Seguir o terreno» ligado: o relevo que falta, com
 * os botões para o carregar, e os avisos do plano. As cotas e os waypoints estão na gaveta.
 * @param {{t: import('./magSummary.js').T, tf: boolean, hasRing: boolean, terrainStatus: string,
 *   terrainCovers: any, terrainButtons: any, terrainResult: any,
 *   flightLabelOf: (id: any) => string}} props
 */
export function TerrainNotes({
  t,
  tf,
  hasRing,
  terrainStatus,
  terrainCovers,
  terrainButtons,
  terrainResult,
  flightLabelOf,
}) {
  if (!tf) return null
  const outside = terrainStatus === 'ready' && !terrainCovers
  const missing = hasRing && (outside || terrainStatus === 'idle' || terrainStatus === 'error')
  return (
    <>
      {missing && (
        <>
          <Notice testId="follow-no-terrain">
            {t(outside ? 'cp.terrain.outOfCoverage' : 'cp.terrain.missing')}
          </Notice>
          {terrainButtons}
        </>
      )}
      {terrainResult &&
        !terrainResult.error &&
        followWarnings(t, terrainResult, flightLabelOf).map((w, i) => (
          <p key={i} className="text-xs leading-relaxed text-amber-300">
            <Units>{w}</Units>
          </p>
        ))}
      {terrainResult?.error && <Notice tone="error">{followErrorText(terrainResult, t)}</Notice>}
    </>
  )
}

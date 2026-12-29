// Cartão 3 do painel da área com câmara ou LiDAR: parâmetros de voo (altura, velocidade,
// sobreposições, orientação e terreno). Com o magnetómetro, MagFlightCard.jsx.
import { useState } from 'react'
import { wrapAngle } from '../../mission/angles.js'
import LidarDensity from '../LidarDensity.jsx'
import NumberInput from '../NumberInput.jsx'
import { RangeInput } from '../RangeInput.jsx'
import { SideAlignField } from '../SideAlign.jsx'
import { Field, fieldBox, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
import { Notice } from '../ui/Notice.jsx'
import { Section } from '../ui/Section.jsx'
import { Switch } from '../ui/Switch.jsx'
import {
  FlightNotices,
  OrientationPicks,
  followErrorText,
  followResultText,
  followWarnings,
} from './flightParts.jsx'
import { GroupLabel } from './shared.jsx'

/**
 * Cartão 3 do painel: os parâmetros de voo, a orientação das faixas e o seguimento de terreno.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   flightSummary: string,
 *   sec: Function,
 *   more: (...args: any[]) => any,
 *   params: any,
 *   setParam: (...args: any[]) => any,
 *   tf: boolean,
 *   gsd: any,
 *   onGsdTarget: (...args: any[]) => any,
 *   aircraft: any,
 *   terrainFollow: any,
 *   setTerrainFollow: (...args: any[]) => any,
 *   payload: any,
 *   lidar: any,
 *   routeClearance: any,
 *   flightLabelOf?: (id: any) => string,
 *   aglWarn: any,
 *   triggerWarn: any,
 *   speedLowered?: import('../../mission/photoPace.js').SpeedLowered|null,
 *   flownOut?: number,
 *   waypointWarn: any,
 *   refAzimuth: any,
 *   relPressed: (...args: any[]) => any,
 *   onSetAngleRelative: (...args: any[]) => any,
 *   sideAlign: any,
 *   hasRing: boolean,
 *   validation: any,
 *   onSetAngleOptimal: (...args: any[]) => any,
 *   terrainReady: boolean,
 *   terrainCovers: any,
 *   terrainResult: any,
 *   photoStepM?: number|null,
 * }} props
 */
export default function FlightCard({
  t,
  flightSummary,
  sec,
  more,
  params,
  setParam,
  tf,
  gsd,
  onGsdTarget,
  aircraft,
  terrainFollow,
  setTerrainFollow,
  payload,
  lidar,
  routeClearance,
  aglWarn,
  triggerWarn,
  // a velocidade que a câmara baixou, e os voos feitos que o plano já não tem
  speedLowered = null,
  flownOut = 0,
  waypointWarn,
  refAzimuth,
  relPressed,
  onSetAngleRelative,
  sideAlign,
  hasRing,
  validation,
  onSetAngleOptimal,
  terrainReady,
  terrainCovers,
  terrainResult,
  // o passo entre fotos por distância ou por tempo (areaOptions)
  photoStepM = null,
  // o rótulo de um voo pelo id
  flightLabelOf = String,
}) {
  // o ângulo a que vai o cursor, enquanto não se aplica (com voos feitos)
  const [pendingAngle, setPendingAngle] = useState(/** @type {number|null} */ (null))
  return (
    <Section
      n={3}
      title={t('cards.flight')}
      summary={flightSummary}
      summaryOpen
      testId="card-voo"
      {...sec('voo')}
      more={more('voo', t('cards.moreFlight'))}
    >
      <div className="grid grid-cols-2 items-end gap-x-3 gap-y-3">
        <Field label={tf ? t('cp.flight.altitudeTf') : t('cp.flight.altitudeRel')} unit="m">
          <NumberInput
            className={fieldInput}
            value={params.altitude}
            min={5}
            max={1500}
            onChange={(v) => setParam('altitude', v)}
          />
        </Field>
        {gsd != null && (
          <Field label={t('cp.flight.gsdTarget')} unit="cm/px">
            <NumberInput
              className={fieldInput}
              value={Number(gsd.toFixed(2))}
              min={0.1}
              step={0.1}
              onChange={onGsdTarget}
            />
          </Field>
        )}
        <Field
          label={t('cp.flight.speed')}
          unit={`m/s · ${aircraft.speedRange?.min ?? 1}–${aircraft.speedRange?.max ?? 20}`}
        >
          <NumberInput
            className={fieldInput}
            value={params.speed}
            min={aircraft.speedRange?.min ?? 1}
            max={aircraft.speedRange?.max ?? 20}
            step={0.5}
            onChange={(v) => setParam('speed', v)}
          />
        </Field>
        {tf && (
          <Field label={t('cp.terrain.tolerance')} unit="m">
            <NumberInput
              className={fieldInput}
              value={terrainFollow.tolerance}
              min={1}
              max={20}
              onChange={(v) => setTerrainFollow({ ...terrainFollow, tolerance: v })}
            />
          </Field>
        )}
        {/* com o intervalo manual a sobreposição frontal resulta do intervalo */}
        <Field
          label={t('cp.flight.frontOverlap')}
          unit="%"
          className={params.intervalMode === 'manual' ? 'opacity-40' : ''}
        >
          <NumberInput
            className={fieldInput}
            value={params.frontOverlap}
            min={0}
            max={95}
            onChange={(v) => setParam('frontOverlap', v)}
          />
        </Field>
        <Field
          label={t('cp.flight.sideOverlap')}
          unit="%"
          className={params.spacingMode === 'manual' ? 'opacity-40' : ''}
        >
          <NumberInput
            className={fieldInput}
            value={params.sideOverlap}
            min={0}
            max={95}
            onChange={(v) => setParam('sideOverlap', v)}
          />
        </Field>
      </div>
      {lidar?.context && lidar.pointDensity && (
        <LidarDensity lidar={lidar} density={lidar.pointDensity} />
      )}
      <FlightNotices
        t={t}
        tf={tf}
        params={params}
        routeClearance={routeClearance}
        payload={payload}
        aglWarn={aglWarn}
        triggerWarn={triggerWarn}
        speedLowered={speedLowered}
        flownOut={flownOut}
        waypointWarn={waypointWarn}
      />
      <div className="flex flex-col gap-2">
        <Help about={t('cp.orientation.title')} text={t('cp.orientation.azimuthHint')}>
          <div className="flex items-center justify-between gap-2">
            <GroupLabel>{t('cp.orientation.title')}</GroupLabel>
            {pendingAngle != null && (
              <span
                className="ml-auto text-xs font-semibold whitespace-nowrap text-amber-300"
                data-testid="angle-pending"
              >
                {t('cp.orientation.pending')}
              </span>
            )}
            <span
              className={`${fieldBox} h-8! w-19 px-2! ${pendingAngle == null ? '' : 'border-dashed! border-amber-400!'}`}
            >
              <NumberInput
                className={fieldInput}
                value={pendingAngle ?? params.angle}
                label={t('cards.lineAzimuth')}
                min={0}
                max={360}
                wrap={wrapAngle}
                onChange={(v) => setParam('angle', v)}
              />
              <span className="flex-none text-xs text-slate-400">°</span>
            </span>
          </div>
        </Help>
        <RangeInput
          label={t('cards.lineAzimuth')}
          min={0}
          max={360}
          value={params.angle}
          onChange={(v, keys) => setParam('angle', v, keys ? { run: 'params:angle' } : {})}
          onPending={setPendingAngle}
          className={`w-full ${pendingAngle == null ? 'accent-sky-400' : 'accent-amber-400!'}`}
        />
        <OrientationPicks
          t={t}
          refAzimuth={refAzimuth}
          relPressed={relPressed}
          onSetAngleRelative={onSetAngleRelative}
          canOptimize={hasRing && validation.valid}
          onSetAngleOptimal={onSetAngleOptimal}
          optimalLabel={t('cp.orientation.optimal')}
        />
        <SideAlignField sideAlign={sideAlign} />
      </div>
      <div className="flex flex-col gap-2.5 border-t border-slate-800 pt-3.5">
        <Switch
          label={t('cp.terrain.follow')}
          checked={terrainFollow.enabled}
          // ligar exige relevo que cubra a área; desligar, nunca (a opção é
          // partilhada com o corredor e o circular)
          disabled={!terrainFollow.enabled && !(terrainReady && terrainCovers)}
          onChange={(on) => setTerrainFollow({ ...terrainFollow, enabled: on })}
        />
        {tf && terrainResult && !terrainResult.error && (
          <div className="rounded-lg border border-slate-800 bg-field px-3 py-2.5 text-[12.5px] leading-relaxed text-slate-200">
            {followResultText(t, terrainResult, photoStepM)}
            {followWarnings(t, terrainResult, flightLabelOf).map((w, i) => (
              <p key={i} className="mt-1 text-amber-300">
                {w}
              </p>
            ))}
          </div>
        )}
        {tf && terrainResult?.error && (
          <Notice tone="error">{followErrorText(terrainResult, t)}</Notice>
        )}
      </div>
    </Section>
  )
}

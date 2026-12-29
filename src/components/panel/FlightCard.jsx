// Cartão 3 do painel da área: parâmetros de voo (altura, velocidade, sobreposições, orientação e terreno).
import { useState } from 'react'
import { payloadLabel, worstAglShown } from '../../data/drones.js'
import { flightNames, rangeText, tCount } from '../../i18n/format.js'
import { wrapAngle } from '../../mission/angles.js'
import { paceWarning, speedLoweredText } from '../../i18n/pace.js'
import { terrainWaypointCount } from '../../mission/blocks.js'
import { MAG_MIN_SPACING_M } from '../../mission/magnetometer.js'
import { errorText } from '../../utils/appError.js'
import { SelectChevron, selectInput } from '../Cards.jsx'
import LidarDensity from '../LidarDensity.jsx'
import NumberInput from '../NumberInput.jsx'
import { RangeInput } from '../RangeInput.jsx'
import { SideAlignField } from '../SideAlign.jsx'
import { Button } from '../ui/Button.jsx'
import { Field, fieldBox, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
import { Notice } from '../ui/Notice.jsx'
import { Section } from '../ui/Section.jsx'
import { Segmented } from '../ui/Segmented.jsx'
import { Switch } from '../ui/Switch.jsx'
import { CalibrationExport } from './CalibrationExport.jsx'
import { GroupLabel } from './shared.jsx'

/** Erro do seguimento de terreno (código de useAreaMission) na língua da interface. */
function followErrorText(res, t) {
  const key = `cp.terrain.err.${res.error}`
  const msg = t(key, { msg: res.detail ?? '' })
  return msg === key ? String(res.error) : msg
}

/**
 * Cartão 3 do painel: os parâmetros de voo, a orientação das faixas e o seguimento de terreno.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   flightSummary: string,
 *   sec: Function,
 *   more: (...args: any[]) => any,
 *   isMag: boolean,
 *   params: any,
 *   setParam: (...args: any[]) => any,
 *   magProposal: any,
 *   magFit: any,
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
 *   mode: string,
 *   onPickMagCal: any,
 *   withBases: boolean,
 *   calibrationFrom: import('../../mission/calibrationFile.js').TakeoffBase|null,
 *   calibrationFile?: import('../../mission/calibrationFile.js').CalibrationFile|null,
 *   calibrationIn?: 'apart'|'lines'|'out'|null,
 *   onExportCalibration?: (() => void)|null,
 *   exportBlocked?: boolean,
 * }} props
 */
export default function FlightCard({
  t,
  flightSummary,
  sec,
  more,
  isMag,
  params,
  setParam,
  magProposal,
  magFit,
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
  mode,
  onPickMagCal,
  withBases,
  calibrationFrom,
  calibrationFile = null,
  calibrationIn = null,
  onExportCalibration = null,
  exportBlocked = false,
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
      more={more('voo', t(isMag ? 'cards.moreFlightMag' : 'cards.moreFlight'))}
    >
      {/* a Geofísica começa pelo objectivo e pela fonte mais pequena, e pela
          proposta que dão; só entra na altura e no espaçamento no botão (#161) */}
      {isMag && (
        <div
          className="flex flex-col gap-2.5 border-b border-slate-800 pb-3.5"
          data-testid="mag-objective-block"
        >
          <Help about={t('cp.mag.proposalAbout')} text={t('cp.mag.proposalHelp')} align="end">
            <div className="grid grid-cols-2 items-end gap-x-3 gap-y-3">
              <Field label={t('cp.mag.objective')} unit={<SelectChevron />}>
                <select
                  className={selectInput}
                  data-testid="mag-objective"
                  value={params.magObjective}
                  onChange={(e) => setParam('magObjective', e.target.value)}
                >
                  <option value="map">{t('cp.mag.objMap')}</option>
                  <option value="derivatives">{t('cp.mag.objDerivatives')}</option>
                  <option value="modelling">{t('cp.mag.objModelling')}</option>
                </select>
              </Field>
              <Field label={t('cp.mag.minSource')} unit="m">
                <NumberInput
                  className={fieldInput}
                  testId="mag-min-source"
                  value={params.magMinSourceM}
                  min={1}
                  max={2000}
                  onChange={(v) => setParam('magMinSourceM', v)}
                />
              </Field>
            </div>
          </Help>
          {magProposal && (
            <p className="text-xs leading-relaxed text-slate-300" data-testid="mag-proposal">
              {t(magProposal.raised ? 'cp.mag.proposalRaised' : 'cp.mag.proposal', {
                h: magProposal.altitudeM,
                s: magProposal.spacingM,
              })}
            </p>
          )}
          {magProposal && (
            <Button
              data-testid="mag-apply-design"
              disabled={
                params.altitude === magProposal.altitudeM &&
                params.manualSpacing === magProposal.spacingM
              }
              onClick={() => {
                setParam({
                  altitude: magProposal.altitudeM,
                  manualSpacing: magProposal.spacingM,
                })
              }}
            >
              {t('cp.mag.applyDesign')}
            </Button>
          )}
          {magFit && (
            <p className="text-xs leading-relaxed text-slate-300" data-testid="mag-fit">
              {t('cp.mag.fitNow', {
                h: params.altitude,
                s: params.manualSpacing,
                fit: t(
                  magFit.modelling
                    ? 'cp.mag.fitModelling'
                    : magFit.derivatives
                      ? 'cp.mag.fitDerivatives'
                      : magFit.map
                        ? 'cp.mag.fitMap'
                        : 'cp.mag.fitNone',
                  { r: Math.round(magFit.ratio * 100) / 100 },
                ),
              })}
            </p>
          )}
        </div>
      )}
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
        {isMag && (
          <>
            <Field label={t('cp.flight.lineDistance')} unit="m">
              <NumberInput
                className={fieldInput}
                testId="mag-spacing"
                value={params.manualSpacing}
                min={MAG_MIN_SPACING_M}
                holdBelow={20}
                max={2000}
                onChange={(v) => setParam('manualSpacing', v)}
              />
            </Field>
            <Field label={t('cp.mag.cut')} unit="s">
              <NumberInput
                className={fieldInput}
                testId="mag-cut"
                value={params.magCutS}
                min={0}
                max={30}
                step={0.5}
                onChange={(v) => setParam('magCutS', v)}
              />
            </Field>
          </>
        )}
        {/* com o intervalo manual a sobreposição frontal resulta do intervalo */}
        {!isMag && (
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
        )}
        {!isMag && (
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
        )}
      </div>
      {lidar?.context && lidar.pointDensity && (
        <LidarDensity lidar={lidar} density={lidar.pointDensity} />
      )}
      {isMag && (
        <p className="text-xs leading-relaxed text-slate-400" data-testid="mag-overshoot">
          {t('cp.mag.overshoot', {
            m: params.overshoot,
            s: params.magCutS,
            v: params.speed,
          })}{' '}
          {!tf && <span className="text-amber-300">{t('cp.mag.needsTf')}</span>}
        </p>
      )}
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
              label: t('cp.orientation.optimal'),
              title: t('cp.orientation.optimalTitle'),
              disabled: !hasRing || !validation.valid,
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
            {t('cp.terrain.result', {
              range: rangeText(terrainResult.elevMin, terrainResult.elevMax, Math.round),
              // com blocos, só os waypoints dos voos (sem os troços entre blocos)
              n: terrainWaypointCount(terrainResult, photoStepM),
              ref: Math.round(terrainResult.refElev),
            })}
            {terrainResult.warnings?.map((w, i) => (
              <p key={i} className="mt-1 text-amber-300">
                {errorText(
                  w.params?.flights
                    ? {
                        ...w,
                        params: {
                          ...w.params,
                          flights: flightNames(t, w.params.flights.map(flightLabelOf)),
                        },
                      }
                    : w,
                  t,
                )}
              </p>
            ))}
          </div>
        )}
        {tf && terrainResult?.error && (
          <Notice tone="error">{followErrorText(terrainResult, t)}</Notice>
        )}
      </div>
      {/* a calibração e o ponto dela no cartão; as medidas, na gaveta (#161) */}
      {isMag && (
        <div className="flex flex-col gap-2.5 border-t border-slate-800 pt-3.5">
          <Switch
            label={t('cp.mag.cal')}
            help={t('cp.mag.calHint')}
            checked={Boolean(params.magCalibration)}
            onChange={(on) => {
              setParam('magCalibration', on)
              // desligar cancela a escolha do ponto em curso (#145)
              if (!on && mode === 'magcal') onPickMagCal?.()
            }}
          />
          {params.magCalibration && (
            <>
              <p
                className={`text-xs leading-relaxed ${
                  params.magCalPlaced ? 'text-slate-300' : 'text-amber-300'
                }`}
                data-testid="mag-cal-point"
              >
                {params.magCalPlaced
                  ? t('cp.mag.calAt', {
                      lat: params.magCalLat.toFixed(5),
                      lon: params.magCalLon.toFixed(5),
                    })
                  : t('cp.mag.calNone')}
              </p>
              {onPickMagCal && (
                <Button onClick={onPickMagCal} data-testid="mag-cal-pick">
                  {t(
                    mode === 'magcal'
                      ? 'cp.mag.calPicking'
                      : params.magCalPlaced
                        ? 'cp.mag.calMove'
                        : 'cp.mag.calPick',
                  )}
                </Button>
              )}
              {/* em células e sem bases não entra na missão: diz-se, com o ficheiro avulso */}
              {params.magCalPlaced && calibrationIn === 'out' && (
                <>
                  <Notice testId="mag-cal-out">{t('cp.mag.calOut')}</Notice>
                  {onExportCalibration ? (
                    <CalibrationExport
                      t={t}
                      id="mag-cal-out-export"
                      onExport={onExportCalibration}
                      blocked={exportBlocked}
                      from={calibrationFrom}
                      file={calibrationFile}
                    />
                  ) : (
                    <p className="text-xs leading-relaxed text-slate-300">
                      {t('cp.mag.calOutTerrain')}
                    </p>
                  )}
                </>
              )}
              {/* com bases, o voo de calibração é um voo à parte (#268) */}
              {withBases && params.magCalPlaced && calibrationIn !== 'out' && (
                <>
                  <p
                    className="text-xs leading-relaxed text-slate-300"
                    data-testid="mag-cal-takeoff"
                  >
                    {calibrationFrom
                      ? t('cp.mag.calWhereBase', { base: calibrationFrom.label })
                      : t('cp.mag.calWherePoint')}
                  </p>
                  <Switch
                    label={t('cp.mag.calFromPoint')}
                    help={t('cp.mag.calFromPointHint')}
                    checked={Boolean(params.magCalFromPoint)}
                    onChange={(on) => setParam('magCalFromPoint', on)}
                    testId="mag-cal-from-point"
                  />
                </>
              )}
            </>
          )}
        </div>
      )}
    </Section>
  )
}

// Cartão 3 do painel da área com o magnetómetro: à vista, o que se decide em cada missão e o que
// falta para a exportar; o resto em dois grupos que fecham e na gaveta (FlightDrawer.jsx).
import { useState } from 'react'
import { wrapAngle } from '../../mission/angles.js'
import { MAG_MIN_SPACING_M, magVerdict, perpendicularToStrike } from '../../mission/magnetometer.js'
import { SelectChevron, SubSection, selectInput } from '../Cards.jsx'
import NumberInput from '../NumberInput.jsx'
import { RangeInput } from '../RangeInput.jsx'
import { SideAlignField } from '../SideAlign.jsx'
import { Button } from '../ui/Button.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
import { Notice } from '../ui/Notice.jsx'
import { Section } from '../ui/Section.jsx'
import { Switch } from '../ui/Switch.jsx'
import { CalibrationExport } from './CalibrationExport.jsx'
import { FlightNotices, OrientationPicks, followErrorText, followWarnings } from './flightParts.jsx'
import { controlLinesSummary, designSummary, orientationSummary } from './magSummary.js'
import { GroupLabel } from './shared.jsx'

/**
 * Cartão 3 do painel, na Geofísica com o magnetómetro.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   flightSummary: string,
 *   sec: Function,
 *   more: (...args: any[]) => any,
 *   boxes: {isOpen: (id: string) => boolean, toggle: (id: string) => void},
 *   params: any,
 *   setParam: (...args: any[]) => any,
 *   magProposal: any,
 *   tf: boolean,
 *   aircraft: any,
 *   terrainFollow: any,
 *   setTerrainFollow: (...args: any[]) => any,
 *   payload: any,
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
 *   mode: string,
 *   onPickMagCal: any,
 *   withBases: boolean,
 *   calibrationFrom: import('../../mission/calibrationFile.js').TakeoffBase|null,
 *   calibrationFile?: import('../../mission/calibrationFile.js').CalibrationFile|null,
 *   calibrationIn?: 'apart'|'lines'|'out'|null,
 *   onExportCalibration?: (() => void)|null,
 *   exportBlocked?: boolean,
 * }} props `boxes`: que grupos estão abertos (useSubSections)
 */
export default function MagFlightCard({
  t,
  flightSummary,
  sec,
  more,
  boxes,
  params,
  setParam,
  magProposal,
  tf,
  aircraft,
  terrainFollow,
  setTerrainFollow,
  payload,
  routeClearance,
  aglWarn,
  triggerWarn,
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
  const verdict = magVerdict({
    altitudeM: params.altitude,
    spacingM: params.manualSpacing,
    objective: params.magObjective,
    minSourceM: params.magMinSourceM,
  })
  const box = (id) => ({
    open: boxes.isOpen(id),
    onToggle: () => boxes.toggle(id),
    testId: `box-${id}`,
  })
  return (
    <Section
      n={3}
      title={t('cards.flight')}
      summary={flightSummary}
      summaryOpen
      testId="card-voo"
      {...sec('voo')}
      more={more('voo', t('cards.moreFlightMag'), null, {
        boxed: true,
        summary: controlLinesSummary(t, params, terrainFollow),
      })}
    >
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
      <div className="grid grid-cols-2 items-end gap-x-3 gap-y-3">
        <Field label={t(tf ? 'cp.mag.altitude' : 'cp.flight.altitudeRel')} unit="m">
          <NumberInput
            className={fieldInput}
            value={params.altitude}
            min={5}
            max={1500}
            onChange={(v) => setParam('altitude', v)}
          />
        </Field>
        <Field label={t('cp.mag.spacing')} unit="m">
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
        <Field label={t('cp.mag.direction')} unit="°">
          <NumberInput
            className={`${fieldInput} ${pendingAngle == null ? '' : 'text-amber-300!'}`}
            testId="mag-direction"
            value={pendingAngle ?? params.angle}
            min={0}
            max={360}
            wrap={wrapAngle}
            onChange={(v) => setParam('angle', v)}
          />
        </Field>
      </div>
      {verdict && (
        <Help about={t('cp.mag.fitAbout')} text={t('cp.mag.fitHelp', { r: verdict.ratio })}>
          <p
            className={`text-[13px] leading-relaxed ${
              verdict.ok ? 'text-emerald-300' : 'text-amber-300'
            }`}
            data-testid="mag-fit"
          >
            {t(verdict.key, verdict.vars)}
          </p>
        </Help>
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
      <div className="flex flex-col gap-2.5 border-t border-slate-800 pt-3.5">
        <Switch
          label={t('cp.mag.follow')}
          checked={terrainFollow.enabled}
          // ligar exige relevo que cubra a área; desligar, nunca
          disabled={!terrainFollow.enabled && !(terrainReady && terrainCovers)}
          onChange={(on) => setTerrainFollow({ ...terrainFollow, enabled: on })}
        />
        {!tf && (
          <p className="text-xs leading-relaxed text-amber-300" data-testid="mag-needs-tf">
            {t('cp.mag.needsTf')}
          </p>
        )}
        {/* as cotas e os waypoints estão na gaveta; os avisos, aqui */}
        {tf &&
          terrainResult &&
          !terrainResult.error &&
          followWarnings(t, terrainResult, flightLabelOf).map((w, i) => (
            <p key={i} className="text-xs leading-relaxed text-amber-300">
              {w}
            </p>
          ))}
        {tf && terrainResult?.error && (
          <Notice tone="error">{followErrorText(terrainResult, t)}</Notice>
        )}
      </div>
      {/* a calibração e o ponto dela no cartão; as medidas, na gaveta (#161) */}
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
              <Button size="lg" onClick={onPickMagCal} data-testid="mag-cal-pick">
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
                <p className="text-xs leading-relaxed text-slate-300" data-testid="mag-cal-takeoff">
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
      <SubSection
        title={t('cp.mag.calcTitle')}
        summary={designSummary(t, params)}
        {...box('voo-calcular')}
      >
        <Help about={t('cp.mag.proposalAbout')} text={t('cp.mag.proposalHelp')} align="end">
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
        </Help>
        {magProposal && (
          <>
            <p className="text-xs leading-relaxed text-slate-300" data-testid="mag-proposal">
              {t(magProposal.raised ? 'cp.mag.proposalRaised' : 'cp.mag.proposal', {
                h: magProposal.altitudeM,
                s: magProposal.spacingM,
              })}
            </p>
            <Button
              size="lg"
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
          </>
        )}
      </SubSection>
      <SubSection
        title={t('cp.mag.orientTitle')}
        summary={orientationSummary(t, params)}
        {...box('voo-orientacao')}
      >
        <Switch
          label={t('cp.mag.strike')}
          help={t('cp.mag.strikeHint')}
          checked={Boolean(params.magStrikeOn)}
          onChange={(on) => setParam('magStrikeOn', on)}
        />
        {params.magStrikeOn && (
          <>
            <Field label={t('cp.mag.strikeDeg')} unit="°">
              <NumberInput
                className={fieldInput}
                testId="mag-strike"
                value={params.magStrikeDeg}
                min={0}
                max={179}
                wrap={(v) => wrapAngle(v, 180)}
                onChange={(v) => setParam('magStrikeDeg', v)}
              />
            </Field>
            <Button
              size="lg"
              data-testid="mag-perpendicular"
              disabled={params.angle % 180 === perpendicularToStrike(params.magStrikeDeg)}
              onClick={() => setParam('angle', perpendicularToStrike(params.magStrikeDeg))}
            >
              {t('cp.mag.perpendicular')}
            </Button>
          </>
        )}
        <div className="flex flex-col gap-2 border-t border-slate-800 pt-3">
          <Help about={t('cp.mag.direction')} text={t('cp.orientation.azimuthHint')}>
            <div className="flex items-center justify-between gap-2">
              <GroupLabel>{t('cp.mag.direction')}</GroupLabel>
              {/* o número está à vista no cartão; à espera de se aplicar, diz-se também aqui */}
              {pendingAngle != null && (
                <span className="text-xs font-semibold whitespace-nowrap text-amber-300">
                  {pendingAngle}° ·{' '}
                  <span data-testid="angle-pending">{t('cp.orientation.pending')}</span>
                </span>
              )}
            </div>
          </Help>
          <RangeInput
            label={t('cp.mag.direction')}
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
            optimalLabel={t('cp.mag.fewestLines')}
          />
          <SideAlignField sideAlign={sideAlign} />
        </div>
      </SubSection>
    </Section>
  )
}

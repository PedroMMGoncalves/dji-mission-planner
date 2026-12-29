// Gaveta do cartão 3 do painel da área: as faixas, o desenho magnético, a captura e as passagens.
import { sensorControls } from '../../data/sensorTypes.js'
import { magToleranceM } from '../../mission/magHeights.js'
import { magOvershootM, overlapUnused } from '../../mission/magnetometer.js'
import { triggerText } from '../../mission/triggerInterval.js'
import { Drawer, DrawerGroup } from '../Cards.jsx'
import { wrapAngle } from '../../mission/angles.js'
import NumberInput from '../NumberInput.jsx'
import { CalibrationExport } from './CalibrationExport.jsx'
import { Button } from '../ui/Button.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
import { Segmented } from '../ui/Segmented.jsx'
import { Switch } from '../ui/Switch.jsx'
import { followResultText } from './flightParts.jsx'
import { GroupLabel } from './shared.jsx'

/** Um ângulo com o sinal menos tipográfico («−90»). */
const signed = (v) => String(v).replace('-', '−')

/**
 * Gaveta do cartão 3: as faixas e a margem, o desenho e os tempos do magnetómetro, a captura e as passagens.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   d: any,
 *   isMag: boolean,
 *   params: any,
 *   spacing: any,
 *   setParam: (...args: any[]) => any,
 *   splitMode: string,
 *   gridActive: boolean,
 *   setSplitParam: (...args: any[]) => any,
 *   bufferM: any,
 *   buffer: any,
 *   blockSizes: any,
 *   onExportCalibration: any,
 *   calibrationFrom: import('../../mission/calibrationFile.js').TakeoffBase|null,
 *   calibrationFile: import('../../mission/calibrationFile.js').CalibrationFile|null,
 *   exportBlocked: boolean,
 *   onExportLineTable: any,
 *   terrainFollow: {enabled: boolean, tolerance: number},
 *   setTerrainFollow: (...args: any[]) => any,
 *   terrainResult: any,
 *   photoStepM?: number|null,
 *   triggerMode: any,
 *   sensor: any,
 *   headingFixed: boolean,
 *   trigger: any,
 *   pace: import('../../mission/photoPace.js').PhotoPace|null,
 *   stopsShown: boolean,
 *   stops: string,
 * }} props
 */
export default function FlightDrawer({
  t,
  d,
  isMag,
  params,
  spacing,
  setParam,
  splitMode,
  gridActive,
  setSplitParam,
  bufferM,
  buffer,
  blockSizes,
  onExportCalibration,
  calibrationFrom,
  calibrationFile,
  exportBlocked,
  onExportLineTable,
  terrainFollow,
  setTerrainFollow,
  terrainResult,
  photoStepM = null,
  triggerMode,
  sensor,
  headingFixed,
  trigger,
  pace,
  stopsShown,
  stops,
}) {
  // o que este sensor usa: o que não usa não se mostra, diz-se
  const uses = sensorControls(sensor)
  // onde a sobreposição entre voos não entra, o valor guarda-se e o campo diz porquê
  const unused = overlapUnused(splitMode, gridActive)
  // a L3 prolonga as linhas como o Pilot 2, com a calibração do IMU
  const overshootMinM =
    sensor?.pointCloud?.imuCalibration === true ? sensor.pointCloud.lineExtensionM : 0
  // a tolerância que o plano usa com o magnetómetro, quando fica abaixo da escrita
  const toleranceM = isMag
    ? magToleranceM(terrainFollow.tolerance, {
        altitudeM: params.altitude,
        spacingM: params.manualSpacing,
      })
    : 0
  return (
    <Drawer id="voo" n={3} title={t('cards.flight')} {...d.drawer('voo')}>
      {!isMag && (
        <DrawerGroup
          title={t('cards.lines')}
          defaultOpen={false}
          summary={[
            params.spacingMode === 'manual'
              ? t('cards.sum.spacingManual', { m: params.manualSpacing })
              : spacing != null
                ? t('cards.sum.spacing', { m: spacing.toFixed(1) })
                : null,
            t('cards.sum.buffer', { pct: params.bufferPct }),
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          <Switch
            label={t('cp.flight.manualSpacing')}
            description={
              params.spacingMode === 'manual'
                ? t('cards.spacingManual')
                : spacing != null
                  ? t('cards.spacingAuto', { m: spacing.toFixed(1) })
                  : t('cards.spacingAutoNoValue')
            }
            checked={params.spacingMode === 'manual'}
            onChange={(on) => setParam('spacingMode', on ? 'manual' : 'auto')}
          />
          {params.spacingMode === 'manual' && (
            <Field label={t('cp.flight.lineDistance')} unit="m" className="w-40">
              <NumberInput
                className={fieldInput}
                value={params.manualSpacing}
                min={1}
                max={2000}
                onChange={(v) => setParam('manualSpacing', v)}
              />
            </Field>
          )}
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
            help={t('cp.flight.overshootHint')}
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
          {overshootMinM > 0 && (
            <p data-testid="overshoot-min" className="text-xs leading-relaxed text-slate-400">
              {t('cp.flight.overshootMin', { m: overshootMinM })}
            </p>
          )}
        </DrawerGroup>
      )}
      {isMag && (
        <DrawerGroup
          title={t('cp.mag.designTitle')}
          part="desenho"
          summary={[
            params.magControlEvery > 0
              ? t('cp.mag.sumControl', { n: params.magControlEvery })
              : t('cp.mag.sumNoControl'),
            params.magMargin ? t('cp.mag.sumMargin', { m: params.magMarginM }) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          <Help about={t('cp.mag.controlAbout')} text={t('cp.mag.controlHint')} align="end">
            <div className="grid grid-cols-2 items-start gap-x-3 gap-y-3">
              <Field
                label={t('cp.mag.controlEvery')}
                unit={t('cp.mag.spacings')}
                hint={
                  params.tieEveryM > 0
                    ? t('cp.mag.controlMetres', { m: Math.round(params.tieEveryM) })
                    : null
                }
              >
                <NumberInput
                  className={fieldInput}
                  testId="mag-control-every"
                  value={params.magControlEvery}
                  min={0}
                  max={50}
                  onChange={(v) => setParam('magControlEvery', v)}
                />
              </Field>
              <Field label={t('cp.mag.overlapLines')} unit={t('cp.mag.linesUnit')}>
                <NumberInput
                  className={fieldInput}
                  testId="mag-overlap-lines"
                  value={params.magOverlapLines}
                  min={0}
                  max={5}
                  disabled={unused != null}
                  aria-describedby={unused ? 'mag-overlap-unused' : undefined}
                  onChange={(v) => setParam('magOverlapLines', v)}
                />
              </Field>
            </div>
          </Help>
          {unused && (
            <div className="flex flex-col items-start gap-2">
              <p
                id="mag-overlap-unused"
                data-testid="mag-overlap-unused"
                className="text-xs leading-relaxed text-slate-400"
              >
                <strong className="font-medium text-slate-200">{t('cp.mag.overlapLines')}.</strong>{' '}
                {t(`cp.mag.overlapUnused.${unused}`)}
              </p>
              {unused !== 'grid' && (
                <Button
                  size="sm"
                  data-testid="mag-overlap-blocks"
                  onClick={() => setSplitParam('mode', 'blocks')}
                >
                  {t('preflight.act.splitBlocks')}
                </Button>
              )}
            </div>
          )}
          {params.magControlEvery > 0 && (
            <Switch
              label={t('cp.mag.cornerControl')}
              help={t('cp.mag.cornerHint')}
              checked={Boolean(params.magCornerControl)}
              onChange={(on) => setParam('magCornerControl', on)}
            />
          )}
          <Switch
            label={t('cp.mag.reciprocal')}
            help={t('cp.mag.reciprocalHint')}
            checked={Boolean(params.magReciprocal)}
            onChange={(on) => setParam('magReciprocal', on)}
          />
          <Switch
            label={t('cp.mag.margin')}
            help={t('cp.mag.marginHint')}
            checked={Boolean(params.magMargin)}
            onChange={(on) => setParam('magMargin', on)}
          />
          {params.magMargin && (
            <Field label={t('cp.mag.marginM')} unit="m" className="w-40">
              <NumberInput
                className={fieldInput}
                testId="mag-margin-m"
                value={params.magMarginM}
                min={0}
                max={1000}
                step={10}
                onChange={(v) => setParam('magMarginM', v)}
              />
            </Field>
          )}
        </DrawerGroup>
      )}
      {isMag && (
        <DrawerGroup
          title={t('cp.mag.endsTitle')}
          part="extremos"
          testId="mag-ends"
          summary={[
            terrainFollow.enabled ? t('cp.mag.sumTolerance', { m: terrainFollow.tolerance }) : null,
            t('cp.mag.sumCut', { s: params.magCutS }),
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          {terrainFollow.enabled && (
            <>
              <Field label={t('cp.terrain.tolerance')} unit="m" className="w-40">
                <NumberInput
                  className={fieldInput}
                  testId="mag-tolerance"
                  value={terrainFollow.tolerance}
                  min={1}
                  max={20}
                  onChange={(v) => setTerrainFollow({ ...terrainFollow, tolerance: v })}
                />
              </Field>
              {toleranceM < terrainFollow.tolerance && (
                <p
                  className="text-xs leading-relaxed text-slate-300"
                  data-testid="mag-tolerance-used"
                >
                  {t('cp.mag.toleranceUsed', { tol: toleranceM })}
                </p>
              )}
              {terrainResult && !terrainResult.error && (
                <p
                  className="text-xs leading-relaxed text-slate-400"
                  data-testid="mag-follow-result"
                >
                  {followResultText(t, terrainResult, photoStepM)}
                </p>
              )}
            </>
          )}
          <Field
            label={t('cp.mag.cut')}
            unit="s"
            help={t('cp.mag.cutHint')}
            className="w-full [&_label]:w-40"
          >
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
          <p className="text-xs leading-relaxed text-slate-400" data-testid="mag-overshoot">
            {t('cp.mag.overshoot', { m: magOvershootM(params.magCutS, params.speed) })}
          </p>
        </DrawerGroup>
      )}
      {isMag && params.magCalibration && (
        <DrawerGroup
          title={t('cp.mag.calTitle')}
          summary={t('cp.mag.calSummary', { l: params.magCalSideM, h: params.magCalHeightM })}
        >
          <div className="grid grid-cols-2 items-end gap-x-3 gap-y-3">
            <Field label={t('cp.mag.calSide')} unit="m">
              <NumberInput
                className={fieldInput}
                testId="mag-cal-side"
                value={params.magCalSideM}
                min={40}
                max={1000}
                step={10}
                onChange={(v) => setParam('magCalSideM', v)}
              />
            </Field>
            <Field label={t('cp.mag.calHeight')} unit="m">
              <NumberInput
                className={fieldInput}
                testId="mag-cal-height"
                value={params.magCalHeightM}
                min={5}
                max={1500}
                step={5}
                onChange={(v) => setParam('magCalHeightM', v)}
              />
            </Field>
          </div>
          {onExportCalibration && (
            <CalibrationExport
              t={t}
              id="mag-cal-export"
              onExport={onExportCalibration}
              blocked={exportBlocked}
              from={calibrationFrom}
              file={calibrationFile}
            />
          )}
        </DrawerGroup>
      )}
      {isMag && (
        <DrawerGroup
          title={t('cp.mag.timeTitle')}
          summary={t('cp.mag.timeSummary', {
            turn: params.magLineChangeS,
            fixed: params.magOverheadMin,
          })}
        >
          <Help about={t('cp.mag.timeTitle')} text={t('cp.mag.timeHint')} align="end">
            <div className="grid grid-cols-2 items-end gap-x-3 gap-y-3">
              <Field label={t('cp.mag.lineChange')} unit="s">
                <NumberInput
                  className={fieldInput}
                  testId="mag-line-change"
                  value={params.magLineChangeS}
                  min={0}
                  max={300}
                  onChange={(v) => setParam('magLineChangeS', v)}
                />
              </Field>
              <Field label={t('cp.mag.overhead')} unit="min">
                <NumberInput
                  className={fieldInput}
                  testId="mag-overhead"
                  value={params.magOverheadMin}
                  min={0}
                  max={30}
                  step={0.5}
                  onChange={(v) => setParam('magOverheadMin', v)}
                />
              </Field>
              <Field label={t('cp.mag.ground')} unit="min">
                <NumberInput
                  className={fieldInput}
                  testId="mag-ground"
                  value={params.magGroundMin}
                  min={0}
                  max={30}
                  step={0.5}
                  onChange={(v) => setParam('magGroundMin', v)}
                />
              </Field>
            </div>
          </Help>
          {onExportLineTable && (
            <Button onClick={onExportLineTable} data-testid="mag-line-table">
              {t('cp.mag.lineTable')}
            </Button>
          )}
        </DrawerGroup>
      )}
      {!isMag && (
        <DrawerGroup
          title={t('cards.capture')}
          summary={[
            uses.why && t(`cp.flight.fixed.${uses.why}Sum`),
            uses.trigger && t(`cards.sum.trigger.${triggerMode}`),
            uses.trigger && params.intervalMode === 'manual' && t('cards.sum.intervalManual'),
            uses.hasGimbal && t('cards.sum.gimbal', { deg: signed(params.gimbalPitch) }),
            headingFixed
              ? t('cards.sum.headingFixed', { deg: params.headingDeg })
              : t('cards.sum.headingRoute'),
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          {uses.why && (
            <p data-testid="capture-fixed" className="text-xs leading-relaxed text-slate-300">
              {t(`cp.flight.fixed.${uses.why}`)}
            </p>
          )}
          {uses.trigger && (
            <>
              <div className="flex flex-col gap-1.5">
                <Help
                  about={t('cp.flight.triggerWaypoint')}
                  text={t('cp.flight.triggerWaypointHint')}
                >
                  <GroupLabel>{t('cp.flight.triggerBy')}</GroupLabel>
                </Help>
                <Segmented
                  label={t('cp.flight.triggerBy')}
                  value={triggerMode}
                  onChange={(v) => setParam('triggerMode', v)}
                  options={[
                    { value: 'distance', label: t('cp.flight.triggerDistance') },
                    { value: 'time', label: t('cp.flight.triggerTime') },
                    { value: 'waypoint', label: t('cp.flight.triggerWaypoint') },
                  ]}
                />
              </div>
              {/* intervalo escrito à mão: metros em Distância e Waypoint, segundos em Tempo */}
              <Switch
                label={t('cp.flight.manualInterval')}
                description={
                  params.intervalMode === 'manual'
                    ? t('cards.intervalManual')
                    : params.triggerMode !== 'time' && trigger?.intervalM != null
                      ? t('cards.intervalAuto', {
                          m: triggerText(params.triggerMode, { intervalM: trigger.intervalM }),
                        })
                      : t('cards.intervalAutoNoValue')
                }
                checked={params.intervalMode === 'manual'}
                testId="interval-manual"
                onChange={(on) => setParam('intervalMode', on ? 'manual' : 'auto')}
              />
              {params.intervalMode === 'manual' &&
                (params.triggerMode === 'time' ? (
                  <Field label={t('cp.flight.intervalValue')} unit="s" className="w-40">
                    <NumberInput
                      className={fieldInput}
                      value={params.manualIntervalS}
                      min={0.1}
                      max={60}
                      step={0.1}
                      testId="interval-seconds"
                      onChange={(v) => setParam('manualIntervalS', v)}
                    />
                  </Field>
                ) : (
                  <Field label={t('cp.flight.intervalValue')} unit="m" className="w-40">
                    <NumberInput
                      className={fieldInput}
                      value={params.manualIntervalM}
                      min={0.5}
                      max={1000}
                      step={0.5}
                      testId="interval-metres"
                      onChange={(v) => setParam('manualIntervalM', v)}
                    />
                  </Field>
                ))}
              {params.intervalMode === 'manual' && pace?.overlapPct != null && (
                <p
                  data-testid="interval-overlap"
                  className={`-mt-1 text-xs leading-relaxed ${
                    pace.overlapPct < 60 ? 'text-amber-300' : 'text-slate-400'
                  }`}
                >
                  {t('cp.flight.intervalOverlap', {
                    pct: Math.round(pace.overlapPct),
                    m: `${pace.stepM.toFixed(1)} m`,
                  })}
                  {pace.overlapPct < 60 && ` ${t('cp.flight.intervalOverlapLow')}`}
                </p>
              )}
            </>
          )}
          {/* só há pontos intermédios com foto por waypoint ou seguimento de terreno */}
          {stopsShown && (
            <div className="flex flex-col gap-1.5">
              <Help
                about={t('cp.flight.stops')}
                text={
                  <>
                    <p>
                      {t(stops === 'all' ? 'cp.flight.stopsHintAll' : 'cp.flight.stopsHintCorners')}
                    </p>
                    <p className="wrap-anywhere">
                      {t(stops === 'all' ? 'cp.flight.stopsKmzAll' : 'cp.flight.stopsKmzCorners')}{' '}
                      <span className="font-mono">
                        {stops === 'all'
                          ? 'toPointAndStopWithDiscontinuityCurvature'
                          : 'waypointTurnMode toPointAndPassWithContinuityCurvature, useStraightLine 1'}
                      </span>
                    </p>
                  </>
                }
              >
                <GroupLabel>{t('cp.flight.stops')}</GroupLabel>
              </Help>
              <Segmented
                label={t('cp.flight.stops')}
                value={stops}
                onChange={(v) => setParam('waypointStops', v)}
                options={[
                  { value: 'corners', label: t('cp.flight.stopsCorners') },
                  { value: 'all', label: t('cp.flight.stopsAll') },
                ]}
              />
            </div>
          )}
          {uses.gimbal && (
            <Field
              label={t('cp.flight.gimbalPitch')}
              unit="°"
              help={t('cp.flight.gimbalHint')}
              className="w-full [&_label]:w-40"
            >
              <NumberInput
                className={fieldInput}
                value={params.gimbalPitch}
                min={-90}
                max={0}
                step={5}
                onChange={(v) => setParam('gimbalPitch', Math.max(-90, Math.min(0, v)))}
              />
            </Field>
          )}
          {/* rumo da aeronave: segue a rota, ou fixo (smoothTransition com o mesmo ângulo) */}
          {uses.heading && (
            <div className="flex flex-col gap-1.5">
              <Help
                about={t('cp.flight.headingMode')}
                text={t(headingFixed ? 'cp.flight.headingHintFixed' : 'cp.flight.headingHintRoute')}
              >
                <GroupLabel>{t('cp.flight.headingMode')}</GroupLabel>
              </Help>
              <Segmented
                label={t('cp.flight.headingMode')}
                testId="heading-mode"
                value={headingFixed ? 'fixed' : 'route'}
                onChange={(v) => setParam('headingMode', v)}
                options={[
                  { value: 'route', label: t('cp.flight.headingRoute') },
                  { value: 'fixed', label: t('cp.flight.headingFixed') },
                ]}
              />
              {headingFixed && (
                <Field label={t('cp.flight.headingDeg')} unit="° · 0–359" className="mt-1.5 w-40">
                  <NumberInput
                    className={fieldInput}
                    value={params.headingDeg}
                    min={0}
                    max={359}
                    step={5}
                    testId="heading-deg"
                    wrap={(v) => wrapAngle(Math.round(v))}
                    onChange={(v) => setParam('headingDeg', v)}
                  />
                </Field>
              )}
            </div>
          )}
        </DrawerGroup>
      )}
      {!isMag && (
        <DrawerGroup
          title={t('cards.passes')}
          defaultOpen={false}
          summary={
            [
              params.crosshatch
                ? t(params.includeNadir ? 'cards.sum.crossNadir' : 'cards.sum.cross')
                : null,
              params.tieLine ? t('cards.sum.tie') : null,
            ]
              .filter(Boolean)
              .join(' · ') || t('cards.sum.passesNone')
          }
        >
          <Switch
            label={t('cp.orientation.crosshatch')}
            description={
              params.crosshatch
                ? t('cp.orientation.crosshatchHint', { deg: (params.angle + 90) % 360 })
                : null
            }
            help={t('cp.orientation.crosshatchHelp')}
            checked={params.crosshatch}
            onChange={(on) => setParam('crosshatch', on)}
          />
          {params.crosshatch && (
            <div className="rounded-lg border border-slate-800 bg-sunken p-3">
              <Switch
                label={t('cp.orientation.includeNadir')}
                help={t('cp.orientation.includeNadirHint')}
                checked={Boolean(params.includeNadir)}
                onChange={(on) => setParam('includeNadir', on)}
              />
            </div>
          )}
          <Switch
            label={t('cp.orientation.tieLine')}
            help={t('cp.orientation.tieLineHint')}
            checked={Boolean(params.tieLine)}
            onChange={(on) => setParam('tieLine', on)}
          />
        </DrawerGroup>
      )}
    </Drawer>
  )
}

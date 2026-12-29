// Cartão 3 do painel da área com câmara ou LiDAR: os campos que se decidem em cada missão, o que
// deles sai, a direcção das linhas e o terreno; o resto na gaveta (FlightDrawer.jsx). Com o
// magnetómetro, MagFlightCard.jsx.
import LidarDensity from '../LidarDensity.jsx'
import NumberInput from '../NumberInput.jsx'
import { Button } from '../ui/Button.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'
import { Notice } from '../ui/Notice.jsx'
import { Section } from '../ui/Section.jsx'
import { Switch } from '../ui/Switch.jsx'
import {
  FlightNotices,
  LineDirection,
  StateText,
  followErrorText,
  followWarnings,
} from './flightParts.jsx'
import { drawerState, flightResult } from './flightState.js'

/** Abaixo desta sobreposição frontal, um intervalo escrito à mão leva um aviso (%). */
const LOW_FRONT_PCT = 60

/**
 * Cartão 3 do painel: os parâmetros de voo, a direcção das linhas e o seguimento de terreno.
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
 *   hasRing: boolean,
 *   validation: any,
 *   onSetAngleOptimal: (...args: any[]) => any,
 *   terrainReady: boolean,
 *   terrainCovers: any,
 *   terrainResult: any,
 *   uses: import('../../data/sensorTypes.js').SensorControls,
 *   isLidar: boolean,
 *   groups: ReturnType<typeof import('./flightState.js').drawerGroups>,
 *   spacing: number|null,
 *   acrossM: number|null,
 *   pace: import('../../mission/photoPace.js').PhotoPace|null,
 *   pointDensity: any,
 * }} props `groups`: o estado do que está na gaveta; `acrossM`: a largura da faixa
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
  hasRing,
  validation,
  onSetAngleOptimal,
  terrainReady,
  terrainCovers,
  terrainResult,
  uses,
  isLidar,
  groups,
  spacing,
  acrossM,
  pace,
  // a densidade que sai agora, também sem área; null se não se sabe a taxa do sensor
  pointDensity,
  // o rótulo de um voo pelo id
  flightLabelOf = String,
}) {
  const range = routeClearance
  const varies = !tf && Number.isFinite(range?.minM) && Number.isFinite(range?.maxM)
  const result = flightResult(t, {
    params,
    spacingM: spacing,
    acrossM,
    pace: isLidar ? null : pace,
    density: isLidar ? pointDensity : null,
    varies,
  })
  const manualSide = params.spacingMode === 'manual'
  const manualFront = !isLidar && params.intervalMode === 'manual'
  const timed = params.triggerMode === 'time'
  const back = (id, label, change) => (
    <Button
      size="lg"
      variant="ghost"
      className="self-start px-0! underline underline-offset-4"
      data-testid={id}
      onClick={change}
    >
      {t(label)}
    </Button>
  )
  return (
    <Section
      n={3}
      title={t('cards.flight')}
      summary={flightSummary}
      summaryOpen
      testId="card-voo"
      {...sec('voo')}
      more={more(
        'voo',
        t(
          !isLidar
            ? 'cards.moreFlight'
            : uses.heading
              ? 'cards.moreFlightLidar'
              : 'cards.moreFlightL3',
        ),
        null,
        { boxed: true, summary: <StateText items={drawerState(groups, isLidar)} /> },
      )}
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
        {!isLidar &&
          (manualFront ? (
            <Field label={t('cp.flight.intervalValue')} unit={timed ? 's' : 'm'}>
              <NumberInput
                key={timed ? 's' : 'm'}
                className={fieldInput}
                testId={timed ? 'interval-seconds' : 'interval-metres'}
                value={timed ? params.manualIntervalS : params.manualIntervalM}
                min={timed ? 0.1 : 0.5}
                max={timed ? 60 : 1000}
                step={timed ? 0.1 : 0.5}
                onChange={(v) => setParam(timed ? 'manualIntervalS' : 'manualIntervalM', v)}
              />
            </Field>
          ) : (
            <Field label={t('cp.flight.frontOverlap')} unit="%">
              <NumberInput
                className={fieldInput}
                value={params.frontOverlap}
                min={0}
                max={95}
                onChange={(v) => setParam('frontOverlap', v)}
              />
            </Field>
          ))}
        {manualSide ? (
          <Field label={t('cp.mag.spacing')} unit="m">
            <NumberInput
              key="m"
              className={fieldInput}
              testId="manual-spacing"
              value={params.manualSpacing}
              min={1}
              max={2000}
              onChange={(v) => setParam('manualSpacing', v)}
            />
          </Field>
        ) : (
          <Field label={t('cp.flight.sideOverlap')} unit="%">
            <NumberInput
              key="pct"
              className={fieldInput}
              value={params.sideOverlap}
              min={0}
              max={95}
              onChange={(v) => setParam('sideOverlap', v)}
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
        {isLidar && lidar && pointDensity && (
          <LidarDensity lidar={lidar} acrossM={acrossM} hasArea={hasRing} />
        )}
      </div>
      {result && (
        <p
          className="text-[13px] leading-relaxed text-pretty text-slate-300"
          data-testid="flight-result"
        >
          {result}
        </p>
      )}
      {manualFront && pace?.overlapPct < LOW_FRONT_PCT && (
        <p className="text-xs leading-relaxed text-amber-300" data-testid="interval-overlap-low">
          {t('cp.flight.intervalOverlapLow')}
        </p>
      )}
      {(manualSide || manualFront) && (
        <div className="-my-2 flex flex-col">
          {manualFront &&
            back('back-to-front', 'cp.flight.backToFront', () => setParam('intervalMode', 'auto'))}
          {manualSide &&
            back('back-to-side', 'cp.flight.backToSide', () => setParam('spacingMode', 'auto'))}
        </div>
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
      <LineDirection
        t={t}
        params={params}
        setParam={setParam}
        refAzimuth={refAzimuth}
        relPressed={relPressed}
        onSetAngleRelative={onSetAngleRelative}
        canOptimize={hasRing && validation.valid}
        onSetAngleOptimal={onSetAngleOptimal}
      />
      <div className="flex flex-col gap-2.5 border-t border-slate-800 pt-3.5">
        <Switch
          label={t('cp.terrain.follow')}
          checked={terrainFollow.enabled}
          // ligar exige relevo que cubra a área; desligar, nunca (a opção é
          // partilhada com o corredor e o circular)
          disabled={!terrainFollow.enabled && !(terrainReady && terrainCovers)}
          onChange={(on) => setTerrainFollow({ ...terrainFollow, enabled: on })}
        />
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
    </Section>
  )
}

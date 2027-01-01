// Cartão 3 do painel da área com câmara ou LiDAR: os campos que se decidem em cada missão, o que
// deles sai, a direcção das linhas e o terreno; o resto na gaveta (FlightDrawer.jsx). Com o
// magnetómetro, MagFlightCard.jsx.
import { useEffect, useMemo, useRef } from 'react'
import { flownPhotoSteps } from '../../mission/photoPace.js'
import { pointCloudPhotos } from '../../mission/pointCloud.js'
import LidarDensity from '../LidarDensity.jsx'
import NumberInput from '../NumberInput.jsx'
import { Button } from '../ui/Button.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'
import { byKeyboard } from '../ui/focus.js'
import { Section } from '../ui/Section.jsx'
import { Switch } from '../ui/Switch.jsx'
import { Units } from '../ui/Units.jsx'
import {
  FlightNotices,
  LineDirection,
  LineMargins,
  StateText,
  TerrainNotes,
} from './flightParts.jsx'
import { drawerState, flightResult, lowFrontOverlap } from './flightState.js'

/**
 * Voltar de um valor escrito à mão à sobreposição.
 * @param {{testId: string, label: string, onBack: (keyboard: boolean) => void}} props
 *   `onBack`: se se carregou com o teclado
 */
const BackButton = ({ testId, label, onBack }) => (
  <Button
    size="lg"
    variant="ghost"
    className="self-start px-0! underline underline-offset-4"
    data-testid={testId}
    onClick={(e) => onBack(byKeyboard(e))}
  >
    {label}
  </Button>
)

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
 *   terrainStatus: string,
 *   terrainButtons: any,
 *   terrainCovers: any,
 *   terrainResult: any,
 *   uses: import('../../data/sensorTypes.js').SensorControls,
 *   isLidar: boolean,
 *   groups: ReturnType<typeof import('./flightState.js').drawerGroups>,
 *   spacing: number|null,
 *   acrossM: number|null,
 *   pace: import('../../mission/photoPace.js').PhotoPace|null,
 *   plan: any,
 *   blocks: any[]|null,
 *   pointDensity: any,
 *   margins: {overshootMinM: number, bufferM: any, buffer: any, blockSizes: any},
 * }} props `groups`: o estado do que está na gaveta; `acrossM`: a largura da faixa;
 *   `blocks`: os voos em que o plano se dividiu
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
  terrainStatus,
  // descarregar ou importar o relevo, os do cartão «Área e relevo»
  terrainButtons,
  terrainCovers,
  terrainResult,
  uses,
  isLidar,
  groups,
  spacing,
  acrossM,
  pace,
  plan,
  blocks,
  // a densidade que sai agora, também sem área; null se não se sabe a taxa do sensor
  pointDensity,
  // a margem em metros e o prolongamento que o sensor impõe (LineMargins)
  margins,
  // o rótulo de um voo pelo id
  flightLabelOf = String,
}) {
  const range = routeClearance
  const varies = !tf && Number.isFinite(range?.minM) && Number.isFinite(range?.maxM)
  const perPoint = !isLidar && params.triggerMode === 'waypoint'
  const steps = useMemo(
    () => (perPoint ? flownPhotoSteps(blocks?.length ? blocks : [plan]) : null),
    [perPoint, blocks, plan],
  )
  const result = flightResult(t, {
    params,
    spacingM: spacing,
    acrossM,
    pace: isLidar ? null : pace,
    steps,
    density: isLidar ? pointDensity : null,
    varies,
    // a velocidade daqui muda a sobreposição das fotografias, que está no cartão 1
    l3PhotoPct: payload?.acquisition?.photoSizes
      ? pointCloudPhotos({
          altitudeM: params.altitude,
          speed: params.speed,
          frontOverlapPct: params.frontOverlap,
        })?.overlapPct
      : null,
  })
  const manualSide = params.spacingMode === 'manual'
  const manualFront = !isLidar && params.intervalMode === 'manual'
  const timed = params.triggerMode === 'time'
  const lowFront = !isLidar && lowFrontOverlap(pace, { params, steps })
  // «Voltar à sobreposição» desaparece ao carregar: o foco passa ao campo que volta, que só
  // existe depois, e não se tira a quem entretanto o tenha
  const frontRef = useRef(/** @type {HTMLInputElement|null} */ (null))
  const sideRef = useRef(/** @type {HTMLInputElement|null} */ (null))
  const focusNext = useRef(/** @type {'front'|'side'|null} */ (null))
  useEffect(() => {
    const field = { front: frontRef, side: sideRef }[focusNext.current]
    focusNext.current = null
    if (document.activeElement === document.body) field?.current?.focus()
  }, [manualFront, manualSide])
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
        { boxed: true, summary: <StateText items={drawerState(groups)} /> },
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
                ref={frontRef}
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
              ref={sideRef}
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
          <Units>{result}</Units>
        </p>
      )}
      {lowFront && (
        <p className="text-xs leading-relaxed text-amber-300" data-testid="interval-overlap-low">
          {t('cp.flight.intervalOverlapLow')}
        </p>
      )}
      {(manualSide || manualFront) && (
        <div className="-my-2 flex flex-col">
          {manualFront && (
            <BackButton
              testId="back-to-front"
              label={t('cp.flight.backToFront')}
              onBack={(keyboard) => {
                if (keyboard) focusNext.current = 'front'
                setParam('intervalMode', 'auto')
              }}
            />
          )}
          {manualSide && (
            <BackButton
              testId="back-to-side"
              label={t('cp.flight.backToSide')}
              onBack={(keyboard) => {
                if (keyboard) focusNext.current = 'side'
                setParam('spacingMode', 'auto')
              }}
            />
          )}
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
      {/* com a oblíqua inteligente as margens são as dela */}
      {!params.smartOblique && (
        <LineMargins t={t} params={params} setParam={setParam} {...margins} />
      )}
      <div className="flex flex-col gap-2.5 border-t border-slate-800 pt-3.5">
        <Switch
          label={t('cp.terrain.follow')}
          checked={terrainFollow.enabled}
          // ligar exige relevo que cubra a área; desligar, nunca (a opção é
          // partilhada com o corredor e o circular)
          disabled={!terrainFollow.enabled && !(terrainReady && terrainCovers)}
          onChange={(on) => setTerrainFollow({ ...terrainFollow, enabled: on })}
        />
        <TerrainNotes
          t={t}
          tf={tf}
          hasRing={hasRing}
          terrainStatus={terrainStatus}
          terrainCovers={terrainCovers}
          terrainButtons={terrainButtons}
          terrainResult={terrainResult}
          flightLabelOf={flightLabelOf}
        />
      </div>
    </Section>
  )
}

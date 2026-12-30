import { useRef } from 'react'
import { useT } from '../i18n.jsx'
import { paceWarning, speedLoweredText } from '../i18n/pace.js'
import { tCount } from '../i18n/format.js'
import { followErrorText, planErrorText } from '../mission/planError.js'
import {
  MAX_CIRCLES,
  MAX_RADIUS_M,
  MIN_RADIUS_M,
  RADIUS_STEP_M,
  circleStepM,
} from '../utils/circular.js'
import { terrainErrorText as terrainErrText } from '../utils/appError.js'
import AircraftPicker, { aircraftSummary } from './AircraftPicker.jsx'
import { ImportButton, ImportFeedback } from './GeometryImport.jsx'
import NumberInput from './NumberInput.jsx'
import BatterySetsNote from './BatterySetsNote.jsx'
import { fmtDist, fmtTime } from './StatsPanel.jsx'
import { Icon } from './MapOverlay.jsx'
import { IconFolder, IconMountain, IconTrash, IconWarning } from './Icons.jsx'
import { Section } from './ui/Section.jsx'
import { Button, buttonWrap } from './ui/Button.jsx'
import { Field, fieldInput } from './ui/Field.jsx'
import { Help } from './ui/Help.jsx'
import {
  DrawControls,
  ExportButton,
  ExportRow,
  FlightBar,
  Grid,
  Hint,
  KeyLine,
  LongestBadge,
  ModePanel,
  Note,
  OwnParams,
  Part,
  PreflightRow,
  PreflightStatus,
  Readout,
  Rows,
  SafetyBlock,
  StatusBadge,
  StatusDone,
  Tiles,
  boldText,
  preflightState,
  rthHeight,
  safetySummary,
  signedText,
  speedUnit,
  useOpenSection,
} from './ModePanel.jsx'
import { Switch } from './ui/Switch.jsx'
import { Notice } from './ui/Notice.jsx'

/**
 * Painel do modo circular («circlegrammetry»), em sete secções pela ordem
 * do trabalho: aeronave e sensor, a área (o polígono do modo Área), os
 * círculos (com o número que dão e o conselho da sobreposição), os
 * parâmetros de voo e o relevo, os voos e as baterias, as acções de
 * segurança e o resumo com a exportação. Geometria em utils/circular.js.
 */

export default function CircularPanel({
  // grupos do App: hw (useHardware), circular (useCircularMission),
  // terrainState (useTerrain) e geom (useAreaGeometry)
  hw,
  circular,
  // modelos de missão deste modo (useMissionTemplates)
  templates = null,
  terrainState,
  geom,
  circularConfig,
  setsCheck = null,
  batteryLabel = '',
  // altura e sobreposição frontal que o circular usa (as suas ou as da área)
  altitude,
  frontOverlap,
  // as da área, para começar nelas ao ligar as próprias
  areaParams = null,
  areaStats,
  areaKind,
  terrainReady,
  mode,
  draftCount,
  hasRing,
  onUndoVertex,
  // o botão principal (um KMZ por voo, os que o painel conta) e, com vários
  // voos, a rota inteira num só KMZ
  onExport,
  onExportSingle,
  // a dica do botão de exportar do cabeçalho: é o mesmo botão
  exportTitle = undefined,
  exportLabel,
  exportBlocked = false,
  // acções de segurança da missão (fim, sinal perdido): src/mission/safety.js
  safety = null,
  setSafety = (_next) => {},
  rthInfo = null,
  onRemove,
  // o resumo: os números do cartão de métricas (useMissionOps), os itens do
  // preflight e o botão que abre a lista dele
  ops = null,
  preflight = [],
  onShowPreflight = null,
}) {
  // aeronave e sensor do projecto (a mesma escolha do cartão 1 da área)
  const { drone = null, setDrone = null, sensor = null, speedRange = { min: 1, max: 15 } } = hw
  const {
    setCircularParam,
    circularPlan,
    circularAdvice: advice,
    circularRadiusAdvice: radiusAdvice = null,
    circularBlocks: blocks,
    circularUsableMin: usableMin,
    circularTriggerWarn: triggerWarn,
    circularSpeedLowered: speedLowered = null,
    circularSpeed,
    circularTerrain = null,
    circularCovers = false,
  } = circular
  const {
    terrain,
    terrainFollow,
    setTerrainFollow,
    handleLoadTerrain: onLoadTerrain,
    handleImportDem: onImportDem,
  } = terrainState
  // o polígono é o do modo Área: desenhar, importar, acabar e limpar são os dele
  const {
    startDraw: onStartDraw,
    handleFinishDraw: onFinishDraw,
    clearAll: onClear,
    handleImportFile,
    handleImportCrs,
    cancelImport,
    importState = null,
    importError = null,
    importWarning = null,
  } = geom
  const t = useT()
  const demFileRef = useRef(null)
  const section = useOpenSection(hasRing ? 'circular-2' : 'circular-1')
  const pf = preflightState(preflight)
  const drawing = mode === 'draw'
  const stats = circularPlan && !circularPlan.error ? circularPlan.stats : null
  const errorText = planErrorText('circular', circularPlan, t)
  // o número de círculos e o passo dizem-se também sem plano (#169)
  const tooMany = circularPlan?.error === 'too-many-circles'
  const circleCount = stats?.circleCount ?? (tooMany ? circularPlan.count : null)
  const stepM = Math.round(circleStepM(circularConfig.radiusM, circularConfig.overlapPct))
  const countRef = useRef(/** @type {HTMLDivElement|null} */ (null))
  // quanto os círculos saem da área, no conselho da sobreposição
  const extAlong = stats ? Math.round(stats.extensionAlongM) : '—'
  const extAcross = stats ? Math.round(stats.extensionAcrossM) : '—'
  const pitchAbs = Math.abs(circularConfig.gimbalPitch)
  const axisGroundM = pitchAbs > 0 ? altitude / Math.tan((pitchAbs * Math.PI) / 180) : Infinity
  const nBlocks = blocks?.length > 1 ? blocks.length : 0
  const usable = usableMin != null ? Math.round(usableMin) : '—'
  const areaHa = stats?.areaHa ?? areaStats?.areaHa ?? null
  const own = circularConfig.ownParams === true
  const terrainSource =
    terrain?.status === 'ready'
      ? terrain.data?.source === 'file'
        ? `${t('cp.terrain.localDem')} ${terrain.data.label}`
        : t('co.terrain.global')
      : terrain?.status === 'loading'
        ? t('cp.terrain.loading')
        : t('co.terrain.noTerrain')

  return (
    <ModePanel
      title={t('mode.circular')}
      description={t('ci.panel.description')}
      label={t('ci.panel.label')}
    >
      {drone && setDrone && (
        <Section
          n={1}
          title={t('ap.title')}
          summary={aircraftSummary(t, drone, sensor, 'focal')}
          {...section('circular-aeronave')}
        >
          <AircraftPicker
            drone={drone}
            setDrone={setDrone}
            sensor={sensor}
            lensMm={hw.lensMm}
            setLens={hw.setLens}
            templates={templates}
          />
        </Section>
      )}

      {/* a área: o mesmo polígono do modo Área */}
      <Section
        n={2}
        title={t('ci.area.title')}
        summary={
          drawing
            ? tCount(t, 'mp.drawingN', draftCount, { n: draftCount })
            : hasRing
              ? areaHa != null
                ? t('ci.area.summary', { ha: areaHa.toFixed(2) })
                : t('ci.area.summaryShared')
              : t('mp.toDraw')
        }
        status={hasRing && !drawing ? <StatusDone label={t('mp.ready')} /> : null}
        {...section('circular-1')}
      >
        {hasRing && (
          <div className="flex items-baseline justify-between gap-2 text-[13.5px]">
            <span className="text-slate-100">
              {t('ci.area.shared')} <span className="text-slate-400">· {t('ci.area.tab')}</span>
            </span>
            {areaHa != null && (
              <span className="font-semibold tabular-nums text-slate-100">
                {areaHa.toFixed(2)} ha
              </span>
            )}
          </div>
        )}
        <DrawControls
          label={t('cp.area.polygon')}
          title={t('cp.area.polygonTitle')}
          icon={<Icon size={15} sw={1.8} d="M12 2.5 21.5 9.4 17.9 20.5H6.1L2.5 9.4z" />}
          drawing={drawing}
          onDraw={onStartDraw}
          clearLabel={t('cp.area.clear')}
          onClear={onClear}
          clearDisabled={!hasRing && draftCount === 0}
          count={draftCount}
          hint={`${t('ci.area.hint')} ${t('draw.hint')}`}
          help={t('ci.area.sharedHint')}
          onUndo={onUndoVertex}
          onFinish={onFinishDraw}
          minVertices={3}
          importer={
            <ImportButton
              label={t('cp.area.import')}
              title={t('cp.area.importTitle')}
              onFile={handleImportFile}
            />
          }
        />
        <ImportFeedback
          pending={importState}
          error={importError}
          onCrs={handleImportCrs}
          onCancel={cancelImport}
        >
          {importWarning && (
            // os círculos cobrem só o contorno: «usar todas como células» é da Área
            <Notice testId="import-warning">
              {importWarning.map(({ key, vars }) => (
                <p key={key}>
                  {t(key === 'cp.area.importDiscarded' ? 'ci.area.importParts' : key, vars)}
                </p>
              ))}
            </Notice>
          )}
        </ImportFeedback>
        {!drawing && !hasRing && <Hint>{t('ci.area.none')}</Hint>}
      </Section>

      {/* os círculos: raio, sobreposição e azimute, e o número que dão */}
      <Section
        n={3}
        title={t('ci.params.title')}
        summary={
          stats
            ? t('ci.params.summary', {
                n: stats.circleCount,
                r: circularConfig.radiusM,
                o: circularConfig.overlapPct,
              })
            : t('ci.params.summaryNone', {
                r: circularConfig.radiusM,
                o: circularConfig.overlapPct,
              })
        }
        status={
          errorText ? (
            <StatusBadge
              tone="block"
              icon={<IconWarning className="h-3 w-3" />}
              value="1"
              label={errorText}
            />
          ) : stats ? (
            <StatusDone label={t('mp.ready')} />
          ) : null
        }
        {...section('circular-2')}
      >
        <Help about={t('ci.params.step')} text={t('ci.params.overlapHint')} align="end">
          <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] items-end gap-3">
            <Field label={t('ci.params.radius')} unit="m">
              <NumberInput
                value={circularConfig.radiusM}
                min={MIN_RADIUS_M}
                max={MAX_RADIUS_M}
                step={RADIUS_STEP_M}
                className={fieldInput}
                onChange={(v) =>
                  setCircularParam('radiusM', Math.max(MIN_RADIUS_M, Math.min(MAX_RADIUS_M, v)))
                }
              />
            </Field>
            <Field label={t('ci.params.overlap')} unit={t('ci.params.overlapUnit')}>
              <NumberInput
                value={circularConfig.overlapPct}
                min={0}
                max={90}
                step={1}
                className={fieldInput}
                onChange={(v) => setCircularParam('overlapPct', Math.max(0, Math.min(90, v)))}
              />
            </Field>
          </div>
        </Help>
        <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] items-end gap-3">
          <Field label={t('ci.params.angle')} unit="°">
            <input
              type="number"
              className={fieldInput}
              value={circularConfig.angleDeg ?? ''}
              placeholder={t('ci.params.angleAuto')}
              min={0}
              max={179}
              step={1}
              onChange={(e) =>
                setCircularParam(
                  'angleDeg',
                  e.target.value === '' ? null : ((Number(e.target.value) % 180) + 180) % 180,
                )
              }
            />
          </Field>
          <Readout
            label={t('ci.params.step')}
            value={`${stepM} m`}
            extra={t('ci.params.stepFormula', { p: circularConfig.overlapPct })}
          />
        </div>
        {/* recebe o foco do botão do raio, que sai do ecrã com o clique */}
        <div ref={countRef} tabIndex={-1} className="rounded-[9px]">
          <Rows
            testId="circular-count"
            rows={[
              [
                t('stats.circles'),
                circleCount ?? '—',
                ` · ${t('ci.count.max', { max: MAX_CIRCLES })}`,
              ],
            ]}
          />
        </div>
        {errorText && <Note tone="block">{errorText}</Note>}
        {radiusAdvice &&
          (radiusAdvice.radiusM != null ? (
            <Note
              tone="result"
              testId="circular-radius-advice"
              lead={t('ci.radiusAdvice.lead', { r: radiusAdvice.radiusM })}
            >
              {t('ci.radiusAdvice', {
                n: radiusAdvice.circleCount,
                s: Math.round(radiusAdvice.stepM),
              })}
              <Button
                size="md"
                className="mt-2 w-full"
                data-testid="circular-radius-apply"
                onClick={() => {
                  setCircularParam('radiusM', radiusAdvice.radiusM)
                  countRef.current?.focus()
                }}
              >
                {t('ci.radiusAdvice.apply', { r: radiusAdvice.radiusM })}
              </Button>
            </Note>
          ) : (
            <Note tone="info" testId="circular-radius-advice">
              {radiusAdvice.error === 'too-many-circles'
                ? t('ci.radiusAdvice.none', { max: MAX_RADIUS_M })
                : t('ci.radiusAdvice.other', {
                    error: planErrorText('circular', radiusAdvice, t),
                  })}
            </Note>
          ))}
        {advice && (
          <Note
            tone="result"
            testId="circular-advice"
            lead={t('ci.advice.lead', { cols: advice.cols, rows: advice.rows, n: advice.count })}
          >
            {t(advice.minPct === advice.maxPct ? 'ci.adviceExact' : 'ci.advice', {
              p: circularConfig.overlapPct,
              min: advice.minPct,
              max: advice.maxPct,
              a: extAlong,
              b: extAcross,
              ext: stats ? t('ci.plan.extension', { a: extAlong, b: extAcross }) : '',
            })}
            {advice.maxPct !== circularConfig.overlapPct && (
              <button
                type="button"
                onClick={() => setCircularParam('overlapPct', advice.maxPct)}
                className="ml-1.5 rounded-md bg-sky-900/70 px-1.5 py-0.5 font-semibold text-sky-100 transition-colors hover:bg-sky-800"
              >
                {t('ci.adviceApply', { max: advice.maxPct })}
              </button>
            )}
          </Note>
        )}
      </Section>

      {/* parâmetros de voo: gimbal, velocidade, altura e sobreposição, relevo */}
      <Section
        n={4}
        title={t('cards.flight')}
        summary={t('ci.flight.summary', {
          // de quem são a altura e a sobreposição: próprias, ou as da área
          who: t(own ? 'co.flight.own' : 'co.flight.area'),
          h: altitude,
          f: frontOverlap,
          p: signedText(circularConfig.gimbalPitch),
          v: circularSpeed,
        })}
        status={
          terrainFollow?.enabled && circularTerrain?.error ? (
            <StatusBadge
              tone="block"
              icon={<IconWarning className="h-3 w-3" />}
              value="1"
              label={followErrorText('circular', circularTerrain, t)}
            />
          ) : null
        }
        {...section('circular-voo')}
      >
        <Part>
          <Grid>
            <Field label={t('ci.params.pitch')} unit={t('ci.params.pitchUnit')}>
              <NumberInput
                value={circularConfig.gimbalPitch}
                min={-90}
                max={-20}
                step={5}
                className={fieldInput}
                onChange={(v) => setCircularParam('gimbalPitch', Math.max(-90, Math.min(-20, v)))}
              />
            </Field>
            <Field label={t('ci.params.speed')} unit={speedUnit(t, speedRange.min, speedRange.max)}>
              <NumberInput
                value={circularConfig.speedMS}
                min={1}
                max={15}
                step={0.5}
                className={fieldInput}
                onChange={(v) => setCircularParam('speedMS', Math.max(1, Math.min(15, v)))}
              />
            </Field>
          </Grid>
          <Help about={t('ci.params.pitch')} text={t('ci.params.pitchHelp')}>
            <Hint>
              {t('ci.params.pitchHint', {
                d: Number.isFinite(axisGroundM) ? Math.round(axisGroundM) : '∞',
              })}
            </Hint>
          </Help>
          {stats?.gsdCm != null && (
            <KeyLine label={t('ci.plan.gsdLabel')} value={`${stats.gsdCm.toFixed(2)} cm/px`} />
          )}
        </Part>
        {triggerWarn && <Note tone="warn">{paceWarning(t, triggerWarn)}</Note>}
        {speedLowered && <Note testId="speed-lowered">{speedLoweredText(t, speedLowered)}</Note>}
        {/* altura e sobreposição frontal próprias, ou as do separador Área */}
        <OwnParams
          label={t('ci.params.own')}
          help={t('ci.params.ownHint')}
          own={own}
          testId="circular-own-params"
          changeLabel={t('ci.params.ownChange')}
          onChange={(on) => {
            // ao ligar, começa nos valores da área
            const { altitude, frontOverlap } = areaParams ?? {}
            const start = on && areaParams ? { altitude, frontOverlap } : {}
            setCircularParam({ ...start, ownParams: on })
          }}
          inherited={
            <>
              {t('co.params.fromArea')} {boldText(t('co.params.fromAreaHeight'), [`${altitude} m`])}
              {' · '}
              {boldText(t('ci.params.fromAreaFront'), [`${frontOverlap} %`])}
            </>
          }
        >
          <Grid>
            <Field label={t('ci.params.altitude')} unit="m">
              <NumberInput
                value={circularConfig.altitude}
                min={5}
                max={1500}
                className={fieldInput}
                onChange={(v) => setCircularParam('altitude', Math.max(5, Math.min(1500, v)))}
              />
            </Field>
            <Field label={t('ci.params.frontOverlap')} unit="%">
              <NumberInput
                value={circularConfig.frontOverlap}
                min={10}
                max={95}
                className={fieldInput}
                onChange={(v) => setCircularParam('frontOverlap', Math.max(10, Math.min(95, v)))}
              />
            </Field>
          </Grid>
        </OwnParams>
        <Part divided>
          <Switch
            label={t('mp.followTerrain')}
            extra={t('ci.terrain.followWhat')}
            help={t('ci.terrain.hint')}
            checked={Boolean(terrainFollow?.enabled)}
            // ligar exige relevo que cubra os círculos; desligar, nunca
            disabled={!terrainFollow?.enabled && !(terrainReady && circularCovers)}
            onChange={(on) => setTerrainFollow((f) => ({ ...f, enabled: on }))}
          />
          {terrainReady && stats && !circularCovers && (
            <Note tone="warn">{t('ci.terrain.outOfCoverage')}</Note>
          )}
          {terrainFollow?.enabled && circularTerrain?.error && (
            <Note tone="block">{followErrorText('circular', circularTerrain, t)}</Note>
          )}
          {stats?.path3D && (
            <Note tone="neutral">{t('ci.plan.terrain', { n: stats.terrainMissing ?? 0 })}</Note>
          )}
          <div className="flex flex-col gap-2.5 rounded-[9px] border border-slate-800 bg-sunken p-3">
            <div className="flex items-start gap-2.5">
              <IconMountain className="mt-px h-[18px] w-[18px] flex-none text-sky-300" />
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold text-slate-100 wrap-anywhere">
                  {terrainSource}
                </div>
                {terrain?.status === 'ready' && (
                  <div className="mt-0.5 text-xs leading-normal text-slate-300">
                    {t('ci.terrain.shared')}
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Button
                size="md"
                className={`${buttonWrap} w-full`}
                onClick={onLoadTerrain}
                disabled={!hasRing || terrain?.status === 'loading'}
                icon={<IconMountain className="h-3.5 w-3.5" />}
              >
                {terrain?.status === 'loading'
                  ? t('cp.terrain.loading')
                  : t('cp.terrain.downloadGlobal')}
              </Button>
              <Button
                size="md"
                className={`${buttonWrap} w-full`}
                onClick={() => demFileRef.current?.click()}
                disabled={!hasRing || terrain?.status === 'loading'}
                title={t('cp.terrain.importDemTitle')}
                icon={<IconFolder className="h-3.5 w-3.5" />}
              >
                {t('cp.terrain.importDem')}
              </Button>
              <input
                ref={demFileRef}
                type="file"
                accept=".tif,.tiff"
                className="hidden"
                onChange={(e) => {
                  onImportDem(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </div>
          </div>
          {terrain?.status === 'error' && (
            <Note tone="block">{terrainErrText(terrain.error, t)}</Note>
          )}
        </Part>
      </Section>

      {/* voos e baterias: os blocos de círculos que cabem no tempo útil */}
      <Section
        n={5}
        title={t('ci.blocks.title')}
        summary={
          nBlocks
            ? t('ci.blocks.count', { n: nBlocks })
            : stats
              ? t('ci.blocks.one')
              : t('mp.noPlan')
        }
        status={
          stats && ops?.longestFrac != null ? (
            <LongestBadge
              ops={ops}
              label={t('mp.longestBadge', { p: Math.round(ops.longestFrac * 100) })}
            />
          ) : null
        }
        {...section('circular-voos')}
      >
        {stats ? (
          <>
            <Help about={t('ci.blocks.title')} text={t('ci.blocks.hint')}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13.5px] text-slate-100">
                  {nBlocks ? t('ci.blocks.count', { n: nBlocks }) : t('ci.blocks.one')}
                </span>
                <span className="text-[12.5px] tabular-nums text-slate-400">
                  {t('ci.blocks.usable', { min: usable })}
                </span>
              </div>
            </Help>
            <FlightBar
              ops={ops}
              label={nBlocks ? t('ci.blocks.longest') : null}
              margin={t('ci.blocks.margin')}
            />
            {ops && (
              <Rows
                rows={[
                  [t('mp.tile.totalTime'), fmtTime(ops.totalS)],
                  [
                    t('cards.summary.sets'),
                    tCount(t, 'stats.setsNeeded', ops.flights, { n: ops.flights }),
                  ],
                ]}
              />
            )}
            <BatterySetsNote check={setsCheck} battery={batteryLabel} />
          </>
        ) : (
          <Help about={t('ci.blocks.title')} text={t('ci.blocks.hint')}>
            <Hint>{t('mp.noPlan')}</Hint>
          </Help>
        )}
      </Section>

      <Section
        n={6}
        title={t('mp.returnSafety')}
        summary={[safetySummary(t, safety), rthHeight(rthInfo)].filter(Boolean).join(' · ')}
        {...section('circular-seguranca')}
      >
        <SafetyBlock
          safety={safety}
          setSafety={setSafety}
          rthInfo={rthInfo}
          wpmlVersion={hw.wpmlVersion}
          setWpmlVersion={hw.setWpmlVersion ?? null}
        />
      </Section>

      {/* resumo e exportar: um KMZ por voo (o do cabeçalho) ou a rota num só */}
      <Section
        n={7}
        title={t('cards.summary')}
        summary={
          stats
            ? [
                tCount(t, 'mp.photosN', stats.photoCount, { n: stats.photoCount }),
                fmtTime(ops?.totalS ?? stats.flightTimeS),
                pf?.block
                  ? tCount(t, 'mp.blockersN', pf.block, { n: pf.block })
                  : t('mp.noBlockers'),
              ].join(' · ')
            : t('mp.noPlan')
        }
        status={stats ? <PreflightStatus state={pf} /> : null}
        {...section('circular-4')}
      >
        {errorText && <Note tone="block">{errorText}</Note>}
        {!hasRing && !errorText && <Hint>{t('ci.area.none')}</Hint>}
        {stats && (
          <>
            <Tiles
              tiles={[
                {
                  label: t('stats.circles'),
                  value: stats.circleCount,
                  sub: t('ci.tile.circlesSub', { pts: stats.pointsPerCircle }),
                  testId: 'circular-circles',
                },
                {
                  label: t('stats.photos'),
                  value: stats.photoCount,
                  sub: t('mp.tile.photosOne'),
                },
                {
                  label: t('mp.tile.totalTime'),
                  value: fmtTime(ops?.totalS ?? stats.flightTimeS),
                  sub: nBlocks ? t('ci.tile.blocks', { n: nBlocks }) : t('ci.blocks.one'),
                },
                {
                  label: t('mp.tile.path'),
                  value: fmtDist(stats.pathLengthM),
                  sub: tCount(t, 'mp.waypointsN', stats.waypointCount, {
                    n: stats.waypointCount,
                  }),
                },
              ]}
            />
            <Rows
              rows={[
                ...(stats.gsdCm != null
                  ? [[t('ci.plan.gsdLabel'), `${stats.gsdCm.toFixed(2)} cm/px`]]
                  : []),
                ...(areaHa != null ? [[t('stats.area'), `${areaHa.toFixed(2)} ha`]] : []),
                ...(areaStats && Number.isFinite(areaStats.flightTimeS)
                  ? [
                      [
                        t('ci.plan.vsAreaLabel', {
                          kind: t(
                            areaKind === 'crosshatch'
                              ? 'ci.plan.kindCrosshatch'
                              : 'ci.plan.kindSerpentine',
                          ),
                        }),
                        t('ci.plan.vsAreaValue', {
                          min: Math.round(areaStats.flightTimeS / 60),
                        }),
                      ],
                    ]
                  : []),
              ]}
            />
          </>
        )}
        <PreflightRow state={stats ? pf : null} onShow={onShowPreflight} />
        {exportBlocked && <Note tone="block">{t('app.exportBlockedHint')}</Note>}
        <ExportButton
          label={exportLabel}
          onClick={onExport}
          disabled={!stats || exportBlocked}
          title={exportTitle}
        />
        {stats && nBlocks > 1 && (
          <ExportRow
            label={t('ci.exportWhole')}
            description={t('ci.exportWhole.desc', {
              min: Math.round(stats.flightTimeS / 60),
              usable,
            })}
            onClick={onExportSingle}
            disabled={exportBlocked}
            title={exportBlocked ? t('bases.export.blocked') : undefined}
          />
        )}
        <Help about={t('cards.summary')} text={t('ci.exportHelp')}>
          <Hint>{t('ci.exportHint')}</Hint>
        </Help>
        {onRemove && (
          <Part divided className="gap-1">
            <Help about={t('ci.remove')} text={t('ci.removeHint')}>
              <Button
                variant="danger"
                size="field"
                className="justify-start self-start px-0.5"
                onClick={onRemove}
                icon={<IconTrash className="h-[15px] w-[15px]" />}
              >
                {t('ci.remove')}
              </Button>
            </Help>
          </Part>
        )}
      </Section>
    </ModePanel>
  )
}

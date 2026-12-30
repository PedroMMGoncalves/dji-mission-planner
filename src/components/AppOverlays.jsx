/**
 * As janelas por cima do planeador: ajuda, configuração, aviso antes de
 * usar, e as que se carregam sob demanda (perfil de elevação, relatório e
 * vista 3D), cada uma com a sua ErrorBoundary.
 */
import { useT } from '../i18n.jsx'
import { lazy, Suspense, useMemo } from 'react'
import { declaredStandIn, payloadDesc } from '../data/drones.js'
import { splitNames } from '../i18n/spec.js'
import { magClearanceFloorM } from '../mission/magHeights.js'
import { APP_BUILD, projectFileText } from '../mission/project.js'
import { reportZones } from '../mission/reportZones.js'
import { viewshedTerrainModel } from '../mission/viewshedPlan.js'
import { useChecklist } from '../hooks/useFlightLog.js'
import HelpModal from './HelpModal.jsx'
import FlownMarksDialog from './FlownMarksDialog.jsx'
import FieldLogDialog from './FieldLogDialog.jsx'
import ImportCheckDialog from './ImportCheckDialog.jsx'
import DemCheckDialog from './DemCheckDialog.jsx'
import ResetDialog, { OpenDialog } from './ResetDialog.jsx'
import SettingsModal from './SettingsModal.jsx'
import DisclaimerModal from './DisclaimerModal.jsx'
import ErrorBoundary from './ErrorBoundary.jsx'

// carregados sob demanda
const Map3D = lazy(() => import('./Map3D.jsx'))
const MissionReport = lazy(() => import('./MissionReport.jsx'))
const ElevationProfile = lazy(() => import('./ElevationProfile.jsx'))

export default function AppOverlays({
  hw,
  areaParams,
  inspect,
  geom,
  terrainState,
  corridorOnTerrain,
  area,
  pointDensity = null,
  circular,
  baseActions,
  routeView,
  safetyChecks,
  sheets,
  modeFlown = null,
  statsOps,
  days = null,
  day = null,
  preflightState,
  session,
  showHelp,
  setShowHelp,
  setDisclaimer,
  showReset,
  setShowReset,
  onReset,
  flown,
  importQuestion,
  showSettings,
  setShowSettings,
  disclaimer,
  lang,
  setLang,
  closeDisclaimer,
  showProfile,
  setShowProfile,
  missionMode,
  showReport,
  setShowReport,
  missionName,
  show3d,
  setShow3d,
}) {
  const { equipment, setEquipment, drone, aircraft, hardwareLabel, payload, sensor, batteryMin } =
    hw
  const { params, speed, spacing, gsd, gsdOblique, footprint } = areaParams
  const { inspectPoints } = inspect
  const { ring } = geom
  const { terrain, terrainFollow, demSurface } = terrainState
  const { corridorReference, corridorPreview } = corridorOnTerrain
  const { reference, blocks, planOk, gcps, baseLayout } = area
  const { circularReference } = circular
  const { baseRows } = baseActions
  // as bases como o mapa as desenha (summarizeBases): ponto, letra e cor;
  // memorizadas para o relatório não recompor o mapa a cada render
  const reportBases = useMemo(
    () =>
      baseRows.map((b) => ({
        point: b.point,
        label: b.label,
        color: b.color,
        radiusM: b.radiusM,
      })),
    [baseRows],
  )
  const { zoneRings, zoneNumbers, zonePlaces } = geom.zones
  const reportZonesData = useMemo(
    () =>
      reportZones({
        rings: zoneRings,
        numbers: zoneNumbers,
        places: zonePlaces,
        noFly: geom.noFly,
        transits: area.transits,
        labelOf: (id) => String(baseLayout?.byBlock?.[id]?.flightLabel || id),
      }),
    [zoneRings, zoneNumbers, zonePlaces, geom.noFly, area.transits, baseLayout],
  )
  // a missão do relatório: a da área, ou a que o separador aberto exporta (useModeMission)
  const isArea = missionMode === 'area'
  const modeReport = useMemo(() => {
    if (!modeFlown) return null
    const used = new Set(modeFlown.rows.map((r) => r.id))
    const { byBlock } = modeFlown.layout
    const zones = reportZones({
      rings: zoneRings,
      numbers: zoneNumbers,
      places: zonePlaces,
      noFly: modeFlown.noFly,
      transits: modeFlown.transits,
      labelOf: (id) => byBlock[id]?.flightLabel ?? String(id),
    })
    // «Não levantar» só corta as linhas da área
    const noFlyZones = zones?.zones.filter((z) => z.noFly) ?? []
    const { ring: outline = null, line = null, point = null } = modeFlown.outline
    return {
      mode: missionMode,
      gcps: null,
      inspectPoints: null,
      gsd: null,
      spacing: null,
      stats: modeFlown.stats,
      blocks: modeFlown.blocks,
      lines: modeFlown.lines,
      ring: outline,
      target: line ?? (point ? [point] : null),
      baseLayout: modeFlown.layout,
      bases: baseRows
        .filter((b) => used.has(b.id))
        .map(({ point: at, label, color, radiusM }) => ({ point: at, label, color, radiusM })),
      zones: noFlyZones.length ? { ...zones, zones: noFlyZones } : null,
      rthInfo: modeFlown.rthInfo,
      ops: modeFlown.ops,
      spec: modeFlown.spec,
    }
  }, [modeFlown, missionMode, baseRows, zoneRings, zoneNumbers, zonePlaces])
  const { view3d, profileBlocks, profileLinesOf, view3dColors, photos3d, calibration3d, imu3d } =
    routeView
  const { rthInfo } = safetyChecks
  const { uncertainty, blur, preflight } = preflightState
  const { projectState } = session
  const t = useT()
  // o relatório dá a impressão do ficheiro que se guardaria agora, com os voos feitos
  const checklist = useChecklist(missionName)
  return (
    <>
      {showHelp && (
        <HelpModal
          onClose={() => setShowHelp(false)}
          onShowDisclaimer={() => {
            setShowHelp(false)
            setDisclaimer('review')
          }}
        />
      )}
      {showReset && (
        <ResetDialog
          missionName={missionName}
          onCancel={() => setShowReset(false)}
          onConfirm={() => {
            setShowReset(false)
            onReset()
          }}
        />
      )}
      {session.opening && (
        <OpenDialog unsaved={session.opening.unsaved} onAnswer={session.answerOpening} />
      )}
      {session.fileLog.question && <FieldLogDialog question={session.fileLog.question} />}
      {importQuestion && <ImportCheckDialog question={importQuestion} />}
      {terrainState.demQuestion && <DemCheckDialog question={terrainState.demQuestion} />}
      {flown.question && <FlownMarksDialog question={flown.question} onAnswer={flown.answer} />}
      {showSettings && (
        <SettingsModal
          equipment={equipment}
          setEquipment={setEquipment}
          initialAircraftId={drone.aircraftId}
          onClose={() => setShowSettings(false)}
        />
      )}
      {disclaimer && (
        <DisclaimerModal
          lang={lang}
          setLang={setLang}
          onAccept={closeDisclaimer}
          dismissable={disclaimer === 'review'}
        />
      )}

      {showProfile && terrain.status === 'ready' && view3d && (
        <ErrorBoundary onClose={() => setShowProfile(false)}>
          <Suspense fallback={null}>
            <ElevationProfile
              terrain={terrain.data}
              waypoints={view3d.waypoints}
              breaks={view3d.breaks ?? null}
              refElev={view3d.refElev ?? 0}
              reference={
                missionMode === 'area'
                  ? reference
                  : missionMode === 'corridor'
                    ? corridorReference
                    : missionMode === 'circular'
                      ? circularReference
                      : null
              }
              blocks={profileBlocks}
              routeLines={profileLinesOf}
              // a altura pedida e a tolerância, quando a rota segue o terreno
              target={
                missionMode === 'area' && sheets.areaSpec?.followM != null
                  ? {
                      heightM: sheets.areaSpec.altitudeM,
                      toleranceM: sheets.areaSpec.followM,
                    }
                  : null
              }
              // com bases, cada voo na cor da sua, como no mapa
              colorOf={(id) =>
                baseLayout?.hasBases ? (baseLayout.byBlock?.[id]?.color ?? null) : null
              }
              // um levantamento magnético baixo mede-se pela altura que se pediu
              floorM={
                missionMode === 'area' &&
                sheets.areaSpec?.kind === 'lines' &&
                sheets.areaSpec.followM
                  ? magClearanceFloorM({
                      altitudeM: sheets.areaSpec.altitudeM,
                      toleranceM: sheets.areaSpec.followM,
                    })
                  : null
              }
              onClose={() => setShowProfile(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {showReport && (isArea ? planOk : modeReport) && (
        <ErrorBoundary onClose={() => setShowReport(false)}>
          <Suspense
            fallback={
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-2500 flex items-center justify-center bg-slate-950/90 text-sm text-slate-300"
              >
                {t('app.loadingReport')}
              </div>
            }
          >
            <MissionReport
              missionName={missionName}
              droneLabel={hardwareLabel}
              camera={payloadDesc(payload, t)}
              declared={declaredStandIn(aircraft, payload)}
              sensor={sensor}
              // a mesma velocidade limitada que entra no plano e no ficheiro
              params={params.speed === speed ? params : { ...params, speed }}
              {...(isArea
                ? {
                    spec: sheets.areaSpec,
                    // com uma grelha importada, as células são as do ficheiro
                    splitText: geom.gridCells
                      ? t('cards.sum.grid')
                      : splitNames(t)[geom.split.mode],
                    controlLines: Number.isInteger(planOk.tieStartLine)
                      ? planOk.lines.length - planOk.tieStartLine
                      : null,
                    zones: reportZonesData,
                    calibration: area.calibrationMark,
                    done: day?.available ? day.done : null,
                    inspectPoints,
                    spacing,
                    gsd,
                    gsdOblique,
                    footprint,
                    pointDensity,
                    stats: planOk.stats,
                    blocks,
                    ring,
                    bases: reportBases,
                    baseLayout,
                    rthInfo,
                    days,
                    // os totais das métricas (e o voo da área sem divisão nem base, sem ficha)
                    ops: statsOps,
                    gcps,
                    lines: planOk.lines,
                  }
                : modeReport)}
              baseSheets={sheets.paperSheets}
              terrainFollowOn={Boolean(terrainFollow?.enabled)}
              daySheets={sheets.paperDay}
              usefulS={batteryMin > 0 ? batteryMin * 60 : null}
              // o relevo carregado, como o das bacias de visão (MDT ou MDS, ou o global)
              terrainModel={
                terrain.status === 'ready'
                  ? viewshedTerrainModel(terrain.data, {
                      surface: terrain.data?.source === 'file' ? demSurface : 'dtm',
                    })
                  : null
              }
              safety={projectState.safety}
              reproducibility={{
                version: APP_BUILD,
                projectJson: projectFileText(projectState, checklist),
                // as contas do pior caso são as da área; do posicionamento, valem em todos
                uncertainty: isArea || !uncertainty ? uncertainty : { inputs: uncertainty.inputs },
                blur: isArea ? blur : null,
                terrainDatum: terrain.data?.verticalDatum ?? null,
                preflight,
              }}
              onClose={() => setShowReport(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {show3d && terrain.status === 'ready' && view3d && (
        <ErrorBoundary onClose={() => setShow3d(false)}>
          <Suspense
            fallback={
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-2000 flex items-center justify-center bg-slate-950/90 text-sm text-slate-300"
              >
                {t('app.loading3d')}
              </div>
            }
          >
            <Map3D
              terrain={terrain.data}
              ring={
                missionMode === 'area' || missionMode === 'circular'
                  ? ring
                  : missionMode === 'corridor'
                    ? (corridorPreview?.buffer ?? null)
                    : null
              }
              waypoints={view3d.waypoints}
              refElev={view3d.refElev}
              breaks={view3d.breaks ?? null}
              pieceColors={view3dColors?.pieces ?? null}
              blocks3d={view3dColors?.blocks ?? null}
              bases3d={baseRows.map((b) => ({
                point: b.point,
                label: b.label,
                color: b.color,
                radiusM: b.radiusM,
              }))}
              zones3d={
                missionMode === 'area' || missionMode === 'circular'
                  ? (reportZonesData?.zones ?? []).map((z) => ({
                      ring: z.ring,
                      noFly: z.noFly,
                      label: `Z${z.n}`,
                    }))
                  : null
              }
              calibration={calibration3d}
              imu={imu3d}
              gcps={missionMode === 'area' ? gcps : null}
              photos={photos3d}
              missionName={missionName}
              modeLabel={t(`mode.${missionMode}`)}
              onClose={() => setShow3d(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </>
  )
}

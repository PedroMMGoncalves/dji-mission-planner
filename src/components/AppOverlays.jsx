/**
 * As janelas por cima do planeador: ajuda, configuração, aviso antes de
 * usar, e as que se carregam sob demanda (perfil de elevação, relatório e
 * vista 3D), cada uma com a sua ErrorBoundary.
 */
import { useT } from '../i18n.jsx'
import { lazy, Suspense, useMemo } from 'react'
import { declaredStandIn, payloadDesc } from '../data/drones.js'
import { APP_BUILD, serializeProject } from '../mission/project.js'
import { viewshedTerrainModel } from '../mission/viewshedPlan.js'
import HelpModal from './HelpModal.jsx'
import FlownMarksDialog from './FlownMarksDialog.jsx'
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
  corridor,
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
  statsOps,
  days = null,
  preflightState,
  session,
  showHelp,
  setShowHelp,
  setDisclaimer,
  showReset,
  setShowReset,
  onReset,
  flown,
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
  const { params, speed, spacing, pace, gsd, gsdOblique, footprint } = areaParams
  const { corridorPreview } = corridor
  const { inspectPoints } = inspect
  const { ring } = geom
  const { terrain, terrainFollow, demSurface } = terrainState
  const { corridorReference } = corridorOnTerrain
  const { reference, blocks, planOk, gcps, baseLayout } = area
  const { circularReference } = circular
  const { baseRows } = baseActions
  // as bases como o mapa as desenha (summarizeBases): ponto, letra e cor;
  // memorizadas para o relatório não recompor o mapa a cada render
  const reportBases = useMemo(
    () => baseRows.map((b) => ({ point: b.point, label: b.label, color: b.color })),
    [baseRows],
  )
  const { view3d, profileBlocks, view3dColors, photos3d } = routeView
  const { rthInfo } = safetyChecks
  const { fieldSheets, fieldSheetsDay } = sheets
  const { uncertainty, blur, preflight } = preflightState
  const { projectState } = session
  const t = useT()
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
      {session.opening && <OpenDialog onAnswer={session.answerOpening} />}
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
              // com bases, cada voo na cor da sua, como no mapa
              colorOf={(id) =>
                baseLayout?.hasBases ? (baseLayout.byBlock?.[id]?.color ?? null) : null
              }
              onClose={() => setShowProfile(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {showReport && planOk && (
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
              inspectPoints={inspectPoints}
              // a mesma velocidade limitada que entra no plano e no ficheiro
              params={params.speed === speed ? params : { ...params, speed }}
              spacing={spacing}
              // o que a câmara dá a esta velocidade, e não o que se pede
              interval={pace?.stepM ?? null}
              intervalLimited={Boolean(pace?.limited)}
              gsd={gsd}
              gsdOblique={gsdOblique}
              footprint={footprint}
              pointDensity={pointDensity}
              stats={planOk.stats}
              blocks={blocks}
              ring={ring}
              bases={reportBases}
              baseLayout={baseLayout}
              baseSheets={missionMode === 'area' ? fieldSheets : []}
              terrainFollowOn={Boolean(terrainFollow?.enabled)}
              rthInfo={rthInfo}
              daySheets={missionMode === 'area' ? fieldSheetsDay : null}
              days={missionMode === 'area' ? days : null}
              usefulS={batteryMin > 0 ? batteryMin * 60 : null}
              // o voo da área sem divisão e sem base, que não tem ficha
              opsLongest={missionMode === 'area' ? (statsOps?.longest ?? null) : null}
              // o relevo carregado, como o das bacias de visão (MDT ou MDS, ou o global)
              terrainModel={
                terrain.status === 'ready'
                  ? viewshedTerrainModel(terrain.data, {
                      surface: terrain.data?.source === 'file' ? demSurface : 'dtm',
                    })
                  : null
              }
              safety={projectState.safety}
              gcps={gcps}
              lines={planOk.lines}
              reproducibility={{
                version: APP_BUILD,
                projectJson: JSON.stringify(serializeProject(projectState)),
                uncertainty,
                blur,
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

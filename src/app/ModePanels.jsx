import ControlPanel from '../components/ControlPanel.jsx'
import CorridorPanel from '../components/CorridorPanel.jsx'
import CircularPanel from '../components/CircularPanel.jsx'
import FacePanel from '../components/FacePanel.jsx'
import OrbitPanel from '../components/OrbitPanel.jsx'
import { preflightText } from '../i18n/preflight.js'
import { missionTimeOf } from '../mission/blocks.js'
import { resolvePlace } from '../mission/preflightActions.js'

/** O painel do modo aberto, com o que o App lhe liga. */
export default function ModePanels({
  reveal,
  t,
  missionName,
  setMissionName,
  safety,
  setSafety,
  hw,
  setShowSettings,
  setShowReset,
  obstacleM,
  setObstacleM,
  demMemory,
  viewshedLayerOn,
  setViewshedLayerOn,
  mode,
  setMode,
  missionMode,
  draftVertices,
  setDraftVertices,
  basesState,
  setShowProfile,
  setShowPreflight,
  areaParams,
  corridor,
  orbit,
  face,
  inspect,
  geom,
  terrainState,
  inspectTerrainOk,
  inspectCrossesZone,
  inspectIssues,
  exportInspection,
  dsmLoaded,
  faceClearance,
  corridorOnTerrain,
  area,
  lidar,
  circular,
  ops,
  viewshedState,
  baseActions,
  mapActions,
  areaTools,
  routeView,
  safetyChecks,
  sheets,
  flownOut = 0,
  done = null,
  panelShown,
  showMode,
  openPlace,
  preflightState,
  modeExportLabel,
  modeExportTitle,
  gated,
  session,
  templates,
  reference,
}) {
  const { equipment, vlosM, activePayload, sensor, missionBatteryType } = hw
  const { bases, selectedBaseId, setSelectedBaseId, baseProposal } = basesState
  const { params, askedSpeed } = areaParams
  const { corridorConfig, corridorAskedSpeed } = corridor
  const { handleExportOrbitSingle, handleExportOrbitPerLevel } = orbit
  const { handleExportFace } = face
  const { ring, gridCells, tiles, tileOrientation } = geom
  const { terrain, demFileLabel } = terrainState
  const { handleExportCorridor } = corridorOnTerrain
  const {
    plan,
    planOk,
    blocks,
    baseLayout,
    manualLost,
    canExportKMZ,
    handleExportKMZ,
    handleExportFlights,
    flightFiles,
    exportBaseName,
  } = area
  const {
    circularConfig,
    circularAskedSpeed,
    circularFlight,
    removeCircular,
    handleExportCircular,
    handleExportCircularSingle,
  } = circular
  const { perBlockBases, setsCheck, circularSetsCheck, statsOps } = ops
  const { viewTerrain, viewsheds, viewshedByBlock } = viewshedState
  const {
    baseRows,
    removeBaseById,
    setBaseRadiusById,
    proposeBasesForBlocks,
    cancelProposal,
    proposing,
    proposeProgress,
    assignMode,
    dismissManualLost,
    automaticBases,
  } = baseActions
  const { removeLastDraftVertex } = mapActions
  const { faceTakeoff, orbitTakeoff } = routeView
  const { rthInfo } = safetyChecks
  const { fieldSheets, handleExportBasesKml, handleExportKmlAll, handleExportKmlByBase } = sheets
  const { preflight, aglWarn, exportBlocked, levelsBlocked } = preflightState

  return (
    <div id="mode-panel" hidden={!panelShown} className="h-full min-h-0">
      {missionMode === 'face' && (
        <FacePanel
          hw={hw}
          face={face}
          templates={templates}
          // o resumo: os números das métricas, o preflight e o nome do ficheiro
          ops={statsOps}
          preflight={preflight}
          onShowPreflight={() => setShowPreflight(true)}
          missionName={missionName}
          gimbalRange={activePayload.gimbalPitch ?? null}
          safety={safety}
          setSafety={setSafety}
          rthInfo={rthInfo}
          faceClearance={faceClearance}
          dsmLoaded={dsmLoaded}
          // «Importar um GeoTIFF em Área e relevo», no aviso do afastamento
          onOpenArea={() => openPlace({ mode: 'area', card: 'area' })}
          cameraOk={sensor.type === 'camera'}
          mode={mode}
          draftCount={draftVertices.length}
          onUndoVertex={removeLastDraftVertex}
          onExport={gated(() => handleExportFace(faceTakeoff))}
          exportTitle={modeExportTitle}
          exportLabel={modeExportLabel}
          bases={bases}
          takeoff={faceTakeoff}
          exportBlocked={exportBlocked}
        />
      )}
      {missionMode === 'orbit' && (
        <OrbitPanel
          hw={hw}
          orbit={orbit}
          templates={templates}
          preflightState={preflightState}
          ops={statsOps}
          onShowPreflight={() => setShowPreflight(true)}
          missionName={missionName}
          gimbalRange={activePayload.gimbalPitch ?? null}
          safety={safety}
          setSafety={setSafety}
          rthInfo={rthInfo}
          cameraOk={sensor.type === 'camera'}
          mode={mode}
          onExportSingle={gated(() => handleExportOrbitSingle(orbitTakeoff))}
          exportTitle={modeExportTitle}
          exportLabel={modeExportLabel}
          onExportPerLevel={gated(() => levelsBlocked || handleExportOrbitPerLevel(orbitTakeoff))}
          bases={bases}
          takeoff={orbitTakeoff}
        />
      )}
      {missionMode === 'corridor' && (
        <CorridorPanel
          hw={hw}
          corridor={corridor}
          templates={templates}
          // os números das métricas e cada voo com o seu trânsito
          ops={statsOps}
          flightOps={ops.corridorFlightOps}
          preflight={preflight}
          onShowPreflight={() => setShowPreflight(true)}
          corridorOnTerrain={corridorOnTerrain}
          terrainState={terrainState}
          baseActions={baseActions}
          safety={safety}
          setSafety={setSafety}
          rthInfo={rthInfo}
          corridorConfig={
            corridorConfig.speedMS === corridorAskedSpeed
              ? corridorConfig
              : { ...corridorConfig, speedMS: corridorAskedSpeed }
          }
          sensorType={sensor.type}
          mode={mode}
          onUndoAxisPoint={() => setDraftVertices((d) => d.slice(0, -1))}
          draftCount={draftVertices.length}
          onExport={gated(handleExportCorridor)}
          exportTitle={modeExportTitle}
          exportLabel={modeExportLabel}
          exportBlocked={exportBlocked}
          areaParams={{
            altitude: params.altitude,
            frontOverlap: params.frontOverlap,
            sideOverlap: params.sideOverlap,
          }}
          onShowProfile={() => setShowProfile(true)}
        />
      )}
      {missionMode === 'circular' && (
        <CircularPanel
          hw={hw}
          circular={circular}
          templates={templates}
          ops={statsOps}
          preflight={preflight}
          onShowPreflight={() => setShowPreflight(true)}
          terrainState={terrainState}
          geom={geom}
          safety={safety}
          setSafety={setSafety}
          rthInfo={rthInfo}
          circularConfig={
            circularConfig.speedMS === circularAskedSpeed
              ? circularConfig
              : { ...circularConfig, speedMS: circularAskedSpeed }
          }
          setsCheck={circularSetsCheck}
          batteryLabel={missionBatteryType.label || missionBatteryType.id}
          altitude={circularFlight.altitude}
          frontOverlap={circularFlight.frontOverlap}
          areaParams={{ altitude: params.altitude, frontOverlap: params.frontOverlap }}
          areaStats={planOk?.stats ?? null}
          areaKind={params.crosshatch ? 'crosshatch' : 'serpentine'}
          terrainReady={terrain.status === 'ready'}
          mode={mode}
          draftCount={draftVertices.length}
          hasRing={Boolean(ring)}
          onUndoVertex={removeLastDraftVertex}
          onExport={gated(handleExportCircular)}
          exportTitle={modeExportTitle}
          exportLabel={modeExportLabel}
          onExportSingle={gated(handleExportCircularSingle)}
          exportBlocked={exportBlocked}
          onRemove={() => {
            removeCircular()
            showMode('area')
          }}
        />
      )}
      {missionMode === 'area' && (
        <ControlPanel
          reveal={reveal}
          hw={hw}
          areaParams={areaParams}
          flownOut={flownOut}
          done={done}
          lidar={lidar}
          geom={geom}
          area={area}
          terrainState={terrainState}
          inspect={inspect}
          session={session}
          onProjectReset={() => setShowReset(true)}
          templates={templates}
          exportBlocked={exportBlocked}
          areaTools={areaTools}
          reference={reference}
          baseActions={baseActions}
          safetyChecks={safetyChecks}
          missionName={missionName}
          setMissionName={setMissionName}
          // o painel lê params.speed directamente; recebe-o já limitado aos
          // limites da aeronave, sem que o estado guardado seja reescrito (a que se voa,
          // se a câmara a baixou, diz-se por baixo dos campos)
          params={params.speed === askedSpeed ? params : { ...params, speed: askedSpeed }}
          mode={mode}
          onPickMagCal={() => setMode((m) => (m === 'magcal' ? 'idle' : 'magcal'))}
          onPlaceCalibration={mapActions.placeCalibration}
          draftCount={draftVertices.length}
          hasRing={Boolean(ring)}
          planError={plan?.error ?? null}
          planErrorCells={plan?.cells ?? null}
          hasBase={bases.length > 0}
          bases={bases}
          setsCheck={setsCheck}
          onOpenSettings={() => setShowSettings(true)}
          gridActive={Boolean(gridCells)}
          tilesTotal={tiles?.length ?? null}
          aglWarn={aglWarn}
          ops={statsOps}
          preflightBlockers={preflight
            .filter((i) => i.level === 'block')
            .slice(0, 2)
            .map((i) => preflightText(t, i))}
          onShowPreflight={() => setShowPreflight(true)}
          rememberedDem={demFileLabel ? null : demMemory}
          onShowProfile={() => setShowProfile(true)}
          onExportInspection={exportInspection}
          inspectTerrainOk={inspectTerrainOk}
          inspectCrossesZone={inspectCrossesZone}
          inspectIssues={inspectIssues}
          inspectVlos={ops.inspectVlos}
          onOpenPlace={(name) => openPlace(resolvePlace(name, 'area'))}
          onUndoVertex={removeLastDraftVertex}
          tileOrientation={tiles ? tileOrientation : null}
          zoneRadiusM={equipment.zoneRadiusM}
          safety={safety}
          setSafety={setSafety}
          // cartão «Resumo e exportar»: os números do painel de métricas
          summary={{
            flights: blocks?.length || (planOk ? 1 : 0),
            timeS: missionTimeOf(planOk?.stats),
            areaHa: planOk?.stats?.areaHa ?? null,
            marginHa: planOk?.stats?.marginHa ?? null,
            photos: planOk?.stats?.photoCount ?? null,
          }}
          onExportMission={gated(handleExportKMZ)}
          canExportMission={canExportKMZ && !exportBlocked}
          exportMissionTitle={modeExportTitle}
          exportMissionLabel={modeExportLabel}
          exportKml={sheets.kmlExport}
          basesPanel={{
            rows: baseRows,
            selectedBaseId,
            onSelect: setSelectedBaseId,
            onRemove: removeBaseById,
            onRadius: setBaseRadiusById,
            onPropose: proposeBasesForBlocks,
            // proposta em curso: progresso e cancelar
            proposing: proposing ? { progress: proposeProgress, onCancel: cancelProposal } : null,
            // atribuições manuais que não passaram para o mosaico refeito
            carryLost: blocks?.length ? manualLost : 0,
            onDismissCarry: dismissManualLost,
            assigned: Object.values(baseLayout?.byBlock ?? {})
              .filter((f) => f.manual)
              .map((f) => ({ id: f.id, label: f.flightLabel })),
            onAutomatic: automaticBases,
            hasBlocks: Boolean(blocks?.length),
            proposal: baseProposal,
            assignMode,
            vlosM,
            defaultRadiusM: equipment.zoneRadiusM,
            maxFlightsPerBase: equipment.maxFlightsPerBase ?? 0,
            // exportação por voo / por base, atrás do preflight
            exportFlights: {
              files: flightFiles,
              baseName: exportBaseName,
              canExport: canExportKMZ,
              blocked: exportBlocked,
              onExport: (sel) => gated(() => handleExportFlights(sel))(),
              onExportKml: fieldSheets.length ? handleExportBasesKml : null,
              // os KML dos blocos, o par dos dois ZIP dos voos: todos
              // soltos, e numa pasta por base (com bases)
              onExportKmlAll: handleExportKmlAll,
              onExportKmlByBase: fieldSheets.length ? handleExportKmlByBase : null,
            },
            // bacias de visão: por voo no painel, relevo usado e camada do mapa
            viewshed: perBlockBases
              ? {
                  byBlock: viewshedByBlock,
                  terrain: viewTerrain,
                  running: viewsheds.running,
                  layerOn: viewshedLayerOn,
                  onLayer: setViewshedLayerOn,
                  obstacleM,
                  onObstacle: setObstacleM,
                }
              : null,
          }}
        />
      )}
    </div>
  )
}

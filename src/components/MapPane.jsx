/**
 * A área do mapa: o mapa (desenho, área, blocos, bases, fotos,
 * pré-visualizações dos modos, bacias de visão, legenda) e, por cima dele, a
 * barra de desenho do modo Área, os primeiros passos (um cartão, sem
 * geometria) e à direita os primeiros passos numa linha (com ela), o resumo do projecto, o
 * cartão de métricas do separador aberto e, com os voos da área nas suas
 * bases, o botão «Operação do dia». Nada disto
 * empurra o mapa: tudo flutua por cima, nos cantos, e o mapa enquadra a área
 * ao lado da barra de desenho e do cartão aberto. Com a operação do dia
 * aberta (o painel à direita do mapa, DayPanel), o lado direito é dela: o
 * resumo e as métricas saem, e o mapa marca o voo em foco e os feitos.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { sensorCaps } from '../data/sensorTypes.js'
import { DayOpener } from './DayPanel.jsx'
import ProjectSummary from './ProjectSummary.jsx'
import MapView from './MapView.jsx'
import SunCard from './SunCard.jsx'
import { useT } from '../i18n.jsx'
import StatsPanel from './StatsPanel.jsx'
import MapDrawTools from './MapDrawTools.jsx'
import ZoneNote from './ZoneNote.jsx'
import SideBar from './SideAlign.jsx'
import AnchorBar from './AnchorBar.jsx'
import DrawMeasureBar from './DrawMeasureBar.jsx'
import RulerBar from './RulerBar.jsx'
import VertexBox, { focusVertexBox } from './VertexBox.jsx'
import { centreOf, showTypedPoint } from './map/showPoint.js'
import FirstSteps, { useGuide } from './FirstSteps.jsx'
import { useMissionGuide } from '../hooks/useMissionGuide.js'
import { useCoordSystem } from '../hooks/useCoordSystem.js'
import { useMapStatus } from '../hooks/useMapStatus.js'
import { useVertexKeys } from '../hooks/useVertexKeys.js'
import { qualityStatsFor } from '../mission/qualityStats.js'
import { detourFor, outsideZonesOf } from '../mission/noFly.js'
import { areaMarks, lostLabelAt } from '../mission/lostLabel.js'
import { sightReachM } from '../mission/drawMeasure.js'
import { areaSide, sideInto } from '../mission/areaTransform.js'

export default function MapPane({
  hw,
  basesState,
  areaParams,
  corridor,
  orbit,
  face,
  inspect,
  geom,
  area,
  circular,
  ops,
  viewshedState,
  baseActions,
  mapActions,
  reference,
  // a densidade LiDAR da área, com o intervalo sobre o relevo
  pointDensity = null,
  routeView,
  preflightState,
  terrainState,
  corridorOnTerrain,
  faceClearance,
  onRevealCard,
  mode,
  setMode,
  onShowPreflight,
  draftVertices,
  missionMode,
  // a linha acabada de importar, para o mapa a enquadrar (useLineEdits)
  lineFit = null,
  handleGcpDrag,
  viewshedLayerOn,
  setViewshedLayerOn,
  // as zonas de voo (useAirspace)
  air,
  // a operação do dia (useDayOperation) e o botão que a abre
  // ({flights, totalS, onOpen, buttonRef}, ou null sem voos com bases)
  day = null,
  dayOpener = null,
  // os voos feitos que a última mudança deixou fixos (useFlownGuard)
  fixedNote = null,
  onCloseFixedNote = undefined,
  // o centro da rota do separador, para a janela de sol; null sem rota
  sunAt = null,
  // uma janela por cima do mapa: o teclado do vértice seleccionado é dela
  overlayOpen = false,
  // muda quando o projecto se repõe: os primeiros passos recomeçam
  projectEpoch = 0,
}) {
  const { sensor, activePayload } = hw
  const { bases, selectedBaseId } = basesState
  const {
    gsd,
    gsdOblique,
    gsdPitch,
    footprint,
    spacing,
    pace,
    photoCount,
    trigger,
    params,
    speed,
    triggerWarn,
  } = areaParams
  const { corridorTriggerWarn, corridorFlight, corridorSpeed, corridorPlan } = corridor
  const corridorStats = corridorPlan?.stats ?? null
  const { corridorPreview } = corridorOnTerrain
  const { orbitPreview, handleOrbitPoiDrag } = orbit
  const { facePreview } = face
  const { inspectPoints, handleInspectDrag, startInspect } = inspect
  const {
    ring,
    holes,
    noFly = null,
    validation,
    anchor,
    form,
    placing,
    redrawing,
    gridCells,
    tiles,
    disabledTiles,
    fitKey,
    doneKey,
    lastEdit,
    zones,
    verticesEditable,
    handleAreaMove,
    nudgeArea,
    rotateArea,
    turnArea,
    sideAlign,
    startDraw,
    startAnchor,
    rect,
  } = geom
  const { baseLayout, planOk, blocks, gcps, terrainResult = null, transits = null } = area
  const tfOn = Boolean(terrainResult && !terrainResult.error)
  const {
    circularPreview,
    circularTriggerWarn,
    circularPace,
    circularFlight,
    circularSpeed,
    circularPlan,
    circularConfig,
  } = circular
  const { projectSummary, modeStats, statsOps, areaBaseDistance } = ops
  const { viewshedByBlock } = viewshedState
  const {
    baseRows,
    handleBaseSelect,
    assignMode,
    handleBlockClick,
    handleTileClick,
    handleBaseDrag,
    startBase,
  } = baseActions
  const { handleMapClick, handleFinishAny, draftEntry, ruler } = mapActions
  const t = useT()
  // o mapa Leaflet, quando existir: a caixa do vértice foge do vértice
  const [map, setMap] = useState(/** @type {any} */ (null))
  // um vértice escrito em coordenadas: o mapa mostra-o depois de a barra das medidas ter o
  // tamanho dela
  const [typedPoint, setTypedPoint] = useState(/** @type {number[]|null} */ (null))
  useEffect(() => {
    if (typedPoint && draftVertices.length > 0)
      showTypedPoint(map, typedPoint, draftVertices, Boolean(ring))
    // só com um vértice novo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typedPoint])
  // enquanto se desenha: até onde se vê de cada base, com a zona dela
  const { vlosM } = hw
  const draftBases = useMemo(
    () =>
      baseRows.map(({ label, color, point, radiusM }) => ({
        label,
        color,
        point,
        reachM: sightReachM(vlosM, radiusM),
      })),
    [baseRows, vlosM],
  )
  const { mapPhotoPoints } = routeView
  const { uncertainty, preflight } = preflightState
  // o grupo «Qualidade» das métricas é o do separador aberto: o corredor e
  // o circular mostravam o GSD, a pegada, o espaçamento e o intervalo da
  // grelha da área, com o intervalo da incerteza dela
  const circularAltitude = circularFlight.altitude
  const circularPitch = circularConfig.gimbalPitch
  const quality = useMemo(
    () =>
      qualityStatsFor(missionMode, {
        area: {
          gsd,
          gsdOblique,
          gsdPitch,
          uncertainty,
          footprint,
          spacing,
          pace,
          photoCount,
          intervalS: trigger.seconds,
          intervalManual: trigger.manual,
          triggerMode: params.triggerMode,
          speed,
          pointDensity,
        },
        sensor,
        payload: activePayload,
        corridorFlight,
        corridorSpeed,
        corridorStats,
        circularFlight: { altitude: circularAltitude },
        circularPitch,
        circularStats: circularPlan && !circularPlan.error ? circularPlan.stats : null,
        circularPace,
        circularSpeed,
      }),
    [
      missionMode,
      gsd,
      gsdOblique,
      gsdPitch,
      uncertainty,
      footprint,
      spacing,
      pace,
      photoCount,
      trigger,
      params.triggerMode,
      speed,
      pointDensity,
      sensor,
      activePayload,
      corridorFlight,
      corridorSpeed,
      corridorStats,
      circularAltitude,
      circularPitch,
      circularPlan,
      circularPace,
      circularSpeed,
    ],
  )
  // a barra de desenho é a do modo Área (os outros modos desenham pelo
  // painel); sem área e sem ferramenta activa, os primeiros passos por baixo
  // (nos outros modos, no canto).
  // Com a operação do dia aberta não se desenha: o mapa fica só com a missão
  const drawTools = missionMode === 'area' && !day?.open
  // os modos que têm o polígono da área como seu
  const areaOwn = missionMode === 'area' || missionMode === 'circular'
  // os vértices: os da área, salvo com ela feita de células; os das zonas, sempre
  // (um círculo a não sobrevoar acerta-se também com a área dividida). A meio do
  // desenho de uma zona, ou de outra área, não se mostram: apanhavam os cliques
  const { drawingZone, zoneTool, selectedVertex } = zones
  const vertices = areaOwn && !drawingZone && !redrawing
  const editable = vertices && verticesEditable
  const selected = vertices && (editable || selectedVertex?.zone != null) ? selectedVertex : null
  useVertexKeys({
    active: Boolean(selected) && !overlayOpen,
    onNudge: zones.nudgeVertex,
    onDelete: zones.deleteSelectedVertex,
    onDeselect: () => zones.selectVertex(null),
  })
  // o lado com que as linhas se alinham: só na Área, que é de quem o ângulo é, e não
  // com um bloco à espera de base (o clique é dele)
  const sidesOn = missionMode === 'area' && !assignMode && !day?.open
  // a âmbar há um lado só: com um vértice seleccionado, o que lhe chega, que é o da
  // caixa dele; senão, o escolhido
  const focusRing = zones.focusRing.ring
  const markedSide = useMemo(() => {
    if (selected && !day?.open && focusRing?.length)
      return areaSide(focusRing, sideInto(selected.index, focusRing.length))
    return sidesOn ? sideAlign.side : null
  }, [selected, focusRing, day?.open, sidesOn, sideAlign.side])
  const { system } = useCoordSystem(selectedVertex?.point ?? ring?.[0] ?? null)
  const statusRef = useMapStatus({
    edit: lastEdit,
    ring,
    selected: selectedVertex,
    zoneNumber: zones.focusRing.n,
    system,
    t,
  })
  // o enquadramento da área evita a barra (em cima) e o cartão das métricas
  // aberto (à direita), medidos na altura de enquadrar
  const toolsRef = useRef(null)
  const statsRef = useRef(null)
  const guideRef = useRef(null)
  const columnRef = useRef(null)
  const fitAvoid = useMemo(
    () => ({
      top: toolsRef,
      right: statsRef,
      column: columnRef,
      // o guia, no canto; com as métricas recolhidas, a coluna toda: as pastilhas,
      // por baixo dele ou sozinhas
      corner: {
        get current() {
          return statsRef.current ? guideRef.current : columnRef.current
        },
      },
    }),
    [],
  )
  // os primeiros passos, até exportar (#162): o que está feito lê-se da missão
  // em todos os modos (#167)
  const guideUi = useGuide(projectEpoch)
  const { compact: guideCompact, ...guide } = useMissionGuide({
    ui: guideUi,
    missionMode,
    hw,
    basesState,
    areaParams,
    geom,
    area,
    face,
    orbit,
    corridor,
    corridorOnTerrain,
    circular,
    routeView,
    terrainState,
    faceClearance,
    preflight,
    setMode,
    startBase,
    onRevealCard,
  })
  const guideProps = { ...guide, ui: guideUi, mode, missionMode, onShowPreflight }
  // zonas a não sobrevoar: o contorno das ligações só existe na rota com
  // seguimento de terreno, e só então se desenha
  const noFlyMap = useMemo(
    () =>
      noFly
        ? {
            indices: noFly.indices,
            zones: noFly.zones,
            lost: noFly.lost.map((p) => ({
              ...p,
              at: lostLabelAt(
                p.rings,
                p.at,
                areaMarks(
                  ring,
                  noFly.zones.map((z) => z.ring),
                ),
              ),
              text: t('cp.zones.lostLabel', { ha: p.ha.toFixed(2) }),
            })),
            detour: tfOn ? detourFor(noFly.zones, noFly.marginM, noFly.turns) : null,
            transits: tfOn ? transits : null,
          }
        : null,
    [noFly, ring, tfOn, transits, t],
  )
  return (
    <>
      <main
        // com o zoom a 200 % o mapa é estreito: o que flutua nele não alarga a página
        className="relative min-w-0 flex-1 max-[759px]:overflow-clip"
        aria-label={t('map.region')}
      >
        <p ref={statusRef} role="status" data-testid="map-status" className="sr-only" />
        <MapView
          onMap={setMap}
          mode={mode}
          draftVertices={draftVertices}
          draftEntry={draftEntry}
          draftBases={draftBases}
          ruler={missionMode === 'area' ? ruler : null}
          reference={reference}
          ring={ring}
          holes={holes}
          outsideZones={outsideZonesOf(geom.split)}
          zoneNumbers={zones.zoneNumbers}
          noFly={noFlyMap}
          valid={validation.valid}
          kinks={validation.kinks}
          anchorCenter={anchor.center}
          bases={baseRows}
          selectedBaseId={selectedBaseId}
          onBaseSelect={handleBaseSelect}
          baseLayout={missionMode === 'area' ? baseLayout : null}
          assignMode={assignMode}
          onBlockClick={handleBlockClick}
          // no modo circular a grelha da area ficava por cima dos circulos
          plan={missionMode === 'circular' ? null : planOk}
          blocks={missionMode === 'circular' ? null : blocks}
          calibration={missionMode === 'circular' ? null : area.calibrationMark}
          imu={missionMode === 'circular' ? null : area.imuMarks}
          gridCells={gridCells}
          tiles={tiles}
          disabledTiles={disabledTiles}
          onTileToggle={handleTileClick}
          gcps={gcps}
          onGcpDrag={handleGcpDrag}
          photoPoints={redrawing ? null : mapPhotoPoints}
          inspectPoints={inspectPoints}
          onInspectDrag={handleInspectDrag}
          facePreview={facePreview}
          corridorPreview={corridorPreview}
          orbitPreview={orbitPreview}
          circularPreview={circularPreview}
          onOrbitPoiDrag={handleOrbitPoiDrag}
          fitKey={fitKey}
          doneKey={doneKey}
          lineFit={lineFit}
          missionMode={missionMode}
          fitAvoid={fitAvoid}
          // o plano da área é o fundo dos outros modos (#171); no circular o
          // polígono é o do modo, e só as células da divisão são da área
          // e a de agora também, enquanto se desenha a que lhe toma o lugar
          areaBack={!areaOwn || redrawing}
          cellsBack={missionMode !== 'area' || redrawing}
          editable={editable}
          zonesEditable={vertices}
          selectedVertex={selected}
          refusedEdits={zones.refusedEdits}
          zoneDraft={drawingZone ? zoneTool : null}
          areaMovable={vertices}
          onMapClick={handleMapClick}
          onVertexSelect={zones.selectVertex}
          onVertexEdit={focusVertexBox}
          onVertexDrag={zones.moveVertex}
          onVertexInsert={zones.insertVertex}
          onVertexDelete={zones.deleteVertex}
          onAreaMove={handleAreaMove}
          onAreaNudge={nudgeArea}
          onAreaRotate={rotateArea}
          onAreaTurn={turnArea}
          sidesOn={sidesOn}
          markedSide={markedSide}
          onSidePick={sideAlign.pickSide}
          onBaseDrag={handleBaseDrag}
          onFinishDraw={handleFinishAny}
          viewsheds={missionMode === 'area' ? viewshedByBlock : null}
          viewshedLayerOn={viewshedLayerOn}
          onViewshedLayer={setViewshedLayerOn}
          air={air}
          bufferOn={params.bufferPct > 0 || params.bufferM > 0}
          day={day?.map ?? null}
        />
        {drawTools && (
          <MapDrawTools
            ref={toolsRef}
            mode={mode}
            anchorShape={form.shape}
            hasArea={Boolean(ring)}
            onDraw={startDraw}
            rectWay={rect.way}
            onRect={rect.start}
            onSquare={() => startAnchor('square')}
            onZone={zones.startZone}
            drawingZone={drawingZone}
            onBase={startBase}
            onInspect={startInspect}
            onRuler={ruler.toggle}
          />
        )}
        {!day?.open && (
          <ZoneNote
            note={areaOwn ? zones.zoneNote : null}
            undo={geom.undoNote}
            onCloseUndo={geom.dismissUndoNote}
            fixed={areaOwn ? fixedNote : null}
            onCloseFixed={onCloseFixedNote}
            lostHa={noFly?.lostHa}
            gone={noFly?.goneBy.length > 0}
            onClose={zones.dismissZoneNote}
            columnRef={columnRef}
          />
        )}
        <DrawMeasureBar
          entry={draftEntry}
          bases={draftBases}
          map={map}
          columnRef={columnRef}
          near={ring?.[0] ?? centreOf(map)}
          onTyped={setTypedPoint}
        />
        {drawTools && (
          <RulerBar ruler={ruler} store={draftEntry.store} map={map} columnRef={columnRef} />
        )}
        {selected && !day?.open && (
          <VertexBox
            map={map}
            columnRef={columnRef}
            topRef={toolsRef}
            ring={focusRing}
            zoneNumber={zones.focusRing.n}
            selected={selected}
            onMove={zones.moveVertex}
            onDelete={zones.deleteSelectedVertex}
            onClose={() => zones.selectVertex(null)}
          />
        )}
        {sidesOn && (mode === 'idle' || mode === 'anchor') && (
          <SideBar
            sideAlign={sideAlign}
            overlayOpen={overlayOpen}
            map={map}
            columnRef={columnRef}
          />
        )}
        {drawTools && mode === 'anchor' && !selected && !sideAlign.picked && (
          <AnchorBar map={map} columnRef={columnRef} placed={!placing} />
        )}
        {!day?.open && !guideCompact && <FirstSteps {...guideProps} />}
        {/* à direita: os primeiros passos (com geometria), o resumo do projecto, as
            métricas e a operação do dia, por baixo da barra de desenho
            enquanto o mapa é estreito para as duas lado a lado; em baixo pára
            40 px acima do fundo, sem tapar a atribuição. Com a mensagem das zonas a
            chegar-lhe (ZoneNote, `--note-bottom`), começa por baixo dela. Com a operação do dia
            aberta, o lado direito é dela */}
        {!day?.open && (
          <div
            ref={columnRef}
            className={`map-column pointer-events-none absolute right-4 max-[759px]:left-[72px] top-[max(var(--top),var(--note-bottom,0px))] z-1000 flex max-h-[calc(100%-40px-max(var(--top),var(--note-bottom,0px)))] flex-col items-end gap-2 ${
              drawTools
                ? '[--top:70px] max-[759px]:[--top:106px] min-[1500px]:[--top:16px]'
                : '[--top:16px]'
            }`}
          >
            {guideCompact && <FirstSteps compact cardRef={guideRef} {...guideProps} />}
            <ProjectSummary summary={projectSummary} />
            <StatsPanel
              cardRef={statsRef}
              uncertainty={quality.uncertainty}
              gsd={quality.gsd}
              gsdOblique={quality.gsdOblique}
              gimbalPitch={quality.gimbalPitch}
              footprint={quality.footprint}
              spacing={quality.spacing}
              pointDensity={quality.pointDensity}
              interval={quality.interval}
              intervalS={quality.intervalS}
              intervalManual={quality.intervalManual}
              intervalLimited={quality.intervalLimited}
              triggerMode={quality.triggerMode}
              speed={quality.speed}
              missionMode={missionMode}
              noOptics={sensorCaps(sensor.type).noOptics}
              stats={modeStats}
              ops={statsOps}
              shutterWarn={Boolean(
                missionMode === 'circular'
                  ? circularTriggerWarn
                  : missionMode === 'corridor'
                    ? corridorTriggerWarn
                    : missionMode === 'area'
                      ? triggerWarn
                      : null,
              )}
              baseDistance={missionMode === 'area' && bases.length <= 1 ? areaBaseDistance : null}
            />
            {sunAt && sensor.type === 'camera' && (
              <SunCard lon={sunAt[0]} lat={sunAt[1]} totalS={statsOps?.totalS ?? null} />
            )}
            {dayOpener && <DayOpener {...dayOpener} />}
          </div>
        )}
      </main>
    </>
  )
}

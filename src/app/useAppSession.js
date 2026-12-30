import { useCallback } from 'react'
import { useProjectSession } from '../hooks/useProjectSession.js'

/** O projecto aberto: o que se grava de cada modo e para onde volta ao abrir. */
export function useAppSession({
  t,
  missionName,
  setMissionName,
  safety,
  setSafety,
  hw,
  obstacleM,
  setObstacleM,
  demMemory,
  setDemMemory,
  missionMode,
  setMissionMode,
  basesState,
  modeMemory,
  setModeMemory,
  areaParams,
  corridor,
  orbit,
  face,
  inspect,
  geom,
  terrainState,
  area,
  circular,
  fileLog,
  flownMarks = null,
  setFlownMarks,
  beforeExport,
}) {
  const {
    drone,
    setDrone,
    custom,
    setCustom,
    payloadTuning,
    setPayloadTuning,
    overlapMemory,
    setOverlapMemory,
    equipment,
    missionBattery,
    setMissionBattery,
    missionBatteryType,
    batteryMin,
    wpmlVersion,
    wpmlChosen,
    openWpmlVersion,
  } = hw
  const { bases, setBases, blockBaseState, setBlockBaseState, setSelectedBaseId, setBaseProposal } =
    basesState
  const { rawParams, setParams } = areaParams
  const { corridorConfig, openCorridorConfig } = corridor
  const { orbitConfig, setOrbitConfig } = orbit
  const { faceConfig, openFaceConfig } = face
  const { inspectPoints, setInspectPoints, inspectSeqRef } = inspect
  const {
    ring,
    holes,
    areaOrigin,
    partsLeftOut,
    anchor,
    gridCells,
    split,
    tileSel,
    setFitKey,
    applyProjectGeometry,
  } = geom
  const { terrainFollow, setTerrainFollow, demSurface, demFileLabel, openProjectTerrain } =
    terrainState
  const { gcpConfig, setGcpConfig } = area
  const { circularConfig, setCircularConfig } = circular

  /* --------------- Persistência do projecto (localStorage) -------------- */

  // leitura e migração (v1/v2) em src/mission/project.js e mecânica de
  // gravação/ficheiro em hooks/useProject.js; aqui só se distribui o
  // projecto normalizado pelo estado, porque é o App que tem os setters
  // Um projecto aberto parte das OMISSÕES e escreve todos os campos, presentes
  // ou não (M3-C1): antes fundia-se no estado corrente (`{...prev, ...n.x}`),
  // e um projecto v1 aberto por cima de uma sessão herdava o prolongamento, a
  // fiada, a margem e o seguir terreno que nunca teve
  const fitToArea = useCallback(() => setFitKey((k) => k + 1), [setFitKey])
  // um alvo GCP arrastado no mapa fica no projecto, pelo seu id; a heurística
  // continua a dar os outros
  const handleGcpDrag = useCallback(
    (id, point) =>
      setGcpConfig((c) => ({ ...c, manual: { ...(c.manual ?? {}), [String(id)]: point } })),
    [setGcpConfig],
  )
  const session = useProjectSession({
    fileLog,
    values: {
      missionName,
      drone,
      custom,
      payloadTuning,
      missionBattery,
      missionBatteryType,
      batteryMin,
      inspectPoints,
      missionMode,
      faceConfig,
      corridorConfig,
      orbitConfig,
      circularConfig,
      // sem o que o sensor impõe (o espaçamento manual e o prolongamento do
      // magnetómetro), para a troca de sensor repor o que lá estava (#107)
      params: rawParams,
      split,
      anchor,
      ring,
      holes,
      gridCells,
      areaOrigin,
      partsLeftOut,
      bases,
      blockBaseState,
      tileSel,
      terrainFollow,
      modeMemory,
      overlapMemory,
      gcpConfig,
      obstacleM,
      safety,
      wpmlVersion,
      wpmlChosen,
      demFileLabel,
      demSurface,
      demMemory,
      flownMarks,
    },
    setters: {
      setModeMemory,
      setOverlapMemory,
      setMissionName,
      setDrone,
      setCustom,
      setPayloadTuning,
      setParams,
      setMissionBattery,
      setMissionMode,
      setFaceConfig: openFaceConfig,
      setOrbitConfig,
      setCorridorConfig: openCorridorConfig,
      setCircularConfig,
      setInspectPoints,
      inspectSeqRef,
      applyProjectGeometry,
      setBases,
      setBlockBaseState,
      setSelectedBaseId,
      setBaseProposal,
      setTerrainFollow,
      setGcpConfig,
      setObstacleM,
      setDemMemory,
      openProjectTerrain,
      setSafety,
      openWpmlVersion,
      setFlownMarks,
    },
    equipment,
    beforeExport,
    onLoaded: fitToArea,
    t,
  })

  return { handleGcpDrag, session }
}

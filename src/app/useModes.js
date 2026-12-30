import { useEffect } from 'react'
import { useAreaGeometry } from '../hooks/useAreaGeometry.js'
import { useCorridorMission } from '../hooks/useCorridorMission.js'
import { useOrbitMission } from '../hooks/useOrbitMission.js'
import { useFaceMission } from '../hooks/useFaceMission.js'
import { useEditHistory, useLineEdits } from '../hooks/useLineEdits.js'
import { useInspection } from '../hooks/useInspection.js'

/**
 * O que se desenha em cada modo, antes do relevo: o eixo do Corredor, a Órbita,
 * a Face, os pontos de inspecção e a área, ligados pelo mesmo Ctrl+Z.
 */
export function useModes({
  missionName,
  safety,
  hw,
  mode,
  setMode,
  missionMode,
  draftVertices,
  setDraftVertices,
  basesState,
  runExport,
  areaParams,
  terrainStore,
  guard,
  importCheck,
}) {
  const { equipment, vlosM, sensor, batteryMin } = hw
  const { bases } = basesState
  const { params, askedSpeed } = areaParams

  /* ------------------------- Modo corredor ---------------------------- */
  // o eixo e o pé da face no Ctrl+Z e no enquadramento (src/hooks/useLineEdits.js)
  const { edits: lineEdits, connect: connectHistory, lineFit } = useLineEdits()
  const corridor = useCorridorMission({
    hw,
    lineEdits,
    importCheck,
    guard,
    draftVertices,
    // a altura e as sobreposições da área valem quando o corredor não tem as
    // suas; o intervalo do corredor é sempre o automático (o manual é da área)
    altitude: params.altitude,
    frontOverlap: params.frontOverlap,
    sideOverlap: params.sideOverlap,
    setMode,
    setDraftVertices,
  })

  /* ------------------------ Modo órbita (E1.2) ------------------------ */
  const orbit = useOrbitMission({
    hw,
    missionMode,
    missionName,
    safety,
    bases,
    setMode,
    runExport,
  })

  /* ----------------------- Modo fachada (E1.1) ------------------------ */
  const face = useFaceMission({
    hw,
    lineEdits,
    importCheck,
    guard,
    draftVertices,
    missionMode,
    missionName,
    safety,
    bases,
    setMode,
    setDraftVertices,
    runExport,
  })

  /* --------------------- Pontos de inspeção (R2.9) -------------------- */
  const inspect = useInspection({
    hw,
    bases,
    altitude: params.altitude,
    // a escrita: nos pontos de inspecção a aeronave pára, e a câmara não a limita
    speed: askedSpeed,
    gimbalPitch: params.gimbalPitch,
    sensorType: sensor.type,
    missionName,
    safety,
    setMode,
    runExport,
  })

  /* ------------------ Modo área, parte 1: geometria ------------------- */
  const editHistory = useEditHistory({ basesHistory: basesState.basesHistory, corridor, face })
  const geom = useAreaGeometry({
    areaParams,
    history: editHistory,
    draftVertices,
    mode,
    setMode,
    setDraftVertices,
    zoneRadiusM: equipment.zoneRadiusM,
    batteryMin,
    vlosM,
    flightInputs: { hw, basesState, terrainStore, safety },
    guard,
    importCheck,
  })
  const { pushHistory } = geom
  useEffect(() => connectHistory(pushHistory), [connectHistory, pushHistory])

  return { lineFit, corridor, orbit, face, inspect, geom }
}

import { switchKind } from '../mission/modeMemory.js'

/** Abre o separador `m`; entre a Área e a Geofísica troca também o que é de cada lado. */
export function switchMode({
  m,
  setPanelOpen,
  hw,
  mode,
  missionMode,
  modeMemory,
  setModeMemory,
  areaParams,
  geom,
  terrainState,
  mapActions,
  day,
}) {
  const { drone, setDrone } = hw
  const { rawParams, setParams } = areaParams
  const { ring, split } = geom
  const { terrainFollow, setTerrainFollow } = terrainState
  const { changeMissionMode } = mapActions

  setPanelOpen(true)
  day.setOpen(false)
  const geo = m === 'geo'
  const swap = switchKind(
    {
      drone,
      params: rawParams,
      splitMode: split.mode,
      terrainFollow,
      battery: hw.missionBattery,
      areaRing: ring ?? [],
    },
    geo,
    modeMemory,
  )
  if (swap) {
    setDrone(swap.next.drone)
    setParams((p) => ({ ...p, ...swap.next.params }))
    geom.setSplitParam('mode', swap.next.splitMode)
    setTerrainFollow(swap.next.terrainFollow)
    if (swap.next.battery) hw.setMissionBattery(swap.next.battery)
    setModeMemory(swap.memory)
  }
  // entre a Área e a Geofísica o contorno a meio do desenho fica (#145)
  const target = geo ? 'area' : m
  const drawingArea = mode === 'draw' || mode === 'rect' || mode === 'anchor'
  if (!(swap && target === missionMode && drawingArea)) changeMissionMode(target)
}

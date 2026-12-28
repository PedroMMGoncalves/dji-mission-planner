import { NO_GUARD } from '../hooks/useFlownGuard.js'
import { switchKind } from '../mission/modeMemory.js'

/**
 * Abre o separador `m`; entre a Área e a Geofísica troca também o que é de cada lado, com
 * a pergunta antes se isso puser voos feitos por voar. `then`: o que se segue.
 */
export function switchMode({
  m,
  then = null,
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
  guard = NO_GUARD,
}) {
  const { drone, setDrone } = hw
  const { rawParams, setParams } = areaParams
  const { ring, split } = geom
  const { terrainFollow, setTerrainFollow } = terrainState
  const { changeMissionMode } = mapActions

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
  const go = () => {
    setPanelOpen(true)
    day.setOpen(false)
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
    then?.()
  }
  if (!swap) {
    go()
    return
  }
  // o que é de cada lado muda o plano da área; voltar atrás repõe-no
  const { drone: other, params, splitMode, terrainFollow: follow, battery } = swap.next
  const change = {
    drone: other,
    params,
    split: { mode: splitMode },
    terrainFollow: follow,
    ...(battery ? { missionBattery: battery } : {}),
  }
  guard.ask(change, go, { what: 'mode' })
}

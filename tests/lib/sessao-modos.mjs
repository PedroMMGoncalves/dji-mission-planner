/**
 * A aplicação sem browser, com todos os modos: os hooks de App.jsx pela mesma ordem e com as
 * mesmas ligações (os planos do corredor, da face, da órbita e do circular, o que cada
 * separador exporta, o registo de voos e a pergunta antes de se perderem marcas). O relevo é o
 * que o teste puser, em vez do que se descarrega.
 */
import { act, createElement, useState } from 'react'
import { DEFAULT_TERRAIN_FOLLOW } from '../../src/mission/defaults.js'
import { DEFAULT_SAFETY } from '../../src/mission/safety.js'
import { planFlights } from '../../src/mission/flownBlock.js'
import { browserVazio, emptyContainer } from './sessao.mjs'

const noop = () => {}
const t = (key) => key

/** @param {{terrain?: any}} [opts] `terrain`: {bbox, elevationAt} */
export async function abrirModos({ terrain = null } = {}) {
  browserVazio()
  const { createRoot } = await import('react-dom/client')
  const { switchMode } = await import('../../src/app/switchMode.js')
  const { useModes } = await import('../../src/app/useModes.js')
  const { useModeRoutes } = await import('../../src/app/useModeRoutes.js')
  const { useRouteOutputs } = await import('../../src/app/useRouteOutputs.js')
  const { useAreaParams } = await import('../../src/hooks/useAreaParams.js')
  const { useBaseActions, useBasesState } = await import('../../src/hooks/useBases.js')
  const { useDayOperation } = await import('../../src/hooks/useDayOperation.js')
  const { storeChecklist } = await import('../../src/hooks/useFlightLog.js')
  const { useFlownGuard, useFlownLoss } = await import('../../src/hooks/useFlownGuard.js')
  const { useFlownMarks } = await import('../../src/hooks/useFlownMarks.js')
  const { useGuardedSettings } = await import('../../src/hooks/useGuardedSettings.js')
  const { useHardware } = await import('../../src/hooks/useHardware.js')
  const { useImportCheck } = await import('../../src/hooks/useImportCheck.js')
  const { useMapInteractions } = await import('../../src/hooks/useMapInteractions.js')
  const { useMissionTemplates } = await import('../../src/hooks/useMissionTemplates.js')
  const { usePreflight } = await import('../../src/hooks/usePreflight.js')

  /** @type {any} */
  const s = {}
  function App() {
    const [missionName, setMissionName] = useState('modos')
    const [safety, setSafety] = useState({ ...DEFAULT_SAFETY })
    const [data, setData] = useState(terrain)
    const [status, setStatus] = useState(/** @type {string|null} */ (null))
    const [missingDem, setMissingDem] = useState(/** @type {string|null} */ (null))
    const [flownMarks, setFlownMarks] = useState(null)
    const [epoch, setEpoch] = useState(0)
    const [terrainFollow, setTerrainFollow] = useState({ ...DEFAULT_TERRAIN_FOLLOW })
    const [mode, setMode] = useState('idle')
    const [missionMode, setMissionMode] = useState('area')
    const [draftVertices, setDraftVertices] = useState([])
    const [modeMemory, setModeMemory] = useState(null)
    const runExport = async () => true
    const hw = useHardware({ t })
    const areaParams = useAreaParams({
      aircraftRef: hw.aircraftRef,
      speedRange: hw.speedRange,
      sensor: hw.sensor,
      payload: hw.activePayload,
      aircraftId: hw.drone.aircraftId,
      missionName,
      setMissionName,
    })
    const basesState = useBasesState()
    const terrainStore = {
      terrain: { status: status ?? (data ? 'ready' : 'idle'), data, error: null },
      terrainFollow,
      setTerrainFollow,
    }
    const terrainState = { ...terrainStore, terrainCovers: Boolean(data), demSurface: 'dtm' }
    const flown = useFlownGuard()
    const { guard } = flown
    const importCheck = useImportCheck({ basesState })
    const shared = {
      ...{ t, missionName, safety, hw, mode, setMode, missionMode, setMissionMode },
      ...{ draftVertices, setDraftVertices, basesState, runExport, areaParams, guard },
    }
    const modes = useModes({ ...shared, terrainStore, importCheck: importCheck.check })
    const { corridor, orbit, face, geom } = modes
    const routes = useModeRoutes({ ...shared, ...modes, obstacleM: 0, terrainState })
    const { circular, area } = routes
    const own = { corridor, face, orbit, circular }
    const guarded = useGuardedSettings({
      ...{ ...own, guard, hw, areaParams, geom, terrainState },
      ...{ safety, setSafety, missionName, setMissionName },
    })
    const baseActions = useBaseActions({
      ...{ ...shared, ...routes, geom, terrainState },
      ...{ obstacleM: 0, altitudeM: areaParams.params.altitude, overlayOpen: true },
    })
    // com o circular, para os testes chegarem à versão de antes, que não o recebia assim
    const mapActions = useMapInteractions({
      ...{ ...shared, ...modes, circular },
      orbit: guarded.orbit ?? orbit,
    })
    const outputs = useRouteOutputs({
      ...{ ...shared, ...modes, ...routes, terrainState, baseActions },
      setRouteBox: noop,
    })
    const { sheets, modeFlown, safetyChecks } = outputs
    const day = useDayOperation({ missionName, missionMode, area, sheets, ops: routes.ops, t })
    useFlownLoss({
      ...{ ...own, connect: flown.connect, log: day.log, hw, areaParams, geom, basesState },
      ...{ terrainState, area, modeMemory, safety },
    })
    const marks = useFlownMarks({
      ...{ marks: flown.marks, held: flownMarks, setHeld: setFlownMarks, hw, missingDem, epoch },
      ...{ setEquipment: guarded.hw.setEquipment, settled: status !== 'loading', delayMs: 0 },
    })
    const templates = useMissionTemplates({
      ...{ ...own, hw, areaParams, geom, terrainState, safety, setSafety, guard },
      ...{ modeMemory, setModeMemory, mode: missionMode, showMode: setMissionMode },
    })
    const { preflight } = usePreflight({
      ...{ ...shared, ...modes, ...routes, ...outputs, terrainState, done: null },
      ...{ dsmLoaded: false, faceClearance: null },
    })
    const abrir = (m) =>
      switchMode({
        ...{ m, setPanelOpen: noop, hw, mode, missionMode, modeMemory, setModeMemory },
        ...{ areaParams, geom, terrainState, mapActions, day, guard },
      })
    Object.assign(s, {
      ...{ ...own, hw, areaParams, geom, basesState, terrainState, safety, missionName },
      ...{ day, flown, templates, mapActions, baseActions, modeMemory, missionMode, mode },
      ...{ modeFlown, setData, abrirModo: abrir, setTerrainFollow, setSafety, draftVertices },
      ...{ area, setDraftVertices, safetyChecks, preflight, links: routes.links },
      ...{ corridorOnTerrain: routes.corridorOnTerrain },
      ...{ area, setDraftVertices, guard, marks, flownMarks, setFlownMarks, setEpoch },
      ...{ setStatus, setMissingDem },
      // o que os painéis chamam: os de antes de os modos perguntarem eram os de origem
      painel: { ...own, ...guarded },
    })
    return null
  }
  const root = createRoot(emptyContainer())
  await act(async () => root.render(createElement(App)))
  const later = async (fn) => {
    await act(async () => {
      fn()
    })
  }
  return Object.assign(s, {
    act: later,
    /** Deixa correr a conta do que deixou de contar, que espera pelo fim do gesto. */
    espera: () =>
      act(async () => {
        await new Promise((r) => setTimeout(r, 30))
      }),
    /** Os voos do separador aberto, como a checklist os recebe. */
    voos: () => planFlights(s.modeFlown?.blocks, s.modeFlown?.layout.byBlock),
    /** Marca no registo, com a hora, os voos do separador aberto. */
    marcar: async (labels = null) => {
      const feitos = s
        .voos()
        .filter((v) => !labels || labels.includes(v.label))
        .map((v) => ({ n: v.label, fim: '10:30', bloco: v.bloco }))
      await s.registar(feitos)
      return feitos
    },
    /** Junta linhas ao registo de voos. */
    registar: (rows) =>
      later(() => storeChecklist('modos', { voos: [...(s.day.log.rows ?? []), ...rows] })),
    fechar: () => act(async () => root.unmount()),
  })
}

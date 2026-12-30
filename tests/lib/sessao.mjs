/**
 * Uma sessão da aplicação sem browser: os hooks verdadeiros da missão de área
 * (geometria, plano, bases e projecto) montados como em App.jsx, com os seus
 * efeitos, num contentor vazio — o componente não desenha nada, por isso o
 * React não precisa de um DOM. O relevo é o que o teste puser (`setTerrain`),
 * para se ver o que acontece enquanto não chega.
 */
import { createElement, act, useState } from 'react'
import { DEFAULT_TERRAIN_FOLLOW } from '../../src/mission/defaults.js'
import { DEFAULT_CORRIDOR_CONFIG } from '../../src/utils/corridor.js'
import { DEFAULT_SAFETY } from '../../src/mission/safety.js'
import { magnetometerInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { takeoffFlights } from '../../src/mission/takeoffBases.js'
import { serializeProject } from '../../src/mission/project.js'

const noop = () => {}
const t = (key) => key

/** O mínimo que o react-dom pede a um contentor em que nada se desenha. */
export function emptyContainer() {
  const doc = {
    nodeType: 9,
    addEventListener: noop,
    removeEventListener: noop,
    activeElement: null,
  }
  const node = {
    nodeType: 1,
    tagName: 'DIV',
    nodeName: 'DIV',
    namespaceURI: 'http://www.w3.org/1999/xhtml',
    ownerDocument: doc,
    addEventListener: noop,
    removeEventListener: noop,
    firstChild: null,
    lastChild: null,
    textContent: '',
  }
  doc.defaultView = globalThis.window
  return node
}

/** O que os hooks usam do browser: o armazenamento, vazio ou com `stored`, e os eventos da janela. */
export function browserVazio(stored = {}) {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const store = new Map(Object.entries(stored))
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  }
  // com eventos a sério: o registo de voos avisa por eles que se escreveu
  globalThis.window ??= /** @type {any} */ (
    Object.assign(new EventTarget(), { HTMLIFrameElement: class {} })
  )
  Object.assign(globalThis.window, { localStorage: globalThis.localStorage })
}

/**
 * @param {{terrain?: any, useExtra?: (app: any) => any, stored?: Record<string, string>}} [opts] `useExtra`: outros
 *   hooks da aplicação, montados depois destes e com o que eles dão; o que
 *   devolver fica em `extra`; `stored`: o que já está gravado no browser
 */
export async function abrirSessao({ terrain = null, useExtra = noop, stored = {} } = {}) {
  browserVazio(stored)
  const { createRoot } = await import('react-dom/client')
  const { useHardware } = await import('../../src/hooks/useHardware.js')
  const { useAreaParams } = await import('../../src/hooks/useAreaParams.js')
  const { useAreaGeometry } = await import('../../src/hooks/useAreaGeometry.js')
  const { useAreaMission } = await import('../../src/hooks/useAreaMission.js')
  const { useBasesState, useBaseActions } = await import('../../src/hooks/useBases.js')
  const { useFlightLog } = await import('../../src/hooks/useFlightLog.js')
  const { useFlownGuard, useFlownLoss } = await import('../../src/hooks/useFlownGuard.js')
  const { useImportCheck } = await import('../../src/hooks/useImportCheck.js')
  const { useGuardedSettings } = await import('../../src/hooks/useGuardedSettings.js')
  const { useProjectSession } = await import('../../src/hooks/useProjectSession.js')

  /** @type {any} */
  const s = { downloads: 0 }
  const runExport = async (run) => {
    s.downloads += 1
    // o que escreve o ficheiro, para quem o quiser correr
    s.exportacao = run
    return true
  }
  function App() {
    const [data, setData] = useState(terrain)
    const [terrainFollow, setTerrainFollow] = useState({ ...DEFAULT_TERRAIN_FOLLOW })
    const [safety, setSafety] = useState({ ...DEFAULT_SAFETY })
    const [missionName, setMissionName] = useState('sessao')
    const [corridorConfig, setCorridorConfig] = useState({ ...DEFAULT_CORRIDOR_CONFIG })
    const hw = useHardware({ t })
    const { sensor } = hw
    const areaParams = useAreaParams({
      aircraftRef: hw.aircraftRef,
      speedRange: hw.speedRange,
      sensor,
      payload: hw.activePayload,
      aircraftId: hw.drone.aircraftId,
      missionName: 'sessao',
      setMissionName: noop,
    })
    const { params } = areaParams
    const basesState = useBasesState()
    const terrainStore = {
      terrain: { status: data ? 'ready' : 'loading', data, error: null },
      terrainFollow,
      setTerrainFollow,
    }
    const flown = useFlownGuard()
    const importCheck = useImportCheck({ basesState })
    const [mode, setMode] = useState('idle')
    const [draftVertices, setDraftVertices] = useState([])
    const geom = useAreaGeometry({
      areaParams,
      history: basesState.basesHistory,
      mode,
      setMode,
      draftVertices,
      setDraftVertices,
      zoneRadiusM: hw.equipment.zoneRadiusM,
      batteryMin: hw.batteryMin,
      vlosM: hw.vlosM,
      flightInputs: { hw, basesState, terrainStore, safety, covers: (r) => Boolean(r.data) },
      guard: flown.guard,
      importCheck: importCheck.check,
    })
    const terrainState = {
      ...terrainStore,
      terrainCovers: Boolean(data),
      demSurface: 'dtm',
    }
    const area = useAreaMission({
      geom,
      basesState,
      hw,
      areaParams,
      terrainState,
      safety,
      missionName: 'sessao',
      runExport,
    })
    const dia = useFlightLog({
      missionName,
      blocks: area.blocks,
      byBlock: area.baseLayout?.byBlock ?? null,
    })
    useFlownLoss({
      connect: flown.connect,
      log: dia.log,
      hw,
      areaParams,
      geom,
      basesState,
      terrainState,
      area,
      safety,
      covers: (r) => Boolean(r.data),
    })
    // os parâmetros como os painéis os mudam, com a pergunta antes
    const painel = useGuardedSettings({
      guard: flown.guard,
      hw,
      areaParams,
      corridor: { corridorConfig, setCorridorConfig },
      geom,
      terrainState,
      safety,
      setSafety,
      missionName,
      setMissionName,
    })
    const actions = useBaseActions({
      hw,
      basesState,
      geom,
      terrainState,
      area,
      viewshedState: {},
      missionMode: 'area',
      mode: 'idle',
      setMode: noop,
      corridorBase: null,
      circularBase: null,
      takeoffs: takeoffFlights('area', {
        plan: area.planOk,
        blocks: area.blocks,
        byBlock: area.baseLayout?.byBlock ?? null,
        refBase: area.refBase,
      }),
      obstacleM: 0,
      altitudeM: params.altitude,
      overlayOpen: true,
      guard: flown.guard,
    })
    const project = useProjectSession({
      values: {
        ...hw,
        ...geom,
        ...basesState,
        missionName: 'sessao',
        params: areaParams.rawParams,
        missionMode: 'area',
        terrainFollow,
        corridorConfig,
      },
      setters: {
        ...hw,
        ...basesState,
        setParams: areaParams.setParams,
        setTerrainFollow,
        setCorridorConfig,
        applyProjectGeometry: geom.applyProjectGeometry,
        inspectSeqRef: { current: 1 },
        ...Object.fromEntries(
          [
            'setModeMemory',
            'setMissionName',
            'setMissionMode',
            'setFaceConfig',
            'setOrbitConfig',
            'setCircularConfig',
            'setInspectPoints',
            'setObstacleM',
            'setDemMemory',
            'openProjectTerrain',
            'setGcpConfig',
            'setSafety',
          ].map((k) => [k, noop]),
        ),
      },
      equipment: hw.equipment,
      onLoaded: noop,
      t,
    })
    const extra = useExtra({
      hw,
      areaParams,
      geom,
      basesState,
      terrainState,
      area,
      safety,
      setSafety,
      guard: flown.guard,
      t,
    })
    Object.assign(s, {
      hw,
      geom,
      area,
      actions,
      basesState,
      project,
      setData,
      extra,
      flown,
      importCheck,
      dia,
      painel,
      safety,
      terrainFollow,
      missionName,
      areaParams,
      corridorConfig,
    })
    Object.assign(s, { mode, setMode, draftVertices })
    s.params = areaParams.rawParams
    s.setParams = areaParams.setParams
    return null
  }
  const root = createRoot(emptyContainer())
  await act(async () => root.render(createElement(App)))
  // (espera pelo que `fn` devolver: uma promessa por acabar deixava o teste seguir sem ela)
  const later = async (fn) => {
    await act(async () => {
      await fn()
    })
  }
  return Object.assign(s, {
    act: later,
    setTerrain: (data) => later(() => s.setData(data)),
    /** Abre um ficheiro de projecto, como «Abrir projecto». */
    abrir: async (p) => {
      await act(async () => {
        await s.project.importProject({ text: async () => JSON.stringify(p) })
      })
      // por cima de trabalho que não está em nenhum ficheiro, pergunta antes
      if (s.project.opening) await act(async () => s.project.answerOpening('open'))
    },
    /** O que a gravação escrevia agora. */
    gravado: () => JSON.parse(JSON.stringify(serializeProject(s.project.projectState))),
    /** A base de cada voo, por id do bloco. */
    bases: () =>
      Object.fromEntries(
        Object.entries(s.area.baseLayout?.byBlock ?? {}).map(([id, b]) => [id, b.baseId]),
      ),
    /** O preflight da área com o plano de agora. */
    preflight: () =>
      preflightFor('area', {
        ...{ plan: s.area.plan, blocks: s.area.blocks, zones: s.area.zones },
        magnetometer: magnetometerInput({
          ...{ sensorType: s.hw.sensor.type, params: s.areaParams.params },
          ...{ speed: s.areaParams.speed, spacingM: s.areaParams.spacing },
          ...{ plan: s.area.planOk, blocks: s.area.blocks, terrainResult: s.area.terrainResult },
          ...{ toleranceM: s.terrainFollow.tolerance, ring: s.geom.ring },
          splitMode: s.geom.gridCells ? 'tiles' : s.geom.splitUsed.mode,
          grid: Boolean(s.geom.gridCells),
        }),
      }),
    fechar: () => act(async () => root.unmount()),
  })
}

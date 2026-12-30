/**
 * «Repor tudo» (#249), pelos hooks verdadeiros ligados como em App.jsx: o
 * projecto cheio volta ao estado com que a aplicação abre, as definições
 * pessoais ficam, e desfazer traz de volta tudo o que lá estava.
 */
import { act, useState } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const BBOX = [-8.6, 37.9, -8.2, 38.2]
vi.mock('../../src/utils/terrain.js', async (original) => ({
  ...(await original()),
  loadTerrain: vi.fn(async () => ({ bbox: BBOX, resolutionM: 30, elevationAt: () => 100 })),
}))
vi.mock('../../src/utils/demFile.js', () => ({
  loadDemFromFile: vi.fn(async () => ({
    bbox: BBOX,
    fileBbox: BBOX,
    resolutionM: 2,
    source: 'file',
    elevationAt: () => 200,
  })),
}))

import {
  STORAGE_KEY as CHECKLIST_ANTIGA,
  checklistStorageKey,
} from '../../src/data/checklistStore.js'
import { useAreaGeometry } from '../../src/hooks/useAreaGeometry.js'
import { useAreaMission } from '../../src/hooks/useAreaMission.js'
import { useAreaParams } from '../../src/hooks/useAreaParams.js'
import { useBasesState } from '../../src/hooks/useBases.js'
import { useCircularMission } from '../../src/hooks/useCircularMission.js'
import { useCorridorMission } from '../../src/hooks/useCorridorMission.js'
import { useFaceMission } from '../../src/hooks/useFaceMission.js'
import {
  checklistOf,
  hasChecklist,
  storeChecklist,
  useFlightLog,
} from '../../src/hooks/useFlightLog.js'
import { useFileChecklist } from '../../src/hooks/useFileChecklist.js'
import { useHardware } from '../../src/hooks/useHardware.js'
import { useInspection } from '../../src/hooks/useInspection.js'
import { useEditHistory, useLineEdits } from '../../src/hooks/useLineEdits.js'
import { useOrbitMission } from '../../src/hooks/useOrbitMission.js'
import { PROJECT_FILE_KEY } from '../../src/hooks/useProject.js'
import { useProjectReset } from '../../src/hooks/useProjectReset.js'
import { useProjectSession } from '../../src/hooks/useProjectSession.js'
import { useTerrain } from '../../src/hooks/useTerrain.js'
import { DEFAULT_MISSION_NAME } from '../../src/mission/defaults.js'
import { EQUIPMENT_KEY } from '../../src/mission/equipment.js'
import { PROJECT_KEYS, PROJECT_STORAGE_KEY, serializeProject } from '../../src/mission/project.js'
import { DEFAULT_SAFETY } from '../../src/mission/safety.js'
import { loadDemFromFile } from '../../src/utils/demFile.js'
import { loadTerrain } from '../../src/utils/terrain.js'
import { comDisposicao } from '../lib/disposicao.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const t = (key) => key
const noop = () => {}
const runExport = async () => true

/** Os hooks da aplicação, pela ordem e com as ligações de App.jsx. */
function useApp() {
  const [missionName, setMissionName] = useState(DEFAULT_MISSION_NAME)
  const [safety, setSafety] = useState(() => ({ ...DEFAULT_SAFETY }))
  const hw = useHardware({ t })
  const [obstacleM, setObstacleM] = useState(0)
  const [demMemory, setDemMemory] = useState(null)
  const [mode, setMode] = useState('idle')
  const [missionMode, setMissionMode] = useState('area')
  const [draftVertices, setDraftVertices] = useState([])
  const [locked, setLocked] = useState(false)
  const basesState = useBasesState()
  const [modeMemory, setModeMemory] = useState(null)
  const [flownMarks, setFlownMarks] = useState(null)
  const { aircraftRef, speedRange, sensor, activePayload, drone, equipment, batteryMin, vlosM } = hw
  const areaParams = useAreaParams({
    aircraftRef,
    speedRange,
    sensor,
    payload: activePayload,
    aircraftId: drone.aircraftId,
    missionName,
    setMissionName,
  })
  const { params, rawParams, setParams } = areaParams
  const { edits: lineEdits } = useLineEdits()
  const comum = { hw, missionMode, missionName, safety, setMode, setDraftVertices, runExport }
  const corridor = useCorridorMission({
    ...comum,
    lineEdits,
    areaParams,
    draftVertices,
    altitude: params.altitude,
    frontOverlap: params.frontOverlap,
    sideOverlap: params.sideOverlap,
  })
  const { bases, setBases, blockBaseState, setBlockBaseState } = basesState
  const orbit = useOrbitMission({ ...comum, bases })
  const face = useFaceMission({ ...comum, lineEdits, draftVertices })
  const inspect = useInspection({
    ...comum,
    bases,
    altitude: params.altitude,
    speed: areaParams.speed,
    gimbalPitch: params.gimbalPitch,
    sensorType: sensor.type,
  })
  const history = useEditHistory({ basesHistory: basesState.basesHistory, corridor, face })
  const geom = useAreaGeometry({
    areaParams,
    history,
    draftVertices,
    mode,
    setMode,
    setDraftVertices,
    zoneRadiusM: equipment.zoneRadiusM,
    batteryMin,
    vlosM,
  })
  const terrainState = useTerrain({
    geom,
    ringValid: geom.validation.valid,
    rememberedDem: demMemory,
  })
  const area = useAreaMission({
    geom,
    basesState,
    hw,
    areaParams,
    terrainState,
    missionName,
    runExport,
  })
  const circular = useCircularMission({
    ...comum,
    geom,
    terrainState,
    areaParams,
    altitude: params.altitude,
    frontOverlap: params.frontOverlap,
    reservePct: 0,
  })
  const fileLog = useFileChecklist()
  const session = useProjectSession({
    fileLog,
    values: {
      ...hw,
      ...geom,
      ...terrainState,
      missionName,
      inspectPoints: inspect.inspectPoints,
      missionMode,
      faceConfig: face.faceConfig,
      corridorConfig: corridor.corridorConfig,
      orbitConfig: orbit.orbitConfig,
      circularConfig: circular.circularConfig,
      params: rawParams,
      bases,
      blockBaseState,
      modeMemory,
      gcpConfig: area.gcpConfig,
      obstacleM,
      safety,
      demMemory,
      flownMarks,
    },
    setters: {
      ...hw,
      ...basesState,
      setModeMemory,
      setFlownMarks,
      setMissionName,
      setParams,
      setMissionMode,
      setFaceConfig: face.openFaceConfig,
      setOrbitConfig: orbit.setOrbitConfig,
      setCorridorConfig: corridor.openCorridorConfig,
      setCircularConfig: circular.setCircularConfig,
      setInspectPoints: inspect.setInspectPoints,
      inspectSeqRef: inspect.inspectSeqRef,
      applyProjectGeometry: geom.applyProjectGeometry,
      setTerrainFollow: terrainState.setTerrainFollow,
      setGcpConfig: area.setGcpConfig,
      setObstacleM,
      setDemMemory,
      openProjectTerrain: terrainState.openProjectTerrain,
      setSafety,
    },
    equipment,
    onLoaded: noop,
    t,
  })
  const own = [
    [missionName, setMissionName],
    [safety, setSafety],
    [obstacleM, setObstacleM],
    [demMemory, setDemMemory],
    [modeMemory, setModeMemory],
    [missionMode, setMissionMode],
    [mode, setMode],
    [draftVertices, setDraftVertices],
    [flownMarks, setFlownMarks],
  ]
  const reset = useProjectReset({
    hw,
    areaParams,
    geom,
    basesState,
    terrainState,
    area,
    corridor,
    orbit,
    face,
    circular,
    inspect,
    session,
    missionName,
    own,
    locked,
  })
  const log = useFlightLog({ missionName, blocks: area.blocks, byBlock: null })
  return {
    ...{ hw, areaParams, geom, basesState, terrainState, area, corridor, orbit, face, circular },
    ...{ inspect, session, reset, log, own, setMode, setDraftVertices, setLocked, setBases },
    ...{ setBlockBaseState },
  }
}

/** Tudo o que é do projecto: o que se grava e o que só vive na sessão. */
function retrato(a) {
  const { stack, settingsStep: _step, ...geometria } = a.geom.captureGeometry()
  const relevo = a.terrainState.captureTerrain()
  return {
    gravado: serializeProject(a.session.projectState),
    geometria,
    passos: stack.length,
    soltos: a.own.map(([v]) => v),
    hardware: [a.hw.drone, a.hw.custom, a.hw.payloadTuning, a.hw.missionBattery, a.hw.wpmlChoice],
    params: a.areaParams.rawParams,
    bases: a.basesState.bases,
    blocos: a.basesState.blockBaseState,
    escolhida: a.basesState.selectedBaseId,
    proposta: a.basesState.baseProposal,
    modos: [
      a.corridor.corridorConfig,
      a.orbit.orbitConfig,
      a.face.faceConfig,
      a.circular.circularConfig,
    ],
    pontos: [a.inspect.inspectPoints, a.inspect.inspectSeqRef.current],
    gcp: a.area.gcpConfig,
    relevo: { ...relevo, tentativas: relevo.auto.attempts, auto: null },
    seguir: a.terrainState.terrainFollow,
    notas: a.session.captureNotes(),
    epoca: a.session.epoch,
    feitos: [...a.log.done],
  }
}

const RING = [
  [-8.42, 38.04],
  [-8.41, 38.04],
  [-8.41, 38.048],
  [-8.42, 38.048],
]
const HOLE = [
  [-8.417, 38.042],
  [-8.415, 38.042],
  [-8.415, 38.043],
  [-8.417, 38.043],
]
/** Um projecto com cada campo diferente do de origem. */
const CHEIO = {
  version: 2,
  appVersion: '1.0.0',
  missionName: 'Pedreira do Vale',
  drone: { aircraftId: 'M300RTK', payloadId: 'P1', rtk: true },
  custom: { mode: 'lidar', focalLength: 21 },
  payloadTuning: { L2: { effectiveFov: 50 } },
  battery: { batteryId: 'TB65', usefulMin: 21 },
  inspectPoints: [{ id: 4, label: 'P04', point: [-8.415, 38.045], heightM: 40, photo: true }],
  missionMode: 'corridor',
  faceConfig: { baseline: RING.slice(0, 2), heightM: 44 },
  corridorConfig: { centreline: RING.slice(1, 3), bufferM: 77 },
  orbitConfig: { poi: [-8.41, 38.04], radiusM: 88 },
  circularConfig: { enabled: true, radiusM: 45 },
  params: { altitude: 63, frontOverlap: 71, sideOverlap: 66, angle: 33, crosshatch: true },
  split: {
    mode: 'tiles',
    mosaic: 3,
    tileSize: 300,
    noFlyZones: [0],
    noFlyMarginM: 25,
    slackPct: 7,
  },
  anchor: { center: null, length: 640, width: 210 },
  ring: RING,
  holes: [HOLE],
  partsLeftOut: 2,
  areaOrigin: 'draw',
  bases: [
    { id: 'a', label: 'A', point: [-8.418, 38.041], radiusM: 60 },
    { id: 'b', label: 'B', point: [-8.411, 38.047] },
  ],
  blockBase: { 1: 'b' },
  disabledTiles: [1],
  terrainFollow: { enabled: true, tolerance: 9 },
  modeMemory: {
    drone: { aircraftId: 'M400', payloadId: 'R3' },
    params: { altitude: 45 },
    splitMode: 'blocks',
    terrainFollow: { enabled: true, tolerance: 5 },
  },
  overlapMemory: { lidar: { area: { frontOverlap: 60, sideOverlap: 40 } } },
  gcpConfig: { enabled: true, count: 7, manual: { 'GCP-01': [-8.415, 38.044] } },
  obstacleHeightM: 14,
  safety: { ...DEFAULT_SAFETY, finishAction: 'noAction' },
  wpmlVersion: '1.0.6',
  demFile: { label: 'mdt.tif', surface: 'dsm' },
  flownMarks: { flights: ['abc'], limits: { vlosM: 450, zoneRadiusM: 55, zoneMaxReliefM: 3 } },
}
const LINHA = { n: '1', inicio: '09:00', fim: '09:20' }
const CHECKLIST = JSON.stringify({
  missionName: CHEIO.missionName,
  checked: { a: true },
  voos: [LINHA],
})
const PESSOAL = {
  [EQUIPMENT_KEY]: null,
  'dji-mission-planner:lang': 'en',
  'dji-mission-planner:templates': '{"kind":"x"}',
  [checklistStorageKey('Outra missão')]: '{"missionName":"Outra missão"}',
}

let s
let fresco
const app = () => s.extra
const chave = checklistStorageKey(CHEIO.missionName)
/** Corre `fn` até ao fim, com os efeitos que provoca. */
const agir = (fn) => act(async () => void (await fn()))
const espera = (ms = 400) => agir(() => new Promise((r) => setTimeout(r, ms)))
const escolher = (p) =>
  agir(() => app().session.importProject({ text: async () => JSON.stringify(p) }))
/** Abre um projecto sem guardar o que lá está, se a aplicação perguntar. */
const abrir = async (p) => {
  await escolher(p)
  if (app().session.opening) await agir(() => app().session.answerOpening('open'))
}
const repor = () => agir(() => app().reset.resetProject())
const ctrlZ = async () => {
  const e = Object.assign(new Event('keydown', { cancelable: true }), { ctrlKey: true, key: 'z' })
  // a sessão tem a sua geometria e useApp outra, que na aplicação é uma só: o primeiro
  // ouvinte não fica com a tecla
  e.preventDefault = () => Object.assign(e, { usada: true })
  await agir(() => void window.dispatchEvent(e))
  return e
}

async function encher() {
  for (const [k, v] of Object.entries(PESSOAL)) if (v) localStorage.setItem(k, v)
  localStorage.setItem(chave, CHECKLIST)
  await agir(() => {
    app().hw.setEquipment((e) => ({ ...e, zoneRadiusM: 55 }))
  })
  await agir(async () => {
    await app().session.importProject({
      text: async () => JSON.stringify({ ...comDisposicao(CHEIO), divisionNote: 'redone' }),
    })
  })
  // o relevo de um ficheiro, uma base escolhida, um passo no histórico e um desenho a meio
  await agir(async () => {
    await app().terrainState.handleImportDem({ name: 'mdt.tif' })
  })
  await agir(() => {
    app().session.dismissChoicesNote()
    app().basesState.setBaseProposal({ added: 2 })
    app().basesState.setSelectedBaseId('b')
    app().geom.zones.moveVertex(null, 0, [-8.4201, 38.0401])
  })
  await agir(() => {
    app().setMode('corridor')
    app().setDraftVertices([[-8.41, 38.04]])
  })
  await espera()
}

beforeEach(async () => {
  s = await abrirSessao({ useExtra: useApp })
  fresco = retrato(app())
  await encher()
})
afterEach(() => s.fechar())

describe('repor tudo', () => {
  test('o projecto cheio tem todos os campos diferentes dos de origem', () => {
    const cheio = app().session.projectState
    const { gravado } = fresco
    const agora = serializeProject(cheio)
    const iguais = PROJECT_KEYS.filter(
      (k) => JSON.stringify(agora[k]) === JSON.stringify(gravado[k]),
    )
    // as células são de uma importação em partes, que não tem mosaico (abaixo);
    // a nota das escolhas por confirmar dispensa-se em encher()
    expect(iguais).toEqual(['cells', 'confirmChoices'])
  })

  test('fica igual à aplicação acabada de abrir', async () => {
    await repor()
    await espera()
    const { epoca, ...reposto } = retrato(app())
    const { epoca: antes, ...origem } = fresco
    // o passo que o Ctrl+Z desfaz é a única coisa a mais
    expect(reposto).toEqual({ ...origem, passos: 1 })
    // uma missão nova segue o terreno
    expect(reposto.seguir.enabled).toBe(true)
    expect(epoca).not.toBe(antes)
    expect(app().reset.notice).toBe(true)
  })

  test('as definições pessoais e a checklist das outras missões ficam', async () => {
    const equipamento = app().hw.equipment
    await repor()
    expect(app().hw.equipment).toBe(equipamento)
    expect(JSON.parse(localStorage.getItem(EQUIPMENT_KEY)).zoneRadiusM).toBe(55)
    for (const [k, v] of Object.entries(PESSOAL)) if (v) expect(localStorage.getItem(k)).toBe(v)
  })

  test.each([
    ['com o botão', () => agir(() => app().reset.undo())],
    ['com Ctrl+Z', ctrlZ],
  ])('desfazer %s traz tudo de volta', async (_, desfazer) => {
    const antes = retrato(app())
    expect(antes.passos).toBe(1)
    expect(antes.relevo.loaded.data.source).toBe('file')
    await repor()
    expect(localStorage.getItem(chave)).toBeNull()
    await desfazer()
    await espera()
    expect(retrato(app())).toEqual(antes)
    expect(localStorage.getItem(chave)).toBe(CHECKLIST)
    expect(app().reset.notice).toBe(false)
    // e o histórico de antes continua: o Ctrl+Z seguinte repõe o vértice
    await agir(() => app().setMode('idle'))
    await ctrlZ()
    expect(app().geom.ring[0]).toEqual(RING[0])
  })

  test('com as partes de uma importação como células', async () => {
    const partes = { ...CHEIO, cells: [RING, HOLE], split: { mode: 'none' } }
    await abrir(partes)
    await espera()
    const antes = retrato(app())
    expect(antes.geometria.gridCells).toHaveLength(2)
    await repor()
    expect(app().geom.gridCells).toBeNull()
    await agir(() => app().reset.undo())
    await espera()
    expect(retrato(app())).toEqual(antes)
  })

  test('uma área da âncora volta com o seu rectângulo', async () => {
    const anchor = { center: [-8.415, 38.044], length: 500, width: 300, orientation: 90 }
    const p = {
      version: 2,
      anchor: { ...anchor, cols: 2, rows: 2 },
      ring: RING,
      areaOrigin: 'anchor',
    }
    await abrir(p)
    await espera()
    const antes = retrato(app())
    expect(antes.geometria.gridCells).toHaveLength(4)
    await repor()
    expect(app().geom.ring).toBeNull()
    await agir(() => app().reset.undo())
    await espera()
    expect(retrato(app())).toEqual(antes)
  })

  test('outra edição tira a reposição do histórico; desfeita, não volta', async () => {
    await repor()
    await agir(() => app().geom.startAnchor())
    await agir(() => app().geom.handleAreaClick(RING[0]))
    expect(app().reset.notice).toBe(false)
    await ctrlZ()
    await agir(() => app().geom.undoEdit())
    await agir(() => app().geom.undoEdit())
    expect(app().reset.notice).toBe(false)
    expect(app().geom.captureGeometry().stack).toEqual([])
    expect(app().own[0][0]).toBe(DEFAULT_MISSION_NAME)
  })

  // o que se muda sem passar pelo histórico (#263): o Ctrl+Z repunha o projecto
  // de antes por cima
  test.each([
    ['o nome', () => app().own[0][1]('Pedreira nova')],
    ['um parâmetro', () => app().areaParams.setParam('altitude', 44)],
    ['a aeronave', () => app().hw.setDrone({ aircraftId: 'M300RTK', payloadId: 'P1' })],
    ['a bateria', () => app().hw.setUsefulMin(11)],
    ['os pontos de inspecção', () => app().inspect.addInspectPoint([-8, 39])],
    ['o centro da órbita', () => app().orbit.setOrbitConfig((c) => ({ ...c, poi: [-8, 39] }))],
    ['os GCP', () => app().area.setGcpConfig((c) => ({ ...c, enabled: true, count: 6 }))],
    ['as acções de segurança', () => app().own[1][1]((x) => ({ ...x, rthHeightM: 90 }))],
    ['a vegetação', () => app().own[2][1](9)],
    ['a divisão', () => app().geom.setSplitParam('mode', 'battery')],
  ])('mudar %s torna a reposição definitiva', async (_, mudar) => {
    await repor()
    expect(app().reset.notice).toBe(true)
    await agir(mudar)
    expect(app().reset.notice).toBe(false)
    const novo = retrato(app())
    expect(novo.passos).toBe(0)
    await ctrlZ()
    await agir(() => app().reset.undo())
    expect(retrato(app())).toEqual(novo)
    // desfeita à mão, a alteração não a traz de volta
    expect(app().own[0][0]).not.toBe(CHEIO.missionName)
  })

  test('fechado o aviso, o Ctrl+Z já não traz o projecto', async () => {
    await repor()
    await agir(() => app().reset.dismiss())
    expect(app().reset.notice).toBe(false)
    const novo = retrato(app())
    // o do browser também não corre: reescrevia o nome da missão
    expect((await ctrlZ()).usada).toBe(true)
    expect(retrato(app())).toEqual(novo)
    expect(novo.passos).toBe(0)
    // e fechá-lo sem nada para desfazer não mexe no histórico
    await agir(() => app().geom.startAnchor())
    await agir(() => app().geom.handleAreaClick(RING[0]))
    await agir(() => app().reset.dismiss())
    expect(app().geom.captureGeometry().stack).toHaveLength(1)
  })

  test('ver outro modo ou mudar a Configuração não impede de desfazer', async () => {
    const antes = retrato(app())
    await repor()
    await agir(() => app().own[5][1]('orbit'))
    await agir(() => app().hw.setEquipment((e) => ({ ...e, zoneRadiusM: 40 })))
    expect(app().reset.notice).toBe(true)
    await ctrlZ()
    await espera()
    expect(retrato(app())).toEqual(antes)
  })

  test('repor duas vezes: cada reposição desfaz-se por si, enquanto nada muda', async () => {
    const antes = retrato(app())
    await repor()
    await repor()
    await ctrlZ()
    expect(app().own[0][0]).toBe(DEFAULT_MISSION_NAME)
    expect(app().reset.notice).toBe(true)
    await ctrlZ()
    await espera()
    expect(retrato(app())).toEqual(antes)
    // com trabalho entre as duas, a primeira já não se desfaz
    await repor()
    await agir(() => app().own[0][1]('Pedreira nova'))
    await repor()
    await ctrlZ()
    expect(app().own[0][0]).toBe('Pedreira nova')
    expect(app().reset.notice).toBe(false)
    await ctrlZ()
    expect(app().own[0][0]).toBe('Pedreira nova')
  })

  test('desfeita a segunda, o trabalho seguinte também tira a primeira', async () => {
    await repor()
    await repor()
    await ctrlZ()
    await agir(() => app().own[0][1]('Pedreira nova'))
    expect(app().reset.notice).toBe(false)
    await ctrlZ()
    expect(app().own[0][0]).toBe('Pedreira nova')
  })

  test('com a checklist aberta o Ctrl+Z não desfaz; de volta ao planeador, sim', async () => {
    await repor()
    await agir(() => app().setLocked(true))
    await ctrlZ()
    expect(app().own[0][0]).toBe(DEFAULT_MISSION_NAME)
    expect(app().reset.notice).toBe(true)
    await agir(() => app().setLocked(false))
    await ctrlZ()
    expect(app().own[0][0]).toBe(CHEIO.missionName)
  })

  test('uma descarga de relevo a meio não chega ao projecto reposto, e desfazer repete-a', async () => {
    let chega
    loadTerrain.mockImplementationOnce(() => new Promise((r) => (chega = r)))
    await agir(() => {
      app().terrainState.handleLoadTerrain()
    })
    expect(app().terrainState.terrain.status).toBe('loading')
    await repor()
    await agir(async () => chega({ bbox: BBOX, elevationAt: () => 1 }))
    expect(app().terrainState.terrain.status).toBe('idle')
    await agir(() => app().reset.undo())
    await espera(100)
    expect(app().terrainState.terrain.status).toBe('ready')
  })
})

// #264: o ficheiro de relevo e o que só vive na sessão são do projecto que estava aberto
describe('abrir outro projecto', () => {
  const B = {
    version: 2,
    missionName: 'B',
    ring: RING.map(([x, y]) => [x + 0.05, y + 0.05]),
    areaOrigin: 'draw',
  }
  const gravado = () => serializeProject(app().session.projectState).demFile
  const usado = () => app().terrainState.captureTerrain()

  test('não leva o ficheiro de relevo do anterior', async () => {
    expect(usado().demFileLabel).toBe('mdt.tif')
    const dem = { label: 'b.tif', surface: 'dsm' }
    await abrir({ ...B, demFile: dem })
    expect(gravado()).toEqual(dem)
    expect(usado()).toMatchObject({ demFileLabel: null, demSurface: 'dtm', file: null })
    await espera()
    // o relevo é o global, descarregado para a área nova
    expect(app().terrainState.terrain.data.source).toBeUndefined()
    expect(gravado()).toEqual(dem)
    // e o ficheiro dele, importado, volta como MDS
    await agir(() => app().terrainState.handleImportDem({ name: 'b.tif' }))
    expect(gravado()).toEqual(dem)
    await abrir(B)
    expect(gravado()).toBeUndefined()
  })

  test('com o mesmo ficheiro de relevo, este fica, com o tipo que o projecto grava', async () => {
    expect(usado().demSurface).toBe('dsm')
    const { file } = usado()
    await abrir({ ...B, demFile: { label: 'mdt.tif', surface: 'dtm' } })
    expect(usado()).toMatchObject({ demFileLabel: 'mdt.tif', demSurface: 'dtm' })
    expect(usado().file.file).toBe(file.file)
  })

  test('o erro de um ficheiro que não se leu também sai; o relevo global fica', async () => {
    loadDemFromFile.mockRejectedValueOnce(new Error('x'))
    await agir(() => app().terrainState.handleImportDem({ name: 'mau.tif' }))
    expect(app().terrainState.terrain).toMatchObject({ status: 'error', fromFile: true })
    await abrir(B)
    expect(app().terrainState.terrain.status).not.toBe('error')
    await espera()
    const { loaded } = usado()
    expect(loaded.status).toBe('ready')
    await abrir({ ...B, missionName: 'C' })
    expect(usado().loaded).toBe(loaded)
  })

  test('é outro projecto para o guia e o aviso do modelo; desfazer a reposição volta ao de antes', async () => {
    const antes = app().session.epoch
    await repor()
    const reposto = app().session.epoch
    expect(reposto).not.toBe(antes)
    await agir(() => app().reset.undo())
    expect(app().session.epoch).toBe(antes)
    await abrir(B)
    expect([antes, reposto]).not.toContain(app().session.epoch)
  })
})

describe('abrir um projecto por cima de trabalho por guardar', () => {
  const B = { version: 2, missionName: 'B', ring: RING, areaOrigin: 'draw' }
  const session = () => app().session
  const aberto = () => session().projectState.missionName
  /** Muda o projecto, como um campo do painel. */
  const mudar = (altitude) => agir(() => app().areaParams.setParams((q) => ({ ...q, altitude })))
  let guardados
  beforeEach(() => {
    guardados = []
    vi.stubGlobal('document', {
      createElement: () => ({ click: () => guardados.push(1), remove() {}, style: {} }),
      body: { appendChild() {}, removeChild() {} },
      documentElement: { dataset: {} },
      querySelector: () => null,
      addEventListener() {},
      removeEventListener() {},
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  test('pergunta antes, e cancelar deixa tudo como estava', async () => {
    const antes = retrato(app())
    await escolher(B)
    expect(session().opening).toMatchObject({ unsaved: 'project', n: { missionName: 'B' } })
    expect(retrato(app())).toEqual(antes)
    await agir(() => session().answerOpening(null))
    expect(session().opening).toBeNull()
    expect(retrato(app())).toEqual(antes)
    // continua por guardar: a seguir pergunta outra vez
    await escolher(B)
    expect(session().opening).not.toBeNull()
  })

  test('um ficheiro que não é um projecto diz o erro, sem perguntar', async () => {
    await agir(() => session().importProject({ text: async () => '{' }, { fromHeader: true }))
    expect(session().opening).toBeNull()
    expect(session()).toMatchObject({ projectError: 'project.err.invalid', projectAlert: true })
    // o que abre a seguir tira-o, também do cartão da missão
    await abrir(B)
    expect(session()).toMatchObject({ projectError: null, projectAlert: false })
  })

  test('abrir sem guardar desfaz-se num Ctrl+Z, com o relevo e o histórico', async () => {
    await espera(600)
    const antes = retrato(app())
    await abrir(B)
    await espera(600)
    expect(aberto()).toBe('B')
    expect(app().reset).toMatchObject({ notice: true, opened: true })
    await ctrlZ()
    await espera()
    expect(retrato(app())).toEqual(antes)
    expect(app().reset.notice).toBe(false)
    // e volta a ser trabalho por guardar
    await escolher(B)
    expect(session().opening).not.toBeNull()
  })

  test('mudado o projecto aberto, já não se desfaz: levava o que se fez', async () => {
    await abrir(B)
    await espera()
    await mudar(71)
    expect(app().reset.notice).toBe(false)
    await ctrlZ()
    expect(aberto()).toBe('B')
  })

  test('guardado num ficheiro, ou aberto de um, não pergunta; mudado depois, sim', async () => {
    await agir(() => session().exportProject())
    expect(guardados).toHaveLength(1)
    expect(session().inFile).toBe('saved')
    await escolher(B)
    expect([session().opening, aberto()]).toEqual([null, 'B'])
    expect(app().reset.notice).toBe(false)
    // o relevo global chega e as contas acabam: nada disso é trabalho por guardar
    await espera(700)
    expect(session().inFile).toBe('saved')
    // ver outro separador também não
    await agir(() => session().epoch && app().own[5][1]('orbit'))
    await escolher({ ...B, missionName: 'C' })
    expect([session().opening, aberto()]).toEqual([null, 'C'])
    await mudar(72)
    await espera(700)
    expect(session().inFile).toBe('changed')
    await escolher(B)
    expect(session().opening).not.toBeNull()
  })

  test('«Guardar primeiro» guarda o de antes e abre o outro', async () => {
    await escolher(B)
    await agir(() => session().answerOpening('save'))
    expect([guardados.length, aberto()]).toEqual([1, 'B'])
  })

  test('sem trabalho nenhum não há o que perguntar, também depois de repor', async () => {
    await repor()
    await espera(700)
    expect(session().inFile).toBe('blank')
    await escolher(B)
    expect([session().opening, aberto()]).toEqual([null, 'B'])
  })

  test('sem projecto nenhum, a checklist escrita também pergunta; guardar primeiro leva-a', async () => {
    await repor()
    await espera(700)
    await agir(() => storeChecklist(DEFAULT_MISSION_NAME, { notas: { q: 'só a checklist' } }))
    expect(session().inFile).toBe('changed')
    await escolher(B)
    expect(session().opening).toMatchObject({ unsaved: 'log' })
    await agir(() => session().answerOpening('save'))
    expect(guardados).toHaveLength(1)
    expect(aberto()).toBe('B')
    expect(checklistOf(DEFAULT_MISSION_NAME).notas).toEqual({ q: 'só a checklist' })
  })

  test('ao recarregar, o que estava num ficheiro continua a estar', async () => {
    await agir(() => session().exportProject())
    await espera(700)
    // a sessão grava o dela na mesma chave: aqui conta o de useApp
    const projecto = JSON.stringify(serializeProject(session().projectState))
    const marca = localStorage.getItem(PROJECT_FILE_KEY)
    const registo = localStorage.getItem(chave)
    await s.fechar()
    s = await abrirSessao({
      useExtra: useApp,
      stored: { [PROJECT_STORAGE_KEY]: projecto, [PROJECT_FILE_KEY]: marca, [chave]: registo },
    })
    await espera(700)
    expect(session().inFile).toBe('saved')
    await mudar(73)
    await espera(700)
    expect(session().inFile).toBe('changed')
  })
})

describe('abrir um projecto que traz a checklist, por cima de trabalho por guardar', () => {
  const session = () => app().session
  const nota = (texto) => ({ checked: {}, missao: {}, voos: [], gcps: [], notas: { q: texto } })
  const com = (texto) => ({ version: 3, missionName: 'B', ring: RING, checklist: nota(texto) })

  test('um voo marcado depois de guardar deixa de estar em ficheiro', async () => {
    await abrir(com('x'))
    await espera(700)
    expect(session().inFile).toBe('saved')
    await agir(() => storeChecklist('B', { ...checklistOf('B'), notas: { q: 'x', r: 'y' } }))
    expect(session().inFile).toBe('changed')
    // «Abrir projecto» pergunta também, e diz que é só a checklist
    await escolher({ version: 3, missionName: 'C', ring: RING })
    expect(session().opening).toMatchObject({ unsaved: 'log', n: { missionName: 'C' } })
    await agir(() => session().answerOpening(null))
    expect(session().projectState.missionName).toBe('B')
    await agir(() => storeChecklist('B', { ...checklistOf('B'), notas: { q: 'x' } }))
    expect(session().inFile).toBe('saved')
    // tudo em ficheiro outra vez: abre sem perguntar
    await escolher({ version: 3, missionName: 'C', ring: RING })
    expect([session().opening, session().projectState.missionName]).toEqual([null, 'C'])
  })

  test('primeiro se se abre, depois com que checklist se fica; desistir não mexe em nada', async () => {
    await agir(() => storeChecklist('B', nota('daqui')))
    const antes = retrato(app())
    await escolher(com('do ficheiro'))
    expect(session().fileLog.question).toBeNull()
    await agir(() => void session().answerOpening('open'))
    expect(session().opening).toBeNull()
    expect(session().fileLog.question).toMatchObject({ name: 'B' })
    await agir(() => session().fileLog.question.answer(null))
    expect(retrato(app())).toEqual(antes)
    expect(checklistOf('B').notas).toEqual({ q: 'daqui' })
  })

  test('desfazer devolve também a checklist que a do ficheiro substituiu', async () => {
    await agir(() => storeChecklist('B', nota('daqui')))
    await escolher(com('do ficheiro'))
    await agir(() => void session().answerOpening('open'))
    await agir(() => session().fileLog.question.answer('file'))
    await espera()
    expect(session().projectState.missionName).toBe('B')
    expect(checklistOf('B').notas).toEqual({ q: 'do ficheiro' })
    expect(session().fileLog.brought).not.toBeNull()
    await agir(() => app().reset.undo())
    expect(checklistOf('B').notas).toEqual({ q: 'daqui' })
    expect(session().fileLog.brought).toBeNull()
    // onde não havia nenhuma, sai; e o que se escreveu depois de abrir fica
    await abrir({ ...com('nova'), missionName: 'C' })
    expect(hasChecklist('C')).toBe(true)
    await agir(() => app().reset.undo())
    expect(hasChecklist('C')).toBe(false)
    await abrir({ ...com('nova'), missionName: 'C' })
    await agir(() => storeChecklist('C', nota('escrita depois')))
    await agir(() => app().reset.undo())
    expect(checklistOf('C').notas).toEqual({ q: 'escrita depois' })
  })
})

describe('repor tudo: a checklist', () => {
  const omissao = checklistStorageKey(DEFAULT_MISSION_NAME)

  test('a do nome de origem também se apaga e volta; a começada depois não se perde', async () => {
    expect(hasChecklist(DEFAULT_MISSION_NAME)).toBe(false)
    localStorage.setItem(omissao, '{"voos":[]}')
    expect(hasChecklist(DEFAULT_MISSION_NAME)).toBe(true)
    await repor()
    expect(localStorage.getItem(omissao)).toBeNull()
    await agir(() => app().reset.undo())
    expect(localStorage.getItem(omissao)).toBe('{"voos":[]}')
    localStorage.removeItem(omissao)
    await repor()
    localStorage.setItem(omissao, '{"notas":{}}')
    await agir(() => app().reset.undo())
    expect(localStorage.getItem(omissao)).toBe('{"notas":{}}')
  })

  test.each([
    ['desta missão', CHEIO.missionName, true],
    ['de outra missão', 'Outra missão', false],
  ])('a da chave antiga, %s', async (_, nome, apaga) => {
    const antiga = JSON.stringify({ missionName: nome })
    localStorage.setItem(CHECKLIST_ANTIGA, antiga)
    await repor()
    expect(localStorage.getItem(CHECKLIST_ANTIGA)).toBe(apaga ? null : antiga)
    await agir(() => app().reset.undo())
    expect(localStorage.getItem(CHECKLIST_ANTIGA)).toBe(antiga)
  })

  test('sem espaço no browser ao desfazer, o registo de voos fica nesta sessão', async () => {
    const feitos = retrato(app()).feitos
    await repor()
    const grava = localStorage.setItem
    localStorage.setItem = () => {
      throw new Error('quota')
    }
    await agir(() => app().reset.undo())
    localStorage.setItem = grava
    expect([...app().log.done]).toEqual(feitos)
    // e outra reposição apaga também essa cópia, que volta
    await repor()
    await agir(() => app().reset.undo())
    expect([...app().log.done]).toEqual(feitos)
    localStorage.setItem(chave, CHECKLIST)
    await repor()
    expect(localStorage.getItem(chave)).toBeNull()
  })
})

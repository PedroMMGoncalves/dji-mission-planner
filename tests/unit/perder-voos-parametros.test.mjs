/**
 * A pergunta antes de um parâmetro pôr voos marcados feitos por voar (#279), pelos hooks
 * verdadeiros: o número que se diz é o que se perde a seguir, com «Cancelar» nada muda,
 * com «Continuar» o Ctrl+Z repõe o valor e as marcas, e o que não perde nenhum não pergunta.
 *
 * O que NÃO se verifica aqui: os campos, o cursor e a janela
 * (tests/e2e/cenarios/perder-voos-parametros.mjs).
 */
import { readFileSync } from 'node:fs'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { switchMode } from '../../src/app/switchMode.js'
import { PAYLOADS, isGeophysical } from '../../src/data/drones.js'
import { whatChanges } from '../../src/hooks/useGuardedSettings.js'
import { useLidarPlanning } from '../../src/hooks/useLidarPlanning.js'
import { useMapInteractions } from '../../src/hooks/useMapInteractions.js'
import { useMissionTemplates } from '../../src/hooks/useMissionTemplates.js'
import { checklistStorageKey } from '../../src/data/checklistStore.js'
import { translate as tr } from '../../src/i18n.jsx'
import { flownLoss } from '../../src/mission/flownLoss.js'
import { setDefaultBattery } from '../../src/mission/equipment.js'
import { withSafeElevation } from '../../src/utils/terrain.js'
import { em, rect } from '../lib/limiares.mjs'
import { expectFast } from '../lib/perf.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const noop = () => {}
const AREA = rect(0, 0, 1200, 800)
const BASES = [{ id: 'a', label: 'A', point: em(600, 400) }]
const projecto = (mais = {}) => ({
  version: 2,
  missionName: 'sessao',
  drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
  battery: { usefulMin: 28 },
  ring: AREA,
  areaOrigin: 'draw',
  params: { altitude: 100, angle: 90, speed: 10, spacingMode: 'manual', manualSpacing: 40 },
  split: { mode: 'tiles', tileSize: 400 },
  bases: BASES,
  ...mais,
})
const porBateria = { split: { mode: 'lines' }, battery: { aircraftId: 'M300RTK', usefulMin: 8 } }
const geofisica = {
  drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
  params: { altitude: 40, angle: 90, speed: 8, manualSpacing: 80, magCutS: 2 },
  split: { mode: 'area', maxAreaHa: 20 },
}
const MONTES = {
  elevationAt: (lon, lat) =>
    200 + 60 * Math.sin((lon - em(0, 0)[0]) * 900 + (lat - em(0, 0)[1]) * 700),
}

/** O que falta à sessão para os modelos, os modos, o mapa e a proposta do LiDAR. */
function useResto({ hw, areaParams, geom, basesState, terrainState, area, ...app }) {
  const [missionMode, setMissionMode] = useState('area')
  const [modeMemory, setModeMemory] = useState(null)
  const [mode, setMode] = useState('idle')
  const nada = {
    ...{ corridorFlight: {}, circularFlight: {} },
    faceConfig: {},
    orbitConfig: {},
    corridorConfig: {},
    circularConfig: {},
  }
  const { safety, setSafety, guard } = app
  const mapa = useMapInteractions({
    ...{ basesState, geom, mode, setMode, missionMode, setMissionMode, areaParams, guard },
    corridor: { handleFinishCorridor: noop },
    orbit: { setOrbitConfig: noop, setOrbitParam: noop },
    face: { handleFinishFace: noop, setFaceParam: noop },
    inspect: { addInspectPoint: noop },
    circular: { enableCircular: noop },
    draftVertices: [],
    setDraftVertices: noop,
  })
  const geo = missionMode === 'area' && isGeophysical(PAYLOADS[hw.drone.payloadId])
  const modelos = useMissionTemplates({
    ...{ hw, areaParams, geom, terrainState, safety, setSafety, modeMemory, setModeMemory, guard },
    ...{ face: nada, orbit: nada, corridor: nada, circular: nada },
    mode: geo ? 'geo' : missionMode,
    showMode: setMissionMode,
  })
  const { bases } = basesState
  const lidar = useLidarPlanning({ hw, areaParams, geom, terrainState, area, bases, guard })
  const [abertos, setAbertos] = useState(0)
  const abrirModo = (m) =>
    switchMode({
      ...{ m, hw, missionMode, modeMemory, setModeMemory, areaParams, geom, terrainState, guard },
      then: () => setAbertos((n) => n + 1),
      setPanelOpen: noop,
      mode: 'idle',
      mapActions: mapa,
      day: { setOpen: noop },
    })
  return { mapa, modelos, lidar, abrirModo, abertos, missionMode, mode, setMode }
}

let s
beforeEach(async () => {
  s = await abrirSessao({ useExtra: useResto })
})
afterEach(() => s.fechar())

const voos = () => s.dia.log.plan.map((f) => f.label)
const feitos = () => [...s.dia.done]
const marcar = async (...ls) => {
  for (const l of ls) await s.act(() => s.dia.mark(l))
}
const pergunta = () => s.flown.question && [s.flown.question.total, s.flown.question.lost]
const responde = (sim) => s.act(() => s.flown.answer(sim))
const passos = () => s.geom.captureGeometry().stack.length
/** Tudo o que a pergunta pode deixar mudar. */
const estado = () =>
  JSON.stringify([
    s.params,
    s.geom.split,
    [...s.geom.disabledTiles],
    ...[s.hw.drone, s.hw.custom, s.hw.payloadTuning, s.hw.missionBattery, s.hw.equipment],
    ...[s.terrainFollow, s.safety, s.missionName, s.basesState.bases, s.basesState.blockBaseState],
    s.extra.missionMode,
  ])
const equipamento = (muda) => s.painel.hw.setEquipment((eq) => ({ ...eq, ...muda(eq) }))
const aeronave = (muda) =>
  equipamento((eq) => ({
    aircraft: { ...eq.aircraft, M300RTK: { ...eq.aircraft.M300RTK, ...muda } },
  }))

/** [nome, projecto, a mudança, o que a pergunta diz que se muda: o rótulo do campo, ou o grupo] */
const MUDANCAS = [
  ['a altitude', {}, () => s.painel.areaParams.setParam('altitude', 60), 'cp.flight.altitudeRel'],
  [
    'a altitude pelo GSD',
    {},
    () => s.painel.areaParams.setAltitudeFromGsd(0.5),
    'cp.flight.altitudeRel',
  ],
  [
    'o espaçamento',
    {},
    () => s.painel.areaParams.setParam('manualSpacing', 55),
    'cp.flight.lineDistance',
  ],
  ['a direcção', {}, () => s.painel.areaParams.setParam('angle', 20), 'cp.orientation.title'],
  ['a margem', {}, () => s.painel.areaParams.setParam('bufferPct', 30), 'cp.buffer.title'],
  [
    'a dupla grelha',
    {},
    () => s.painel.areaParams.setParam('crosshatch', true),
    'cp.orientation.crosshatch',
  ],
  [
    'a altitude e o espaçamento de uma vez',
    {},
    () => s.painel.areaParams.setParam({ altitude: 60, manualSpacing: 55 }),
    'params',
  ],
  ['um levantamento recomendado', {}, () => s.painel.areaParams.applyPreset(presetId()), 'params'],
  ['a divisão', {}, () => s.painel.geom.setSplitParam('mode', 'none'), 'split'],
  [
    'o lado do quadrado',
    {},
    () => s.painel.geom.setSplitParam({ tileSize: 300 }),
    'cp.split.tileSideLabel',
  ],
  ['a divisão, da comparação', {}, () => s.geom.chooseSplit({ mode: 'none' }), 'split'],
  [
    'o tempo útil',
    { split: { mode: 'battery' }, battery: { aircraftId: 'M300RTK', usefulMin: 28 } },
    () => s.painel.hw.setUsefulMin(9),
    'battery',
  ],
  [
    'a aeronave e o sensor',
    {},
    () => s.painel.hw.setDrone({ aircraftId: 'M3E', payloadId: 'M3E_WIDE' }),
    'drone',
  ],
  [
    'o FOV de um LiDAR',
    {
      drone: { aircraftId: 'M400', payloadId: 'L3' },
      params: { altitude: 100, angle: 90, speed: 10, spacingMode: 'auto', sideOverlap: 50 },
    },
    () => s.painel.hw.setEffectiveFov(40),
    'drone',
  ],
  [
    'o sensor próprio',
    { drone: { aircraftId: 'M300RTK', payloadId: 'CUSTOM' } },
    () => s.painel.hw.setCustom((c) => ({ ...c, focalLength: c.focalLength * 2 })),
    'drone',
  ],
  [
    'o voo de calibração',
    { ...geofisica, bases: [] },
    () => s.painel.areaParams.setParams((p) => ({ ...p, ...PONTO })),
    'params',
  ],
  [
    'a linha de controlo',
    geofisica,
    () => s.painel.areaParams.setParam('magControlEvery', 3),
    'cp.mag.controlEvery',
  ],
  ['desligar uma célula', {}, () => s.geom.toggleTile(0), 'cells'],
  ['o nome da missão', {}, () => s.painel.setMissionName('outra'), 'name'],
  [
    'o alcance visual da Configuração',
    { split: { mode: 'battery' }, battery: { aircraftId: 'M300RTK', usefulMin: 28 } },
    () => aeronave({ vlosM: 260 }),
    'equipment',
  ],
]
const PONTO = {
  ...{ magCalibration: true, magCalPlaced: true, magCalFromPoint: false },
  ...{ magCalLon: em(300, 200)[0], magCalLat: em(300, 200)[1] },
}
const presetId = () => s.painel.areaParams.flightPresets.find((p) => p.values.crosshatch).id

describe('o número da pergunta', () => {
  test.each(MUDANCAS)('%s: é o que se perde', async (_, mais, mudar, what) => {
    await s.abrir(projecto(mais))
    const antes = voos()
    expect(antes.length).toBeGreaterThan(0)
    await marcar(...antes)
    expect(feitos()).toEqual(antes)
    const [era, n] = [estado(), passos()]

    await s.act(mudar)
    expect(pergunta()).not.toBeNull()
    const [total, lost] = pergunta()
    const { label } = s.flown.question
    expect([total, label ?? s.flown.question.what]).toEqual([antes.length, what])
    expect(lost).toBeGreaterThan(0)
    expect(estado()).toBe(era)
    await responde(false)
    expect([pergunta(), estado(), passos(), feitos()]).toEqual([null, era, n, antes])

    await s.act(mudar)
    await responde(true)
    expect(estado()).not.toBe(era)
    expect(feitos()).toHaveLength(antes.length - lost)
    expect(passos()).toBe(n + 1)
    const depois = estado()
    // o Ctrl+Z devolve o valor e as marcas, sem perguntar; o Ctrl+Y volta a tirá-las, e pergunta
    await s.act(() => s.geom.undoEdit())
    expect([pergunta(), estado(), feitos()]).toEqual([null, era, antes])
    await s.act(() => s.geom.redoEdit())
    expect(pergunta()).toEqual([antes.length, lost])
    await responde(true)
    expect([pergunta(), estado()]).toEqual([null, depois])
    expect(feitos()).toHaveLength(antes.length - lost)
  })

  // por linhas, o que só muda o corte deixa os voos feitos fixos (fixedFlights.js)
  test.each([
    ['a velocidade', () => s.painel.areaParams.setParam('speed', 4)],
    ['o tempo útil', () => s.painel.hw.setUsefulMin(16)],
    ['a bateria', () => s.painel.hw.setMissionBatteryId('outra')],
  ])('%s, por linhas: os feitos ficam fixos, sem pergunta', async (_, mudar) => {
    await s.abrir(projecto(porBateria))
    const marcados = voos().slice(0, 2)
    await marcar(...marcados)
    const [era, n] = [estado(), passos()]
    await s.act(mudar)
    expect([pergunta(), feitos(), s.flown.note]).toEqual([null, marcados, { n: 2 }])
    const depois = estado()
    expect([depois === era, passos()]).toEqual([false, n + 1])
    await s.act(() => s.geom.undoEdit())
    expect([estado(), feitos()]).toEqual([era, marcados])
    await s.act(() => s.geom.redoEdit())
    expect([pergunta(), estado(), feitos()]).toEqual([null, depois, marcados])
  })

  test('seguir o terreno: conta com o relevo carregado', async () => {
    await s.setTerrain(withSafeElevation(MONTES))
    await s.abrir(projecto({ ...porBateria, terrainFollow: { enabled: false, tolerance: 5 } }))
    await marcar(...voos())
    const antes = feitos()
    await s.act(() => s.painel.terrainState.setTerrainFollow((f) => ({ ...f, enabled: true })))
    const [total, lost] = pergunta() ?? [antes.length, 0]
    if (lost) await responde(true)
    expect(total).toBe(antes.length)
    expect(s.terrainFollow.enabled).toBe(true)
    expect(feitos()).toHaveLength(antes.length - lost)
  })

  // o que se conta tem de ser o que o painel dá, qualquer que seja a mudança
  test.each([
    ['mover a base', () => s.actions.handleBaseDrag('a', em(-300, -300))],
    ['retirar a base', () => s.actions.removeBaseById('a')],
    ['o raio da zona', () => s.actions.setBaseRadiusById('a', 20)],
    ['o raio da Configuração', () => equipamento(() => ({ zoneRadiusM: 30 }))],
    ['a bateria por omissão', () => aeronave({ batteries: [bateria(5)], defaultBatteryId: 'x' })],
    ['a margem às zonas', () => s.painel.geom.setSplitParam('noFlyMarginM', 60)],
  ])('%s, por linhas, com zona e relevo', async (_, mudar) => {
    await s.setTerrain(withSafeElevation(MONTES))
    await s.abrir(
      projecto({
        holes: [rect(300, 300, 120, 120)],
        split: { mode: 'lines', noFlyZones: [0] },
        battery: { aircraftId: 'M300RTK', batteryId: null, usefulMin: null },
        terrainFollow: { enabled: true, tolerance: 5 },
      }),
    )
    await marcar(...voos())
    const antes = feitos()
    expect(antes.length).toBeGreaterThan(0)
    await s.act(mudar)
    const lost = pergunta()?.[1] ?? 0
    if (lost) await responde(true)
    expect(feitos()).toHaveLength(antes.length - lost)
  })
})
const bateria = (usefulMin) => ({ id: 'x', label: 'curta', usefulMin, sets: 2 })

describe('vários campos de uma vez', () => {
  const modelo = async () => {
    await s.act(() => s.extra.modelos.save('baixo'))
    return s.extra.modelos.list[0]
  }

  test('um modelo: uma pergunta, com o total', async () => {
    await s.abrir(projecto({ params: { ...projecto().params, altitude: 60, manualSpacing: 25 } }))
    const tpl = await modelo()
    await s.abrir(projecto())
    await marcar(...voos())
    const [era, antes, n] = [estado(), feitos(), passos()]
    await s.act(() => s.extra.modelos.apply(tpl))
    expect([pergunta(), s.flown.question.what]).toEqual([[antes.length, antes.length], 'template'])
    await responde(false)
    expect([estado(), feitos(), passos(), s.extra.modelos.applied]).toEqual([era, antes, n, null])
    await s.act(() => s.extra.modelos.apply(tpl))
    await responde(true)
    expect([s.params.altitude, s.params.manualSpacing, feitos()]).toEqual([60, 25, []])
    await s.act(() => s.extra.modelos.undo())
    expect([pergunta(), s.params.altitude, feitos()]).toEqual([null, 100, antes])
  })

  test('um modelo igual ao que está não pergunta', async () => {
    await s.abrir(projecto())
    const tpl = await modelo()
    await marcar(...voos())
    const antes = feitos()
    await s.act(() => s.extra.modelos.apply(tpl))
    expect([pergunta(), feitos()]).toEqual([null, antes])
  })

  test('passar à Geofísica: uma pergunta, e voltar repõe as marcas sem perguntar', async () => {
    await s.abrir(projecto())
    await marcar(...voos())
    const [era, antes] = [estado(), feitos()]
    await s.act(() => s.extra.abrirModo('geo'))
    expect([pergunta(), s.flown.question.what]).toEqual([[antes.length, antes.length], 'mode'])
    await responde(false)
    expect([estado(), feitos(), s.extra.abertos]).toEqual([era, antes, 0])
    await s.act(() => s.extra.abrirModo('geo'))
    await responde(true)
    expect([s.hw.payload.type, feitos(), s.extra.abertos]).toEqual(['magnetometer', [], 1])
    await s.act(() => s.extra.abrirModo('area'))
    expect([pergunta(), feitos()]).toEqual([null, antes])
    // o Corredor não muda a área
    await s.act(() => s.extra.abrirModo('corridor'))
    expect([pergunta(), s.extra.missionMode]).toEqual([null, 'corridor'])
  })
})

describe('bases, calibração e propostas', () => {
  /** Uma mudança que perde marcas, a que o Ctrl+Z devolve as bases e as marcas. */
  const daIdaEVolta = async (mudar, what) => {
    const [era, antes, n] = [estado(), feitos(), passos()]
    await s.act(mudar)
    expect(pergunta()?.[0]).toBe(antes.length)
    expect(s.flown.question.what).toBe(what)
    const lost = pergunta()[1]
    await responde(false)
    expect([estado(), feitos(), passos()]).toEqual([era, antes, n])
    await s.act(mudar)
    await responde(true)
    expect(feitos()).toHaveLength(antes.length - lost)
    await s.act(() => s.geom.undoEdit())
    expect(feitos()).toEqual(antes)
  }
  // com uma zona, o trânsito à base conta no tempo de cada voo
  const comZona = (mais) =>
    projecto({
      holes: [rect(300, 100, 400, 500)],
      split: { mode: 'lines', noFlyZones: [0] },
      battery: { aircraftId: 'M300RTK', usefulMin: 9 },
      ...mais,
    })

  test('a base arrastada, por linhas: os feitos ficam fixos, e o Ctrl+Z repõe-na', async () => {
    await s.abrir(comZona())
    const marcados = voos().slice(0, 2)
    await marcar(...marcados)
    const era = estado()
    await s.act(() => s.actions.handleBaseDrag('a', em(-900, -900)))
    expect([pergunta(), feitos(), estado() === era]).toEqual([null, marcados, false])
    await s.act(() => s.geom.undoEdit())
    expect([estado(), feitos()]).toEqual([era, marcados])
  })

  test('a base arrastada: o número é o que se perde, e cancelada volta ao sítio', async () => {
    await s.abrir(comZona({ split: { mode: 'battery', noFlyZones: [0] } }))
    await marcar(...voos())
    const antes = s.geom.zones.refusedEdits
    const longe = () => s.actions.handleBaseDrag('a', em(-900, -900))
    await s.act(longe)
    expect(pergunta()[1]).toBeGreaterThan(0)
    await responde(false)
    expect(s.geom.zones.refusedEdits).toBe(antes + 1)
    await daIdaEVolta(longe, 'baseMove')
  })

  test('o ponto de calibração marcado no mapa', async () => {
    await s.abrir(projecto({ ...geofisica, bases: [] }))
    await marcar(...voos())
    await s.act(() => s.extra.setMode('magcal'))
    await daIdaEVolta(() => s.extra.mapa.handleMapClick(em(300, 200)), 'calibration')
  })

  test('marcar uma base que não muda os voos não pergunta', async () => {
    await s.abrir(projecto())
    await marcar(...voos())
    const antes = feitos()
    await s.act(() => s.extra.setMode('base'))
    await s.act(() => s.extra.mapa.handleMapClick(em(100, 100)))
    expect([pergunta(), s.basesState.bases.length]).toEqual([null, 2])
    // os rótulos podem mudar de base; os voos feitos são os mesmos
    expect(feitos()).toHaveLength(antes.length)
  })

  test('a proposta do LiDAR: uma pergunta', async () => {
    await s.abrir(projecto({ drone: { aircraftId: 'M400', payloadId: 'L3' } }))
    await marcar(...voos())
    await daIdaEVolta(() => s.extra.lidar.apply({ manualSpacing: 20, speed: 5 }), 'lidar')
  })

  test('religar todas as células', async () => {
    await s.abrir(projecto())
    await s.act(() => s.geom.toggleTile(0))
    await marcar(...voos())
    const antes = feitos()
    await s.act(() => s.geom.restoreAllTiles())
    expect(pergunta()).toBeNull()
    expect(feitos()).toHaveLength(antes.length)
    await s.act(() => s.geom.toggleTile(1))
    expect(pergunta()).toEqual([antes.length, 1])
  })
})

describe('sem nada a perder', () => {
  test('o que não toca nos voos feitos muda logo, e não entra no histórico', async () => {
    await s.abrir(projecto())
    await marcar(...voos())
    const [antes, n] = [feitos(), passos()]
    for (const muda of [
      () => s.painel.areaParams.setParam('gimbalPitch', -80),
      () => s.painel.areaParams.setParam('speed', 7),
      () => s.painel.areaParams.setParam('angle', 92),
      () => s.painel.setSafety((v) => ({ ...v, rthHeightM: 80 })),
      () => s.painel.hw.setDrone({ ...s.hw.drone, rtk: true }),
      () => equipamento((eq) => ({ aircraft: setDefaultBattery(eq, 'M300RTK', 'nada').aircraft })),
    ])
      await s.act(muda)
    expect([pergunta(), feitos(), passos()]).toEqual([null, antes, n])
    expect(s.params).toMatchObject({ gimbalPitch: -80, speed: 7, angle: 92 })
    expect([s.safety.rthHeightM, s.hw.drone.rtk]).toEqual([80, true])
  })

  test('sem voos feitos nada se conta nem se pergunta', async () => {
    await s.abrir(projecto())
    await s.act(() => s.painel.areaParams.setParam('altitude', 60))
    expect([pergunta(), s.params.altitude, passos()]).toEqual([null, 60, 0])
  })

  test('o nome de uma missão com o mesmo registo não perde nada', async () => {
    await s.abrir(projecto())
    await marcar(...voos())
    const [primeiro, ...resto] = voos()
    const gravada = JSON.parse(localStorage.getItem(checklistStorageKey('sessao')))
    const outra = (nome, linhas) =>
      localStorage.setItem(
        checklistStorageKey(nome),
        JSON.stringify({ ...gravada, missionName: nome, voos: linhas }),
      )
    outra('igual', gravada.voos)
    outra(
      'um',
      gravada.voos.filter((l) => l.n === primeiro),
    )
    await s.act(() => s.painel.setMissionName('um'))
    expect(pergunta()).toEqual([resto.length + 1, resto.length])
    await responde(false)
    await s.act(() => s.painel.setMissionName('igual'))
    expect([pergunta(), s.missionName]).toEqual([null, 'igual'])
    expect(feitos()).toHaveLength(resto.length + 1)
  })
})

describe('uma pergunta por gesto', () => {
  test('a meio da escrita espera-se pelo fim, e o foco volta ao campo', async () => {
    await s.abrir(projecto())
    const escreve = (v) => () => s.painel.areaParams.setParam('altitude', v)
    let espera
    await s.act(() => (espera = s.flown.fields.hold(escreve(95))))
    // sem voos feitos aplica-se a cada tecla
    expect([espera, s.params.altitude]).toEqual([false, 95])
    await marcar(...voos())
    await s.act(() => (espera = s.flown.fields.hold(escreve(6))))
    expect([espera, pergunta(), s.params.altitude]).toEqual([true, null, 95])
    const campo = { focus: noop }
    await s.act(() => s.flown.fields.commit(campo, escreve(60)))
    expect(pergunta()).not.toBeNull()
    expect(s.flown.question.from).toBe(campo)
    await responde(false)
    // outra mudança já não tem esse campo
    await s.act(escreve(70))
    expect(s.flown.question.from).toBeNull()
  })

  test('setas seguidas no cursor: uma pergunta e um só passo do Ctrl+Z', async () => {
    await s.abrir(projecto())
    await marcar(...voos())
    const [era, antes, n] = [estado(), feitos(), passos()]
    const seta = (v) =>
      s.act(() => s.painel.areaParams.setParam('angle', v, { run: 'params:angle' }))
    await seta(100)
    expect(pergunta()).not.toBeNull()
    await responde(true)
    await seta(101)
    await seta(102)
    expect([pergunta(), s.params.angle, passos()]).toEqual([null, 102, n + 1])
    await s.act(() => s.geom.undoEdit())
    expect([estado(), feitos()]).toEqual([era, antes])
    await s.act(() => s.geom.redoEdit())
    expect(s.params.angle).toBe(102)
    // outro campo é outro gesto
    await s.act(() => s.geom.undoEdit())
    await s.act(() => s.painel.areaParams.setParam('altitude', 60))
    expect(pergunta()).not.toBeNull()
  })

  test('o Ctrl+Z depois de acertar outra vez o mesmo campo volta ao de antes da pergunta', async () => {
    await s.abrir(projecto())
    await marcar(...voos())
    const antes = feitos()
    await s.act(() => s.painel.areaParams.setParam('altitude', 60))
    await responde(true)
    await s.act(() => s.painel.areaParams.setParam('altitude', 65))
    expect([pergunta(), s.params.altitude]).toEqual([null, 65])
    await s.act(() => s.geom.undoEdit())
    expect([s.params.altitude, feitos()]).toEqual([100, antes])
  })
})

describe('a frase', () => {
  test('a do campo, ou a do grupo quando mudam vários', () => {
    const field = (label) => ({ what: 'field', label })
    const tf = { terrainFollow: { enabled: true } }
    expect(whatChanges('params', ['altitude'])).toEqual(field('cp.flight.altitudeRel'))
    expect(whatChanges('params', ['altitude'], tf)).toEqual(field('cp.flight.altitudeTf'))
    expect(whatChanges('params', ['angle'], tf)).toEqual(field('cp.orientation.title'))
    expect(whatChanges('split', ['noFlyMarginM'])).toEqual(field('cp.zones.margin'))
    expect(whatChanges('params', ['magMargin', 'magMarginM'])).toEqual({ what: 'params' })
    expect(whatChanges('params', ['naoExiste'])).toEqual({ what: 'params' })
    expect(whatChanges('drone', [])).toEqual({ what: 'drone' })
  })

  test('com os números, nas duas línguas', () => {
    const phrase = (lang, key) => {
      const what = tr(lang, 'flownMarks.what.field', { label: tr(lang, key) })
      return tr(lang, 'flownMarks.named', { what, m: 12, n: 30 })
    }
    expect(phrase('pt', 'cp.flight.altitudeRel')).toBe(
      'Mudar «Altura acima da descolagem» põe 12 dos 30 voos feitos por voar.',
    )
    expect(phrase('en', 'cp.orientation.title')).toBe(
      'Changing “Line direction” puts 12 of the 30 flights marked as done back to be flown.',
    )
  })
})

/** O caso grande: o projecto do Lousal com todos os voos feitos. */
test('no projecto do Lousal conta-se a mudança de um parâmetro', async () => {
  const lousal = JSON.parse(
    readFileSync(new URL('../fixtures/projecto-lousal-bases.json', import.meta.url), 'utf8'),
  )
  await s.abrir({ ...lousal, missionName: 'sessao' })
  await marcar(...voos())
  const n = voos().length
  expect(feitos()).toHaveLength(n)
  const t0 = performance.now()
  await s.act(() => s.painel.areaParams.setParam('altitude', 35))
  const ms = performance.now() - t0
  expectFast(ms, 1500, `a pergunta com ${n} voos feitos do Lousal`)
  // o voo da figura de calibração voa a altura dela: esse continua feito
  expect(lousal.params.magCalibration && lousal.terrainFollow.enabled).toBe(true)
  expect(pergunta()).toEqual([n, n - 1])
})

test('sem registo da outra missão, perdem-se todos', () => {
  expect(
    flownLoss({ rows: [], plan: [], project: {}, optsFor: noop }, { missionName: 'x' }),
  ).toEqual({ total: 0, lost: 0, labels: [], gone: [] })
})

/**
 * Desfazer a aplicação de um modelo de missão, em cada modo e pelos hooks
 * verdadeiros (tests/lib/sessao.mjs): volta o que o modelo mudou, e só isso.
 * As alturas de regresso e de descolagem, que são do local, ficam como o
 * operador as pôs depois de aplicar.
 */
import { useEffect, useState } from 'react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { PAYLOADS, isGeophysical } from '../../src/data/drones.js'
import { switchMode } from '../../src/app/switchMode.js'
import { useCircularMission } from '../../src/hooks/useCircularMission.js'
import { useCorridorMission } from '../../src/hooks/useCorridorMission.js'
import { useFaceMission } from '../../src/hooks/useFaceMission.js'
import { useLineEdits } from '../../src/hooks/useLineEdits.js'
import { undoHardware, useMissionTemplates } from '../../src/hooks/useMissionTemplates.js'
import { useOrbitMission } from '../../src/hooks/useOrbitMission.js'
import {
  AREA_PARAMS,
  AREA_SPLIT,
  GEO_PARAMS,
  GEO_SPLIT,
  MODE_CONFIGS,
  TEMPLATE_SAFETY,
} from '../../src/mission/missionTemplates.js'
import { DEFAULT_SAFETY } from '../../src/mission/safety.js'
import { abrirSessao } from '../lib/sessao.mjs'

const noop = () => {}
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]))

/** Os modos com configuração própria e os modelos, ligados como em App.jsx. */
function useModos({ hw, areaParams, geom, terrainState }) {
  const [missionMode, setMissionMode] = useState('area')
  const [safety, setSafety] = useState({ ...DEFAULT_SAFETY })
  const [modeMemory, setModeMemory] = useState(null)
  const [projectEpoch, setProjectEpoch] = useState(0)
  const { edits: lineEdits, connect } = useLineEdits()
  const { pushHistory } = geom
  useEffect(() => connect(pushHistory), [connect, pushHistory])
  const { altitude, frontOverlap, sideOverlap } = areaParams.params
  const shared = {
    hw,
    areaParams,
    geom,
    terrainState,
    lineEdits,
    altitude,
    frontOverlap,
    sideOverlap,
    missionMode,
    missionName: 'sessao',
    safety,
    setMode: noop,
    setDraftVertices: noop,
    runExport: noop,
  }
  const modes = {
    face: useFaceMission(shared),
    orbit: useOrbitMission(shared),
    corridor: useCorridorMission(shared),
    circular: useCircularMission({ ...shared, basePoint: null, reservePct: 0 }),
  }
  const geo = missionMode === 'area' && isGeophysical(PAYLOADS[hw.drone.payloadId])
  const templates = useMissionTemplates({
    hw,
    areaParams,
    geom,
    terrainState,
    safety,
    setSafety,
    modeMemory,
    setModeMemory,
    ...modes,
    mode: geo ? 'geo' : missionMode,
    showMode: (m) => setMissionMode(m === 'geo' ? 'area' : m),
    projectEpoch,
  })
  /** Escolher um modo no menu, como em App.jsx. */
  const abrirModo = (m) =>
    switchMode({
      m,
      setPanelOpen: noop,
      hw,
      mode: 'idle',
      missionMode,
      modeMemory,
      setModeMemory,
      areaParams,
      geom,
      terrainState,
      mapActions: { changeMissionMode: setMissionMode },
      day: { setOpen: noop },
    })
  return {
    ...{ ...modes, templates, missionMode, setMissionMode, safety, setSafety },
    ...{ abrirModo, setProjectEpoch, terrainState, modeMemory },
  }
}

let s
beforeEach(async () => {
  s = await abrirSessao({ useExtra: useModos })
})
afterEach(() => s.fechar())

/** Onde está o que um modelo do modo leva, e como se muda. */
const proprio = (mode, setter) => ({
  keys: MODE_CONFIGS[mode].keys,
  get: () => s.extra[mode][MODE_CONFIGS[mode].key],
  set: (p) => s.extra[mode][setter]((c) => ({ ...c, ...p })),
})
const daArea = (keys, splitKeys) => ({
  keys,
  splitKeys,
  get: () => s.params,
  set: (p) => s.setParams((q) => ({ ...q, ...p })),
})
const M3E = { aircraftId: 'M3E', payloadId: 'M3E_WIDE' }
const R3 = { aircraftId: 'M400', payloadId: 'R3' }

/** `modelo`: o que se grava nele; `antes`: o que havia ao aplicá-lo; `local`: mudado depois. */
const MODOS = {
  area: {
    ...daArea(AREA_PARAMS, AREA_SPLIT),
    drone: M3E,
    modelo: { altitude: 60, sideOverlap: 65, crosshatch: true },
    antes: { altitude: 90, sideOverlap: 75, crosshatch: false, angle: 10, magCutS: 2 },
    local: { angle: 77, magCutS: 5 },
  },
  geo: {
    ...daArea(GEO_PARAMS, GEO_SPLIT),
    drone: R3,
    modelo: { altitude: 40, manualSpacing: 40, magOverheadMin: 5 },
    antes: { altitude: 55, manualSpacing: 50, magOverheadMin: 3, angle: 10, frontOverlap: 80 },
    local: { angle: 77, frontOverlap: 70 },
  },
  face: {
    ...proprio('face', 'setFaceConfig'),
    drone: M3E,
    modelo: { heightM: 45, standoffM: 18, hoverS: 2 },
    antes: { heightM: 30, standoffM: 12, hoverS: 1, takeoffBaseId: null, side: 'left' },
    local: { takeoffBaseId: 'a', side: 'right' },
  },
  orbit: {
    ...proprio('orbit', 'setOrbitConfig'),
    drone: M3E,
    modelo: { radiusM: 60, levelCount: 4, clockwise: false },
    antes: { radiusM: 35, levelCount: 2, clockwise: true, poiHeightM: 0 },
    local: { poiHeightM: 25 },
  },
  corridor: {
    ...proprio('corridor', 'setCorridorConfig'),
    drone: M3E,
    modelo: { bufferM: 80, ownParams: true, altitude: 70 },
    antes: { bufferM: 40, ownParams: false, altitude: 100, centreline: null },
    local: {
      centreline: [
        [-8, 39],
        [-8.01, 39.01],
      ],
    },
  },
  circular: {
    ...proprio('circular', 'setCircularConfig'),
    drone: M3E,
    modelo: { radiusM: 55, overlapPct: 45, gimbalPitch: -50 },
    antes: { radiusM: 35, overlapPct: 30, gimbalPitch: -45, angleDeg: 10 },
    local: { angleDeg: 80 },
  },
}

const DO_MODELO = {
  finishAction: 'autoLand',
  exitOnRCLost: 'executeLostAction',
  executeRCLostAction: 'landing',
}
const DE_ANTES = {
  finishAction: 'noAction',
  exitOnRCLost: 'goContinue',
  executeRCLostAction: 'hover',
}

/** Grava o modelo, repõe o que havia antes e aplica-o. */
async function aplicado(mode, alturas) {
  const m = MODOS[mode]
  await s.act(() => s.hw.setDrone(m.drone))
  await s.act(() => s.extra.setMissionMode(mode === 'geo' ? 'area' : mode))
  await s.act(() => {
    m.set(m.modelo)
    if (m.splitKeys) s.geom.setSplitParam('maxAreaHa', 7)
    s.extra.setSafety({ ...DO_MODELO, rthHeightM: 33, takeOffSecurityHeightM: 22 })
  })
  await s.act(() => expect(s.extra.templates.save('Modelo')).toBe('saved'))
  await s.act(() => {
    m.set(m.antes)
    if (m.splitKeys) s.geom.setSplitParam('maxAreaHa', 11)
    s.extra.setSafety({ ...DE_ANTES, ...alturas })
  })
  const antes = { config: pick(m.get(), m.keys), split: { ...s.geom.split } }
  await s.act(() => s.extra.templates.apply(s.extra.templates.list[0]))
  expect(m.get()).toMatchObject(m.modelo)
  if (m.splitKeys) expect(s.geom.split.maxAreaHa).toBe(7)
  // aplicar também não mexe nas alturas
  expect(s.extra.safety).toEqual({ ...DO_MODELO, ...alturas })
  expect(s.extra.templates.canUndo).toBe(true)
  return { m, antes }
}

describe.each(Object.keys(MODOS))('modo %s', (mode) => {
  test.each([
    ['mudadas', { rthHeightM: 60, takeOffSecurityHeightM: 40 }],
    ['escritas pela primeira vez', {}],
  ])('desfazer repõe o que o modelo mudou, com as alturas %s depois', async (_, alturas) => {
    const { m, antes } = await aplicado(mode, alturas)
    await s.act(() => {
      s.extra.setSafety((x) => ({ ...x, rthHeightM: 140, takeOffSecurityHeightM: 55 }))
      m.set(m.local)
    })
    await s.act(() => s.extra.templates.undo())

    expect(s.extra.safety).toEqual({ ...DE_ANTES, rthHeightM: 140, takeOffSecurityHeightM: 55 })
    expect(pick(m.get(), m.keys)).toEqual(antes.config)
    expect(m.get()).toMatchObject(m.local)
    if (m.splitKeys) expect(pick(s.geom.split, m.splitKeys)).toEqual(pick(antes.split, m.splitKeys))
    expect(s.hw.drone).toEqual(m.drone)
    expect(s.extra.templates.applied).toBeNull()
  })

  test('as alturas apagadas depois de aplicar não voltam', async () => {
    await aplicado(mode, { rthHeightM: 60, takeOffSecurityHeightM: 40 })
    await s.act(() => s.extra.setSafety((x) => pick(x, TEMPLATE_SAFETY)))
    await s.act(() => s.extra.templates.undo())
    expect(s.extra.safety).toEqual(DE_ANTES)
  })
})

// #280: o Ctrl+Y traz o modelo de volta, com o que se tinha mudado depois dele
describe('refazer um modelo desfeito', () => {
  /** O que um modelo muda, em todos os modos. */
  const tudo = () => ({
    hw: pick(s.hw, ['drone', 'custom', 'payloadTuning', 'missionBattery', 'wpmlChoice']),
    params: s.params,
    split: s.geom.split,
    safety: s.extra.safety,
    missionMode: s.extra.missionMode,
    terrainFollow: s.extra.terrainState.terrainFollow,
    memoria: s.extra.modeMemory,
    modos: Object.values(MODOS).map((m) => m.get()),
    aplicado: s.extra.templates.applied?.name ?? null,
  })
  const templates = () => s.extra.templates

  test.each(Object.keys(MODOS))('modo %s: volta tudo, e desfaz-se outra vez', async (mode) => {
    const { m } = await aplicado(mode, { rthHeightM: 60 })
    await s.act(() => m.set(m.local))
    const com = tudo()
    await s.act(() => templates().undo())
    const sem = tudo()
    expect(sem).not.toEqual(com)
    expect(templates().undone).toMatchObject({ name: 'Modelo' })
    await s.act(() => templates().redo())
    expect(tudo()).toEqual(com)
    expect([templates().canUndo, templates().undone]).toEqual([true, null])
    await s.act(() => s.geom.undoEdit())
    expect(tudo()).toEqual(sem)
  })

  test('desfeito na Geofísica, refazer volta à Geofísica como estava', async () => {
    await aplicado('area', {})
    await s.act(() => s.extra.abrirModo('geo'))
    await s.act(() => s.geom.setSplitParam('mode', 'lines'))
    await s.act(() => s.setParams((p) => ({ ...p, altitude: 37 })))
    const com = tudo()
    await s.act(() => s.geom.undoEdit())
    expect(s.geom.split.mode).not.toBe('lines')
    await s.act(() => s.geom.redoEdit())
    expect(tudo()).toEqual(com)
  })

  test('um campo mudado depois de desfazer fica como se deixou', async () => {
    const { m } = await aplicado('area', {})
    await s.act(() => s.geom.undoEdit())
    await s.act(() => s.setParams((p) => ({ ...p, altitude: 41 })))
    await s.act(() => s.geom.redoEdit())
    expect(m.get()).toEqual({ ...m.get(), ...m.modelo, altitude: 41 })
  })
})

test('desfeito com outro modo aberto, volta ao do modelo e não mexe no outro', async () => {
  const { m, antes } = await aplicado('face', { rthHeightM: 60 })
  await s.act(() => s.extra.setMissionMode('orbit'))
  await s.act(() => {
    s.extra.orbit.setOrbitParam('radiusM', 88)
    s.extra.setSafety((x) => ({ ...x, rthHeightM: 140 }))
  })
  await s.act(() => s.geom.undoEdit())
  expect(s.extra.missionMode).toBe('face')
  expect(pick(m.get(), m.keys)).toEqual(antes.config)
  expect(s.extra.orbit.orbitConfig.radiusM).toBe(88)
  expect(s.extra.safety).toEqual({ ...DE_ANTES, rthHeightM: 140 })
})

test('desfazer deixa na divisão o que é do local e o que o modelo não levava', async () => {
  await s.act(() => s.geom.setSplitParam('noFlyMarginM', 10))
  await aplicado('area', { rthHeightM: 60 })
  await s.act(() => {
    s.geom.setSplitParam('noFlyMarginM', 45)
    s.geom.setSplitParam('slackPct', 20)
    s.geom.setSplitParam('tileOrientation', 33)
  })
  await s.act(() => s.extra.templates.undo())
  expect(s.geom.split).toMatchObject({
    noFlyMarginM: 45,
    slackPct: 20,
    tileOrientation: 33,
    maxAreaHa: 11,
  })
})

// #263: o que se mudou depois de aplicar fica, mesmo que o modelo também o tenha mudado
describe('desfazer deixa o que se mudou depois', () => {
  const abrirModo = (m) => s.act(() => s.extra.abrirModo(m))
  const altura = (altitude, mais = {}) =>
    s.act(() => s.setParams((p) => ({ ...p, altitude, ...mais })))

  test('na outra memória: a Geofísica fica como se deixou', async () => {
    const { m, antes } = await aplicado('area', {})
    await abrirModo('geo')
    await altura(37, { manualSpacing: 33 })
    await abrirModo('area')
    await s.act(() => s.geom.undoEdit())
    expect(pick(m.get(), m.keys)).toEqual(antes.config)
    await abrirModo('geo')
    expect(s.params).toMatchObject({ altitude: 37, manualSpacing: 33 })
  })

  test('desfeito na Geofísica, volta à Área e a Geofísica fica como estava', async () => {
    const { m, antes } = await aplicado('area', {})
    await altura(60, { sideOverlap: 50 })
    await abrirModo('geo')
    const geo = s.hw.drone
    await altura(37, { manualSpacing: 33 })
    await s.act(() => s.geom.setSplitParam('mode', 'lines'))
    await s.act(() => s.extra.terrainState.setTerrainFollow({ enabled: true, tolerance: 8 }))
    await s.act(() => s.geom.undoEdit())
    expect(s.extra.missionMode).toBe('area')
    expect(s.hw.drone).toEqual(m.drone)
    expect(pick(m.get(), m.keys)).toEqual({ ...antes.config, sideOverlap: 50 })
    expect(s.geom.split.mode).toBe(antes.split.mode)
    expect(s.extra.terrainState.terrainFollow.enabled).toBe(false)
    await abrirModo('geo')
    expect(s.hw.drone).toEqual(geo)
    expect(s.params).toMatchObject({ altitude: 37, manualSpacing: 33 })
    expect(s.geom.split.mode).toBe('lines')
    expect(s.extra.terrainState.terrainFollow).toEqual({ enabled: true, tolerance: 8 })
  })

  test('o modo da divisão, desfeito do outro lado: o de antes, ou o que se escolheu depois', async () => {
    for (const [depois, fica] of [
      [null, 'battery'],
      ['area', 'area'],
    ]) {
      const modo = (v) => s.act(() => s.geom.setSplitParam('mode', v))
      await s.act(() => s.hw.setDrone(M3E))
      await modo('tiles')
      await s.act(() => s.extra.templates.save('Quadrados', true))
      await modo('battery')
      await s.act(() => s.extra.templates.apply(s.extra.templates.list[0]))
      expect(s.geom.split.mode).toBe('tiles')
      if (depois) await modo(depois)
      await abrirModo('geo')
      await s.act(() => s.geom.undoEdit())
      expect(s.geom.split.mode).toBe(fica)
    }
  })

  test('o hardware que o modelo não leva: o WPML, a afinação de outro payload e o sensor próprio', async () => {
    const { antes } = await aplicado('area', {})
    await s.act(() => {
      s.hw.setWpmlVersion('1.0.6')
      s.hw.setPayloadTuning((m) => ({ ...m, L2: { effectiveFov: 50 } }))
      s.hw.setCustom((c) => ({ ...c, focalLength: 21 }))
      s.hw.setUsefulMin(17)
    })
    await altura(45)
    await s.act(() => s.geom.undoEdit())
    expect(s.hw.wpmlVersion).toBe('1.0.6')
    expect(s.hw.payloadTuning).toEqual({ L2: { effectiveFov: 50 } })
    expect(s.hw.custom.focalLength).toBe(21)
    expect(s.hw.batteryMin).toBe(17)
    // a altura é do modelo, mas já não é a dele; o resto volta
    expect(s.params).toMatchObject({ ...antes.config, altitude: 45 })
  })

  test('cada campo que o modelo mudou, mudado depois', async () => {
    const { antes } = await aplicado('area', { rthHeightM: 60 })
    await s.act(() => {
      s.geom.setSplitParam('maxAreaHa', 13)
      s.extra.setSafety((x) => ({ ...x, finishAction: 'gotoFirstWaypoint' }))
    })
    await s.act(() => s.extra.templates.undo())
    expect(s.geom.split.maxAreaHa).toBe(13)
    expect(s.extra.safety).toEqual({
      ...DE_ANTES,
      finishAction: 'gotoFirstWaypoint',
      rthHeightM: 60,
    })
    expect(pick(s.params, AREA_PARAMS)).toEqual(antes.config)
  })

  const M4 = { aircraftId: 'M400', payloadId: 'P1', rtk: true }
  /** Um modelo com outra aeronave, aplicado sobre um M3E. */
  const outraAeronave = async () => {
    await s.act(() => s.hw.setDrone(M4))
    await s.act(() => s.extra.templates.save('M400'))
    await s.act(() => s.hw.setDrone(M3E))
    expect(s.hw.wpmlVersion).toBe('1.0.2')
    await s.act(() => s.extra.templates.apply(s.extra.templates.list[0]))
    expect(s.hw).toMatchObject({ drone: M4, wpmlVersion: '1.0.6' })
  }

  test('a aeronave leva a versão do WPML, e as duas voltam juntas', async () => {
    await outraAeronave()
    await s.act(() => s.extra.templates.undo())
    expect(s.hw).toMatchObject({ drone: M3E, wpmlVersion: '1.0.2' })
    // escolhida uma versão depois, fica
    await outraAeronave()
    await s.act(() => s.hw.setWpmlVersion('1.0.3'))
    await s.act(() => s.extra.templates.undo())
    expect(s.hw).toMatchObject({ drone: M3E, wpmlVersion: '1.0.3' })
  })

  test('uma versão do WPML escolhida pelo piloto resiste a um modelo com outra aeronave', async () => {
    await s.act(() => s.hw.setDrone(M4))
    await s.act(() => s.extra.templates.save('M400'))
    await s.act(() => s.hw.setDrone(M3E))
    await s.act(() => s.hw.setWpmlVersion('1.0.3'))
    await s.act(() => s.extra.templates.apply(s.extra.templates.list[0]))
    expect(s.hw).toMatchObject({ drone: M4, wpmlVersion: '1.0.3', wpmlChosen: true })
    await s.act(() => s.extra.templates.undo())
    expect(s.hw).toMatchObject({ drone: M3E, wpmlVersion: '1.0.3', wpmlChosen: true })
  })

  test('ajustada pelo modelo, desfazer e refazer levam também o que se diz dela', async () => {
    await outraAeronave()
    expect(s.hw.wpmlChoice.from).toBe('1.0.2')
    await s.act(() => s.extra.templates.undo())
    expect(s.hw.wpmlChoice).toEqual({ version: '1.0.2', chosen: false, from: null })
    await s.act(() => s.extra.templates.redo())
    expect(s.hw.wpmlChoice).toEqual({ version: '1.0.6', chosen: false, from: '1.0.2' })
  })

  test('trocado o payload depois, ficam a aeronave de agora e o seu WPML', async () => {
    await outraAeronave()
    const l3 = { aircraftId: 'M400', payloadId: 'L3', rtk: true }
    await s.act(() => s.hw.setDrone(l3))
    await s.act(() => s.extra.templates.undo())
    expect(s.hw).toMatchObject({ drone: l3, wpmlVersion: '1.0.6' })
  })

  test('outro projecto aberto: o aviso do modelo aplicado não passa para ele', async () => {
    await aplicado('area', {})
    expect(s.extra.templates.applied.name).toBe('Modelo')
    await s.act(() => s.extra.setProjectEpoch(1))
    expect(s.extra.templates.applied).toBeNull()
    expect(s.extra.templates.canUndo).toBe(false)
  })
})

// um modelo que troca câmara por LiDAR, ou ao contrário, troca as sobreposições como à mão
describe('sobreposições, com um modelo de outro tipo de sensor', () => {
  const P1 = { aircraftId: 'M400', payloadId: 'P1', rtk: true }
  const L3 = { aircraftId: 'M400', payloadId: 'L3', rtk: true }
  const PAR = { P1: [85, 75], L3: [66, 44] }
  const par = (c) => [c.frontOverlap, c.sideOverlap]
  const escreve = ([frontOverlap, sideOverlap]) => ({ frontOverlap, sideOverlap })
  const corredor = () => s.extra.corridor.corridorConfig
  const estado = () => ({
    sensor: s.hw.drone.payloadId,
    area: par(s.params),
    corredor: par(corredor()),
    memoria: s.hw.overlapMemory,
  })
  /** Grava um modelo do modo com `dele`, e deixa a missão com o outro sensor. */
  const preparar = async (mode, dele, daqui, corridor) => {
    await s.act(() => s.hw.setDrone(dele))
    await s.act(() => s.extra.setMissionMode(mode))
    if (corridor)
      await s.act(() => s.extra.corridor.setCorridorConfig((c) => ({ ...c, ...corridor })))
    await s.act(() => expect(s.extra.templates.save('Outro')).toBe('saved'))
    await s.act(() => s.hw.setDrone(daqui))
    await s.act(() => s.hw.setOverlapMemory(null))
    await s.act(() => s.setParams((p) => ({ ...p, ...escreve(PAR[daqui.payloadId]) })))
  }
  const aplicar = () => s.act(() => s.extra.templates.apply(s.extra.templates.list[0]))

  test.each([
    ['corridor', L3, P1],
    ['corridor', P1, L3],
    ['face', P1, L3],
    ['orbit', P1, L3],
    ['circular', P1, L3],
    ['area', L3, P1],
  ])('modo %s, %o sobre %o: um Ctrl+Z e um Ctrl+Y', async (mode, dele, daqui) => {
    await preparar(mode, dele, daqui)
    const antes = estado()
    expect(antes.area).toEqual(PAR[daqui.payloadId])
    await aplicar()
    const com = estado()
    expect(com.sensor).toBe(dele.payloadId)
    // as do modelo, que na Área as traz, ou as omissões do sensor dele
    const dela = s.extra.templates.list[0].params
    expect(com.area).toEqual(dela ? par(dela) : dele === L3 ? [70, 50] : [80, 70])
    // e as de antes ficam guardadas
    const tipo = daqui === P1 ? 'camera' : 'lidar'
    expect(par(com.memoria[tipo].area)).toEqual(PAR[daqui.payloadId])
    await s.act(() => s.geom.undoEdit())
    expect(estado()).toEqual(antes)
    await s.act(() => s.geom.redoEdit())
    expect(estado()).toEqual(com)
    await s.act(() => s.geom.undoEdit())
    expect(estado()).toEqual(antes)
  })

  test('as do corredor vêm do modelo dele, e voltam as que lá estavam', async () => {
    await preparar('corridor', L3, P1, { ownParams: true, ...escreve([61, 33]) })
    await s.act(() =>
      s.extra.corridor.setCorridorConfig((c) => ({ ...c, ownParams: true, ...escreve([88, 66]) })),
    )
    const antes = estado()
    await aplicar()
    expect(estado().corredor).toEqual([61, 33])
    expect(par(s.hw.overlapMemory.camera.corridor)).toEqual([88, 66])
    await s.act(() => s.geom.undoEdit())
    expect(estado()).toEqual(antes)
  })

  test('um modelo de outro modo troca as do corredor, e desfaz-se com ele', async () => {
    await preparar('face', P1, L3)
    await s.act(() =>
      s.extra.corridor.setCorridorConfig((c) => ({ ...c, ownParams: true, ...escreve([64, 42]) })),
    )
    const antes = estado()
    await aplicar()
    expect(estado().corredor).toEqual([80, 70])
    const com = estado()
    await s.act(() => s.geom.undoEdit())
    expect(estado()).toEqual(antes)
    await s.act(() => s.geom.redoEdit())
    expect(estado()).toEqual(com)
  })

  test('do mesmo tipo de sensor, nada muda', async () => {
    await preparar('face', M3E, P1)
    const { area, corredor, memoria } = estado()
    await aplicar()
    expect(estado()).toEqual({ sensor: 'M3E_WIDE', area, corredor, memoria })
  })
})

describe('undoHardware', () => {
  const base = {
    drone: { aircraftId: 'M300RTK', payloadId: 'L2', rtk: false },
    custom: { focalLength: 8, fov: 60, droneEnumValue: null, enumsConfirmed: false },
    payloadTuning: { L2: { effectiveFov: 50 }, L1: { effectiveFov: 40 } },
    missionBattery: { aircraftId: 'M300RTK', batteryId: 'TB65', usefulMin: null },
    wpmlChoice: { version: '1.0.2', chosen: false, from: null },
  }
  const dado = {
    ...base,
    custom: { focalLength: 24, fov: 70, droneEnumValue: 60, enumsConfirmed: true },
    payloadTuning: { L1: { effectiveFov: 40 } },
  }

  test('sem mais nada mudado, volta tudo, com a afinação que o modelo tirou', () => {
    expect(undoHardware(dado, base, dado)).toEqual(base)
  })

  test('o suporte e o RTK mudados depois ficam; o payload afinado depois também', () => {
    const agora = {
      ...dado,
      drone: { ...dado.drone, rtk: true, payloadPositionIndex: 1 },
      payloadTuning: { L2: { effectiveFov: 33 } },
    }
    expect(undoHardware(agora, base, dado)).toMatchObject({
      drone: { rtk: true, payloadPositionIndex: 1 },
      payloadTuning: { L2: { effectiveFov: 33 } },
    })
  })

  test('o que o KMZ declara volta em conjunto, ou não volta', () => {
    const agora = { ...dado, custom: { ...dado.custom, droneEnumValue: 77 } }
    expect(undoHardware(agora, base, dado).custom).toEqual({
      focalLength: 8,
      fov: 60,
      droneEnumValue: 77,
      enumsConfirmed: true,
    })
  })
})

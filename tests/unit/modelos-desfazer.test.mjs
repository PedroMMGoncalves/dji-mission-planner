/**
 * Desfazer a aplicação de um modelo de missão, em cada modo e pelos hooks
 * verdadeiros (tests/lib/sessao.mjs): volta o que o modelo mudou, e só isso.
 * As alturas de regresso e de descolagem, que são do local, ficam como o
 * operador as pôs depois de aplicar.
 */
import { useEffect, useState } from 'react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { PAYLOADS, isGeophysical } from '../../src/data/drones.js'
import { useCircularMission } from '../../src/hooks/useCircularMission.js'
import { useCorridorMission } from '../../src/hooks/useCorridorMission.js'
import { useFaceMission } from '../../src/hooks/useFaceMission.js'
import { useLineEdits } from '../../src/hooks/useLineEdits.js'
import { useMissionTemplates } from '../../src/hooks/useMissionTemplates.js'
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
  })
  return { ...modes, templates, missionMode, setMissionMode, safety, setSafety }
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

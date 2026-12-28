/**
 * O botão «Exportar para o Pilot 2» escreve o que o painel conta: em vários
 * voos, um KMZ por voo. No circular escrevia a missão inteira num só ficheiro
 * (85 a 104 min) ao lado de «Voos 3».
 */
import { describe, expect, test } from 'vitest'
import { modeExportOf } from '../../src/app/modeExport.js'
import { blockExportParams, buildWaylinesWPML } from '../../src/utils/exporters.js'
import { orbitExportParams } from '../../src/mission/exportParams.js'
import { generateOrbitPlan, orbitLevelsToBlocks } from '../../src/utils/orbit.js'
import { pitchFieldRange, clampGimbalPitch } from '../../src/mission/gimbal.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { INSPECT_RULES } from '../../src/mission/projectFields.js'
import { normalizeFaceConfig } from '../../src/utils/faceMode.js'

const t = (k, v) => (v ? `${k}:${JSON.stringify(v)}` : k)
const wps = (n) => Array.from({ length: n }, (_, i) => [-7.2 + i * 1e-4, 40.4, 100])

const botao = (missionMode, { circular = {}, corridor = {}, statsOps = {} } = {}) =>
  modeExportOf({
    t,
    missionMode,
    orbit: { orbitPlan: { stats: {} }, handleExportOrbitSingle: () => 'orbita' },
    face: { facePlan: { stats: {} }, handleExportFace: () => 'face' },
    corridorOnTerrain: {
      corridorRoute: { stats: {} },
      handleExportCorridor: () => 'corredor',
      corridorExportKind: 'kmz',
      ...corridor,
    },
    area: { handleExportKMZ: () => 'area', canExportKMZ: true, exportKind: 'kmz' },
    circular: {
      circularPlan: { stats: {} },
      circularExportKind: 'kmz',
      handleExportCircular: () => 'principal',
      ...circular,
    },
    ops: { statsOps },
    routeView: {},
    preflightState: { exportBlocked: false },
  })

describe('o botão principal sai com os voos do painel', () => {
  test('circular em 3 voos: o ZIP deles, com o número e o nome do ficheiro', () => {
    const b = botao('circular', {
      statsOps: { flights: 3 },
      circular: {
        circularBlocks: [{}, {}, {}],
        circularExportKind: 'zip',
        circularZipName: 'x_circular_n9_blocos.zip',
      },
    })
    expect(b.modeExport()).toBe('principal')
    expect(b.modeExportLabel).toContain('"n":3')
    expect(b.modeExportTitle).toContain('x_circular_n9_blocos.zip')
  })

  test('num só voo, o KMZ', () => {
    const b = botao('circular', { statsOps: { flights: 1 }, circular: { circularBlocks: [{}] } })
    expect(b.modeExportLabel).toContain('"n":1')
    expect(b.modeExportTitle).toBe('app.exportWpmlTitle')
  })

  test('corredor em 2 voos: a dica diz o ZIP que sai', () => {
    const b = botao('corridor', {
      statsOps: { flights: 2 },
      corridor: {
        corridorRoute: { stats: {}, flights: [{}, {}] },
        corridorExportKind: 'zip',
        corridorZipName: 'x_corridor_voos.zip',
      },
    })
    expect(b.modeExportLabel).toContain('"n":2')
    expect(b.modeExportTitle).toContain('x_corridor_voos.zip')
  })

  test('face e órbita acima do tempo útil: o rótulo não diz um voo que não cabe', () => {
    for (const modo of ['face', 'orbit'])
      expect(botao(modo, { statsOps: { flights: 1, longestFrac: 2 } }).modeExportLabel, modo).toBe(
        'app.exportMission',
      )
  })
})

const plano = (n, flightTimeS) => ({
  waypoints: wps(n),
  stats: { flightTimeS, pathLengthM: 1000, photoCount: n },
})
const ctx = { batteryMin: 35, reservePct: 0, vlosM: 500, circularSpeed: 8, corridorSpeed: 8 }
const item = (items, re) => items.find((i) => re.test(i.code))

describe('o preflight conta por ficheiro', () => {
  test('circular em voos que cabem: nem bateria nem waypoints da missão inteira', () => {
    const blocos = [0, 1, 2].map(() => ({ timeS: 2000, transitS: 60, waypoints: wps(1400) }))
    const s = { ...ctx, circularPlan: plano(4200, 6000) }
    const antes = preflightFor('circular', s)
    expect(item(antes, /^battery/).params.min).toBe(100)
    expect(item(antes, /^waypoints-many/).params.n).toBe(4200)
    const depois = preflightFor('circular', { ...s, circularBlocks: blocos })
    expect(item(depois, /^battery/)).toBeUndefined()
    expect(item(depois, /^waypoints-many/)).toBeUndefined()
  })

  test('um círculo que não cabe numa bateria avisa, com a deslocação', () => {
    const blocos = [
      { timeS: 2100, transitS: 120, waypoints: wps(9) },
      { timeS: 900, transitS: 0, waypoints: wps(9) },
    ]
    const items = preflightFor('circular', {
      ...ctx,
      circularPlan: plano(18, 3000),
      circularBlocks: blocos,
    })
    expect(item(items, /^battery/)).toMatchObject({ code: 'battery-circular', params: { min: 37 } })
  })

  test('a face e a órbita não aconselham uma divisão que não têm', () => {
    const face = preflightFor('face', { ...ctx, facePlan: plano(50, 5340) })
    expect(item(face, /^battery/).code).toBe('battery-face')
    const orbita = preflightFor('orbit', { ...ctx, orbitPlan: plano(50, 5340) })
    expect(item(orbita, /^battery/).code).toBe('battery-orbit')
    const corredor = preflightFor('corridor', { ...ctx, corridorPlan: plano(50, 5340) })
    expect(item(corredor, /^battery/).code).toBe('battery')
  })

  test('a subida da órbita não fala da tolerância do terreno', () => {
    const route = { duplicates: [], longSegments: [], climb: [{ at: 1, dh: 5, rateMS: 9 }] }
    expect(
      item(preflightFor('orbit', { ...ctx, orbitPlan: plano(5, 60), route }), /climb/).code,
    ).toBe('route-climb-rate-orbit')
    expect(
      item(preflightFor('face', { ...ctx, facePlan: plano(5, 60), route }), /climb/).code,
    ).toBe('route-climb-rate-face')
    expect(
      item(preflightFor('corridor', { ...ctx, corridorPlan: plano(5, 60), route }), /climb/).code,
    ).toBe('route-climb-rate')
  })
})

describe('órbita: um KMZ por nível', () => {
  test('cada ficheiro começa na inclinação do seu nível, sem passar pela do primeiro', () => {
    const plan = generateOrbitPlan([-7.2, 40.4], {
      sensor: { sensorWidth: 35.9, sensorHeight: 24, focalLength: 35, imageWidth: 8192 },
      radiusM: 30,
      levels: [15, 30, 45],
    })
    const params = orbitExportParams({
      missionName: 'o',
      plan,
      speed: 3,
      wpml: {
        droneEnumValue: 103,
        droneSubEnumValue: 0,
        payloadEnumValue: 50,
        payloadSubEnumValue: 1,
        payloadPositionIndex: 0,
      },
      sensorType: 'camera',
    })
    const niveis = plan.perLevel.map((l) => l.gimbalPitch)
    expect(new Set(niveis).size).toBe(3)
    const porFicheiro = orbitLevelsToBlocks(plan).map((b) =>
      [
        ...buildWaylinesWPML(blockExportParams(params, b)).matchAll(
          /<wpml:gimbalPitchRotateAngle>([^<]+)</g,
        ),
      ].map((m) => Number(m[1])),
    )
    expect(porFicheiro).toEqual(niveis.map((p) => [p]))
  })
})

describe('a inclinação escrita à mão pára no alcance do gimbal', () => {
  test('P1: −120° a +30°, na face e na inspecção; um projecto guarda-as', () => {
    const p1 = pitchFieldRange({ min: -120, max: 30 })
    expect([clampGimbalPitch(-130, p1), clampGimbalPitch(28, p1)]).toEqual([-120, 28])
    expect(INSPECT_RULES.gimbalPitch.ok(-110)).toBe(true)
    expect(normalizeFaceConfig({ gimbalPitch: -110 }).gimbalPitch).toBe(-110)
  })
  test('sem alcance conhecido, −90° a +30°', () => {
    expect(pitchFieldRange(null)).toEqual({ min: -90, max: 30 })
  })
})

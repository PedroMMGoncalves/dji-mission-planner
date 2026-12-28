import { describe, expect, test } from 'vitest'
import { PAYLOADS, lidarAcquisition } from '../../src/data/drones.js'
import { planSpec } from '../../src/mission/planSpec.js'

// O que o relatório, a ficha e a checklist dizem é o que o ficheiro leva.
const camera = { sensor: { type: 'camera' }, speed: 10 }
const pegada = { across: 100, along: 50 }

describe('fotografia', () => {
  test('por distância, a sobreposição é a do intervalo cortado à décima', () => {
    const s = planSpec({
      ...camera,
      params: {
        altitude: 100,
        frontOverlap: 80,
        gimbalPitch: -90,
        crosshatch: true,
        includeNadir: true,
      },
      spacingM: 30,
      footprint: pegada,
      trigger: { intervalM: 10.09 },
      gsdCm: 1.2,
      terrainFollow: { enabled: true, tolerance: 5 },
    })
    expect(s).toMatchObject({
      kind: 'photo',
      followM: 5,
      sidePct: 70,
      gsdCm: 1.2,
      gimbalDeg: -90,
      crosshatch: true,
      nadirPass: true,
      trigger: { mode: 'distance', stepM: 10, seconds: null },
    })
    expect(s.frontPct).toBeCloseTo(80, 6)
  })
  test('por tempo, o passo é o dos segundos do ficheiro; por waypoint, o pedido', () => {
    const de = (params, trigger) =>
      planSpec({ ...camera, params: { altitude: 100, ...params }, footprint: pegada, trigger })
    expect(de({ triggerMode: 'time' }, { intervalM: 21, seconds: 2 }).trigger).toEqual({
      mode: 'time',
      stepM: 20,
      seconds: 2,
    })
    expect(de({ triggerMode: 'time' }, { intervalM: 21.9 }).trigger.seconds).toBe(2.1)
    expect(de({ triggerMode: 'waypoint' }, { intervalM: 12.34 }).trigger.stepM).toBe(12.34)
  })
  test('sem intervalo nem pegada, as sobreposições pedidas ou nada', () => {
    const s = planSpec({ ...camera, params: { altitude: 100, frontOverlap: 80, sideOverlap: 70 } })
    expect(s).toMatchObject({
      frontPct: 80,
      sidePct: 70,
      trigger: null,
      gsdCm: null,
      followM: null,
    })
    expect(planSpec({ ...camera, params: { altitude: 100 } })).toMatchObject({
      frontPct: null,
      sidePct: null,
      gimbalDeg: null,
    })
    expect(planSpec({ ...camera, params: {}, trigger: { intervalM: 0 } }).trigger).toBeNull()
  })
})

describe('magnetómetro', () => {
  const mag = (params, mais = {}) =>
    planSpec({
      sensor: { type: 'magnetometer' },
      params: { altitude: 15, ...params },
      speed: 8,
      spacingM: 50,
      ...mais,
    })
  test('controlo, sobreposição, amostragem e corte, sem nada de câmara', () => {
    const s = mag(
      {
        tieLine: true,
        tieEveryM: 300,
        magOverlapLines: 1.7,
        magCutS: 2,
        overshoot: 16,
        bufferM: 5,
      },
      { payload: { sampleHz: 200 }, terrainFollow: { enabled: true, tolerance: 2 } },
    )
    expect(s).toMatchObject({
      kind: 'lines',
      sampleM: 0.04,
      controlEveryM: 300,
      overlapLines: 1,
      cutS: 2,
      overshootM: 16,
      marginM: 5,
      calibration: null,
      calibrationOff: true,
    })
    expect(s.followM).toBeGreaterThan(0)
    expect(s.followM).toBeLessThanOrEqual(2)
    expect(s).not.toHaveProperty('gsdCm')
  })
  test('o que está desligado sai a nulo', () => {
    expect(mag({})).toMatchObject({
      followM: null,
      sampleHz: null,
      sampleM: null,
      controlEveryM: null,
      overlapLines: 0,
      cutS: 0,
      overshootM: 0,
      marginM: null,
    })
  })
})

describe('LiDAR', () => {
  test('a L3 leva a aquisição e as fotos como o ficheiro as escreve', () => {
    const l3 = PAYLOADS.L3
    const acquisition = lidarAcquisition(l3, {})
    const s = planSpec({
      sensor: { ...l3, type: 'lidar' },
      acquisition,
      params: { altitude: 100, frontOverlap: 80 },
      speed: 10,
      spacingM: 60,
      footprint: { across: 120, along: null },
    })
    expect(s).toMatchObject({ kind: 'lidar', sidePct: 50 })
    expect(s.acquisition).toMatchObject({
      rateKhz: acquisition.rateKhz,
      returns: acquisition.returns,
    })
    expect(s.acquisition.photoEveryS).toBeGreaterThan(0)
  })
  test('um LiDAR sem nuvem de pontos no ficheiro não a declara', () => {
    const s = planSpec({
      sensor: { type: 'lidar' },
      params: { altitude: 80, sideOverlap: 40 },
      speed: 5,
    })
    expect(s).toMatchObject({ kind: 'lidar', sidePct: 40, acquisition: null })
  })
})

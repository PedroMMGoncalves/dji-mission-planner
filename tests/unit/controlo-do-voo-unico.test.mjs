/**
 * As linhas de controlo quando o voo não diz onde começam: em «Voo único» com base, a
 * seguir ao voo de calibração, e na divisão por área, onde vão nos últimos voos. O
 * preflight não diz que faltam, e a altura nos cruzamentos verifica-se como sem base.
 */
import { describe, expect, test } from 'vitest'
import { magnetometerInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea, preflightPlan } from '../../src/mission/preflight.js'
import { magMaxSpacingM } from '../../src/mission/magnetometer.js'
import { em, paraM, rect } from '../lib/limiares.mjs'

/** Uma encosta para norte, com um buraco de 60 m sem dados: ali as linhas e o controlo divergem. */
const RELEVO = {
  bbox: [-10, 38, -8, 39.5],
  resolutionM: 10,
  elevationAt: (lon, lat) => {
    const [x, y] = paraM([lon, lat])
    return Math.hypot(x - 500, y - 300) < 60 ? null : 100 + 0.25 * y
  },
}
const missao = (mode, bases, params = {}) =>
  planMissionFromProject(
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      ring: rect(0, 0, 1000, 800),
      bases,
      battery: { usefulMin: 90 },
      split: { mode, maxAreaHa: 20 },
      terrainFollow: { enabled: true, tolerance: 5 },
      params: {
        ...{ altitude: 20, manualSpacing: 40, speed: 15, angle: 90, magControlEvery: 5 },
        ...{ magCalibration: true, magCalPlaced: true },
        ...{ magCalLon: em(-200, 0)[0], magCalLat: em(0, 400)[1] },
        ...params,
      },
    },
    { terrain: RELEVO },
  )
const ler = (m, mode) =>
  magnetometerInput({
    ...{ sensorType: m.sensor.type, params: m.params, speed: m.speed, spacingM: m.spacingM },
    ...{ plan: m.planOk, blocks: m.blocks, terrainResult: m.terrainResult, toleranceM: 5 },
    ...{ ring: m.ring, splitMode: mode },
  })
const BASES = [{ id: 'a', label: 'A', point: em(-100, 0), radiusM: 60 }]
const LONGE = { id: 'b', label: 'B', point: em(500, 900), radiusM: 60 }

describe('«Voo único» com base e voo de calibração', () => {
  const sem = missao('none', [])
  const com = missao('none', BASES)

  test('o voo das linhas leva o controlo: não se diz que lhe falta', () => {
    expect(com.blocks).toHaveLength(2)
    expect(com.blocks[1].lines.length).toBe(com.planOk.lines.length - com.planOk.calLines)
    expect(ler(com, 'none').bareFlights).toEqual([])
    // sem linhas de controlo no plano o aviso é outro (mag-no-control)
    expect(ler(missao('none', BASES, { magControlEvery: 0 }), 'none').bareFlights).toEqual([])
  })

  test('a altura nos cruzamentos é a mesma com base e sem ela', () => {
    const [a, b] = [ler(sem, 'none').crossingHeights, ler(com, 'none').crossingHeights]
    expect(a.n).toBeGreaterThan(0)
    expect(b.total).toBe(a.total)
    expect(b.n).toBeGreaterThan(0)
    expect(b.maxM).toBeCloseTo(a.maxM, 0)
  })
})

describe('divisão por área: o controlo num voo, as linhas noutros', () => {
  test('conta todos os cruzamentos, também com voos de bases a cotas diferentes', () => {
    const inteira = ler(missao('none', []), 'none').crossingHeights
    const uma = ler(missao('area', []), 'area').crossingHeights
    expect(uma.total).toBe(inteira.total)
    expect(uma.maxM).toBeCloseTo(inteira.maxM, 0)
    const m = missao('area', [...BASES, LONGE])
    const cotas = new Set(m.terrainResult.blocks3.map((b) => Math.round(b.refElev)))
    expect(cotas.size).toBeGreaterThan(1)
    const duas = ler(m, 'area').crossingHeights
    expect(duas.total).toBe(inteira.total)
    // sem somar a cota de cada base, a diferença entre elas contava como de altura
    expect(Math.abs(duas.maxM - inteira.maxM)).toBeLessThan(10)
  })
})

describe('o máximo que a frase diz é o que o botão põe', () => {
  const ctx = (objective, altitudeM, spacingM) => ({
    plan: { waypoints: [[-8, 39, 30]], stats: {}, lines: [] },
    magnetometer: { objective, altitudeM, spacingM, controlEvery: 5 },
  })
  const aviso = (...a) =>
    preflightArea(ctx(...a)).find((i) => /^mag-(objective|reid-over)/.test(i.code))
  test.each([
    ['modelling', 33.3, 16.6],
    ['modelling', 61.7, 30.8],
    ['modelling', 25.5, 12.7],
    ['derivatives', 33.35, 33.3],
    ['map', 33.33, 66.6],
  ])('%s a %f m: %f m', (objective, altitudeM, max) => {
    expect(magMaxSpacingM({ objective, altitudeM })).toBe(max)
    expect(aviso(objective, altitudeM, 100).params.max).toBe(max)
    // e escrito à mão, tira o aviso
    expect(aviso(objective, altitudeM, max)).toBeUndefined()
  })
})

test('uma rota só: a deslocação baixa é a do voo 1, e não a de um voo sem nome', () => {
  const t = { minM: 7, outHeightM: 120, backHeightM: 120, at: { leg: 'out' } }
  const items = preflightPlan({
    ...{ mode: 'corridor', plan: { waypoints: [[-8, 39, 30]], stats: {} }, transitClearance: t },
  })
  expect(items.find((i) => i.code === 'transit-low').params.flight).toBe('1')
})

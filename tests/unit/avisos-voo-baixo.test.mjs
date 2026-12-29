/**
 * O magnetómetro voa a 10–15 m por norma, a seguir o terreno. O aviso de folga abaixo de
 * 15 m saía sempre, e mandava ligar «Seguir o terreno» com ele já ligado; o da altura
 * relativa saía uma vez por voo, sem dizer de qual.
 */
import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import DICT, { translate } from '../../src/i18n.jsx'
import { flightNames } from '../../src/i18n/format.js'
import { checkStepM, routeClearance } from '../../src/mission/clearance.js'
import { magClearanceFloorM, magToleranceM } from '../../src/mission/magHeights.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { planTerrainFollow } from '../../src/mission/terrainFollow.js'
import { M_PER_DEG_LAT } from '../../src/utils/units.js'
import { P, RELIEF, mission, rect } from '../lib/missao-com-zonas.mjs'

const BASE = { plan: { waypoints: [P([0, 0]), P([100, 0])], stats: { flightTimeS: 60 } } }
const low = (over) =>
  preflightArea({ ...BASE, terrainFollow: { enabled: true }, ...over }).filter((i) =>
    i.code.startsWith('clearance-low'),
  )
const mag = (altitudeM, asked = 5) => {
  const toleranceM = magToleranceM(asked, { altitudeM, spacingM: 30 })
  return { altitudeM, toleranceM: toleranceM < asked ? toleranceM : null, toleranceAskedM: asked }
}

describe('folga ao solo de um voo baixo', () => {
  test('o magnetómetro que segue o terreno só avisa abaixo do que pediu', () => {
    expect(low({ magnetometer: mag(15), clearance: { minM: 13.9 } })).toEqual([])
    expect(low({ magnetometer: mag(10), clearance: { minM: 9 } })).toEqual([])
    expect(low({ magnetometer: mag(15), clearance: { minM: 11 } })).toEqual([
      { level: 'warn', code: 'clearance-low-mag', params: { m: 11, h: 15, tol: 1 } },
    ])
    // alto, o limite é o de sempre
    expect(low({ magnetometer: mag(60), clearance: { minM: 16 } })).toEqual([])
    expect(low({ magnetometer: mag(60), clearance: { minM: 14 } })).toHaveLength(1)
  })

  test('a entrar no terreno bloqueia na mesma', () => {
    const items = preflightArea({ ...BASE, magnetometer: mag(12), clearance: { minM: -1 } })
    expect(items.find((i) => i.code === 'terrain-collision').level).toBe('block')
  })

  test('«Seguir o terreno» só se aconselha desligado', () => {
    const code = (o) => low({ clearance: { minM: 12 }, ...o })[0].code
    expect(code({ terrainFollow: { enabled: false } })).toBe('clearance-low')
    expect(code({ magnetometer: mag(12), terrainFollow: { enabled: false } })).toBe('clearance-low')
    expect(code({})).toBe('clearance-low-follow')
    for (const lang of ['pt', 'en'])
      for (const c of ['clearance-low-follow', 'clearance-low-mag'])
        expect(DICT[`preflight.${c}`][lang]).not.toMatch(/ligue|turn on/)
  })

  test('nas rotas que se exportam, de 10 a 15 m, não há aviso', () => {
    fc.assert(
      fc.property(fc.integer({ min: 10, max: 15 }), fc.constantFrom(20, 30, 50), (h, spacing) => {
        const { m } = mission({
          area: rect(0, 0, 500, 400),
          params: { altitude: h, manualSpacing: spacing },
        })
        const { minM } = routeClearance(m.terrainResult.waypoints, {
          elevationAt: RELIEF.elevationAt,
          refElev: m.terrainResult.refElev,
          stepM: checkStepM(RELIEF.resolutionM),
        })
        const toleranceM = magToleranceM(5, { altitudeM: h, spacingM: spacing })
        expect(minM).toBeGreaterThanOrEqual(magClearanceFloorM({ altitudeM: h, toleranceM }))
      }),
      { numRuns: 12 },
    )
  })
})

describe('altura relativa mínima', () => {
  const kx = M_PER_DEG_LAT * Math.cos((38 * Math.PI) / 180)
  const flat = (at) => ({ elevationAt: (lon) => at((lon + 8) * kx), resolutionM: 10 })
  const line = (id, x) => ({ id, lines: [[P([x, 0]), P([x, 300])]], waypoints: [] })
  const blocks = [line(1, 0), line(2, 500), line(3, 1000)]
  const plan = { lines: blocks.flatMap((b) => b.lines), waypoints: [] }
  const lowOf = (o, relief = () => 100) =>
    planTerrainFollow(flat(relief), plan, {
      blocks,
      refElev: 100,
      agl: 60,
      blockRefs: [100, 100, 100],
      ...o,
    }).warnings.filter((w) => w.code.startsWith('tf.min-relative'))

  test('um só aviso, com os voos e o pior deles', () => {
    const [w, ...rest] = lowOf({ blockRefs: [100, 145, 150] })
    expect(rest).toEqual([])
    expect(w).toMatchObject({
      code: 'tf.min-relative-flights',
      params: { min: '10.0', rec: 20, flights: [2, 3] },
    })
  })

  test('a cota comum, de que nenhum voo descola, não dá aviso', () => {
    // o terceiro voo está 50 m abaixo do primeiro, e descola de lá
    expect(lowOf({ blockRefs: [100, 100, 50] }, (x) => (x > 900 ? 50 : 100))).toEqual([])
  })

  test('com o magnetómetro a 15 m em terreno plano não avisa; mais baixo do que isso, sim', () => {
    const o = { agl: 15, toleranceM: 1, disc: true }
    expect(lowOf(o)).toEqual([])
    expect(lowOf({ ...o, blockRefs: [100, 100, 108] })[0].params).toMatchObject({
      min: '7.0',
      rec: 14,
      flights: [3],
    })
    // outra câmara, à mesma altura, continua a ter os 20 m
    expect(lowOf({ ...o, disc: false })[0].params.flights).toEqual([1, 2, 3])
  })

  test('os nomes dos voos cabem na frase', () => {
    const t = (k, v) => translate('pt', k, v)
    expect(flightNames(t, ['A-1'])).toBe('voo A-1')
    expect(flightNames(t, ['A-1', 'B-2'])).toBe('voos A-1, B-2')
    const all = Array.from({ length: 9 }, (_, i) => `A-${i + 1}`)
    expect(flightNames(t, all)).toBe('voos A-1, A-2, A-3, A-4, A-5 e mais 4')
  })
})

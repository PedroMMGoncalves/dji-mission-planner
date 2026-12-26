/**
 * O raio proposto quando há círculos a mais (#169, suggestCircleRadius em
 * src/utils/circular.js): é o menor múltiplo do passo do campo que dá um
 * plano, aplicado dá mesmo um plano, e quando nenhum serve diz porquê.
 */
import { describe, expect, test } from 'vitest'
import * as fc from 'fast-check'
import { DEFAULT_CUSTOM_SENSOR, PAYLOADS } from '../../src/data/drones.js'
import {
  MAX_CIRCLES,
  MAX_RADIUS_M,
  MIN_RADIUS_M,
  RADIUS_STEP_M,
  circleStepM,
  circularGrid,
  generateCircularPlan,
  suggestCircleRadius,
} from '../../src/utils/circular.js'
import { rectangleFromAnchor, resolveSensor } from '../../src/utils/geo.js'

const centre = [-8, 39.5]
const sensor = resolveSensor(PAYLOADS.P1, DEFAULT_CUSTOM_SENSOR)
const opts = (extra) => ({
  sensor,
  overlapPct: 50,
  altitude: 60,
  gimbalPitch: -45,
  frontOverlapPct: 80,
  speed: 8,
  ...extra,
})

describe('suggestCircleRadius', () => {
  test('46 ha com o raio de 30 m: 552 círculos; o raio proposto dá um plano', () => {
    const area = rectangleFromAnchor(centre, 710, 650, 0)
    expect(generateCircularPlan(area, opts({ radiusM: 30 }))).toMatchObject({
      error: 'too-many-circles',
    })
    const s = suggestCircleRadius(area, opts())
    expect(s.error).toBeNull()
    const plan = generateCircularPlan(area, opts({ radiusM: s.radiusM }))
    expect(plan.error).toBeUndefined()
    expect(plan.stats.circleCount).toBe(s.circleCount)
    expect(s.stepM).toBe(circleStepM(s.radiusM, 50))
    // um passo abaixo já não cabe
    expect(generateCircularPlan(area, opts({ radiusM: s.radiusM - RADIUS_STEP_M })).error).toBe(
      'too-many-circles',
    )
  })

  test('em qualquer área: o menor da procura directa, no intervalo e no passo do campo', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 100, max: 6000 }),
        fc.integer({ min: 100, max: 6000 }),
        fc.integer({ min: 0, max: 90 }),
        fc.option(fc.integer({ min: 0, max: 179 })),
        (l, w, overlapPct, angleDeg) => {
          const area = rectangleFromAnchor(centre, l, w, 20)
          let menor = null
          for (let r = MIN_RADIUS_M; r <= MAX_RADIUS_M && menor == null; r += RADIUS_STEP_M)
            if (!circularGrid(area, { radiusM: r, overlapPct, angleDeg }).error) menor = r
          // sem câmara, para o plano sair depressa: os círculos são os mesmos
          const s = suggestCircleRadius(area, opts({ sensor: null, overlapPct, angleDeg }))
          expect(s.radiusM).toBe(menor)
          if (menor == null) expect(s.error).toBe('too-many-circles')
          else expect(s.circleCount).toBeLessThanOrEqual(MAX_CIRCLES)
        },
      ),
      { numRuns: 25 },
    )
  })

  test('nem o maior raio cabe: sem raio, e diz porquê', () => {
    const enorme = rectangleFromAnchor(centre, 9000, 9000, 0)
    expect(suggestCircleRadius(enorme, opts({ overlapPct: 90 }))).toEqual({
      radiusM: null,
      circleCount: null,
      stepM: null,
      error: 'too-many-circles',
    })
  })

  test('um raio que cabe mas não dá plano não se propõe: o outro erro fica dito', () => {
    const area = rectangleFromAnchor(centre, 2000, 1500, 0)
    const grandeAngular = resolveSensor(PAYLOADS.M3E_WIDE, DEFAULT_CUSTOM_SENSOR)
    const s = suggestCircleRadius(area, opts({ sensor: grandeAngular, gimbalPitch: -20 }))
    expect(s).toMatchObject({ radiusM: null, error: 'pitch-too-shallow' })
    expect(suggestCircleRadius(null, opts()).error).toBe('invalid-area')
  })

  test('depressa o bastante para se escrever ao lado (sobreposição, altura)', () => {
    // o pior caso: 400 círculos com o máximo de pontos
    const area = rectangleFromAnchor(centre, 2000, 1500, 0)
    const pior = opts({ frontOverlapPct: 95 })
    suggestCircleRadius(area, pior)
    const t0 = performance.now()
    for (let i = 0; i < 5; i += 1) suggestCircleRadius(area, pior)
    const ms = (performance.now() - t0) / 5
    expect(ms).toBeLessThan(1000)
  })
})

import { expect, it } from 'vitest'
import { composeCellPlans, generateFlightPlan } from '../../src/utils/geo/flightPlan.js'
import { marginAreaHa } from '../../src/mission/marginArea.js'
import { toLL } from '../e2e/fixtures.mjs'

// U6 da ronda de testes: com margem, a «Área» continuava a ser a desenhada, sem o dizer.
const box = (x0, y0, x1, y1) =>
  [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ].map(([x, y]) => toLL(x, y))
const opts = (mais) => ({ spacingM: 50, angleDeg: 90, photoIntervalM: 0, speed: 10, ...mais })

it('sem margem não há segunda área', () => {
  expect(marginAreaHa(generateFlightPlan(box(0, 0, 400, 400), opts()))).toBeNull()
  expect(marginAreaHa(null)).toBeNull()
})

it('com margem, a área que as linhas cobrem, ao lado da desenhada', () => {
  const plan = generateFlightPlan(box(0, 0, 400, 400), opts({ bufferM: 20 }))
  expect(plan.stats.areaHa).toBeCloseTo(16, 0)
  // 440 × 440 m, com os cantos redondos
  expect(marginAreaHa(plan)).toBeGreaterThan(19.2)
  expect(marginAreaHa(plan)).toBeLessThan(19.45)
})

it('com células, o chão onde duas margens se cruzam conta uma vez', () => {
  const cells = [box(0, 0, 400, 400), box(400, 0, 800, 400)]
  const plan = composeCellPlans(
    box(0, 0, 800, 400),
    cells.map((c) => generateFlightPlan(c, opts({ bufferM: 20 }))),
  )
  const soma = plan.stats.bufferedAreaHa
  // 840 × 440 m = 36,96 ha; a soma das duas é 38,7
  expect(soma).toBeGreaterThan(38)
  expect(marginAreaHa(plan)).toBeGreaterThan(36.6)
  expect(marginAreaHa(plan)).toBeLessThan(37.1)
})

it('uma reunião que falha não dá número', () => {
  const plan = { stats: { areaHa: 1, bufferedAreaHa: 2 }, cellPlans: [{ area: null }, {}] }
  expect(marginAreaHa(plan)).toBeNull()
})

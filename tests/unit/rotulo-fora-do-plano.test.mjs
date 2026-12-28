/** O rótulo «fora do plano» não fica debaixo da pega de mover a área nem dos números das zonas. */
import * as turf from '@turf/turf'
import { expect, test } from 'vitest'
import { lostLabelAt } from '../../src/mission/lostLabel.js'
import { em, paraM, rect } from '../lib/limiares.mjs'

test('afasta-se das pegas e dos números, e fica dentro do pedaço', () => {
  const ring = rect(0, 0, 400, 200)
  const rings = [[...ring, ring[0]]]
  const centro = em(200, 100)
  const longe = (p, q) => Math.hypot(...paraM(p).map((v, i) => v - paraM(q)[i]))
  const p = lostLabelAt(rings, centro, [centro, em(300, 100)])
  expect(turf.booleanPointInPolygon(p, turf.polygon(rings))).toBe(true)
  expect(longe(p, centro)).toBeGreaterThan(60)
  expect(longe(p, em(300, 100))).toBeGreaterThan(60)
  // sem nada a evitar no pedaço, fica a meio
  expect(longe(lostLabelAt(rings, em(10, 10), [em(2000, 0)]), centro)).toBeLessThan(120)
})

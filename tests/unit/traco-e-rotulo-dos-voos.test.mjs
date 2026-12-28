import { describe, expect, test } from 'vitest'
import { flightLabelPoints, flightPatterns } from '../../src/mission/flightStyle.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

// Os voos distinguem-se sem ser só pela cor, e o rótulo foge do que o tapa.
const P = (x, y) => [-8 + x / metersPerDegLon(38), 38 + y / M_PER_DEG_LAT]
const m = (p, q) => Math.hypot((p[0] - q[0]) * metersPerDegLon(38), (p[1] - q[1]) * M_PER_DEG_LAT)
const linhas = (x0, n = 7) =>
  Array.from({ length: n }, (_, i) => [P(x0 + 50 * i, 0), P(x0 + 50 * i, 600)])

describe('traço', () => {
  test('voos seguidos com a cor da mesma base têm traços diferentes, pela ordem de voo', () => {
    const by = {
      1: { color: '#a', flight: 3 },
      2: { color: '#a', flight: 1 },
      3: { color: '#a', flight: 2 },
      4: { color: '#b', flight: 4 },
    }
    const p = flightPatterns([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }], by)
    expect([2, 3, 1, 4].map((id) => p.get(id))).toEqual([0, 1, 2, 0])
  })
  test('sem bases, a cor repete-se ao nono voo, e o traço muda', () => {
    const p = flightPatterns(Array.from({ length: 9 }, (_, i) => ({ id: i + 1 })))
    expect(p.get(1)).toBe(0)
    expect(p.get(9)).toBe(1)
    expect(flightPatterns(null).size).toBe(0)
  })
})

describe('rótulo', () => {
  test('sem nada ao pé, no meio das linhas do voo', () => {
    const p = flightLabelPoints([{ id: 1, lines: linhas(0) }]).get(1)
    expect(m(p, P(150, 300))).toBeLessThan(1)
  })
  test('com a base no meio, noutro ponto das linhas dele', () => {
    const base = P(150, 300)
    const p = flightLabelPoints([{ id: 1, lines: linhas(0) }], [base]).get(1)
    expect(m(p, base)).toBeGreaterThan(60)
  })
  test('dois voos sobre o mesmo chão não põem os rótulos um em cima do outro', () => {
    const q = flightLabelPoints([
      { id: 1, lines: linhas(0) },
      { id: 2, lines: linhas(0) },
    ])
    expect(m(q.get(1), q.get(2))).toBeGreaterThan(60)
  })
  test('fica nas linhas do levantamento, e não nas de controlo; um voo sem linhas não o tem', () => {
    const controlo = [P(-400, 300), P(400, 300)]
    const q = flightLabelPoints([
      { id: 1, lines: [...linhas(0), controlo], controlFrom: 7 },
      { id: 2, lines: [] },
      { id: 3, lines: [controlo], controlFrom: 0 },
    ])
    expect(m(q.get(1), P(150, 300))).toBeLessThan(1)
    expect(q.has(2)).toBe(false)
    // só tem linhas de controlo: fica nelas
    expect(q.get(3)[1]).toBeCloseTo(P(0, 300)[1], 9)
  })
  test('sem voos, nada', () => expect(flightLabelPoints(null).size).toBe(0))
})

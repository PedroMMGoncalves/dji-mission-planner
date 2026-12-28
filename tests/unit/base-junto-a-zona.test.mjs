/**
 * O que se diz de uma base que não serve: perto de mais de uma zona, só se o estiver; sem
 * saída a essa distância, quando está numa reentrância de boca estreita. Uma base a 119 m
 * da zona, dentro de um C com 21 m de boca, dizia-se «a menos dos 10 m pedidos».
 */
import { describe, expect, test } from 'vitest'
import { closest, mission, P, rect } from '../lib/missao-com-zonas.mjs'

const AREA = rect(0, 0, 500, 400)
// um C a abrir para poente, com a boca de 21 m; a base a 119,6 m das paredes
const C = [
  [-420, 60],
  [-120, 60],
  [-120, 340],
  [-420, 340],
  [-420, 211],
  [-400, 211],
  [-400, 320],
  [-140, 320],
  [-140, 80],
  [-400, 80],
  [-400, 190],
  [-420, 190],
]
const voa = (base, zone, noFlyMarginM) => {
  const r = mission({
    area: AREA,
    bases: [base],
    outside: [zone],
    params: { altitude: 15 },
    split: { noFlyMarginM },
  })
  const min = Math.min(...r.flights.map((f) => closest(f.whole, [zone.map(P)])))
  return { ...r, min, blocks: r.items.filter((i) => i.level === 'block') }
}

describe('uma base numa reentrância de boca estreita', () => {
  test('a razão é não haver saída, com a maior distância em que há', () => {
    const { blocks } = voa([-270, 200], C, 10)
    expect(blocks.map((i) => i.code)).toEqual(['nofly-transit-closed'])
    expect(blocks[0].params).toMatchObject({ base: 'A', margin: 10, max: 9 })
  })
  test.each([9, 8, 5])('com a distância que ela diz, ou menos (%d m), sai e respeita-a', (m) => {
    const { blocks, min } = voa([-270, 200], C, m)
    expect(blocks).toEqual([])
    expect(min).toBeGreaterThanOrEqual(m * 0.98)
  })
  test('fechada de todo não há distância que sirva: não se propõe nenhuma', () => {
    // a mesma zona com 1 m de boca
    const quase = C.map(([x, y]) => [x, y === 211 ? 191 : y])
    const { blocks } = voa([-270, 200], quase, 10)
    expect(blocks.map((i) => i.code)).toEqual(['nofly-transit-path'])
  })
})

describe('uma base ao lado de uma zona', () => {
  const muro = rect(-150, 100, -100, 300)
  test('a menos da distância pedida bloqueia, com essa razão', () => {
    for (const d of [2, 9.5, 9.9])
      expect(voa([-150 - d, 200], muro, 10).blocks.map((i) => i.code)).toEqual([
        'nofly-transit-base',
      ])
  })
  test('à distância pedida ou mais, não se diz o contrário, e a rota respeita-a', () => {
    for (const d of [10.05, 10.2, 10.49, 10.6, 12]) {
      const { blocks, min } = voa([-150 - d, 200], muro, 10)
      expect([d, blocks.map((i) => i.code)]).toEqual([d, []])
      expect(min).toBeGreaterThanOrEqual(9.8)
    }
  })
})

/** Os nomes dos pontos no mapa só ficam onde não tapam nada (labelRoom). */
import { expect, test } from 'vitest'
import { labelRoom } from '../../src/mission/labelRoom.js'

const nome = (x, y, sides = ['w', 'n', 's', 'e']) => ({ at: [x, y], w: 100, h: 20, gap: 10, sides })

test('com espaço, fica do primeiro lado pedido', () => {
  expect(labelRoom([nome(0, 0), nome(0, 40, ['e'])])).toEqual(['w', 'e'])
})
test('um rótulo ou uma linha no caminho mandam para outro lado', () => {
  expect(labelRoom([nome(0, 0)], { boxes: [{ x0: -60, x1: -40, y0: -5, y1: 5 }] })).toEqual(['n'])
  expect(
    labelRoom([nome(0, 0)], {
      paths: [
        [
          [-50, -500],
          [-50, 500],
        ],
      ],
    }),
  ).toEqual(['e'])
})
test('uma linha que passa ao lado não conta, nem a que acaba antes', () => {
  const paths = [
    [
      [-500, 11],
      [500, 11],
    ],
    [
      [-500, 0],
      [-111, 0],
    ],
  ]
  expect(labelRoom([nome(0, 0)], { paths })).toEqual(['w'])
})
test('muitos pontos juntos: os nomes à vista nunca se tapam, e os outros ficam sem ele', () => {
  const pontos = Array.from({ length: 60 }, (_, i) => nome(0, 7 * i, ['w', 'e']))
  const lados = labelRoom(pontos)
  const postos = lados.flatMap((s, i) => (s ? [{ s, y: 7 * i }] : []))
  expect(postos.length).toBeGreaterThan(20)
  expect(postos.length).toBeLessThan(60)
  for (const a of postos)
    for (const b of postos)
      if (a !== b && a.s === b.s) expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(20)
})

test('um nome que saia da vista vai para outro lado, ou fica sem lugar', () => {
  const within = { x0: 0, y0: 0, x1: 200, y1: 100 }
  const n = { at: [20, 50], w: 60, h: 10, gap: 8, sides: /** @type {any} */ (['w', 'e']) }
  expect(labelRoom([n], { within })).toEqual(['e'])
  expect(labelRoom([{ ...n, sides: ['w'] }], { within })).toEqual([null])
  // e um cartao por cima do mapa tapa como um rotulo
  expect(labelRoom([n], { within, boxes: [{ x0: 60, y0: 40, x1: 120, y1: 60 }] })).toEqual([null])
})

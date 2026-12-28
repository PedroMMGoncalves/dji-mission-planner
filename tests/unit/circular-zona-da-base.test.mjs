/**
 * O circular divide-se com a mesma zona de descolagem com que as métricas, o preflight e o
 * relatório contam os voos: pelos hooks da aplicação, sem relevo (o raio pedido) e com um
 * relevo que reduz a zona.
 */
import { afterEach, expect, test, vi } from 'vitest'
import { DEFAULT_CIRCULAR_CONFIG } from '../../src/utils/circular.js'
import { em, rect } from '../lib/limiares.mjs'
import { rotasDoModo } from '../lib/rotas.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

vi.setConfig({ testTimeout: 60000 })
let s
afterEach(() => s.fechar())

// a poente da base o chão cai 60 m, a 40 m dela: a zona fica mais pequena do que a pedida
const [corta] = em(-240, 0)
const comCorta = {
  bbox: [-9.3, 38.6, -9, 38.8],
  resolutionM: 10,
  elevationAt: (lon) => (lon < corta ? 40 : 100),
}

test.each([
  ['sem relevo', null],
  ['com a zona reduzida pelo relevo', comCorta],
])('%s: cada voo do circular cabe, com a conta das métricas', async (_, terrain) => {
  s = await abrirSessao({ terrain, useExtra: rotasDoModo('circular') })
  await s.abrir({
    app: 'dji-mission-planner',
    version: 2,
    ring: rect(0, 0, 3000, 100),
    params: { altitude: 60 },
    bases: [{ id: 'a', label: 'A', point: em(-200, 50), radiusM: 150 }],
  })
  await s.act(() =>
    s.extra.circular.setCircularConfig({ ...DEFAULT_CIRCULAR_CONFIG, enabled: true, radiusM: 60 }),
  )
  const { circular, ops, area } = s.extra
  const usableS = circular.circularUsableMin * 60
  const raio = area.zones.a?.radiusM ?? 150
  if (terrain) expect(raio).toBeLessThan(150)
  expect(circular.circularBlocks.length).toBeGreaterThan(1)
  const [voo] = circular.circularBlocks
  const centro = circular.circularBlocks.map((b) => b.timeS + b.transitS)
  expect(Math.max(...centro)).toBeLessThanOrEqual(usableS)
  // o preflight e o relatório contam exactamente o que a divisão contou
  expect(ops.circularRouteOps.worstFlightS).toBeCloseTo(Math.max(...centro), 6)
  expect(voo.transitS * circular.circularSpeed).toBeGreaterThan(2 * raio)
})

/**
 * A curva coordenada de um waypoint corta o canto. Um contorno verificado só a direito
 * passava a 0,70 m de uma zona com 2 m pedidos: a distância tem de valer no caminho que a
 * aeronave voa, com o amortecimento que o KMZ leva. Disposições do ensaio: um U com a base
 * na boca, um C a abrir para o lado, um L ao canto da área e uma zona no canto.
 */
import { describe, expect, test } from 'vitest'
import { coordinatedTurnAt } from '../../src/utils/exporters.js'
import { noFlyInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { noFlyZones } from '../../src/mission/noFly.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { closest, metres, mission, P, rect, LOCAL } from '../lib/missao-com-zonas.mjs'

const U = (x, y, w, h, t) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x + w - t, y + h],
  [x + w - t, y + t],
  [x + t, y + t],
  [x + t, y + h],
  [x, y + h],
]
const L = (x, y, a, t) => [
  [x, y],
  [x + a, y],
  [x + a, y + t],
  [x + t, y + t],
  [x + t, y + a],
  [x, y + a],
]
const AREA = rect(0, 0, 500, 400)
const DISPOSICOES = {
  'U com a base na boca': {
    bases: [[-200, 200]],
    outside: [U(-280, 120, 160, 140, 20).map(([x, y]) => [-y, x + 400])],
  },
  'U aberto para norte, base dentro': {
    bases: [[-200, 200]],
    outside: [U(-280, 120, 160, 140, 20)],
  },
  'C dentro da área': { bases: [[-80, -80]], zones: [U(180, 120, 140, 140, 20)] },
  'L ao canto': { bases: [[-100, -100]], outside: [L(-60, -60, 160, 30)] },
  'zona no canto': { bases: [[-100, -100]], outside: [rect(-30, -30, 50, 40)] },
}

/* ---- a medida deste ficheiro: o arco de círculo tangente aos dois troços ---- */
const back = ([x, y]) => [LOCAL.lon0 + x / LOCAL.kx, P([0, y])[1]]
function flown(waypoints, { coordinatedTurnM, coordinatedCornerM }, form) {
  const m = waypoints.map((p) => metres(p, LOCAL))
  return m.flatMap((p, i) => {
    const d = coordinatedTurnAt(waypoints, i, coordinatedTurnM, coordinatedCornerM)?.damping ?? 0
    if (!d) return [back(p)]
    const to = (q) => {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1])
      return [(q[0] - p[0]) / len, (q[1] - p[1]) / len]
    }
    const [u, v] = [to(m[i - 1]), to(m[i + 1])]
    const [a, b] = [u, v].map((w) => [p[0] + d * w[0], p[1] + d * w[1]])
    const half = Math.acos(Math.min(1, Math.max(-1, u[0] * v[0] + u[1] * v[1]))) / 2
    // o arco como cónica de peso sin(meio ângulo); com peso 1, a parábola
    const w = form === 'arco' ? Math.sin(half) : 1
    return Array.from({ length: 25 }, (_, k) => {
      const t = k / 24
      const [c0, c1, c2] = [(1 - t) ** 2, 2 * w * t * (1 - t), t * t]
      const s = c0 + c1 + c2
      return back([0, 1].map((j) => (c0 * a[j] + c1 * p[j] + c2 * b[j]) / s))
    })
  })
}

describe.each(Object.entries(DISPOSICOES))('%s', (_, o) => {
  test.each([1, 2, 3, 4, 5, 10])('com %d m pedidos, a curva respeita-os', (marginM) => {
    for (const angle of [0, 90]) {
      const r = mission({
        area: AREA,
        ...o,
        params: { angle, altitude: 15 },
        split: { noFlyMarginM: marginM },
      })
      const zonas = [...(o.zones ?? []), ...(o.outside ?? [])].map((z) => z.map(P))
      const codes = r.items.map((i) => i.code)
      const min = Math.min(
        ...r.flights.flatMap((f) =>
          ['parabola', 'arco'].map((form) =>
            closest([f.base, ...flown(f.waypoints, f, form), f.base], zonas),
          ),
        ),
      )
      const blocks = r.items.filter((i) => i.level === 'block').map((i) => i.code)
      expect({ angle, blocks, min: min >= marginM * 0.98 || min }).toEqual({
        angle,
        blocks: [],
        min: true,
      })
      expect(codes).toContain('nofly-zones')
      expect(codes).not.toContain('nofly-near')
    }
  })
})

test('uma curva que nenhum contorno evita bloqueia, com a razão e o remédio certos', () => {
  // as rectas passam a 5,6 m da zona, com 5,5 pedidos; a curva corta o canto e passa a 5,2
  const zones = noFlyZones([rect(0, 0, 100, 100).map(P)], [0], 5.5)
  const waypoints = [
    [-60, 105.6],
    [105.6, 105.6],
    [105.6, -60],
  ].map(P)
  const noFly = (sensor) =>
    noFlyInput(/** @type {any} */ ({ zones, marginM: 5.5, lostHa: 0 }), {
      isArea: true,
      waypoints,
      breaks: null,
      baseOf: () => null,
      sensor,
      overshootM: 20,
      flightOfIndex: null,
    })
  const plan = { waypoints, stats: {}, lines: [] }
  const items = preflightArea({ plan, noFly: noFly({ type: 'magnetometer' }) })
  const block = items.find((i) => i.code === 'nofly-curve-near')
  expect(block?.level).toBe('block')
  expect(block.params.margin).toBe(5.5)
  expect(Math.abs(block.params.m - 5.15)).toBeLessThan(0.1)
  expect(items.map((i) => i.code)).not.toContain('nofly-zones')
  expect(items.map((i) => i.code)).not.toContain('nofly-near')
  // sem curva (paragem no canto) a mesma rota passa
  const stops = preflightArea({ plan, noFly: noFly({ type: 'camera' }) }).map((i) => i.code)
  expect(stops).toContain('nofly-zones')
  expect(stops).not.toContain('nofly-curve-near')
})

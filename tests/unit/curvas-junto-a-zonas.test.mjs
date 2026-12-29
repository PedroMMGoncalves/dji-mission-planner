/**
 * A curva coordenada de um waypoint corta o canto. Um contorno verificado só a direito
 * passava a 0,70 m de uma zona com 2 m pedidos: a distância tem de valer no caminho que a
 * aeronave voa, com o amortecimento que o KMZ leva. Disposições do ensaio: um U com a base
 * na boca, um C a abrir para o lado, um L ao canto da área e uma zona no canto.
 */
import { describe, expect, test } from 'vitest'
import { translate } from '../../src/i18n.jsx'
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
      // a distância está garantida, tire a zona linhas à área ou não
      expect(codes.filter((c) => /^nofly-zones(-away)?$/.test(c))).toHaveLength(1)
      expect(codes).not.toContain('nofly-near')
    }
  })
})

/** O preflight de uma rota que dobra o canto de uma zona de 100 m, a `gap` metros dela. */
function aoCanto(gap, sensor = 'magnetometer') {
  const zones = noFlyZones([rect(0, 0, 100, 100).map(P)], [0], 5.5)
  const c = 100 + gap
  const waypoints = [
    [-60, c],
    [c, c],
    [c, -60],
  ].map(P)
  const noFly = noFlyInput(/** @type {any} */ ({ zones, marginM: 5.5, lostHa: 0 }), {
    isArea: true,
    waypoints,
    breaks: null,
    baseOf: () => null,
    sensor: { type: sensor },
    overshootM: 20,
    flightOfIndex: null,
  })
  return preflightArea({ plan: { waypoints, stats: {}, lines: [] }, noFly })
}

test('uma curva que nenhum contorno evita só avisa, com a distância a que passa e o remédio', () => {
  // as rectas passam a 5,6 m da zona, com 5,5 pedidos; a curva corta o canto e passa a 5,2
  const items = aoCanto(5.6)
  const warn = items.find((i) => i.code === 'nofly-curve-near')
  expect(warn?.level).toBe('warn')
  expect(warn.params.margin).toBe(5.5)
  expect(Math.abs(warn.params.m - 5.15)).toBeLessThan(0.1)
  // a nota não diz «a rota fica a 5,5 m ou mais» ao lado do aviso
  const codes = items.map((i) => i.code)
  expect(codes).toContain('nofly-zones-unheld')
  expect(codes).not.toContain('nofly-zones')
  expect(codes).not.toContain('nofly-near')
  expect(items.filter((i) => i.level === 'block' && i.code.startsWith('nofly'))).toEqual([])
  for (const [lang, said] of [
    ['pt', 'Não entra na zona'],
    ['en', 'does not enter the zone'],
  ]) {
    const text = translate(lang, 'preflight.nofly-curve-near', warn.params)
    expect(text).toContain(`${warn.params.m} m`)
    expect(text).toContain(said)
  }
  // sem curva (paragem no canto) a mesma rota passa
  const stops = aoCanto(5.6, 'camera').map((i) => i.code)
  expect(stops).toContain('nofly-zones')
  expect(stops).not.toContain('nofly-curve-near')
})

test('uma curva que entra na zona marcada continua a bloquear', () => {
  // as rectas passam a 0,4 m, por fora; o arco corta o canto por dentro da zona
  const items = aoCanto(0.4)
  expect(items.find((i) => i.code === 'nofly-curve')?.level).toBe('block')
  const codes = items.map((i) => i.code)
  expect(codes).not.toContain('nofly-crossed')
  expect(codes).not.toContain('nofly-curve-near')
  expect(codes).not.toContain('nofly-zones')
})

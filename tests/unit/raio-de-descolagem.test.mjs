/**
 * O contorno de uma zona deixa descolar a uns metros da marca. Com o primeiro ponto em cima
 * do anel, «descole a menos de 1 m da marca» não se cumpre com um GPS de mão.
 */
import { expect, test } from 'vitest'
import { TAKEOFF_ROOM_M } from '../../src/mission/limits/controlLines.js'
import { closest, metres, LOCAL, mission, P, rect } from '../lib/missao-com-zonas.mjs'

// um depósito redondo entre a base e o começo das linhas
const deposito = Array.from({ length: 24 }, (_, k) => [
  -150 + 40 * Math.cos((2 * Math.PI * k) / 24),
  100 + 40 * Math.sin((2 * Math.PI * k) / 24),
])

test.each([5, 10])('com %d m pedidos, a 3 m da marca a distância ainda vale', (marginM) => {
  const r = mission({
    area: rect(0, 0, 500, 400),
    bases: [[-250, 100]],
    outside: [deposito],
    params: { altitude: 15, angle: 0 },
    split: { noFlyMarginM: marginM },
  })
  const bent = r.m.transits.filter((t) => t.way || t.back)
  expect(bent.length).toBeGreaterThan(0)
  for (const t of bent) expect(t.clearM).toBeGreaterThanOrEqual(TAKEOFF_ROOM_M - 0.5)
  // medido à parte: de oito sítios a 2,5 m da marca, a ida e a volta de cada voo
  for (const f of r.flights)
    for (let k = 0; k < 8; k++) {
      const [x, y] = metres(f.base, LOCAL)
      const from = P([x + 2.5 * Math.cos((k * Math.PI) / 4), y + 2.5 * Math.sin((k * Math.PI) / 4)])
      const min = Math.min(
        closest([from, f.waypoints[0]], [deposito.map(P)]),
        closest([f.waypoints.at(-1), from], [deposito.map(P)]),
      )
      expect(min).toBeGreaterThanOrEqual(marginM * 0.98)
    }
})

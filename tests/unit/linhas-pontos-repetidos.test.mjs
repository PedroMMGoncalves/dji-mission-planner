/**
 * O plano não produz waypoints seguidos a menos de 0,5 m, que a DJI não aceita
 * e o preflight bloqueia. Uma linha que passa ao milímetro do canto de uma zona
 * a não sobrevoar, de um buraco ou de uma reentrância partia-se em dois pedaços
 * com décimos de metro entre eles.
 */
import { describe, expect, test } from 'vitest'
import { routeCrossings, routeTooClose } from '../../src/mission/noFly.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { MIN_WAYPOINT_DIST_M, routeChecks } from '../../src/mission/uncertainty.js'
import { generateFlightLines } from '../../src/utils/geo.js'

const kx = 111320 * Math.cos((38.04 * Math.PI) / 180)
const ky = 110950
const P = ([x, y]) => [-8.42 + x / kx, 38.04 + y / ky]
const rect = (w, h, x = 0, y = 0) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
]
const AREA = rect(700, 600)
const HOLE = rect(150, 150, 280, 230)
const U = [
  [0, 0],
  [1200, 0],
  [1200, 900],
  [850, 900],
  [850, 300],
  [350, 300],
  [350, 900],
  [0, 900],
]
const CAMERA = { aircraftId: 'M3E', payloadId: 'M3E_WIDE' }
const plan = (pts, { holes = [], drone = CAMERA, noFly = false, params = {} } = {}) =>
  planMissionFromProject(
    {
      drone,
      ring: pts.map(P),
      holes: holes.map((h) => h.map(P)),
      params: { altitude: 80, speed: 8, frontOverlap: 80, sideOverlap: 70, angle: 45, ...params },
      battery: { usefulMin: 30 },
      split: { mode: 'none', ...(noFly ? { noFlyZones: [0] } : {}) },
    },
    { vlosM: 500 },
  )
const repeated = (waypoints) => routeChecks(waypoints).duplicates.length

describe('uma linha que roça um canto', () => {
  test('de uma zona a não sobrevoar fica inteira, e não entra na margem', () => {
    const m = plan(AREA, { holes: [HOLE], noFly: true })
    expect(repeated(m.planOk.waypoints)).toBe(0)
    // as linhas não cruzam a zona nem se chegam a ela mais do que a margem
    for (const l of m.planOk.lines) {
      expect(routeCrossings(l, m.noFly.zones).n).toBe(0)
      expect(routeTooClose(l, m.noFly.zones, m.noFly.marginM)).toBe(null)
    }
  })

  test.each([0, 20])('de uma reentrância, com %i m de prolongamento', (overshootM) => {
    // filas a 10, 50 e 90 m; na de 90 m o entalhe em V tem de largo os dois
    // prolongamentos mais 20 cm, e as duas metades acabavam a 20 cm uma da outra
    const half = overshootM + 0.1
    const notch = [
      [0, 0],
      [400, 0],
      [400, 100],
      [200 + 2 * half, 100],
      [200, 80],
      [200 - 2 * half, 100],
      [0, 100],
    ]
    const p = generateFlightLines(notch.map(P), {
      spacingM: 40,
      angleDeg: 90,
      photoIntervalM: 10,
      speed: 8,
      overshootM,
    })
    expect(p.lines.length).toBe(3)
    expect(repeated(p.waypoints)).toBe(0)
  })
})

test('nenhuma forma nem ângulo dá dois waypoints seguidos no mesmo ponto', () => {
  const bad = []
  const cases = [
    ['zona', AREA, { holes: [HOLE], noFly: true }],
    ['buraco', AREA, { holes: [HOLE] }],
    ['U', U, {}],
  ]
  for (const [name, ring, o] of cases)
    for (const spacing of [20, 30, 34.03, 40])
      for (let angle = 0; angle < 180; angle += 3) {
        const params = { angle, spacingMode: 'manual', manualSpacing: spacing }
        const m = plan(ring, { ...o, params })
        if (repeated(m.planOk.waypoints)) bad.push(`${name} ${angle}° ${spacing} m`)
      }
  expect(MIN_WAYPOINT_DIST_M).toBe(0.5)
  expect(bad).toEqual([])
})

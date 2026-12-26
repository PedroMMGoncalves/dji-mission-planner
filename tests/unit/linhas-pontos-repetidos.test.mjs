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

describe('células encostadas a uma zona a não sobrevoar', () => {
  const holes = [rect(120, 300, 400, 300), rect(300, 100, 900, 200)]
  const cells = (angle, tieLine, drone = CAMERA, vlosM = 500) =>
    planMissionFromProject(
      {
        drone,
        ring: rect(1600, 900).map(P),
        holes: holes.map((h) => h.map(P)),
        params: { altitude: 80, speed: 10, angle, tieLine },
        battery: { usefulMin: 30 },
        split: { mode: 'tiles', noFlyZones: [0, 1] },
      },
      { vlosM, zoneRadiusM: 100 },
    )
  const P1 = { aircraftId: 'M300RTK', payloadId: 'P1' }
  const clean = (m) => {
    for (const b of m.blocks) {
      expect(repeated(b.waypoints), `voo ${b.id}`).toBe(0)
      for (const l of b.lines) {
        expect(routeCrossings(l, m.noFly.zones).n).toBe(0)
        expect(routeTooClose(l, m.noFly.zones, m.noFly.marginM)).toBe(null)
      }
    }
  }

  test('as duas filas de uma linha ao longo da aresta não se voam as duas', () => {
    // a 88° ficavam a 0,48 m uma da outra, no voo 13
    const m = cells(88, false)
    clean(m)
    // a que fica cobre a célula de lado a lado, e a linha a mais era de 20 m
    const b = m.blocks.find((x) => x.id === 13)
    expect(b.lines).toHaveLength(6)
    const x = b.lines[5].map((p) => (p[0] + 8.42) * kx).sort((p, q) => p - q)
    expect(x[0]).toBeLessThan(808)
    expect(x[1]).toBeGreaterThan(1057)
  })

  test.each([85, 86])('a fiada de amarração não começa onde a última linha acaba (%i°)', (a) => {
    const m = cells(a, true, P1, 1000)
    clean(m)
    clean(cells(a, false, P1, 1000))
  })

  test('foto por waypoint sem prolongamento: o troço útil da fiada começa com ela', () => {
    // um triângulo em que a fiada e a última linha se tocam (30°)
    const tri = [
      [0, 0],
      [1800, 0],
      [200, 900],
    ]
    for (const triggerMode of ['distance', 'waypoint']) {
      const params = { altitude: 50, angle: 30, tieLine: true, overshoot: 0, triggerMode }
      expect(repeated(plan(tri, { params }).planOk.waypoints), triggerMode).toBe(0)
    }
  })

  test('de grau em grau, com e sem fiada', () => {
    const bad = []
    for (let angle = 80; angle <= 100; angle += 1)
      for (const tieLine of [false, true])
        for (const b of cells(angle, tieLine).blocks)
          if (repeated(b.waypoints)) bad.push(`${angle}° ${tieLine} voo ${b.id}`)
    expect(bad).toEqual([])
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

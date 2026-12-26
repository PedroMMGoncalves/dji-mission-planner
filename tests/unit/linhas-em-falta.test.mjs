/**
 * Numa área mais estreita do que o espaçamento, com as linhas quase ao longo
 * dela, ficavam partes sem nenhuma linha. Acrescentam-se as que faltam, e as
 * áreas que a grelha já cobre ficam com as mesmas linhas.
 *
 * Junto de um lado oblíquo a linha mais próxima pode ficar a quase um
 * espaçamento, em qualquer área (o corte pelo contorno): na estreita não fica
 * mais longe do que numa larga (#231).
 */
import { describe, expect, test } from 'vitest'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { missingRows } from '../../src/utils/rowGaps.js'

const kx = 111320 * Math.cos((38.04 * Math.PI) / 180)
const ky = 110950
const P = ([x, y]) => [-8.42 + x / kx, 38.04 + y / ky]
const XY = ([lon, lat]) => [(lon + 8.42) * kx, (lat - 38.04) * ky]
const rect = (w, h) => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
]
const DRONES = {
  camera: [
    { aircraftId: 'M4T', payloadId: 'M4T_WIDE' },
    { altitude: 80, speed: 8, frontOverlap: 80, sideOverlap: 70 },
  ],
  lidar: [
    { aircraftId: 'M400', payloadId: 'L3' },
    { altitude: 80, speed: 8, sideOverlap: 50 },
  ],
  mag: [
    { aircraftId: 'M400', payloadId: 'R3' },
    { altitude: 50, manualSpacing: 50, speed: 10 },
  ],
}
const plan = (ring, kind, angle, split = {}, params = {}) => {
  const [drone, base] = DRONES[kind]
  return planMissionFromProject(
    {
      drone,
      ring: ring.map(P),
      params: { ...base, angle, ...params },
      battery: { usefulMin: 32 },
      split: { mode: 'none', tileSize: 250, mosaic: 3, ...split },
    },
    { vlosM: 500 },
  )
}
const toLine = (p, [a, b]) => {
  const d = [b[0] - a[0], b[1] - a[1]]
  const t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2)
  const k = Math.min(1, Math.max(0, t))
  return Math.hypot(p[0] - a[0] - k * d[0], p[1] - a[1] - k * d[1])
}
/** A maior distância de um ponto do rectângulo à linha mais próxima, em espaçamentos. */
const farthest = (m, w, h) => {
  const lines = m.planOk.lines.map((l) => l.map(XY))
  let far = 0
  for (let x = 5; x < w; x += 10)
    for (let y = h / 10; y < h; y += h / 5)
      far = Math.max(far, Math.min(...lines.map((l) => toLine([x, y], l))))
  return far / m.spacingM
}

describe('uma área estreita com as linhas quase ao longo dela', () => {
  test.each([
    ['camera', 85],
    ['camera', 80],
    ['lidar', 85],
    ['lidar', 95],
    ['mag', 85],
    ['mag', 100],
  ])('%s a %i°: nenhuma parte fica sem linha', (kind, angle) => {
    for (const mode of ['none', 'tiles', 'battery', 'lines'])
      expect(farthest(plan(rect(1200, 25), kind, angle, { mode }), 1200, 25)).toBeLessThan(0.8)
  })

  test('junto do lado comprido não fica mais longe do que numa área larga', () => {
    // P1 a 80 m com 70 %: espaçamento de 25 m
    const along = (h) => {
      const m = planMissionFromProject(
        {
          drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
          ring: rect(1200, h).map(P),
          params: { altitude: 80, speed: 8, frontOverlap: 80, sideOverlap: 70, angle: 85 },
          battery: { usefulMin: 32 },
          split: { mode: 'none' },
        },
        { vlosM: 500 },
      )
      const lines = m.planOk.lines.map((l) => l.map(XY))
      let far = 0
      for (let x = 1; x < 1200; x += 2)
        for (const y of [0, h])
          far = Math.max(far, Math.min(...lines.map((l) => toLine([x, y], l))))
      return far / m.spacingM
    }
    const most = 1 / (1 + Math.sin((5 * Math.PI) / 180))
    expect(along(600)).toBeGreaterThan(most - 0.03)
    for (const h of [25, 600]) expect(along(h)).toBeLessThanOrEqual(most + 0.01)
  })

  test('as linhas novas ficam na área e no rumo das outras', () => {
    const m = plan(rect(1200, 25), 'camera', 85)
    expect(m.planOk.lines.length).toBe(7)
    for (const l of m.planOk.lines) {
      const [a, b] = l.map(XY)
      for (const [x, y] of [a, b]) {
        expect(x).toBeGreaterThan(-0.5)
        expect(x).toBeLessThan(1200.5)
        expect(y).toBeGreaterThan(-0.5)
        expect(y).toBeLessThan(25.5)
      }
      const azimuth = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI
      expect((((azimuth % 180) + 180) % 180) - 85).toBeCloseTo(0, 0)
    }
  })

  test('em Blocos, o magnetómetro leva também as linhas novas', () => {
    const m = plan(rect(1200, 25), 'mag', 85, { mode: 'blocks' })
    expect(farthest(m, 1200, 25)).toBeLessThan(0.8)
    expect(new Set(m.blocks.flatMap((b) => b.lines)).size).toBeGreaterThanOrEqual(5)
  })

  test('a dupla grelha a começar noutro extremo leva-as também', () => {
    const [drone, params] = DRONES.camera
    const project = {
      drone,
      ring: rect(1200, 25).map(P),
      params: { ...params, angle: 85, crosshatch: true },
      battery: { usefulMin: 32 },
      split: { mode: 'tiles', tileSize: 250, mosaic: 3 },
      bases: [
        { id: 1, point: P([0, -50]) },
        { id: 2, point: P([1200, 80]) },
      ],
    }
    const m = planMissionFromProject(project, { vlosM: 500 })
    const alone = planMissionFromProject({ ...project, bases: [] }, { vlosM: 500 })
    expect(m.planOk.lines.length).toBe(alone.planOk.lines.length)
    expect(farthest(m, 1200, 25)).toBeLessThan(0.8)
  })
})

describe('missingRows', () => {
  const rows = (from, to, step) =>
    Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)
  const turned = (ring, deg) => {
    const [s, c] = [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)]
    return ring.map(([x, y]) => [x * c - y * s, x * s + y * c])
  }
  const centred = (ring, step) => {
    const ys = ring.map((p) => p[1])
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)]
    const n = Math.floor((y1 - y0) / step) + 1
    const first = (y0 + y1) / 2 - ((n - 1) / 2) * step
    return rows(first, first + (n - 1) * step + 1e-6, step)
  }

  test('nada a acrescentar numa área larga, em nenhum rumo', () => {
    const shapes = [
      rect(700, 600),
      rect(1200, 100),
      [
        [0, 0],
        [900, 0],
        [900, 300],
        [300, 300],
        [300, 900],
        [0, 900],
      ],
      [
        [600, 0],
        [1400, 0],
        [2000, 550],
        [2000, 1350],
        [1400, 1900],
        [600, 1900],
        [0, 1350],
        [0, 550],
      ],
    ]
    for (const shape of shapes)
      for (const step of [20, 35, 50])
        for (let deg = 0; deg < 180; deg += 1) {
          const ring = turned(shape, deg)
          expect(missingRows([ring], centred(ring, step), step)).toEqual([])
        }
  })

  test('uma linha a meio das duas, só no troço que falta', () => {
    const ring = turned(rect(1200, 25), 5)
    const ys = centred(ring, 35)
    const extra = missingRows([ring], ys, 35)
    expect(extra.length).toBe(ys.length - 1)
    extra.forEach(({ y, x0, x1 }, i) => {
      expect(y).toBeCloseTo((ys[i] + ys[i + 1]) / 2, 6)
      // os 114 m sem linha e meio espaçamento para cada lado
      expect(x1 - x0).toBeGreaterThan(110)
      expect(x1 - x0).toBeLessThan(160)
    })
  })

  test('com um espaçamento muito maior do que a largura, várias', () => {
    const ring = turned(rect(1200, 20), 5)
    const ys = centred(ring, 90)
    const extra = missingRows([ring], ys, 90)
    expect(extra.length).toBeGreaterThan(ys.length)
  })

  test('uma linha ao longo de um lado horizontal conta pelos dois lados', () => {
    // a base do entalhe está à altura da linha
    const notch = [
      [0, 0],
      [300, 0],
      [300, 100],
      [200, 100],
      [200, 50],
      [100, 50],
      [100, 100],
      [0, 100],
    ]
    expect(missingRows([notch], [10, 50, 90], 40)).toEqual([])
  })
})

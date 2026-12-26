/**
 * A passagem de uma grelha para a seguinte, e da última linha para as de
 * controlo, fica dentro da célula: numa área côncava ou com um buraco, a grelha
 * seguinte começa onde se chega sem sair. E o contorno de uma zona a não
 * sobrevoar faz-se pelo lado que fica no bloco.
 *
 * O que NÃO se verifica: duas partes da mesma linha de controlo, uma em cada
 * braço da área, sem caminho direito por dentro.
 */
import { describe, expect, test } from 'vitest'
import { planArea } from '../../src/mission/areaPlan.js'
import { detourFor, noFlyZones, routeCrossings } from '../../src/mission/noFly.js'
import { stripBlocks } from '../../src/mission/magBlocks.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { enclosingRadius } from '../../src/mission/takeoffZones.js'
import { generateFlightLines, generateFlightPlan } from '../../src/utils/geo.js'
import { findRegions, routeRegions } from '../../src/utils/sweepRoute.js'

const kx = 111320 * Math.cos((38.04 * Math.PI) / 180)
const ky = 110950
const P = ([x, y]) => [-8.42 + x / kx, 38.04 + y / ky]
const XY = ([lon, lat]) => [(lon + 8.42) * kx, (lat - 38.04) * ky]
const rect = (w, h, x = 0, y = 0) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
]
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
const SQUARE = rect(700, 600)
const HOLE = rect(150, 150, 280, 230)

const inRing = ([x, y], ring) => {
  let inside = false
  ring.forEach(([ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length]
    if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside
  })
  return inside
}
const gap = ([x, y], ring) =>
  Math.min(
    ...ring.map(([ax, ay], i) => {
      const [bx, by] = ring[(i + 1) % ring.length]
      const d = [bx - ax, by - ay]
      const t = ((x - ax) * d[0] + (y - ay) * d[1]) / (d[0] ** 2 + d[1] ** 2)
      const k = Math.min(1, Math.max(0, t))
      return Math.hypot(x - ax - k * d[0], y - ay - k * d[1])
    }),
  )
/** Quanto a rota de um voo sai da sua célula, no pior ponto (m). */
const leaves = (block) => {
  const cell = block.cellRing.map(XY)
  const pts = block.waypoints.map(XY)
  let worst = 0
  for (let i = 1; i < pts.length; i++)
    for (let k = 0; k <= 40; k++) {
      const p = [0, 1].map((c) => pts[i - 1][c] + ((pts[i][c] - pts[i - 1][c]) * k) / 40)
      if (!inRing(p, cell)) worst = Math.max(worst, gap(p, cell))
    }
  return worst
}
const DRONES = {
  camera: [
    { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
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
const relief = { elevationAt: () => 100, resolutionM: 10, bbox: [-9, 37.5, -8, 38.5] }
const plan = (
  kind,
  ring,
  { holes = [], params = {}, split = {}, terrain = null, ...rest } = {},
) => {
  const [drone, base] = DRONES[kind]
  return planMissionFromProject(
    {
      drone,
      ring: ring.map(P),
      holes: holes.map((h) => h.map(P)),
      params: { ...base, ...params },
      battery: { usefulMin: 30 },
      split: { mode: 'battery', tileSize: 250, mosaic: 3, ...split },
      terrainFollow: { enabled: Boolean(terrain), tolerance: 5 },
      ...rest,
    },
    { vlosM: 1000, terrain },
  )
}

describe('a ligação entre as grelhas fica na célula', () => {
  const over = 0
  test.each([
    ['U', U, []],
    ['com buraco', SQUARE, [HOLE]],
  ])('%s, dupla grelha', (_, ring, holes) => {
    for (const kind of ['camera', 'lidar'])
      for (const angle of [0, 45, 85]) {
        const m = plan(kind, ring, { holes, params: { angle, crosshatch: true, overshoot: over } })
        const prolonged = m.params.overshoot || 0
        // (7 m: a linha seguinte dobra o canto de uma reentrância)
        for (const b of m.blocks) expect(leaves(b)).toBeLessThan(prolonged + 7)
      }
  })

  test('com a passagem nadir, e a começar do lado da base', () => {
    const o = {
      params: { angle: 45, crosshatch: true, includeNadir: true },
      split: { mode: 'tiles', tileSize: 400 },
    }
    const m = plan('camera', U, o)
    const near = plan('camera', U, { ...o, bases: [{ id: 1, point: P([600, 500]) }] })
    for (const b of [...m.blocks, ...near.blocks]) expect(leaves(b)).toBeLessThan(7)
    // as mesmas linhas, por outra ordem
    expect(near.planOk.lines.length).toBe(m.planOk.lines.length)
  })

  test('uma área convexa fica com a rota de sempre', () => {
    const o = { spacingM: 40, angleDeg: 0, photoIntervalM: 10, speed: 8, crosshatch: true }
    const p = generateFlightPlan(SQUARE.map(P), o)
    const first = generateFlightLines(SQUARE.map(P), o)
    expect(p.lines.slice(0, first.lines.length)).toEqual(first.lines)
    // e a segunda grelha começa no canto mais próximo do fim da primeira
    const [a, b] = [first.lines.at(-1)[1], p.lines[first.lines.length][0]].map(XY)
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(40)
  })
})

const TIED = { spacingM: 67, photoIntervalM: 0, speed: 8, tieLine: true }

test.each([45, 85, 137])('a %i°, a ligação à fiada de amarração fica na célula', (angleDeg) => {
  const p = generateFlightLines(U.map(P), { ...TIED, angleDeg, insideLinks: true })
  const [a, b] = [p.lines[p.tieStartLine - 1][1], p.lines[p.tieStartLine][0]].map(XY)
  for (let k = 0; k <= 50; k++) {
    const q = [0, 1].map((c) => a[c] + ((b[c] - a[c]) * k) / 50)
    expect(inRing(q, U) || gap(q, U) < 2).toBe(true)
  }
})

test('um voo que é uma fatia da rota não fica maior', () => {
  // sem células a rota é a de sempre: outra ordem dava às fatias outras linhas,
  // e num U um voo passava de 537 para 708 m de raio
  for (const mode of ['area', 'lines', 'none']) {
    const m = plan('lidar', U, {
      params: { angle: 85, tieLine: true },
      split: { mode, maxAreaHa: 20 },
    })
    const opts = { ...TIED, angleDeg: 85, spacingM: m.spacingM }
    const usual = generateFlightLines(U.map(P), { ...opts, overshootM: m.params.overshoot })
    expect(m.planOk.lines).toEqual(usual.lines)
    const inside = generateFlightLines(U.map(P), { ...opts, insideLinks: true })
    expect(inside.lines).not.toEqual(generateFlightLines(U.map(P), opts).lines)
  }
})

describe('uma célula só muda de rota se ficar melhor', () => {
  const opts = { ...TIED, angleDeg: 85 }
  const cell = [U.map(P)]
  /** Os extremos de uma linha, sem o sentido. */
  const ends = (l) =>
    [l[0], l.at(-1)]
      .map((p) => p.map((v) => v.toFixed(7)).join())
      .sort()
      .join()
  const time = (o) => planArea(cell[0], cell, { ...opts, ...o }).stats.flightTimeS
  const usual = time({})
  const inside = time({ usefulS: 1e6 })

  test('com tempo útil, as ligações por dentro; sem ele, a rota mais curta', () => {
    expect(inside).toBeGreaterThan(usual)
  })

  test('se por dentro não coubesse na bateria, fica a de sempre', () => {
    expect(time({ usefulS: (usual + inside) / 2 })).toBe(usual)
    // nem assim cabia: já não é a ligação que decide, mas não a alonga
    expect(time({ usefulS: usual / 2 })).toBe(usual)
  })

  test('as mesmas linhas, por outra ordem: o voo não fica maior', () => {
    const lines = (o) =>
      planArea(cell[0], cell, { ...opts, ...o })
        .lines.map(ends)
        .sort()
    const got = lines({ usefulS: 1e6 })
    expect(got).toEqual(lines({}))
  })
})

describe('routeRegions com um ponto de partida e de chegada', () => {
  const rows = [0, 10, 20, 30].map((y) => [y, [[0, 100]]])
  const regions = findRegions(rows)

  test('começa no canto mais próximo de onde se vem', () => {
    const first = (from) => routeRegions(regions, { from })[0]
    expect(first([-5, 35])).toMatchObject({ y: 30, from: 0 })
    expect(first([105, -5])).toMatchObject({ y: 0, from: 100 })
  })

  test('acaba no melhor dos pontos a que se vai', () => {
    const last = routeRegions(regions, { to: [[105, 0]] }).at(-1)
    expect(last).toMatchObject({ y: 0, to: 100 })
    const nearest = routeRegions(regions, {
      from: [0, 0],
      to: [
        [500, 15],
        [0, 31],
      ],
    }).at(-1)
    expect(nearest).toMatchObject({ y: 30, to: 0 })
  })

  test('uma ligação que sai da área só se não houver outra', () => {
    // o canto de baixo à esquerda é o mais próximo, mas não se chega lá por dentro
    const inside = ([x, y]) => y >= 0 || x > 30
    const [leg] = routeRegions(regions, { from: [40, -20], inside })
    expect(leg).toMatchObject({ y: 0, from: 100 })
  })
})

describe('o contorno de uma zona a não sobrevoar', () => {
  const zones = noFlyZones([HOLE.map(P)], [0], 10)
  const via = detourFor(zones)
  // a linha passa pela zona mais perto do lado de baixo
  const [a, b] = [P([250, 290]), P([460, 290])]
  const heights = (pts) => pts.map((p) => XY(p)[1])

  test('é o mais curto, ou o que fica no voo', () => {
    expect(Math.max(...heights(via(a, b)))).toBeLessThan(295)
    const block = rect(700, 330, 0, 280).map(P)
    const path = via(a, b, block)
    expect(Math.min(...heights(path))).toBeGreaterThan(280)
    expect(routeCrossings([a, ...path, b], zones).n).toBe(0)
  })

  test('com os dois lados fora, ou sem voo, fica o mais curto', () => {
    const narrow = rect(700, 60, 0, 260).map(P)
    expect(via(a, b, narrow)).toEqual(via(a, b))
    expect(via(a, b, [])).toEqual(via(a, b))
  })

  test('em Blocos, com o relevo, nenhum voo sai do seu bloco', () => {
    const m = plan('mag', SQUARE, {
      holes: [HOLE],
      params: { angle: 0 },
      split: { mode: 'blocks', noFlyZones: [0], blockLengthAuto: false, blockLengthM: 330 },
      terrain: relief,
    })
    expect(m.blocks.length).toBeGreaterThan(1)
    m.blocks.forEach((b, i) => {
      const ys = b.lines.flat().map((p) => XY(p)[1])
      const flown = m.terrainResult.blocks3[i].waypoints
      expect(routeCrossings(flown, m.noFly.zones).n).toBe(0)
      for (const y of heights(flown)) {
        expect(y).toBeGreaterThan(Math.min(...ys) - 2)
        expect(y).toBeLessThan(Math.max(...ys) + 2)
      }
    })
  })

  test('conta para o tamanho do voo', () => {
    const line = (x) => [P([x, 0]), P([x, 200])]
    const lines = [0, 50, 100, 150, 200].map(line)
    const opts = {
      batteryMin: 60,
      speed: 10,
      spacingM: 50,
      lineChangeS: 10,
      flightRadiusM: 160,
    }
    const cut = (linkVia) => stripBlocks({ lines, waypoints: lines.flat() }, { ...opts, linkVia })
    expect(cut(null).length).toBe(1)
    // uma ligação que desse uma volta de 300 m
    const far = (_, q) => (Math.abs(XY(q)[0] - 200) < 1 ? [P([200, 500])] : [])
    expect(cut(far).length).toBe(2)
    expect(enclosingRadius(lines.flat())).toBeLessThan(160)
  })
})

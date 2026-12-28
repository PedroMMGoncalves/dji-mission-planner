/**
 * Cada bloco começa e acaba do lado da sua base (#184, #200): as mesmas linhas,
 * a começar no extremo que dá menos tempo com a deslocação.
 */
import { describe, expect, test } from 'vitest'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { planArea } from '../../src/mission/areaPlan.js'
import { cellTransits, layoutBlocks } from '../../src/mission/baseLayout.js'
import { routeCrossings } from '../../src/mission/noFly.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { flightPlanWays, generateFlightPlan } from '../../src/utils/geo.js'

const KX = 111320 * Math.cos((39 * Math.PI) / 180)
const ll = ([x, y]) => [-8 + x / KX, 39 + y / 110950]
const AREA = [
  [0, 0],
  [3000, 0],
  [3000, 1200],
  [1400, 2000],
  [0, 2000],
]
const base = (p, i) => ({ id: `b${i}`, label: 'ABCD'[i], point: ll(p), radiusM: null })
const project = ({ bases = [[1500, 1000]], params = {}, split = {}, ...o } = {}) => ({
  drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
  battery: { usefulMin: 28 },
  ring: AREA.map(ll),
  bases: bases.map(base),
  params: { ...DEFAULT_PARAMS, altitude: 100, speed: 10, angle: 90, ...params },
  split: { ...DEFAULT_SPLIT, mode: 'battery', ...split },
  ...o,
})
// sem a folga automática (#228), que com as bases faria outros blocos
const plan = (n) => planMissionFromProject(n, { vlosM: 1000, autoSlack: false })
/** O tempo de cada voo com a deslocação à sua base. */
const totals = (r, n) => {
  const L = layoutBlocks({
    blocks: r.blocks,
    bases: n.bases,
    manual: n.blockBase ?? {},
    vlosM: 1000,
    defaultRadiusM: 100,
    speed: r.speed,
  })
  return r.blocks.map((b) => b.timeS + L.byBlock[b.id].transitS)
}
/** O mesmo plano sem saber das bases. */
const blind = (n) => plan({ ...n, bases: [], blockBase: {} })
const near = (p, q) => Math.hypot((p[0] - q[0]) * KX, (p[1] - q[1]) * 110950) < 0.05
// a ponta de uma linha a menos de 2 m da linha seguinte recua ao longo dela (#283), e qual
// recua depende da ordem: a mesma linha pode ter as pontas até 4,2 m mais para dentro
const nearEnd = (p, q) => Math.hypot((p[0] - q[0]) * KX, (p[1] - q[1]) * 110950) < 4.2
const sameLine = (a, b) =>
  (nearEnd(a[0], b[0]) && nearEnd(a[1], b[1])) || (nearEnd(a[0], b[1]) && nearEnd(a[1], b[0]))

describe('o sentido de cada bloco (#184)', () => {
  const cases = [
    ['câmara', {}],
    ['quadrícula', { split: { mode: 'tiles', tileSize: 700 } }],
    ['dupla grelha', { params: { crosshatch: true, altitude: 120 } }],
    ['dupla grelha com nadir', { params: { crosshatch: true, includeNadir: true, altitude: 120 } }],
    ['foto por waypoint', { params: { triggerMode: 'waypoint', altitude: 120 } }],
    [
      'L3, com a gravação da nuvem',
      { drone: { aircraftId: 'M400', payloadId: 'L3' }, battery: { usefulMin: 35 } },
    ],
  ]
  test.each(cases)('%s: nenhum voo piora, o total desce, e as linhas são as mesmas', (_, o) => {
    const n = project(o)
    const r = plan(n)
    const was = blind(n)
    expect(r.blocks.length).toBe(was.blocks.length)
    const now = totals(r, n)
    const before = totals(was, n)
    now.forEach((t, i) => expect(t).toBeLessThanOrEqual(before[i] + 1e-6))
    const sum = (l) => l.reduce((a, b) => a + b, 0)
    expect(sum(now)).toBeLessThan(sum(before) - 60)
    r.blocks.forEach((b, i) => {
      expect(b.lines.length).toBe(was.blocks[i].lines.length)
      for (const l of b.lines) expect(was.blocks[i].lines.some((q) => sameLine(l, q))).toBe(true)
      // a serpentina continua a ser uma serpentina: a rota não fica mais longa
      expect(b.timeS).toBeLessThan(was.blocks[i].timeS * 1.05)
    })
  })

  test('L3: cada linha continua a gravar do início ao fim útil, já no sentido novo', () => {
    const n = project({
      drone: { aircraftId: 'M400', payloadId: 'L3' },
      battery: { usefulMin: 35 },
    })
    const p = plan(n).planOk
    let at = 0
    p.perLine.forEach((k, i) => {
      const marks = p.perWaypoint.slice(at, at + k).filter(Boolean)
      expect(marks[0].pointCloud).toBe('start')
      expect(marks[marks.length - 1].pointCloud).toBe('end')
      expect(near(p.waypoints[at], p.lines[i][0])).toBe(true)
      at += k
    })
    expect(at).toBe(p.waypoints.length)
  })

  test('uma base atribuída à mão conta, e os blocos não mudam com as bases', () => {
    const bases = [
      [-300, 1000],
      [3300, 600],
    ]
    const n = project({ bases })
    const r = plan(n)
    const all = (id) => Object.fromEntries(r.blocks.map((b) => [b.id, id]))
    const west = plan({ ...n, blockBase: all('b0') })
    const east = plan({ ...n, blockBase: all('b1') })
    expect(west.mosaic).toEqual(east.mosaic)
    const mid = (q) =>
      q.blocks.reduce((s, b) => s + b.waypoints[0][0] + b.waypoints.at(-1)[0], 0) / q.blocks.length
    expect(mid(west)).toBeLessThan(mid(east))
  })

  // um lado inclinado chega para a procura ao espelho dar sempre a mesma rota (#200)
  const TRAPEZIO = [
    [0, 0],
    [800, 0],
    [700, 420],
    [0, 420],
  ].map(ll)
  test.each([
    ['câmara', {}, 100],
    ['dupla grelha', { crosshatch: true }, 5],
    ['com nadir', { crosshatch: true, includeNadir: true }, 5],
    ['com prolongamento', { overshoot: 30 }, 100],
  ])('bloco assimétrico, %s: começa do lado da base', (_, params, gainS) => {
    const n = project({ ring: TRAPEZIO, bases: [[0, 210]], params: { altitude: 100, ...params } })
    const r = plan(n)
    const was = blind(n)
    expect(r.blocks.length).toBe(was.blocks.length)
    const sum = (q) => totals(q, n).reduce((a, b) => a + b, 0)
    expect(sum(r)).toBeLessThan(sum(was) - gainS)
    r.blocks.forEach((b, i) => {
      for (const l of b.lines) expect(was.blocks[i].lines.some((q) => sameLine(l, q))).toBe(true)
    })
  })

  test('as maneiras de voar: as mesmas linhas, com o tempo e os extremos do plano que dão', () => {
    const variants = [
      { photoMode: 'waypoint' },
      { tieLine: true, overshootM: 20 },
      { crosshatch: true, tieLine: true },
      { crosshatch: true, includeNadir: true, coreMarks: true, waypointStops: 'marks' },
    ]
    for (const v of variants) {
      const o = { spacingM: 45, angleDeg: 70, speed: 9, photoIntervalM: 30, bufferPct: 0, ...v }
      const base = generateFlightPlan(TRAPEZIO, o)
      const ways = flightPlanWays(TRAPEZIO, o)
      expect(ways.length).toBeGreaterThan(1)
      for (const w of ways) {
        const p = w.plan()
        expect(p.stats.flightTimeS).toBeCloseTo(w.flightTimeS, 6)
        expect([p.waypoints[0], p.waypoints.at(-1)]).toEqual(w.ends)
        expect(p.waypoints.length).toBe(base.waypoints.length)
        expect(p.lines.length).toBe(base.lines.length)
        for (const l of p.lines) expect(base.lines.some((q) => sameLine(l, q))).toBe(true)
        expect(p.nadirStartLine).toEqual(base.nadirStartLine)
        // as fiadas de amarração continuam a ser as últimas da sua grelha
        expect(p.tieStartLine).toEqual(base.tieStartLine)
        const marks = (q) => q.perWaypoint?.filter((m) => m?.pointCloud).length ?? 0
        expect(marks(p)).toBe(marks(base))
      }
    }
  })

  test('não se troca de sentido para passar por cima de uma zona a não sobrevoar', () => {
    // a zona fica entre a base e o lado mais próximo dela
    const zone = [
      [-200, 80],
      [-100, 80],
      [-100, 160],
      [-200, 160],
    ].map(ll)
    const area = TRAPEZIO
    const o = { spacingM: 45, angleDeg: 90, speed: 10, photoIntervalM: 0, bufferPct: 0, holes: [] }
    const point = ll([-600, 400])
    const fly = (noFlyZones) => {
      const towards = cellTransits({
        bases: [{ id: 'b', label: 'A', point, radiusM: null }],
        vlosM: 5000,
        speed: 10,
        cells: [area],
        noFlyZones,
      })
      const w = planArea(area, [area], { ...o, towards }).waypoints
      return [w[0], w[w.length - 1]]
    }
    const box = [
      Math.min(...zone.map((p) => p[0])),
      Math.min(...zone.map((p) => p[1])),
      Math.max(...zone.map((p) => p[0])),
      Math.max(...zone.map((p) => p[1])),
    ]
    const zones = [{ ring: zone, box }]
    const count = ([a, b]) =>
      routeCrossings([point, a], zones).n + routeCrossings([b, point], zones).n
    const plain = planArea(area, [area], o).waypoints
    const limit = count([plain[0], plain[plain.length - 1]])
    expect(count(fly(null))).toBeGreaterThan(limit)
    expect(count(fly(zones))).toBeLessThanOrEqual(limit)
    // nem com uma ligação da rota por cima de uma zona
    const towards = (over) => () => [
      {
        seconds: ([a]) => 1e4 * (a[0] - area[0][0]),
        crossings: () => 0,
        routeCrossings: (w) => (w[0][0] === plain[0][0] ? 0 : over),
      },
    ]
    expect(planArea(area, [area], { ...o, towards: towards(0) }).waypoints).not.toEqual(plain)
    expect(planArea(area, [area], { ...o, towards: towards(1) }).waypoints).toEqual(plain)
  })

  // (por linhas e sem divisão, também do lado da base: voos-do-lado-da-base.test.mjs)
  test('sem bases, e com o magnetómetro nos blocos, o plano é o de sempre', () => {
    const none = project({ split: { mode: 'lines' }, bases: [] })
    expect(plan(none).planOk.lines).toEqual(blind(none).planOk.lines)
    const mag = project({
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      params: { altitude: 50, manualSpacing: 50 },
    })
    expect(plan(mag).planOk.lines).toEqual(blind(mag).planOk.lines)
  })
})

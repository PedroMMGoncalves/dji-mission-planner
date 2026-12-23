/**
 * Cada bloco começa e acaba do lado da sua base (#184): as mesmas linhas pela
 * mesma ordem, no sentido que dá menos tempo com a deslocação.
 */
import { describe, expect, test } from 'vitest'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { layoutBlocks } from '../../src/mission/baseLayout.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'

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
const plan = (n) => planMissionFromProject(n, { vlosM: 1000 })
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
const sameLine = (a, b) =>
  (near(a[0], b[0]) && near(a[1], b[1])) || (near(a[0], b[1]) && near(a[1], b[0]))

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

  test('sem bases, por linhas e com o magnetómetro, o plano é o de sempre', () => {
    const lines = project({ split: { mode: 'lines' } })
    expect(plan(lines).planOk.lines).toEqual(blind(lines).planOk.lines)
    const mag = project({
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      params: { altitude: 50, manualSpacing: 50 },
    })
    expect(plan(mag).planOk.lines).toEqual(blind(mag).planOk.lines)
  })
})

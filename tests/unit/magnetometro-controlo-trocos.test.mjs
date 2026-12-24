/**
 * Os troços de controlo do magnetómetro na mesma coluna (#198):
 * waypoints repetidos, que bloqueiam a exportação.
 */
import { describe, expect, test } from 'vitest'
import { flightGroups, lineTable } from '../../src/mission/magnetometer.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { joinControls, shortDistM } from '../../src/utils/geo.js'

const LAT = 39
const KX = 111320 * Math.cos((LAT * Math.PI) / 180)
const ll = ([x, y]) => [-8 + x / KX, LAT + y / 110950]
const xy = (p) => [(p[0] + 8) * KX, (p[1] - LAT) * 110950]
const rect = (w, h) => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
]
const basesOf = (points) =>
  points.map((p, i) => ({ id: `b${i}`, label: 'ABC'[i], point: ll(p), radiusM: null }))

const survey = (ring, { params = {}, mode = 'blocks', min = 30, bases = [] } = {}) =>
  planMissionFromProject(
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      battery: { usefulMin: min },
      ring: ring.map(ll),
      bases: basesOf(bases),
      params: { altitude: 50, manualSpacing: 50, speed: 10, angle: 90, ...params },
      split: { mode },
    },
    { vlosM: 1000 },
  )

/** Waypoints seguidos a menos de 0,5 m, em todos os voos. */
const repeated = (r) =>
  r.blocks.reduce(
    (n, b) =>
      n + b.waypoints.filter((p, i) => i > 0 && shortDistM(b.waypoints[i - 1], p) < 0.5).length,
    0,
  )

/** Pares de troços de controlo do mesmo voo, na mesma coluna, que se sobrepõem. */
const overlapping = (r) => {
  let n = 0
  for (const b of r.blocks) {
    const c = b.lines.slice(b.controlFrom).map((s) => s.map(xy))
    c.forEach(([a, z], i) => {
      const len = Math.hypot(z[0] - a[0], z[1] - a[1])
      const e = [(z[0] - a[0]) / len, (z[1] - a[1]) / len]
      for (let j = 0; j < i; j++) {
        const t = c[j].map((p) => (p[0] - a[0]) * e[0] + (p[1] - a[1]) * e[1])
        const off = c[j].map((p) => Math.abs((p[0] - a[0]) * e[1] - (p[1] - a[1]) * e[0]))
        if (Math.max(...off) < 1 && Math.min(len, Math.max(...t)) > Math.max(0, Math.min(...t)))
          n += 1
      }
    })
  }
  return n
}

describe('#198: troços de controlo na mesma coluna', () => {
  test('a coluna de um limite por cima de troços que já existiam voa-se uma vez', () => {
    const r = survey(rect(1100, 800), { params: { altitude: 100, manualSpacing: 80, angle: 30 } })
    expect(repeated(r)).toBe(0)
    expect(overlapping(r)).toBe(0)
    const t = lineTable(r.planOk, { blocks: r.blocks, overshootM: r.params.overshoot })
    expect(flightGroups(t)).toHaveLength(1)
  })

  test('dois troços seguidos que acabam e começam no mesmo ponto são um só', () => {
    const triangle = [
      [0, 0],
      [2560, 1383],
      [2298, 1672],
    ]
    const hexagon = [
      [542, 1156],
      [426, 2042],
      [230, 1601],
      [24, 1156],
      [159, 233],
      [440, 179],
    ]
    for (const [ring, angle, mode] of [
      [triangle, 0, 'blocks'],
      [hexagon, 65, 'lines'],
    ]) {
      const r = survey(ring, { params: { altitude: 100, manualSpacing: 60, angle }, mode })
      expect(repeated(r)).toBe(0)
      expect(overlapping(r)).toBe(0)
    }
  })

  test('um troço que começa onde a última linha acaba começa 1 m ao lado', () => {
    const T = [
      [0, 1803],
      [0, 766],
      [883, 766],
      [883, 0],
      [2055, 0],
      [2055, 766],
      [2939, 766],
      [2939, 1803],
    ]
    const r = survey(T, { params: { manualSpacing: 40, speed: 5, angle: 27 }, mode: 'lines' })
    expect(repeated(r)).toBe(0)
  })

  test('dois pedaços de uma linha com os prolongamentos no mesmo ponto são uma linha', () => {
    // um recorte de 40 m, duas vezes o prolongamento, que só parte a última linha
    const notch = [
      [0, 0],
      [1000, 0],
      [1000, 810],
      [620, 810],
      [620, 780],
      [580, 780],
      [580, 810],
      [0, 810],
    ]
    const r = survey(notch)
    expect(repeated(r)).toBe(0)
  })

  test('troços afastados não se juntam, e nenhuma junção atravessa uma zona', () => {
    const o = { xTol: 1, gap: 10, eps: 0.5 }
    const at = (x, lo, hi) => ({ x, lo, hi })
    const spans = (l) => l.map((j) => [j.x, j.lo, j.hi])
    expect(spans(joinControls([at(0, 0, 100), at(0.6, 108, 300)], o))).toEqual([[0.6, 0, 300]])
    expect(joinControls([at(0, 0, 100), at(0, 111, 300)], o)).toHaveLength(2)
    expect(joinControls([at(0, 0, 100), at(1.2, 50, 300)], o)).toHaveLength(2)
    // três seguidos, dados fora de ordem
    expect(spans(joinControls([at(0, 200, 300), at(0, 0, 100), at(0, 95, 205)], o))).toEqual([
      [0, 0, 300],
    ])
    const zone = (x, lo, hi) => lo < 106 && hi > 102
    expect(joinControls([at(0, 0, 102), at(0, 106, 300)], { ...o, barrier: zone })).toHaveLength(2)
    // encostado à zona, sem a atravessar
    expect(joinControls([at(0, 0, 60), at(0, 50, 102)], { ...o, barrier: zone })).toHaveLength(1)
  })
})

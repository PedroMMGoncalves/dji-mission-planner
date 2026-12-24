/**
 * Os troços de controlo do magnetómetro na mesma coluna (#198) e os menores da
 * revisão da divisão (#199): waypoints repetidos, que bloqueiam a exportação,
 * linhas do bordo com menos de dois cruzamentos por centímetros, linhas
 * repetidas a mais, e a base com que o corte conta o trânsito.
 */
import { describe, expect, test } from 'vitest'
import { layoutBlocks } from '../../src/mission/baseLayout.js'
import { stripBlocks } from '../../src/mission/magBlocks.js'
import { controlCrossings, flightGroups, lineTable } from '../../src/mission/magnetometer.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { flightBase, joinControls, shortDistM } from '../../src/utils/geo.js'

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

describe('#199: menores da revisão da divisão', () => {
  test('linhas norte-sul: a do bordo tem os dois cruzamentos', () => {
    const r = survey(rect(1520, 2520), { params: { angle: 0 } })
    const t = lineTable(r.planOk, { blocks: r.blocks, overshootM: r.params.overshoot })
    expect(controlCrossings(t).under).toBe(0)
    // e os troços crescem só 1 m para cada lado: 11 m, em vez de 10
    const ties = r.planOk.lines.slice(r.planOk.tieStartLine)
    const longest = Math.max(...ties.map((s) => shortDistM(s[0], s[1])))
    expect(longest).toBeLessThan(1520 + 2 * (r.params.overshoot + 11))
  })

  test('um voo que não cabe na bateria leva só a sua linha', () => {
    // linhas de 1500 m e depois de 9 km, que sozinhas já passam dos 30 min
    const L = [
      [0, 0],
      [1500, 0],
      [1500, 500],
      [9000, 500],
      [9000, 800],
      [0, 800],
    ]
    const r = survey(L, { mode: 'lines' })
    const over = r.blocks.filter((b) => b.timeS + b.selfTransitS + b.overheadS > r.usableS)
    expect(over.length).toBeGreaterThan(0)
    for (const b of over) expect(b.lines).toHaveLength(1)
  })

  test('a ligação entre faixas só repete uma linha se ela ligar voos', () => {
    // a primeira faixa cabe num voo; nas outras, cada linha enche um voo e
    // nenhuma repetição as liga todas
    const lines = []
    const strips = [
      [0, 200],
      [600, 2200],
      [4000, 2200],
      [7500, 2200],
    ].map(([x, len]) => {
      const from = lines.length
      for (let k = 0; k < 3; k++) lines.push([ll([x, 50 * k]), ll([x + len, 50 * k])])
      return { lines: [from, from + 1, from + 2], ties: [] }
    })
    const cut = (batteryMin) =>
      stripBlocks(
        { lines, strips },
        {
          batteryMin,
          speed: 10,
          spacingM: 50,
          overshootM: 20,
          lineChangeS: 41,
          overheadS: 0,
          overlapLines: 1,
          tiePerBlock: true,
        },
      )
    const flown = (blocks) => blocks.map((b) => b.lines.map((l) => lines.indexOf(l)))
    // antes: mais três voos, só com linhas repetidas, e duas vezes a mesma
    expect(flown(cut(7))).toEqual([[0, 1, 2], [3], [4], [5], [6], [7], [8], [9], [10], [11]])
    // com bateria para isso, a segunda faixa repete a linha que a liga à primeira
    expect(flown(cut(10))[1]).toEqual([0, 3])
  })

  test('o corte conta o trânsito da base que fica com o voo', () => {
    // a do centro do voo é B, mas é de A que o ponto mais afastado fica mais perto
    const flight = [
      [ll([0, 0]), ll([100, 0])],
      [ll([100, 50]), ll([0, 50])],
      [ll([0, 100]), ll([1500, 100])],
    ]
    const zones = basesOf([
      [900, 400],
      [300, 0],
    ]).map((b) => ({ point: b.point, radiusM: 100 }))
    expect(flightBase(flight, zones)).toBe(zones[0])
    // um raio maior também conta
    expect(flightBase(flight, [{ ...zones[0], radiusM: 700 }, zones[1]])).toBe(zones[1])
    expect(flightBase(flight, [])).toBeNull()

    const bases = [
      [0, 0],
      [1500, 1500],
    ]
    const r = survey(rect(1500, 1500), { min: 20, bases })
    const layout = layoutBlocks({
      blocks: r.blocks,
      bases: basesOf(bases),
      vlosM: 1000,
      defaultRadiusM: 100,
      speed: 10,
    })
    for (const b of r.blocks) {
      const total = b.timeS + layout.byBlock[b.id].transitS + b.overheadS
      expect(total).toBeLessThanOrEqual(r.usableS + 1)
    }
  })
})

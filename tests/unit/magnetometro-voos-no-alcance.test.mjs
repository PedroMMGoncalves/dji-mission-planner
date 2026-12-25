/**
 * Cada voo de um levantamento magnético em Blocos cabe no alcance visual: a
 * faixa inteira (a união dos seus pedaços) não passa do comprimento máximo, o
 * voo não passa do círculo que se vê do pior ponto da zona de descolagem, e a
 * figura de calibração vai com um voo que a alcance.
 *
 * O que NÃO se verifica: o desvio à volta de uma zona a não sobrevoar.
 */
import { describe, expect, test } from 'vitest'
import {
  blockLengthFor,
  cutIntoStrips,
  flightRadiusFor,
  longestStripFor,
} from '../../src/mission/magBlocks.js'
import { lineTable, reciprocalState } from '../../src/mission/magnetometer.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { planTerrainFollow } from '../../src/mission/terrainFollow.js'
import { enclosingRadius } from '../../src/mission/takeoffZones.js'

const kx = 111320 * Math.cos((38.04 * Math.PI) / 180)
const ky = 110950
const P = ([x, y]) => [-8.42 + x / kx, 38.04 + y / ky]
const xy = (p) => [(p[0] + 8.42) * kx, (p[1] - 38.04) * ky]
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
const OCTAGON = [
  [600, 0],
  [1400, 0],
  [2000, 550],
  [2000, 1350],
  [1400, 1900],
  [600, 1900],
  [0, 1350],
  [0, 550],
]
const HOLE = [rect(150, 150, 280, 230)]
const plan = (
  pts,
  { holes = [], params = {}, split = {}, vlosM = 500, battery = 35, zoneRadiusM = 100 } = {},
) =>
  planMissionFromProject(
    {
      drone: { aircraftId: 'M400', payloadId: 'R3' },
      ring: pts.map(P),
      holes: holes.map((h) => h.map(P)),
      params: { altitude: 50, manualSpacing: 50, speed: 10, angle: 90, ...params },
      battery: { usefulMin: battery },
      split: { mode: 'blocks', ...split },
    },
    { vlosM, zoneRadiusM },
  )
const calAt = (x, y) => ({
  magCalibration: true,
  magCalPlaced: true,
  magCalLon: P([x, y])[0],
  magCalLat: P([x, y])[1],
})

/** A extensão útil de cada faixa ao longo das linhas, sem a margem dos limites. */
function stripSpans(m) {
  const { lines, strips } = m.planOk
  const th = (m.params.angle * Math.PI) / 180
  const u = (p) => xy(p)[0] * Math.sin(th) + xy(p)[1] * Math.cos(th)
  return (strips ?? []).map((s) => {
    const us = s.lines.flatMap((i) => lines[i].map(u))
    return Math.max(...us) - Math.min(...us) - 2 * m.params.overshoot
  })
}
/** Os dois limites interiores passam 20 m cada um (STRIP_OVERLAP_M). */
const OVERLAP = 41
const longest = (m, vlosM, zoneRadiusM = 100) =>
  longestStripFor(vlosM, { zoneRadiusM, overshootM: m.params.overshoot })
const radii = (m) => m.blocks.map((b) => enclosingRadius(b.waypoints))

/** Nenhuma linha do levantamento fica por voar. */
function expectAllFlown(m) {
  const { lines, tieStartLine } = m.planOk
  const flown = new Set(m.blocks.flatMap((b) => b.lines))
  for (const l of lines.slice(0, tieStartLine ?? lines.length)) expect(flown.has(l)).toBe(true)
}

describe('a faixa inteira cumpre o seu máximo', () => {
  test('área com um buraco, linhas a 137°, margem de 100 m', () => {
    for (const blockShape of ['square', 'rect']) {
      const m = plan(rect(700, 600), {
        holes: HOLE,
        params: { angle: 137, magMargin: true, magMarginM: 100 },
        split: { blockShape },
      })
      expect(stripSpans(m).length).toBeGreaterThan(1)
      for (const s of stripSpans(m)) expect(s).toBeLessThanOrEqual(longest(m, 500) + OVERLAP)
    }
  })
  test('área em U, linhas a 45°, sem margem', () => {
    for (const magOverlapLines of [0, 1])
      for (const battery of [25, 35]) {
        const m = plan(U, { params: { angle: 45, magOverlapLines }, battery })
        expect(stripSpans(m).length).toBeGreaterThan(1)
        for (const s of stripSpans(m)) expect(s).toBeLessThanOrEqual(longest(m, 500) + OVERLAP)
      }
  })
})

describe('o voo cabe no alcance visual', () => {
  test('1200 × 25 m com as linhas atravessadas: corta-se a largura', () => {
    const m = plan(rect(1200, 25), { params: { angle: 0 } })
    expect(m.blocks.length).toBeGreaterThan(1)
    for (const r of radii(m)) expect(r).toBeLessThanOrEqual(400 + 1e-3)
    expectAllFlown(m)
  })
  test('1200 × 25 m com as linhas ao comprido: cortam-se as linhas', () => {
    const m = plan(rect(1200, 25), { params: { angle: 90 } })
    expect(m.planOk.strips.length).toBeGreaterThan(1)
    for (const r of radii(m)) expect(r).toBeLessThanOrEqual(400 + 1e-3)
    expectAllFlown(m)
  })
  test('uma zona de descolagem maior deixa voos mais pequenos', () => {
    const wide = plan(rect(1200, 25), { params: { angle: 0 }, zoneRadiusM: 250 })
    for (const r of radii(wide)) expect(r).toBeLessThanOrEqual(250 + 1e-3)
  })
  test('um só voo com o controlo inteiro fora do alcance leva-o cortado', () => {
    // as linhas cabem com o seu controlo; as linhas de controlo inteiras já não
    const m = plan(rect(200, 745), { params: { magControlEvery: 1 }, battery: 200 })
    expect(m.blocks).toHaveLength(1)
    expect(enclosingRadius(m.planOk.waypoints)).toBeGreaterThan(400)
    expect(m.blocks[0].clipped).toBe(true)
    for (const r of radii(m)) expect(r).toBeLessThanOrEqual(400 + 1e-3)
  })
  test('um comprimento escrito à mão não passa do que se vê', () => {
    const m = plan(rect(2400, 600), { split: { blockLengthAuto: false, blockLengthM: 2000 } })
    expect(m.blockLengthM).toBeCloseTo(longest(m, 500), 6)
    for (const s of stripSpans(m)) expect(s).toBeLessThanOrEqual(longest(m, 500) + OVERLAP)
    for (const r of radii(m)) expect(r).toBeLessThanOrEqual(400 + 1e-3)
    // nem com a folga de 10 % que uma faixa só costuma ter
    const wide = plan(rect(1.05 * longest(m, 500), 600), {
      split: { blockLengthAuto: false, blockLengthM: 2000 },
    })
    expect(wide.planOk.strips).toHaveLength(2)
  })
  test('o raio de um voo: o alcance menos a zona, com um mínimo', () => {
    expect(flightRadiusFor(1000, 100)).toBe(900)
    expect(flightRadiusFor(1000)).toBe(900)
    // com menos do que isto não cabem duas linhas com o seu controlo
    expect(flightRadiusFor(100, 100)).toBe(150)
    expect(flightRadiusFor(null, 100)).toBeNull()
  })
  test('a 1000 m de alcance os comprimentos são os de antes', () => {
    expect(longestStripFor(1000, { zoneRadiusM: 100, overshootM: 20 })).toBeCloseTo(1650, 6)
    expect(blockLengthFor({}, 2000, null, 1000, { overshootM: 20 })).toBe(1500)
    expect(longestStripFor(null)).toBeNull()
  })
  test('sem alcance visual conhecido, só a bateria corta', () => {
    const p = plan(rect(1200, 25), { params: { angle: 90 }, split: { mode: 'none' } }).planOk
    const cut = cutIntoStrips(p, { stripM: 700, speed: 10, overshootM: 20 })
    expect(cut.strips.length).toBe(2)
  })
})

describe('propriedade: em Blocos nada passa do alcance', () => {
  const shapes = {
    rectângulo: { pts: rect(200, 150) },
    estreita: { pts: rect(1200, 25) },
    U: { pts: U },
    'com buraco': { pts: rect(700, 600), holes: HOLE },
    octógono: { pts: OCTAGON },
  }
  for (const [name, { pts, holes }] of Object.entries(shapes))
    test(name, () => {
      for (const angle of [0, 45, 85, 137])
        for (const vlosM of [500, 1000])
          for (const extra of [{}, { magMargin: true, magMarginM: 100 }]) {
            const m = plan(pts, { holes, vlosM, params: { angle, ...extra } })
            const who = `${angle}° ${vlosM} m ${JSON.stringify(extra)}`
            for (const s of stripSpans(m))
              expect(s, who).toBeLessThanOrEqual(longest(m, vlosM) + OVERLAP)
            for (const r of radii(m)) expect(r, who).toBeLessThanOrEqual(vlosM - 100 + 1e-3)
            expectAllFlown(m)
          }
    })
})

describe('a figura de calibração fica ao alcance do voo que a faz', () => {
  test('a faixa mais próxima do ponto voa-se primeiro, com a figura', () => {
    // o ponto está no lado oposto ao da primeira faixa
    const m = plan(rect(3000, 700), { vlosM: 1000, params: calAt(2900, 100) })
    const first = m.blocks[0]
    expect(first.calibration).toBe(true)
    expect(first.controlFrom ?? first.lines.length).toBeGreaterThan(8)
    for (const r of radii(m)) expect(r).toBeLessThanOrEqual(900 + 1e-3)
    // sem calibração são as mesmas faixas e o mesmo número de voos
    const plain = plan(rect(3000, 700), { vlosM: 1000 })
    expect(m.planOk.strips.length).toBe(plain.planOk.strips.length)
    expectAllFlown(m)
  })
  test('do outro lado da faixa, ela voa-se ao contrário', () => {
    for (const y of [-50, 2650]) {
      const m = plan(rect(1900, 2600), { vlosM: 1000, params: calAt(100, y) })
      const first = m.blocks[0]
      expect(first.controlFrom ?? first.lines.length).toBeGreaterThan(8)
      for (const r of radii(m)) expect(r).toBeLessThanOrEqual(900 + 1e-3)
      expectAllFlown(m)
    }
  })
  test('longe de todas as linhas, a figura faz um voo só seu, no ponto marcado', () => {
    const m = plan(rect(1200, 700), { params: calAt(-900, -900) })
    const [first, second] = m.blocks
    expect(first.lines).toEqual(m.planOk.lines.slice(0, 8))
    expect(first.calibration).toBe(true)
    expect(second.calibration).toBeUndefined()
    for (const r of radii(m)) expect(r).toBeLessThanOrEqual(400 + 1e-3)
    // só a figura sobe à altura de calibração
    const tf = planTerrainFollow({ elevationAt: () => 100 }, m.planOk, {
      blocks: m.blocks,
      refElev: 100,
      agl: 50,
    })
    const top = (b) => Math.max(...b.waypoints.map((w) => w[2]))
    expect(top(tf.blocks3[0])).toBeCloseTo(120, 3)
    expect(top(tf.blocks3[1])).toBeCloseTo(50, 3)
  })
  test('as linhas nos dois sentidos ficam com as normais, no voo a seguir', () => {
    for (const battery of [11, 12, 13, 14, 16, 18, 20, 25, 35]) {
      const m = plan(rect(1200, 700), {
        params: { ...calAt(-900, -900), magReciprocal: true },
        battery,
      })
      expect(m.blocks[0].lines).toHaveLength(8)
      expect(m.blocks.filter((b) => b.calibration).map((b) => b.id)).toEqual([1])
      const rows = lineTable(m.planOk, { blocks: m.blocks, overshootM: m.params.overshoot })
      expect(reciprocalState(m.planOk, rows)).toBeNull()
      for (const r of radii(m)) expect(r).toBeLessThanOrEqual(400 + 1e-3)
    }
  })
  test('o preflight diz que a figura vai sozinha', () => {
    const codes = (alone) =>
      preflightArea({
        plan: { lines: [], waypoints: [P([0, 0]), P([1, 1])], stats: {} },
        magnetometer: {
          altitudeM: 50,
          spacingM: 50,
          overshootM: 20,
          calibration: { on: true, placed: true, applied: true, sideM: 150, heightM: 120, alone },
        },
      }).map((i) => `${i.level}:${i.code}`)
    expect(codes(true)).toContain('warn:mag-cal-alone')
    expect(codes(false)).not.toContain('warn:mag-cal-alone')
  })
})

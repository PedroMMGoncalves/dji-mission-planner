/**
 * Alturas do levantamento magnético sobre o relevo (#140): linhas e linhas de
 * controlo na mesma superfície, a altura planeada na tabela e a descida
 * depois da calibração (#144).
 */
import { describe, expect, it } from 'vitest'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { planTerrainFollow } from '../../src/mission/terrainFollow.js'
import {
  crossingHeights,
  crossingLimitM,
  lineHeights,
  magToleranceM,
} from '../../src/mission/magHeights.js'
import { lineTable, lineTableCsv } from '../../src/mission/magnetometer.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const kx = metersPerDegLon(38)
const P = (x, y) => [-8 + x / kx, 38 + y / M_PER_DEG_LAT]
const ground = (f) => ({
  elevationAt: (lon, lat) => f((lon + 8) * kx, (lat - 38) * M_PER_DEG_LAT),
  resolutionM: 10,
})
const mission = (params = {}, mode = 'none') =>
  planMissionFromProject({
    drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
    ring: [P(0, 0), P(1000, 0), P(1000, 1000), P(0, 1000)],
    params: { altitude: 30, manualSpacing: 30, speed: 10, angle: 90, ...params },
    battery: { usefulMin: 30 },
    split: { mode },
  })
const flightsOf = (m, tf) =>
  tf.blocks3
    ? tf.blocks3.map((b) => ({ tf: b, controlFrom: b.controlFrom ?? null }))
    : [{ tf, controlFrom: m.planOk.tieStartLine }]
const follow = (m, terrain, opts = {}) =>
  planTerrainFollow(terrain, m.planOk, {
    blocks: m.blocks,
    refElev: 200,
    agl: 30,
    toleranceM: 3,
    ...opts,
  })

describe('#140: linhas e controlo à mesma altura onde se cruzam', () => {
  const slope = ground((x, y) => 200 + 0.2 * y)
  it('num declive de 20 % perpendicular às linhas, 6 m com o corredor de sempre e 0 em círculo', () => {
    const m = mission()
    const before = crossingHeights(flightsOf(m, follow(m, slope)), 3)
    expect(before.maxM).toBeCloseTo(6, 0)
    expect(before.n).toBe(before.total)
    const after = crossingHeights(flightsOf(m, follow(m, slope, { disc: true })), 3)
    expect(after.maxM).toBeLessThan(0.3)
    expect(after.n).toBe(0)
  })
  it('em blocos e em relevo ondulado, dentro do que a tolerância dá', () => {
    const m = mission({}, 'blocks')
    const hills = ground(
      (x, y) => 200 + 15 * Math.sin((2 * Math.PI * x) / 300) * Math.cos((2 * Math.PI * y) / 300),
    )
    const r = crossingHeights(flightsOf(m, follow(m, hills, { disc: true, toleranceM: 1 })), 3)
    expect(r.total).toBeGreaterThan(20)
    expect(r.maxM).toBeLessThan(2.2)
  })
  it('a margem de segurança não diminui: nunca abaixo da pedida menos a tolerância', () => {
    const m = mission()
    const tf = follow(m, slope, { disc: true })
    for (const h of lineHeights(tf, { ...slope, refElev: 200 }))
      expect(h.min).toBeGreaterThan(30 - 3)
  })
  it('perfis degenerados e linhas paralelas ao controlo não contam', () => {
    const w = (x, y, h) => [...P(x, y), h]
    // linha (0,0)→(100,0), uma paralela, uma que a não alcança e uma sem comprimento
    const tf = {
      waypoints: [
        w(0, 0, 10),
        w(100, 0, 10),
        w(0, 50, 9),
        w(100, 50, 9),
        w(200, 10, 5),
        w(200, 60, 5),
        w(50, -10, 30),
        w(50, 10, 30),
      ],
      perLine: [2, 2, 2, 2],
    }
    const r = crossingHeights(
      [
        { tf, controlFrom: 1 },
        { tf: null, controlFrom: 0 },
      ],
      2,
    )
    expect(r).toEqual({ maxM: 20, n: 1, total: 1 })
    expect(crossingHeights([{ tf, controlFrom: null }], 2)).toBeNull()
    expect(magToleranceM(4, { altitudeM: 0, spacingM: 0 })).toBe(4)
    expect(crossingLimitM(0)).toBe(2)
  })
  it('sem linhas de controlo não há cruzamentos', () => {
    const m = mission({ magControlEvery: 0 })
    expect(crossingHeights(flightsOf(m, follow(m, slope)), 3)).toBeNull()
    expect(crossingHeights(null, 3)).toBeNull()
  })
})

describe('tolerância do seguimento de terreno', () => {
  it('um vigésimo da altura, espaçamento/2π, e nunca abaixo de 1 m', () => {
    expect(magToleranceM(5, { altitudeM: 100, spacingM: 50 })).toBe(5)
    expect(magToleranceM(5, { altitudeM: 30, spacingM: 30 })).toBe(1.5)
    expect(magToleranceM(5, { altitudeM: 100, spacingM: 15 })).toBe(2.4)
    expect(magToleranceM(5, { altitudeM: 5, spacingM: 50 })).toBe(1)
    expect(crossingLimitM(15)).toBe(2)
    expect(crossingLimitM(80)).toBe(8)
  })
})

describe('a tabela das linhas leva a altura planeada', () => {
  const m = mission()
  const slope = ground((x, y) => 200 + 0.2 * y)
  const tf = follow(m, slope, { disc: true })
  it('média, mínima, máxima e pedida', () => {
    const heights = { '': lineHeights(tf, { ...slope, refElev: 200, overshootM: 20 }) }
    const rows = lineTable(m.planOk, { heightM: 30, overshootM: 20, heights })
    expect(rows[0].heightAglM).toBeCloseTo(36, 0)
    expect(rows[0].heightReqM).toBe(30)
    const [head, first] = lineTableCsv(rows).split('\n')
    expect(head.endsWith('speed_ms,height_min_m,height_max_m,height_req_m')).toBe(true)
    expect(first.split(',').at(-1)).toBe('30')
    expect(first.split(',')).toHaveLength(head.split(',').length)
  })
  it('uma linha com poucos metros úteis também tem altura (#152)', () => {
    const w = (x) => [...P(x, 0), 30]
    const short = { waypoints: [w(0), w(48)], perLine: [2] }
    const [h] = lineHeights(short, { elevationAt: () => 200, refElev: 200, overshootM: 20 })
    expect(h.mean).toBeCloseTo(30, 6)
  })
  it('sem relevo fica a pedida', () => {
    expect(lineTable(m.planOk, { heightM: 30 })[0].heightAglM).toBe(30)
    expect(lineHeights(tf, { elevationAt: null, refElev: 200 })).toEqual([])
    const nothing = lineHeights(tf, { elevationAt: () => null, refElev: 200 })
    expect(nothing[0]).toBeNull()
  })
})

describe('#144: a descida da calibração reparte-se pela ligação', () => {
  it('nenhum troço da ligação desce mais depressa do que a ligação inteira pede', () => {
    const m = mission({
      magCalibration: true,
      magCalPlaced: true,
      magCalLon: P(-400, -400)[0],
      magCalLat: P(-400, -400)[1],
    })
    const hills = ground((x) => 200 + 10 * Math.sin(x / 60))
    const tf = follow(m, hills, { disc: true })
    const n = tf.perLine.slice(0, m.planOk.calLines).reduce((a, b) => a + b, 0)
    const link = tf.waypoints.slice(n - 1, n + tf.perLink[m.planOk.calLines] + 1)
    expect(link.length).toBeGreaterThan(2)
    for (let i = 1; i < link.length; i++) {
      const d = Math.hypot(
        (link[i][0] - link[i - 1][0]) * kx,
        (link[i][1] - link[i - 1][1]) * M_PER_DEG_LAT,
      )
      expect(Math.abs(link[i][2] - link[i - 1][2]) / (d / 10)).toBeLessThan(4)
    }
    expect(tf.waypoints.every((w) => Math.abs(w[2] * 10 - Math.round(w[2] * 10)) < 1e-9)).toBe(true)
  })
})

describe('preflight', () => {
  it('avisa da diferença de altura e diz a tolerância usada', () => {
    const m = mission()
    const items = preflightArea({
      plan: m.planOk,
      terrainFollow: { enabled: true, tolerance: 5 },
      terrainCovers: true,
      terrainResult: { waypoints: m.planOk.waypoints },
      magnetometer: {
        overshootM: 20,
        speed: 10,
        cutS: 2,
        lineChangeS: 41,
        overheadMin: 3.5,
        shortLines: 0,
        crossingHeights: { maxM: 6, n: 4, total: 10 },
        toleranceM: 3,
        toleranceAskedM: 5,
      },
    }).map((i) => i.code)
    expect(items).toContain('mag-crossing-height')
    expect(items).toContain('mag-tolerance')
  })
})

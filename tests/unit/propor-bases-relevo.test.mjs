/**
 * «Propor bases» em relevo inclinado e a voar baixo (20 m): quase não há sítios com 50 m
 * planos à volta, e os que há não vêem os voos. E uma proposta feita antes de mudar a
 * altura, que ficava presa. Relevo sintético, voos em faixas diagonais.
 */
import { describe, expect, test } from 'vitest'
import { computeZones, layoutBlocks } from '../../src/mission/baseLayout.js'
import { createBaseProposalRun, withoutProposed } from '../../src/mission/baseProposal.js'
import { createSightCheck, sightWarned } from '../../src/mission/baseSight.js'
import { createProposalPass, siteInfo } from '../../src/mission/baseSites.js'
import { moveBase, normalizeBases } from '../../src/mission/bases.js'
import { SITE_SMALL_ZONE_M } from '../../src/mission/limits/bases.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const lon0 = -8
const lat0 = 40
const mLon = metersPerDegLon(lat0)
const em = (x, y) => [lon0 + x / mLon, lat0 + y / M_PER_DEG_LAT]
const [W, L] = [700, 1500]

const hash = (i, j, s) => {
  const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453
  return v - Math.floor(v)
}
const soft = (t) => t * t * (3 - 2 * t)
const noise = (x, y, s) => {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [u, v] = [soft(x - i), soft(y - j)]
  const row = (k) => hash(i, k, s) * (1 - u) + hash(i + 1, k, s) * u
  return row(j) * (1 - v) + row(j + 1) * v
}
/** Montes e vales com `amp` metros de desnível. */
const hills = (seed, amp) => (lon, lat) => {
  const x = (lon - lon0) * mLon
  const y = (lat - lat0) * M_PER_DEG_LAT
  const n = (d, s) => noise(x / d, y / d, seed + s)
  return 400 + amp * (n(500, 0) + 0.45 * n(220, 9) + 0.12 * n(90, 17))
}

/** Faixas a 45 graus, de 130 m, com linhas a 30 m. */
function diagonalFlights() {
  const span = (q) => [Math.max(0, -q), Math.min(W, L - q)]
  const line = (q) => {
    const [a, b] = span(q)
    return b - a > 10 ? [em(a, q + a), em(b, q + b)] : null
  }
  const out = []
  for (let c = -W; c < L; c += 130) {
    const lines = []
    for (let q = c + 15; q < c + 130; q += 30) {
      const l = line(q)
      if (l) lines.push(lines.length % 2 ? l.reverse() : l)
    }
    if (!lines.length) continue
    const [p, q] = [lines[0], lines.at(-1)]
    const cellRing = [...p, ...q].map((x) => x.slice())
    out.push({ id: out.length + 1, cellRing, lines, waypoints: lines.flat() })
  }
  return out
}

const blocks = diagonalFlights()
const A = { id: 'b1', label: 'A', point: em(350, 750), radiusM: null }
const zonesOf = (bases, elevationAt) =>
  computeZones(bases, { elevationAt, radiusM: 100, maxReliefM: 10 })
function propose(elevationAt, altitudeM, bases = [A], manual = {}, run = createBaseProposalRun) {
  const r = run({
    ...{ blocks, bases, manual, zones: zonesOf(bases, elevationAt), vlosM: 1000 },
    ...{ defaultRadiusM: 100, maxReliefM: 10, altitudeM, terrainFollow: true },
    terrain: { elevationAt },
    mapProposed: true,
  })
  expect(r.step(() => false)).toBe(true)
  return r.result()
}
/** Quantos voos ficam com aviso, com as bacias do painel. */
function warned(elevationAt, altitudeM, { bases, blockBase }) {
  const zones = zonesOf(bases, elevationAt)
  const layout = layoutBlocks({
    ...{ blocks, bases, zones, manual: blockBase, vlosM: 1000, defaultRadiusM: 100 },
    elevationAt,
  })
  const sight = createSightCheck({
    ...{ elevationAt, altitudeM, terrainFollow: true, obstacleM: 0, resolutionM: 0 },
    ...{ eyeHeightM: 1.7, antennaHeightM: 1.5 },
  })
  const jobs = sight.jobs(blocks, bases, zones, layout)
  sight.ask(jobs)
  while (!sight.step());
  return jobs.filter((j) => sightWarned(sight.of(j))).length
}

describe('propor bases em relevo inclinado, a 20 m', () => {
  test.each([
    [4, 170],
    [8, 170],
    [2, 120],
  ])('relevo %i (%i m): ficam menos voos mal vistos do que só com sítios planos', (s, amp) => {
    const e = hills(s, amp)
    const flat = warned(e, 20, propose(e, 20, [A], {}, createProposalPass))
    const res = propose(e, 20)
    const now = warned(e, 20, res)
    expect(flat).toBeGreaterThanOrEqual(5)
    expect(now).toBeLessThanOrEqual(flat / 2)
    expect(res.stillWarned).toBe(now)
  })

  test('com sítios planos que chegam, não se procuram os pequenos', () => {
    const e = hills(1, 60)
    const res = propose(e, 100)
    expect(res.stillWarned).toBe(0)
    expect(res).toMatchObject(propose(e, 100, [A], {}, createProposalPass))
  })

  test('todas as bases propostas têm onde descolar', () => {
    const e = hills(4, 170)
    for (const b of propose(e, 20).bases.filter((x) => x.proposed)) {
      const site = siteInfo(b.point, { elevationAt: e, minZoneM: SITE_SMALL_ZONE_M })
      expect(site?.radiusM).toBeGreaterThanOrEqual(SITE_SMALL_ZONE_M)
    }
  })
})

describe('propor de novo depois de mudar a altura', () => {
  test.each([2, 3, 4, 5, 8])('relevo %i: não fica pior do que antes nem preso', (s) => {
    const e = hills(s, 170)
    const first = propose(e, 100)
    const before = warned(e, 20, first)
    const again = propose(e, 20, first.bases, first.blockBase)
    const after = warned(e, 20, again)
    expect(before).toBeGreaterThan(2)
    expect(after).toBeLessThanOrEqual(warned(e, 20, propose(e, 20)))
    expect(again.bases[0]).toEqual(A)
  })

  test('um voo que o operador deu a uma base marcada fica nela', () => {
    const e = hills(4, 170)
    const first = propose(e, 100)
    const r = createBaseProposalRun({
      ...{ blocks, bases: first.bases, zones: zonesOf(first.bases, e), vlosM: 1000 },
      ...{ defaultRadiusM: 100, maxReliefM: 10, altitudeM: 20, terrainFollow: true },
      ...{ manual: { ...first.blockBase, 1: 'b1' }, terrain: { elevationAt: e } },
    })
    r.step(() => false)
    expect(r.result().blockBase[1]).toBe('b1')
  })

  test('largam-se as propostas; as marcadas, as arrastadas e as já voadas ficam', () => {
    const p = (id) => ({ id, label: id, point: em(0, 0), radiusM: null, proposed: true })
    const bases = [A, p('b2'), ...moveBase([p('b3')], 'b3', em(9, 9)), p('b4')]
    const layout = { byBlock: { 1: { baseId: 'b2' }, 4: { baseId: 'b4' } } }
    const manual = { 1: 'b2', 2: 'b1', 3: 'b3', 4: 'b4' }
    const free = withoutProposed(bases, manual, layout, [{ id: 1 }, { id: 4, fixed: true }])
    expect(free.bases.map((b) => b.id)).toEqual(['b1', 'b3', 'b4'])
    expect(free.manual).toEqual({ 2: 'b1', 3: 'b3', 4: 'b4' })
    // um voo mal visto que ela prendeu a uma base marcada também se larga
    const weak = withoutProposed(bases, manual, layout, [{ id: 2 }], {}, new Set([2]))
    expect(weak.manual).toEqual({ 3: 'b3' })
    // e o projecto gravado não esquece que foi arrastada
    expect(normalizeBases(bases).map((b) => Boolean(b.moved))).toEqual([false, false, true, false])
  })
})

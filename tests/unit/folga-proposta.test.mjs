/**
 * «Propor bases» e a folga automática da «Bateria» (#262): a proposta faz-se para os
 * blocos que há, e aceite ela os blocos têm de ser os mesmos. Com as bases novas a
 * contar na folga, a deslocação mais curta deixava-os crescer, e as bases acabadas de
 * propor já não os viam inteiros.
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { abrirSessao } from '../lib/sessao.mjs'
import {
  applyProposal,
  layoutBlocks,
  proposalTargets,
  proposeMoreBases,
} from '../../src/mission/baseLayout.js'
import { addBase, countedBases, moveBase, normalizeBases } from '../../src/mission/bases.js'
import { cellLayoutOf } from '../../src/mission/areaPipeline/division.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject, serializeProject } from '../../src/mission/project.js'
import { enclosingRadius, flightRadiusFor } from '../../src/mission/takeoffZones.js'

const LAT = 39
const LON = -8
const MX = 111320 * Math.cos((LAT * Math.PI) / 180)
const MY = 110950
const ll = ([x, y]) => [LON + x / MX, LAT + y / MY]
const VLOS_M = 500
const ZONE_M = 100
const ctx = { vlosM: VLOS_M, zoneRadiusM: ZONE_M }

/** Uma área w × h em «Bateria», com uma base do operador `d` metros a poente. */
const project = ([w, h], d, crosshatch, over = {}) => ({
  drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
  battery: { usefulMin: 28 },
  ring: [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ].map(ll),
  holes: [],
  bases: [{ id: 'b1', label: 'A', point: ll([-d, h / 2]), radiusM: null }],
  params: { ...DEFAULT_PARAMS, altitude: 60, speed: 8, angle: 0, crosshatch },
  split: { ...DEFAULT_SPLIT, mode: 'battery', ...over },
})

const cellsOf = (m) => m.mosaic.cells.map((c) => c.ring)

/** Os blocos que a base de cada um não vê inteiro. */
const unseen = (m, bases, manual) => {
  const L = layoutBlocks({
    blocks: m.blocks,
    bases,
    manual,
    vlosM: VLOS_M,
    defaultRadiusM: ZONE_M,
    speed: m.speed,
  })
  return m.blocks.filter((b) => !L.byBlock[b.id].withinVlos).map((b) => b.id)
}

const propose = (m, bases, manual = {}) =>
  proposeMoreBases({
    blocks: m.blocks,
    bases,
    manual,
    vlosM: VLOS_M,
    defaultRadiusM: ZONE_M,
  })

/** O projecto com a proposta aceite. */
const accepted = (n, m, p) => ({
  ...n,
  bases: p.bases,
  blockBase: p.blockBase,
  blockBaseLayout: {
    ...cellLayoutOf({ tiles: cellsOf(m), gridCells: null }),
    ring: m.ring,
  },
})

const SIZES = [
  [900, 900],
  [1000, 800],
  [1200, 900],
  [1500, 1000],
]
const CASES = SIZES.flatMap((size) =>
  [600, 900, 1200].flatMap((d) => [false, true].map((x) => ({ size, d, x }))),
)

describe('aceitar a proposta de bases não muda os blocos', () => {
  test('nenhum voo novo fora do alcance, num varrimento de áreas, bases e linhas', () => {
    let withSlack = 0
    for (const { size, d, x } of CASES) {
      const name = `${size.join(' x ')} m, base a ${d} m${x ? ', cruzada' : ''}`
      const n = project(size, d, x)
      const before = planMissionFromProject(n, ctx)
      const p = propose(before, n.bases)
      expect(p.added, name).toBeGreaterThan(0)
      const after = planMissionFromProject(accepted(n, before, p), ctx)
      expect(cellsOf(after), name).toEqual(cellsOf(before))
      expect(after.autoSlack, name).toEqual(before.autoSlack)
      expect(unseen(after, p.bases, after.blockBase?.map ?? p.blockBase), name).toEqual([])
      for (const b of after.blocks)
        expect(enclosingRadius(b.waypoints), name).toBeLessThanOrEqual(
          flightRadiusFor(VLOS_M, ZONE_M) + 1,
        )
      // e outra proposta não tem nada a acrescentar
      expect(propose(after, p.bases, p.blockBase).added, name).toBe(0)
      if (before.autoSlack) withSlack += 1
    }
    // (sem casos com folga automática, o varrimento não ensaiava nada)
    expect(withSlack).toBeGreaterThanOrEqual(CASES.length / 2)
  }, 120000)

  test('as bases acabadas de propor ficam marcadas, no projecto gravado e reaberto', () => {
    const n = project([900, 900], 900, true)
    const m = planMissionFromProject(n, ctx)
    const p = propose(m, n.bases)
    expect(p.bases[0]).toEqual(n.bases[0])
    expect(p.bases.slice(1).every((b) => b.proposed === true)).toBe(true)
    const saved = JSON.parse(JSON.stringify(serializeProject(accepted(n, m, p))))
    const read = normalizeProject(saved)
    expect(read.bases.map((b) => b.proposed ?? false)).toEqual([
      false,
      ...p.bases.slice(1).map(() => true),
    ])
    const after = planMissionFromProject({ ...accepted(n, m, p), bases: read.bases }, ctx)
    expect(cellsOf(after)).toEqual(cellsOf(m))
  })
})

describe('as bases com que a divisão conta', () => {
  const mine = { id: 'b1', label: 'A', point: ll([0, 0]), radiusM: null }
  const { bases } = applyProposal({
    bases: [mine],
    proposal: [{ point: ll([500, 0]), blockIds: [1] }],
    blocks: [],
    vlosM: VLOS_M,
  })

  test('as do operador, e não as propostas', () => {
    expect(countedBases(bases)).toEqual([mine])
    expect(countedBases(addBase(bases, ll([900, 0])).bases)).toHaveLength(2)
    expect(countedBases(null)).toEqual([])
  })

  test('uma proposta arrastada continua proposta', () => {
    const moved = moveBase(bases, bases[1].id, ll([520, 10]))
    expect(moved[1].point).toEqual(ll([520, 10]))
    expect(countedBases(moved)).toEqual([mine])
  })

  test('de um ficheiro, só `true` vale', () => {
    const read = normalizeBases([{ ...mine, proposed: 'sim' }, bases[1]])
    expect(read[0]).not.toHaveProperty('proposed')
    expect(read[1].proposed).toBe(true)
  })
})

describe('blocos que mudaram depois da proposta', () => {
  const block = (id, x, half) => ({
    id,
    ring: [
      [x - half, -half],
      [x + half, -half],
      [x + half, half],
      [x - half, half],
    ].map(ll),
    waypoints: [ll([x - half, -half]), ll([x + half, half])],
  })
  const base = (over) => ({ id: 'b2', label: 'B', point: ll([0, 0]), radiusM: null, ...over })
  const targets = (blocks, bases, manual) =>
    proposalTargets({ blocks, bases, manual, vlosM: VLOS_M, defaultRadiusM: ZONE_M }).map(
      (b) => b.id,
    )

  test('o que uma base proposta já não vê volta a pedir base; o que está à mão numa do operador, não', () => {
    const blocks = [block(1, 0, 150), block(2, 700, 150)]
    const manual = { 1: 'b2', 2: 'b2' }
    expect(targets(blocks, [base({ proposed: true })], manual)).toEqual([2])
    expect(targets(blocks, [base({})], manual)).toEqual([])
  })

  test('um bloco que não se vê inteiro de lado nenhum fica com a base que tem', () => {
    const blocks = [block(1, 700, 400)]
    expect(targets(blocks, [base({ proposed: true })], { 1: 'b2' })).toEqual([])
  })
})

describe('no painel', () => {
  let s
  beforeEach(async () => {
    s = await abrirSessao()
  })
  afterEach(() => s.fechar())

  test('os mesmos blocos do que no motor, antes e depois de aceitar', async () => {
    const n = project([900, 900], 900, true)
    await s.abrir({ app: 'dji-mission-planner', version: 2, ...n })
    const engine = () =>
      planMissionFromProject(normalizeProject(s.gravado()), {
        vlosM: s.hw.vlosM,
        zoneRadiusM: s.hw.equipment.zoneRadiusM,
        zoneMaxReliefM: s.hw.equipment.zoneMaxReliefM,
      })
    const tiles = s.geom.tiles
    const slack = s.geom.autoSlack
    expect(slack).not.toBeNull()
    expect(cellsOf(engine())).toEqual(tiles)
    await s.act(() => s.actions.proposeBasesForBlocks())
    // (a proposta corre em fatias)
    for (let i = 0; i < 200 && s.basesState.bases.length < 2; i++)
      await s.act(() => new Promise((done) => setTimeout(done, 10)))
    const { bases } = s.basesState
    expect(bases.length).toBeGreaterThan(1)
    expect(s.geom.tiles).toEqual(tiles)
    expect(s.geom.autoSlack).toEqual(slack)
    expect(cellsOf(engine())).toEqual(tiles)
    expect(s.area.blocks.every((b) => s.area.baseLayout.byBlock[b.id].withinVlos)).toBe(true)
    // apagada a base do operador, as propostas não passam a contar
    await s.act(() => s.basesState.setBases(bases.slice(1)))
    expect(s.geom.autoSlack).toBeNull()
    expect(cellsOf(engine())).toEqual(s.geom.tiles)
  })
})

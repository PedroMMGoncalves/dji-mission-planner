/**
 * «Propor bases» sem máximo: cada voo vai para a base que o vê de mais perto (METODOS
 * §4.1). A gulosa dava os blocos ao primeiro sítio que os cobria e fixava-os lá: numa
 * área de 153 ha, cinco voos à volta da B pertenciam à A.
 */
import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { layoutBlocks, proposalNotes, proposeMoreBases } from '../../src/mission/baseLayout.js'
import { createBaseProposalRun } from '../../src/mission/baseProposal.js'
import { P, rect } from '../lib/missao-com-zonas.mjs'

const block = (id, x0, y0, x1, y1) => {
  const ring = rect(x0, y0, x1, y1).map(P)
  return { id, waypoints: ring, cellRing: ring, lines: [[ring[0], ring[1]]] }
}
const grid = fc
  .record({
    nx: fc.integer({ min: 1, max: 6 }),
    ny: fc.integer({ min: 1, max: 5 }),
    w: fc.integer({ min: 150, max: 700 }),
    h: fc.integer({ min: 150, max: 700 }),
    skew: fc.integer({ min: 0, max: 200 }),
  })
  .map(({ nx, ny, w, h, skew }) =>
    Array.from({ length: nx * ny }, (_, i) => {
      const [c, r] = [i % nx, Math.floor(i / nx)]
      return block(i + 1, c * w + r * skew, r * h, (c + 1) * w + r * skew, (r + 1) * h)
    }),
  )
const own = fc.array(
  fc.record({
    x: fc.integer({ min: -300, max: 2500 }),
    y: fc.integer({ min: -300, max: 2500 }),
  }),
  { maxLength: 2 },
)
const OPTS = { vlosM: 1000, defaultRadiusM: 100 }
const run = (args) => {
  const r = createBaseProposalRun(args)
  r.step(() => false)
  return r.result()
}

function nearestHolds(res, blocks) {
  const at = (manual) => layoutBlocks({ blocks, bases: res.bases, manual, ...OPTS })
  const [real, auto] = [at(res.blockBase), at({})]
  for (const b of blocks) {
    expect(real.byBlock[b.id].baseId).toBe(auto.byBlock[b.id].baseId)
    expect(real.byBlock[b.id].manual).toBe(false)
  }
  return real
}

describe('sem máximo de voos por base', () => {
  test('em áreas ao acaso, cada voo é da base mais perto, e nenhuma nova fica vazia', () => {
    fc.assert(
      fc.property(grid, own, (blocks, marked) => {
        const bases = marked.map((m, i) => ({
          id: `b${i}`,
          label: 'AB'[i],
          point: P([m.x, m.y]),
          radiusM: null,
        }))
        for (const res of [
          run({ blocks, bases, ...OPTS }),
          proposeMoreBases({ blocks, bases, ...OPTS }),
        ]) {
          const real = nearestHolds(res, blocks)
          const mine = new Set(bases.map((b) => b.id))
          for (const b of real.bases) if (!mine.has(b.id)) expect(b.blockIds).not.toEqual([])
          const empty = real.bases.filter((b) => mine.has(b.id) && !b.blockIds.length)
          expect(res.idle).toEqual(res.added ? empty.map((b) => b.label) : [])
          // só são precisas duas perto se uma não alcança os voos das duas; a que o
          // operador marcou não se tira, mas diz-se que se dispensa
          for (const p of res.near) if (p.alone) expect(p.had).toBe(true)
        }
      }),
      { numRuns: 60 },
    )
  })

  test('com relevo, os voos ficam na mais perto das que os vêem bem', () => {
    const blocks = Array.from({ length: 12 }, (_, i) => {
      const [c, r] = [i % 4, Math.floor(i / 4)]
      return block(i + 1, c * 380, r * 380, (c + 1) * 380, (r + 1) * 380)
    })
    const res = run({
      blocks,
      ...OPTS,
      terrain: { elevationAt: () => 100, resolutionM: 30 },
      altitudeM: 60,
      terrainFollow: true,
    })
    nearestHolds(res, blocks)
  })

  test('duas bases perto: diz qual dispensa a outra, ou que nenhuma chega', () => {
    // a A só alcança o voo da esquerda; a do meio alcança os dois
    const blocks = [block(1, 0, 0, 500, 400), block(2, 500, 0, 1000, 400)]
    const bases = [{ id: 'b1', label: 'A', point: P([200, 200]), radiusM: null }]
    const layout = (list) => layoutBlocks({ blocks, bases: list, ...OPTS })
    const B = { id: 'b2', label: 'B', point: P([450, 200]), radiusM: null }
    const notes = (o) =>
      proposalNotes({ layout: layout([...bases, B]), blocks, had: new Set(['b1']), ...o })
    expect(notes({ vlosM: 850 }).near).toEqual([
      { a: 'A', b: 'B', m: expect.closeTo(250, -1), alone: 'B', had: true },
    ])
    expect(notes({ vlosM: 560, had: new Set() }).near).toEqual([])
    const far = proposalNotes({
      layout: layout([...bases, { ...B, point: P([460, 200]) }]),
      blocks,
      had: new Set(),
      vlosM: 850,
    })
    expect(far.near[0]).toMatchObject({ alone: 'B', had: false })
    expect(proposalNotes({ layout: null, blocks: null, had: new Set(), vlosM: 1000 })).toEqual({
      idle: [],
      near: [],
    })
  })

  test('com máximo, a proposta continua a mandar nos seus blocos', () => {
    const blocks = Array.from({ length: 6 }, (_, i) => block(i + 1, i * 300, 0, (i + 1) * 300, 300))
    const res = run({ blocks, ...OPTS, maxBlocksPerBase: 2 })
    expect(Object.keys(res.blockBase)).toHaveLength(6)
    const l = layoutBlocks({ blocks, bases: res.bases, manual: res.blockBase, ...OPTS })
    for (const b of l.bases) expect(b.blockIds.length).toBeLessThanOrEqual(2)
  })
})

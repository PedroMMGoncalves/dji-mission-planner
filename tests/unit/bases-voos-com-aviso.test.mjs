/**
 * «Propor bases» e os voos que a sua base alcança mas vê mal (#269): o relevo corta a
 * vista ou o rádio, o preflight avisa, e a proposta só olhava para a distância. Uma
 * crista entre a base do operador e parte dos voos, com relevo analítico.
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { abrirSessao } from '../lib/sessao.mjs'
import { expectFast } from '../lib/perf.mjs'
import { computeZones, layoutBlocks } from '../../src/mission/baseLayout.js'
import { createBaseProposalRun } from '../../src/mission/baseProposal.js'
import { SITE_FINE_TRIES } from '../../src/mission/baseSites.js'
import { sightBetter, sightOf, sightWarned } from '../../src/mission/baseSight.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { VIEWSHED_WARN_FRAC, preflightArea } from '../../src/mission/preflight.js'
import {
  createViewshedRun,
  viewshedJobs,
  viewshedsByBlock,
} from '../../src/mission/viewshedPlan.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const lon0 = -8.0
const lat0 = 37.95
const mLon = metersPerDegLon(lat0)
const em = (x, y) => [lon0 + x / mLon, lat0 + y / M_PER_DEG_LAT]
const xOf = (lon) => (lon - lon0) * mLon

const VLOS_M = 1000
const ZONE_M = 100
const ALT_M = 100

/** Bloco quadrado de 300 m com faixas E-W a 50 m. */
function blockAt(id, x, y = 0, s = 300) {
  const lines = []
  for (let k = 0, yy = y + 25; yy < y + s; k++, yy += 50) {
    const a = em(x, yy)
    const b = em(x + s, yy)
    lines.push(k % 2 === 0 ? [a, b] : [b, a])
  }
  const cellRing = [em(x, y), em(x + s, y), em(x + s, y + s), em(x, y + s)]
  return { id, cellRing, lines, waypoints: lines.flat() }
}
const base = (id, label, x, y = 150, over = {}) => ({
  id,
  label,
  point: em(x, y),
  radiusM: null,
  ...over,
})
/** Planície a 200 m com uma crista norte-sul de `h` metros em x = 300 m. */
const crest =
  (h = 95, s = 25, cx = 300) =>
  (lon) =>
    200 + h * Math.exp(-((xOf(lon) - cx) ** 2) / (2 * s * s))

const zonesOf = (bases, elevationAt) =>
  computeZones(bases, { elevationAt, radiusM: ZONE_M, maxReliefM: 10 })

function propose({ blocks, bases, manual = {}, elevationAt, terrain, ...over }) {
  const run = createBaseProposalRun({
    blocks,
    bases,
    manual,
    zones: elevationAt ? zonesOf(bases, elevationAt) : {},
    vlosM: VLOS_M,
    defaultRadiusM: ZONE_M,
    maxReliefM: 10,
    altitudeM: ALT_M,
    terrain: terrain ?? (elevationAt ? { elevationAt } : null),
    ...over,
  })
  expect(run.step(() => false)).toBe(true)
  return run.result()
}

/** O preflight e as bacias da disposição, como o painel os calcula. */
function sights({ blocks, bases, manual = {}, elevationAt, resolutionM = 0 }) {
  const zones = zonesOf(bases, elevationAt)
  const layout = layoutBlocks({
    blocks,
    bases,
    zones,
    manual,
    vlosM: VLOS_M,
    defaultRadiusM: ZONE_M,
    elevationAt,
  })
  const jobs = viewshedJobs({
    blocks,
    layout,
    bases,
    zones,
    altitudeM: ALT_M,
    terrainFollow: false,
    resolutionM,
  })
  const run = createViewshedRun(jobs, { elevationAt, resolutionM })
  run.step(() => false)
  const { byBlock } = viewshedsByBlock(jobs, run.results)
  const warned = preflightArea({ ...PLAN, blocks, baseLayout: layout, viewsheds: byBlock })
    .filter((i) => i.level === 'warn' && ['block-viewshed', 'block-radio'].includes(i.code))
    .map((i) => i.params.id)
  return { layout, byBlock, warned: [...new Set(warned)].sort((a, b) => a - b) }
}
const PLAN = { plan: { waypoints: [em(0, 0), em(100, 0)], stats: { flightTimeS: 60 } } }
const baseOf = (view, id) => view.layout.byBlock[id].baseId
/** A base de cada voo depois da proposta: { voo: base }. */
const basesAfter = (res, blocks, elevationAt) => {
  const v = sights({ blocks, bases: res.bases, manual: res.blockBase, elevationAt })
  return Object.fromEntries(blocks.map((b) => [b.id, baseOf(v, b.id)]))
}

const A = base('b1', 'A', 0)
// o 1 do lado da base; o 2 e o 3 atrás da crista, dentro do alcance; o 4 fora dele
const FOUR = [blockAt(1, -300), blockAt(2, 380), blockAt(3, 380, 300), blockAt(4, 1300)]

describe('os voos com aviso pedem base', () => {
  const elevationAt = crest()

  test('o ponto de partida: o 2 e o 3 têm aviso, e a base alcança-os', () => {
    const v = sights({ blocks: FOUR, bases: [A], elevationAt })
    expect(v.warned).toEqual([2, 3, 4])
    expect([1, 2, 3, 4].map((id) => v.layout.byBlock[id].withinVlos)).toEqual([
      true,
      true,
      true,
      false,
    ])
  })

  test('com relevo, a proposta dá-lhes uma base que os vê, e o aviso acaba', () => {
    const res = propose({ blocks: FOUR, bases: [A], elevationAt })
    expect(res.added).toBeGreaterThan(0)
    expect(res.bases[0]).toBe(A)
    expect(res.bases.slice(1).every((b) => b.proposed === true)).toBe(true)
    const v = sights({ blocks: FOUR, bases: res.bases, manual: res.blockBase, elevationAt })
    expect(baseOf(v, 1)).toBe('b1')
    for (const id of [2, 3, 4]) expect(baseOf(v, id)).not.toBe('b1')
    expect(FOUR.every((b) => v.layout.byBlock[b.id].withinVlos)).toBe(true)
    expect(v.warned).toEqual([])
    expect(res.stillWarned).toBe(0)
  })

  test('todos dentro do alcance: antes não havia proposta nenhuma', () => {
    const three = FOUR.slice(0, 3)
    const res = propose({ blocks: three, bases: [A], elevationAt })
    expect(res.added).toBe(1)
    const near = res.bases[1].id
    expect(basesAfter(res, three, elevationAt)).toEqual({ 1: 'b1', 2: near, 3: near })
    // e outra proposta não acrescenta nada
    const again = propose({ blocks: three, bases: res.bases, manual: res.blockBase, elevationAt })
    expect(again).toMatchObject({ added: 0, reassigned: 0, stillWarned: 0 })
    expect(again.bases).toBe(res.bases)
    expect(again.blockBase).toEqual(res.blockBase)
  })

  test('sem relevo, só a distância conta', () => {
    const res = propose({ blocks: FOUR, bases: [A] })
    expect(basesAfter(res, FOUR)[4]).toBe(res.bases[1].id)
    expect(res).not.toHaveProperty('stillWarned')
    expect(propose({ blocks: FOUR.slice(0, 3), bases: [A] }).added).toBe(0)
  })

  test('um voo maior do que a distância VLOS diz-se uma vez, e não também com aviso', () => {
    const big = [FOUR[0], blockAt(2, 380, 0, 2400)]
    const res = propose({ blocks: big, bases: [A], elevationAt })
    expect(res).toMatchObject({ added: 0, outOfVlos: 1, stillWarned: 0 })
  })

  test('uma atribuição à mão fica, com o aviso contado', () => {
    const manual = { 2: 'b1' }
    const res = propose({ blocks: FOUR.slice(0, 3), bases: [A], manual, elevationAt })
    expect(res.blockBase[2]).toBe('b1')
    expect(basesAfter(res, FOUR.slice(0, 3), elevationAt)[3]).toBe(res.bases[1].id)
    expect(res.stillWarned).toBe(1)
  })

  test('o máximo de voos por base continua a valer', () => {
    const blocks = [...FOUR.slice(0, 3), blockAt(5, 380, -300)]
    const res = propose({ blocks, bases: [A], elevationAt, maxBlocksPerBase: 2 })
    const v = sights({ blocks, bases: res.bases, manual: res.blockBase, elevationAt })
    expect(v.layout.bases.every((b) => b.blockIds.length <= 2)).toBe(true)
    expect(v.warned).toEqual([])
    expect(res.overLimit).toBeNull()
  })

  test('as fatias não mudam o resultado, e o progresso não recua', () => {
    const args = {
      blocks: FOUR,
      bases: [A],
      zones: zonesOf([A], elevationAt),
      vlosM: VLOS_M,
      defaultRadiusM: ZONE_M,
      maxReliefM: 10,
      altitudeM: ALT_M,
      terrain: { elevationAt },
    }
    const run = createBaseProposalRun(args)
    let last = 0
    while (!run.step(() => true)) {
      expect(run.progress()).toBeGreaterThanOrEqual(last)
      last = run.progress()
    }
    expect(run.progress()).toBe(1)
    expect(run.result()).toEqual(propose({ blocks: FOUR, bases: [A], elevationAt }))
  })
})

describe('uma base já marcada que o vê sem aviso', () => {
  const elevationAt = crest()
  const three = FOUR.slice(0, 3)
  // a B vê o 2 e o 3 mas fica mais longe deles do que a A
  const B = base('b2', 'B', 1220, 300)

  test('fica com o voo, sem base nova', () => {
    const before = sights({ blocks: three, bases: [A, B], elevationAt })
    expect(before.warned).toEqual([2, 3])
    const res = propose({ blocks: three, bases: [A, B], elevationAt })
    expect(res).toMatchObject({ added: 0, reassigned: 2, stillWarned: 0 })
    expect(res.blockBase).toEqual({ 2: 'b2', 3: 'b2' })
    expect(
      sights({ blocks: three, bases: [A, B], manual: res.blockBase, elevationAt }).warned,
    ).toEqual([])
  })

  test('cheia, não recebe mais nenhum', () => {
    const res = propose({ blocks: three, bases: [A, B], elevationAt, maxBlocksPerBase: 1 })
    expect(Object.values(res.blockBase).filter((id) => id === 'b2')).toHaveLength(1)
    expect(res).toMatchObject({ added: 1, reassigned: 1, stillWarned: 0 })
  })
})

describe('sem sítio melhor', () => {
  test('o voo fica onde está, e a proposta di-lo', () => {
    // paredes de 95 m a cada 60 m debaixo do bloco: nenhum sítio o vê todo, e em
    // nenhum há zona de descolagem
    const walls = (lon) => {
      const x = xOf(lon)
      return x > 350 && x < 720 ? 200 + 95 * Math.abs(Math.sin((Math.PI * x) / 60)) : 200
    }
    const blocks = [blockAt(1, -300), blockAt(2, 380)]
    // (a base fica num dos melhores sítios que há: a parede de fora corta o resto)
    const best = propose({ blocks: [blocks[1]], bases: [], elevationAt: walls })
    const mine = { ...best.bases[0], id: 'b1', label: 'A', proposed: undefined }
    const before = sights({ blocks: [blocks[1]], bases: [mine], elevationAt: walls })
    expect(before.warned).toEqual([2])
    const res = propose({ blocks: [blocks[1]], bases: [mine], elevationAt: walls })
    expect(res).toMatchObject({ added: 0, reassigned: 0, stillWarned: 1, blockBase: {} })
    expect(res.bases).toEqual([mine])
  })

  test('uma base nova não leva um voo que passava a ver pior', () => {
    // o 5 vê-se bem da A; a base nova do 6 fica no patamar em x = 900 m, mais perto
    // dele, mas do outro lado da crista
    const ridge = crest(95, 25, 520)
    const elevationAt = (lon, lat) => {
      const r = Math.hypot(xOf(lon) - 900, (lat - lat0) * M_PER_DEG_LAT - 150)
      return ridge(lon) + 20 * Math.min(1, Math.max(0, (260 - r) / 100))
    }
    const blocks = [blockAt(5, 180), blockAt(6, 1000)]
    const bases = [base('b1', 'A', -350)]
    expect(sights({ blocks, bases, elevationAt }).warned).toEqual([6])
    const res = propose({ blocks, bases, elevationAt })
    expect(res).toMatchObject({ added: 1, stillWarned: 0 })
    // só pela distância, ia para a base nova
    const loose = { 6: res.bases[1].id }
    const auto = sights({ blocks, bases: res.bases, manual: loose, elevationAt })
    expect(baseOf(auto, 5)).toBe(res.bases[1].id)
    expect(auto.warned).toEqual([5])
    expect(res.blockBase).toEqual({ 5: 'b1' })
    const v = sights({ blocks, bases: res.bases, manual: res.blockBase, elevationAt })
    expect(v.warned).toEqual([])
  })
})

describe('o critério é o dos avisos', () => {
  const summary = (hidden, radioOnly, total = 100) => ({
    status: 'ok',
    total,
    hidden,
    hiddenFrac: hidden / total,
    radioFail: hidden + radioOnly,
    radioOnly,
    radioOnlyFrac: radioOnly / total,
  })
  const layout = {
    hasBases: true,
    order: [1],
    bases: [],
    byBlock: { 1: { id: 1, baseId: 'b1', withinVlos: true } },
  }

  test('há aviso onde o preflight o dá, e só aí', () => {
    for (const [h, r] of [
      [0, 0],
      [4, 4],
      [5, 0],
      [0, 5],
      [4, 60],
    ]) {
      const s = summary(h, r)
      const items = preflightArea({
        ...PLAN,
        blocks: [blockAt(1, 0)],
        baseLayout: layout,
        viewsheds: { 1: { flightLabel: 'A-1', baseLabel: 'A', summary: s } },
      }).filter((i) => i.level === 'warn' && ['block-viewshed', 'block-radio'].includes(i.code))
      expect(sightWarned(sightOf(s)), `${h}/${r}`).toBe(items.length > 0)
    }
    expect(VIEWSHED_WARN_FRAC).toBe(0.05)
    expect(sightOf(null)).toBeNull()
    expect(sightOf({ status: 'no-terrain', total: 0 })).toBeNull()
    expect(sightWarned(null)).toBe(false)
  })

  test('melhor: acaba o aviso, ou melhora numa coisa sem piorar na outra', () => {
    const s = (h, r) => sightOf(summary(h, r))
    expect(sightBetter(s(4, 4), s(6, 0))).toBe(true)
    expect(sightBetter(s(6, 0), s(4, 4))).toBe(false)
    expect(sightBetter(s(0, 0), s(1, 0))).toBe(false) // nenhum tinha aviso
    expect(sightBetter(s(10, 20), s(10, 30))).toBe(true)
    expect(sightBetter(s(10, 30), s(10, 30))).toBe(false)
    expect(sightBetter(s(5, 50), s(20, 10))).toBe(false) // vê melhor, com pior rádio
    expect(sightBetter(null, s(20, 10))).toBe(false)
    expect(sightBetter(s(20, 10), null)).toBe(false)
  })
})

test('desempenho: 150 voos, dos quais parte atrás de uma crista, sem passos longos', () => {
  const elevationAt = (lon, lat) => {
    const x = xOf(lon)
    const y = (lat - lat0) * M_PER_DEG_LAT
    return 200 + 60 * Math.sin(x / 400) * Math.cos(y / 500)
  }
  const blocks = []
  for (let j = 0; j < 10; j++)
    for (let i = 0; i < 15; i++) blocks.push(blockAt(j * 15 + i + 1, i * 300, j * 300))
  const bases = [base('b1', 'A', 600, 600), base('b2', 'B', 3000, 2000)]
  const run = createBaseProposalRun({
    blocks,
    bases,
    zones: zonesOf(bases, elevationAt),
    vlosM: VLOS_M,
    defaultRadiusM: ZONE_M,
    altitudeM: ALT_M,
    terrain: { elevationAt },
  })
  let longest = 0
  const t0 = performance.now()
  for (let done = false; !done;) {
    const t = performance.now()
    done = run.step(() => performance.now() - t >= 12)
    longest = Math.max(longest, performance.now() - t)
  }
  expectFast(longest, 50, 'passo mais longo')
  expectFast(performance.now() - t0, 6000, 'total')
  expect(SITE_FINE_TRIES).toBe(3)
})

describe('no painel', () => {
  let s
  afterEach(() => s.fechar())
  const elevationAt = crest(95, 25, 300)
  beforeEach(async () => {
    s = await abrirSessao({ terrain: { elevationAt, source: 'file', resolutionM: 10 } })
  })

  test('o mesmo resultado do que no motor, com a mesma resolução do relevo', async () => {
    await s.abrir({
      app: 'dji-mission-planner',
      version: 2,
      drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
      ring: [em(-250, 0), em(750, 0), em(750, 300), em(-250, 300)],
      holes: [],
      bases: [A],
      params: { ...DEFAULT_PARAMS, altitude: ALT_M, speed: 8, angle: 90 },
      split: { ...DEFAULT_SPLIT, mode: 'tiles', tileSize: 250 },
    })
    expect(s.area.blocks.length).toBeGreaterThan(2)
    const { equipment, vlosM } = s.hw
    const engine = createBaseProposalRun({
      blocks: s.area.blocks,
      bases: s.basesState.bases,
      zones: s.area.zones,
      vlosM,
      defaultRadiusM: equipment.zoneRadiusM,
      maxBlocksPerBase: equipment.maxFlightsPerBase ?? 0,
      maxReliefM: equipment.zoneMaxReliefM,
      terrain: { elevationAt, resolutionM: 10 },
      altitudeM: ALT_M,
      eyeHeightM: equipment.eyeHeightM,
      antennaHeightM: equipment.antennaHeightM,
    })
    engine.step(() => false)
    const want = engine.result()
    expect(want.added).toBeGreaterThan(0)
    await s.act(() => s.actions.proposeBasesForBlocks())
    for (let i = 0; i < 300 && !s.basesState.baseProposal; i++)
      await s.act(() => new Promise((done) => setTimeout(done, 10)))
    const strip = (list) => list.map(({ id: _id, ...b }) => b)
    expect(strip(s.basesState.bases)).toEqual(strip(want.bases))
    expect(s.basesState.baseProposal).toMatchObject({
      added: want.added,
      reassigned: want.reassigned,
      stillWarned: want.stillWarned,
    })
    const label = (bases, map) =>
      Object.fromEntries(
        Object.entries(map).map(([k, id]) => [k, bases.find((b) => b.id === id).label]),
      )
    expect(label(s.basesState.bases, s.area.blockBase)).toEqual(label(want.bases, want.blockBase))
  })
})

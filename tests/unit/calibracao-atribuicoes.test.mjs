/**
 * As bases à mão e o «feito» quando a calibração passa a voo próprio (#268): os voos
 * de linhas mudam de número (o antigo 1, com a figura, é o 2), e cada atribuição fica
 * no voo que faz as mesmas linhas, pela geometria (#192, #202). Nunca no voo ao lado,
 * nem no da figura.
 */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { blockCells, blockLayoutKey, layoutBlocks } from '../../src/mission/baseLayout.js'
import { matchFlightLog, planFlights, withFlownMission } from '../../src/mission/flownBlock.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject } from '../../src/mission/project.js'
import { layoutToSave, manualFor } from '../../src/mission/splitChoices.js'
import { abrirSessao } from '../lib/sessao.mjs'

const kx = 111320 * Math.cos((38.04 * Math.PI) / 180)
const ky = 110950
const P = ([x, y]) => [-8.42 + x / kx, 38.04 + y / ky]
const M = ([lon, lat]) => [(lon + 8.42) * kx, (lat - 38.04) * ky]
const RING = [
  [0, 0],
  [1500, 0],
  [1500, 1500],
  [0, 1500],
].map(P)
const TERRAIN = {
  bbox: [-9, 37.5, -8, 38.5],
  resolutionM: 10,
  verticalDatum: {},
  elevationAt: (lon) => 200 + 0.05 * M([lon, 38.04])[0],
}
const BASES = [
  { id: 'west', label: 'A', point: P([-60, 700]), radiusM: null },
  { id: 'east', label: 'B', point: P([1560, 700]), radiusM: null },
]
const OPTS = { vlosM: 1000, zoneRadiusM: 100, terrain: null }
const project = ({ mode = 'blocks', cal = [200, 200], bases = BASES, params, ...o } = {}) => ({
  app: 'dji-mission-planner',
  version: 2,
  drone: { aircraftId: 'M400', payloadId: 'R3' },
  ring: RING,
  areaOrigin: 'draw',
  battery: { batteryId: null, usefulMin: 20 },
  params: {
    altitude: 30,
    manualSpacing: 40,
    speed: 10,
    angle: 0,
    magCalibration: Boolean(cal),
    ...(cal ? { magCalPlaced: true, magCalLon: P(cal)[0], magCalLat: P(cal)[1] } : {}),
    ...params,
  },
  split: { mode, mosaic: 3 },
  bases,
  ...o,
})

/** As linhas do levantamento de um voo: o meio de cada uma, em metros, e o comprimento. */
const survey = (b) =>
  b.lines.slice(b.calibration ? 8 : 0, b.controlFrom ?? b.lines.length).map((l) => {
    const [[x0, y0], [x1, y1]] = [l[0], l.at(-1)].map(M)
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, len: Math.hypot(x1 - x0, y1 - y0) }
  })
/** A parte das linhas de `b` (por comprimento) que o voo `o` também voa. */
const shared = (b, o) => {
  const theirs = survey(o)
  const sum = (ls) => ls.reduce((s, l) => s + l.len, 0)
  const both = survey(b).filter((p) =>
    theirs.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 1 && Math.abs(p.len - q.len) < 1),
  )
  return sum(both) / Math.max(1, sum(survey(b)))
}

/**
 * Um projecto gravado antes do #268: a figura ia com as linhas do primeiro voo, que é
 * o corte de agora sem bases. `ids`: os voos passados à mão para a base mais longe.
 */
function oldProject(ids, o = {}) {
  const old = planMissionFromProject(normalizeProject(project({ ...o, bases: [] })), OPTS)
  expect(old.blocks[0].calibration).toBe(true)
  const auto = layoutBlocks({ blocks: old.blocks, bases: BASES, vlosM: 1000, speed: 10 }).byBlock
  const other = { west: 'east', east: 'west' }
  const map = Object.fromEntries(
    ids(old.blocks.filter((b) => !b.calibrationOnly)).map((id) => [id, other[auto[id].baseId]]),
  )
  const layout = layoutToSave(
    { key: blockLayoutKey({ blocks: old.blocks }), cells: blockCells(old.blocks), ring: old.ring },
    Object.keys(map),
  )
  return { old: old.blocks, map, file: project({ ...o, blockBase: map, blockBaseLayout: layout }) }
}
/**
 * Cada base à mão ficou no voo que faz as linhas do antigo: nenhum voo a tem sem que o
 * antigo dela seja o que mais linhas lhe dá (não é a do voo ao lado), e um voo com uma
 * boa maioria das linhas de um antigo tem a dele.
 */
function checkCarried(now, res, old, map) {
  for (const b of now) {
    if (b.calibrationOnly) {
      expect(res[b.id]).toBeUndefined()
      continue
    }
    const parts = old.map((o) => ({ id: o.id, part: shared(b, o) }))
    const most = Math.max(...parts.map((p) => p.part))
    const owners = parts.filter((p) => p.part > most - 0.02).map((p) => map[p.id])
    if (res[b.id]) expect(owners, `voo ${b.id}`).toContain(res[b.id])
    if (most > 0.6 && owners.length === 1) expect(res[b.id], `voo ${b.id}`).toBe(owners[0])
  }
}
const carried = (m, p) =>
  manualFor(
    { ...p.blockBaseLayout, map: p.blockBase },
    { key: blockLayoutKey({ blocks: m.blocks }), cells: blockCells(m.blocks), ring: m.ring },
  )

describe('um projecto gravado com a figura no primeiro voo', () => {
  const CASES = ['blocks', 'lines', 'area'].flatMap((mode) =>
    [
      [200, 200],
      [750, 750],
      [1300, 1300],
    ].flatMap((cal) => [0, 45, 90].map((angle) => [mode, cal, angle])),
  )
  test.each(CASES)(
    '«%s», ponto %j, linhas a %i°: cada base fica no seu voo',
    (mode, cal, angle) => {
      const split = { mode, maxAreaHa: 30, mosaic: 3 }
      const o = { mode, cal, params: { angle }, split }
      for (const ids of [
        (bs) => bs.map((b) => b.id),
        (bs) => [bs[0].id],
        (bs) => [bs[0].id, bs.at(-1).id],
      ]) {
        const { old, map, file } = oldProject(ids, o)
        const p = normalizeProject(file)
        const m = planMissionFromProject(p, OPTS)
        expect(m.blocks[0].calibrationOnly).toBe(true)
        const res = carried(m, p)
        checkCarried(m.blocks, res.map, old, map)
      }
    },
  )
})

describe('um projecto verdadeiro, gravado com 11 voos e os 4 primeiros na base B', () => {
  const file = JSON.parse(
    readFileSync(new URL('../fixtures/projecto-lousal-bases.json', import.meta.url), 'utf8'),
  )
  /** A base de cada voo de agora, pelo rótulo dela, e se é à mão. */
  const flights = (blocks, byBlock) =>
    blocks.map((b) => [b.id, byBlock[b.id].baseLabel, byBlock[b.id].manual])
  const WANT = [
    // o da figura descola da base mais próxima dela
    [1, 'B', false],
    // os antigos 1 a 4
    [2, 'B', true],
    [3, 'B', true],
    [4, 'B', true],
    [5, 'B', true],
    [6, 'A', false],
    [7, 'B', false],
    [8, 'A', false],
    [9, 'A', false],
    [10, 'A', false],
    [11, 'A', false],
    [12, 'A', false],
  ]
  test('no motor', () => {
    expect(file.blockBase).toEqual({ 1: 'b2', 2: 'b2', 3: 'b2', 4: 'b2' })
    const p = normalizeProject(file)
    const m = planMissionFromProject(p, OPTS)
    expect(m.blocks.map((b) => Boolean(b.calibrationOnly))).toEqual(m.blocks.map((_, i) => i === 0))
    const { map, lost } = carried(m, p)
    expect({ map, lost }).toEqual({ map: { 2: 'b2', 3: 'b2', 4: 'b2', 5: 'b2' }, lost: 0 })
    const { byBlock } = layoutBlocks({
      blocks: m.blocks,
      bases: p.bases,
      manual: map,
      vlosM: 1000,
      speed: m.speed,
    })
    expect(flights(m.blocks, byBlock)).toEqual(WANT)
    // cada um dos quatro faz as linhas do que se gravou
    const legs = (ls) => new Set(ls.map((l) => JSON.stringify([l[0], l.at(-1)].sort())))
    const round = (p) => p.map((v) => Math.round(v * 1e6) / 1e6)
    for (const cell of file.blockBaseLayout.cells) {
      const saved = legs(cell.lines)
      const now = m.blocks[cell.id].lines.map((l) => [round(l[0]), round(l.at(-1))])
      const both = [...legs(now)].filter((l) => saved.has(l)).length
      expect(both / now.length, `voo ${cell.id}`).toBeGreaterThan(0.5)
    }
  })
  test('no painel', async () => {
    const s = await abrirSessao()
    try {
      await s.abrir(file)
      expect(s.area.manualLost).toBe(0)
      expect(flights(s.area.blocks, s.area.baseLayout.byBlock)).toEqual(WANT)
      expect(s.area.baseLayout.byBlock[1]).toMatchObject({ flightLabel: 'B-1', withinVlos: true })
    } finally {
      await s.fechar()
    }
  })
})

describe('no painel e no motor', () => {
  const CAL = [200, 200]
  let s
  beforeEach(async () => {
    s = await abrirSessao()
  })
  afterEach(() => s.fechar())
  /** Os voos de linhas de agora, pelas linhas deles, com a base e se é à mão. */
  const byLines = () =>
    new Map(
      s.area.blocks
        .filter((b) => !b.calibrationOnly)
        .map((b) => {
          const { baseId, manual } = s.area.baseLayout.byBlock[b.id]
          return [JSON.stringify(survey(b)), { baseId, manual }]
        }),
    )
  const calibration = () => {
    const b = s.area.blocks.find((x) => x.calibrationOnly)
    return b && s.area.baseLayout.byBlock[b.id]
  }

  test.each(['blocks', 'lines'])(
    '«%s»: abrir o projecto antigo, e gravar e reabrir',
    async (mode) => {
      const { old, map, file } = oldProject((bs) => bs.map((b) => b.id), { mode, cal: CAL })
      await s.abrir(file)
      const check = () => {
        const manual = Object.fromEntries(
          Object.values(s.area.baseLayout.byBlock)
            .filter((b) => b.manual)
            .map((b) => [b.id, b.baseId]),
        )
        expect(Object.keys(manual).length).toBeGreaterThan(5)
        checkCarried(s.area.blocks, manual, old, map)
        expect(calibration()).toMatchObject({ manual: false, baseId: 'west' })
        return manual
      }
      const first = check()
      await s.abrir(s.gravado())
      expect(check()).toEqual(first)
    },
  )

  test('com relevo, o motor conta as alturas da base que ficou com cada voo', async () => {
    const o = { cal: CAL, terrainFollow: { enabled: true, tolerance: 5 } }
    const { old, map, file } = oldProject((bs) => bs.map((b) => b.id), o)
    const m = planMissionFromProject(normalizeProject(file), { ...OPTS, terrain: TERRAIN })
    const refs = m.terrainResult.blocks3.map((b) => b.refElev)
    const side = Object.fromEntries(
      m.blocks.slice(1).map((b, i) => [b.id, refs[i + 1] > 230 ? 'east' : 'west']),
    )
    // o da figura descola da base mais próxima, a oeste
    expect(refs[0]).toBeLessThan(200)
    checkCarried(m.blocks, side, old, map)
  })

  test('ligar e desligar a calibração, e descolar do ponto: nada muda de base', async () => {
    await s.abrir(project({ cal: CAL }))
    const ids = s.area.blocks.filter((b) => !b.calibrationOnly).map((b) => b.id)
    const auto = s.bases()
    await s.act(() => s.basesState.setSelectedBaseId('east'))
    for (const id of ids.filter((x) => auto[x] === 'west' && x % 3 === 0))
      await s.act(() => s.actions.handleBlockClick(id))
    // o voo da figura não se atribui à mão
    await s.act(() => s.actions.handleBlockClick(1))
    await s.act(() => s.basesState.setSelectedBaseId(null))
    const chosen = byLines()
    expect([...chosen.values()].filter((b) => b.manual).length).toBeGreaterThan(1)
    const saved = JSON.stringify(s.gravado().blockBase)
    for (const change of [
      { magCalibration: false },
      { magCalibration: true },
      { magCalFromPoint: true },
      { magCalibration: false },
      { magCalibration: true, magCalFromPoint: false },
    ]) {
      await s.act(() => s.setParams((p) => ({ ...p, ...change })))
      expect(byLines()).toEqual(chosen)
      expect(calibration()?.manual ?? false).toBe(false)
      expect(s.area.manualLost).toBe(0)
      expect(JSON.stringify(s.gravado().blockBase)).toBe(saved)
    }
  })

  test('as primeiras bases e as suas atribuições de uma vez: cada voo fica com a sua', async () => {
    await s.abrir(project({ cal: CAL, bases: [] }))
    const before = s.area.blocks
    expect(before[0].calibrationOnly).toBeUndefined()
    // como «Propor bases» as marca: as bases, e as atribuições na disposição de então
    const auto = layoutBlocks({ blocks: before, bases: BASES, vlosM: 1000, speed: 10 }).byBlock
    const map = Object.fromEntries(before.map((b) => [b.id, auto[b.id].baseId]))
    await s.act(() => {
      s.basesState.setBases(BASES)
      s.basesState.setBlockBaseState({
        key: s.area.layoutKey,
        map,
        cells: s.area.layoutCells,
        ring: s.geom.ring,
        lost: 0,
        seen: null,
        confirm: false,
      })
    })
    expect(s.area.blocks[0].calibrationOnly).toBe(true)
    const manual = Object.fromEntries(
      Object.values(s.area.baseLayout.byBlock)
        .filter((b) => b.manual)
        .map((b) => [b.id, b.baseId]),
    )
    expect(Object.keys(manual).length).toBeGreaterThan(5)
    checkCarried(s.area.blocks, manual, before, map)
    expect(calibration().manual).toBe(false)
  })
})

describe('o registo de voos', () => {
  const mission = { altitudeM: 30, spacingM: 40, payloadId: 'R3' }
  const flights = (blocks, bases) =>
    planFlights(
      withFlownMission(blocks, mission),
      layoutBlocks({ blocks, bases, vlosM: 1000, speed: 10 }).byBlock,
    )
  test.each(['blocks', 'lines', 'area'])(
    '«%s»: um voo de linhas feito continua feito com a calibração à parte',
    (mode) => {
      // (com bateria de sobra, o corte não depende da deslocação às bases)
      const at = (bases) =>
        planMissionFromProject(
          normalizeProject(
            project({
              mode,
              cal: [750, 750],
              bases,
              battery: { batteryId: null, usefulMin: 40 },
              split: { mode, maxAreaHa: 30, mosaic: 3 },
            }),
          ),
          OPTS,
        ).blocks
      // antes, a figura ia no primeiro voo
      const old = at([])
      const now = at(BASES)
      expect(old[0].calibration).toBe(true)
      expect(old[0].calibrationOnly).toBeUndefined()
      const rows = flights(old, BASES).map((f) => ({ n: f.label, fim: '10:00', bloco: f.bloco }))
      const plan = flights(now, BASES)
      const { flightOf, done } = matchFlightLog(rows, plan)
      const same = old.filter((o) =>
        now.some((b) => !b.calibrationOnly && JSON.stringify(b.lines) === JSON.stringify(o.lines)),
      )
      for (const o of same) {
        const hit = flightOf.get(rows[old.indexOf(o)])
        expect(now.find((b) => b.id === hit?.blockId)?.lines).toEqual(o.lines)
      }
      // só o antigo voo com a figura fica sem voo, e nem o da figura nem o que lhe
      // ficou com as linhas passam por feitos
      expect(flightOf.has(rows[0])).toBe(false)
      expect(done.has(plan[0].label)).toBe(false)
      // e nenhum voo passa por feito com outras linhas
      for (const [i, row] of rows.entries()) {
        const hit = now.find((b) => b.id === flightOf.get(row)?.blockId)
        if (hit) expect(shared(hit, old[i])).toBeGreaterThan(0.97)
      }
      // por «Linhas» a figura gastava bateria do primeiro voo, e o corte seguinte anda
      // todo: ali pode não haver nenhum igual
      if (mode !== 'lines') expect(same.length).toBeGreaterThan(0)
    },
  )
})

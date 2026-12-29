/**
 * O tamanho de um voo em todas as divisões: a quadrícula de uma área muito
 * grande baixa o lado até onde o limite de células deixa; «Linhas» e «Faixas»
 * não cortam pelo alcance visual; e o que não cabe diz-se, no cartão e no
 * preflight, com a medida com que a divisão corta.
 */
import { describe, expect, test } from 'vitest'
import { abrirSessao } from '../lib/sessao.mjs'
import dictionary from '../../src/i18n.jsx'
import { flightsOutOfSight, splitOutOfSight, zoneRemedyM } from '../../src/mission/cellSight.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { enclosingRadius, flightRadiusFor } from '../../src/mission/takeoffZones.js'

const kx = 111320 * Math.cos((38.04 * Math.PI) / 180)
const ky = 110950
const P = ([x, y]) => [-8.42 + x / kx, 38.04 + y / ky]
const rect = (w, h, x = 0, y = 0) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
]
const TRI = [
  [0, 0],
  [1800, 0],
  [200, 900],
]
const CAMERA = { aircraftId: 'M3E', payloadId: 'M3E_WIDE' }
const P1 = { aircraftId: 'M300RTK', payloadId: 'P1' }
const MAG = { aircraftId: 'M400', payloadId: 'R3' }
const plan = (
  pts,
  { mode, drone = CAMERA, params = {}, split = {}, vlosM = 500, zone = 100, battery = 30 },
) =>
  planMissionFromProject(
    {
      drone,
      ring: pts.map(P),
      params: { altitude: 80, speed: 10, angle: 0, ...params },
      battery: { usefulMin: battery },
      split: { mode, ...split },
    },
    { vlosM, zoneRadiusM: zone },
  )
const radius = (b) => enclosingRadius(b.waypoints)
const widest = (m) => Math.max(...m.blocks.map(radius))
const items = (m, c = {}) =>
  preflightArea({ plan: m.planOk, blocks: m.blocks, vlosM: 500, zoneRadiusM: 100, ...c })
const sightItem = (m, c) => items(m, c).find((i) => i.code.startsWith('vlos-'))

describe('uma área muito grande em quadrícula', () => {
  const big = (w, tileSize) =>
    plan(rect(w, w), {
      mode: 'tiles',
      params: { altitude: 100, angle: 30, bufferPct: 20 },
      split: { tileSize },
    })

  test('9 × 9 km, 1000 m pedidos: há um lado que cabe antes do limite de células', () => {
    // o lado que a conta dava tinha células a mais, e ficavam os 1000 m (807 m de raio)
    const m = big(9000, 1000)
    expect(m.mosaic.cells.length).toBeLessThanOrEqual(400)
    expect(widest(m)).toBeLessThanOrEqual(400)
    expect(m.tileSide).toBeGreaterThan(400)
    expect(sightItem(m)).toBeUndefined()
  }, 20000)

  test('10 × 10 km: há um lado que cabe, com mais de 400 células (#230)', () => {
    const m = big(10000, 700)
    expect(m.mosaic.cells.length).toBeGreaterThan(400)
    expect(m.mosaic.cells.length).toBeLessThanOrEqual(800)
    expect(m.blocks).toHaveLength(m.mosaic.cells.length)
    expect(widest(m)).toBeLessThanOrEqual(400)
    expect(sightItem(m)).toBeUndefined()
  }, 20000)

  test('14 × 14 km: não há, fica um perto do limite de células, e diz-se', () => {
    const m = big(14000, 700)
    expect(m.mosaic.cells.length).toBeLessThanOrEqual(800)
    expect(m.tileSide).toBeLessThan(600)
    expect(widest(m)).toBeLessThan(460)
    expect(widest(m)).toBeGreaterThan(400)
    const out = splitOutOfSight(m.blocks, {
      vlosM: 500,
      zoneRadiusM: 100,
      mode: 'tiles',
      short: true,
    })
    expect(out).toMatchObject({ cause: 'cells', allowedM: 400, total: m.blocks.length })
    expect(out.worstM).toBeCloseTo(widest(m), 3)
    expect(sightItem(m).params).toMatchObject({ n: out.n, m: Math.round(out.worstM), r: 400 })
  }, 20000)

  test('o painel sabe que o lado não chegou', async () => {
    const s = await abrirSessao()
    try {
      const open = (w) =>
        s.abrir({
          app: 'dji-mission-planner',
          version: 2,
          drone: CAMERA,
          ring: rect(w, w).map(P),
          params: { altitude: 100, angle: 30, bufferPct: 20 },
          split: { mode: 'tiles', tileSize: 1000 },
        })
      await open(14000)
      expect(s.geom.sideCut).toBe(true)
      expect(s.geom.sideShort).toBe(true)
      await open(1500)
      expect(s.geom.sideCut).toBe(true)
      expect(s.geom.sideShort).toBe(false)
    } finally {
      await s.fechar()
    }
  }, 60000)
})

describe('o lado que se escolhe', () => {
  const OCT = [
    [600, 0],
    [1400, 0],
    [2000, 550],
    [2000, 1350],
    [1400, 1900],
    [600, 1900],
    [0, 1350],
    [0, 550],
  ]
  const oct = (w) => OCT.map(([x, y]) => [(x * w) / 2000, (y * w) / 2000])
  const tiles = (pts, tileSize, params, vlosM = 500) =>
    plan(pts, { mode: 'tiles', params: { altitude: 100, ...params }, split: { tileSize }, vlosM })

  test('numa área enorme, a divisão escolhida tem plano', () => {
    // com o lado mais pequeno possível ficava uma célula sem linha nenhuma, e um
    // plano que se fazia com o lado pedido era recusado
    for (const [pts, asked, angle] of [
      [rect(21000, 21000), 1500, 30],
      [rect(21000, 21000), 1000, 10],
      [oct(21000), 1500, 75],
      [oct(18500), 1000, 10],
    ]) {
      const m = tiles(pts, asked, { angle })
      expect(m.planError, `${asked} ${angle}`).toBeNull()
      expect(m.tileSide).toBeLessThan(asked)
      expect(m.blocks.length).toBe(m.mosaic.cells.length)
      expect(m.blocks.length).toBeLessThanOrEqual(800)
      expect(sightItem(m)).toBeDefined()
    }
  }, 60000)

  test('um lado que caiba mas deixe uma célula sem plano não serve', () => {
    // 210 m cabiam, e a missão era recusada
    for (const angle of [10, 30]) {
      const m = tiles(rect(3600, 3600), 1000, { angle }, 250)
      expect(m.planError).toBeNull()
      expect(m.tileSide).toBeLessThan(210)
      expect(widest(m)).toBeLessThanOrEqual(150.01)
    }
  }, 20000)

  test('pedir menos nunca dá mais voos do que pedir mais', () => {
    for (const vlosM of [250, 500]) {
      const got = [500, 800, 1000, 1500].map((asked) => {
        const m = tiles(rect(1500, 1500), asked, { angle: 30, bufferPct: 20 }, vlosM)
        expect(widest(m)).toBeLessThanOrEqual(flightRadiusFor(vlosM, 100) + 0.01)
        return [m.tileSide, m.blocks.length]
      })
      // com 250 m: 800 pedidos davam 100 m e 238 voos, e 1000 davam 180 m e 86
      for (const g of got) expect(g).toEqual(vlosM === 250 ? [180, 86] : [490, 13])
    }
  }, 20000)

  test('é o maior que cabe: com mais 10 m já não', () => {
    // sem limite de alcance, os quadrados que não levaram tiras
    const at = (side) => {
      const m = tiles(rect(1500, 1500), side, { angle: 30, bufferPct: 20 }, 50000)
      return { blocks: m.blocks.filter((_, i) => !m.mosaic.cells[i].mergedFrom.length) }
    }
    expect(widest(at(180))).toBeLessThanOrEqual(150)
    for (const side of [190, 200, 210]) expect(widest(at(side)), `${side}`).toBeGreaterThan(150)
  }, 20000)
})

describe('«Linhas» e «Faixas» não cortam pelo tamanho', () => {
  const MAG50 = { altitude: 50, manualSpacing: 50 }
  const L = [
    [0, 0],
    [1662, 0],
    [1662, 428],
    [665, 428],
    [665, 1070],
    [0, 1070],
  ]
  // linhas quase do comprimento que se vê, ou mais compridas: um corte pelo
  // tamanho deixava voos de uma a três linhas (17 em vez de 2, 30 em vez de 10)
  test.each([
    ['799 × 1100', CAMERA, 500, rect(799, 1100), { angle: 90 }, '16 17', '7 7 7 7 5'],
    ['1689 × 715', CAMERA, 500, rect(1689, 715), { angle: 155 }, '19 16 19', '11 7 7 7 7 7 8'],
    ['um L', CAMERA, 500, L, { angle: 57 }, '19 15 19', '12 7 7 7 7 10 3'],
    ['um triângulo', CAMERA, 500, TRI, { angle: 30 }, '34 20', '24 10 8 7 5'],
    ['P1', P1, 1000, rect(1500, 1000), { angle: 30 }, '23 14 14 23', '17 7 7 7 7 7 8 14'],
    ['R3', MAG, 500, rect(760, 1100), { angle: 90, ...MAG50 }, '13 13 8', '5 5 5 5 4 2'],
    [
      'R3 com 1000 m',
      MAG,
      1000,
      rect(1760, 1500),
      { angle: 90, ...MAG50 },
      Array(10).fill(11).join(' '),
      Array(19).fill(2).join(' '),
    ],
  ])('%s: as linhas de cada voo', (_, drone, vlosM, pts, params, lines, area) => {
    const flown = (mode, v) =>
      plan(pts, { mode, drone, params, split: { maxAreaHa: 20 }, vlosM: v }).blocks.map(
        (b) => b.waypoints,
      )
    const count = (mode) =>
      plan(pts, { mode, drone, params, split: { maxAreaHa: 20 }, vlosM })
        .blocks.map((b) => b.lines.length)
        .join(' ')
    expect(count('lines')).toBe(lines)
    expect(count('area')).toBe(area)
    // e o alcance não os muda
    for (const mode of ['lines', 'area']) expect(flown(mode, vlosM)).toEqual(flown(mode, 9000))
  })

  test('cada voo do magnetómetro leva linhas de controlo', () => {
    for (const [pts, vlosM] of [
      [rect(760, 1100), 500],
      [rect(1760, 1500), 1000],
    ]) {
      const m = plan(pts, { mode: 'lines', drone: MAG, params: { angle: 90, ...MAG50 }, vlosM })
      for (const b of m.blocks) expect(b.lines.length - b.controlFrom).toBeGreaterThanOrEqual(2)
    }
  })

  test('o que não cabe diz-se, e manda para uma divisão que corta as linhas', () => {
    const m = plan(rect(1500, 1000), { mode: 'lines', params: { angle: 90 } })
    const i = sightItem(m)
    expect(i).toMatchObject({ level: 'warn', code: 'vlos-no-base' })
    expect(i.params).toMatchObject({ n: m.blocks.length, r: 400, vlos: 500, zone: 100 })
    expect(splitOutOfSight(m.blocks, { vlosM: 500, mode: 'lines' }).cause).toBe('lines')
    for (const key of ['preflight.vlos-no-base', 'cp.split.outOfSight.lines'])
      for (const name of ['«Bateria»', '«Quadrícula»'])
        expect(dictionary[key].pt).toContain(name)
    // no cartão da divisão, o aviso é o mesmo com a câmara e não fala da Geofísica
    expect(dictionary['cp.split.outOfSight.lines'].pt).not.toContain('Geofísica')
    // e essa divisão faz a mesma área à vista
    const cut = plan(rect(1500, 1000), { mode: 'battery', params: { angle: 90 } })
    expect(sightItem(cut)).toBeUndefined()
  })

  test('sem divisão só há o aviso', () => {
    const m = plan(rect(700, 600), { mode: 'none' })
    expect(m.blocks).toBeNull()
    expect(sightItem(m).params).toMatchObject({ n: 1, total: 1, flight: '1', r: 400 })
  })
})

describe('o preflight mede como a divisão', () => {
  const route = (r) => ({ id: 1, waypoints: [P([0, 0]), P([2 * r, 0])] })
  const code = (r, c) =>
    preflightArea({
      plan: plan(rect(200, 150), { mode: 'none' }).planOk,
      blocks: [route(r)],
      vlosM: 500,
      zoneRadiusM: 100,
      ...c,
    }).find((i) => i.code.startsWith('vlos-'))?.code

  test('no limite: o alcance menos a zona, com 1 m de folga', () => {
    expect(code(400)).toBeUndefined()
    // até 505 m ninguém dizia nada
    expect(code(402)).toBe('vlos-no-base')
    expect(code(402, { zoneRadiusM: 50 })).toBeUndefined()
    // sem a zona do equipamento, a de omissão
    expect(code(402, { zoneRadiusM: undefined })).toBe('vlos-no-base')
    // com base, a distância é a dela
    expect(code(402, { basePoint: P([0, 0]) })).toBeUndefined()
    expect(code(402, { vlosM: null })).toBeUndefined()
  })

  test('um alcance quase todo gasto na zona diz-se, com o remédio', () => {
    // a divisão corta a 150 m, e só se vê até 100 m
    expect(flightRadiusFor(200, 100)).toBe(150)
    for (const [vlosM, zoneRadiusM] of [
      [200, 100],
      [500, 400],
    ]) {
      expect(code(140, { vlosM, zoneRadiusM })).toBe('vlos-zone-short')
      expect(code(99, { vlosM, zoneRadiusM })).toBeUndefined()
      const flights = [route(140)]
      const out = splitOutOfSight(flights, { vlosM, zoneRadiusM, mode: 'battery', short: true })
      expect(out).toMatchObject({ allowedM: 100, cause: 'zone' })
    }
    // zona maior do que o alcance: nada se vê de toda ela
    expect(flightsOutOfSight([route(20)], { vlosM: 100, zoneRadiusM: 200 }).allowedM).toBe(0)
    expect(code(150, { vlosM: 250 })).toBeUndefined()
  })

  test('a zona só é o remédio quando chega', () => {
    // 1500 × 1000 m por linhas: nem com uma zona de 1 m os voos se vêem inteiros
    const far = { vlosM: 200, zoneRadiusM: 100 }
    for (const mode of ['lines', 'none']) {
      const m = plan(rect(1500, 1000), { mode, params: { angle: 90 }, vlosM: 200 })
      expect(sightItem(m, far).code).toBe('vlos-no-base')
      if (m.blocks) expect(splitOutOfSight(m.blocks, { ...far, mode }).cause).toBe('lines')
    }
    // em quadrícula os voos têm até 150 m, e a zona que o aviso pede resolve
    const m = plan(rect(1500, 1000), { mode: 'tiles', split: { tileSize: 500 }, vlosM: 200 })
    const i = sightItem(m, far)
    expect(i.code).toBe('vlos-zone-short')
    const out = splitOutOfSight(m.blocks, { ...far, mode: 'tiles' })
    expect(out).toMatchObject({ cause: 'zone', zoneM: i.params.need })
    expect(i.params.need).toBeGreaterThanOrEqual(50)
    const smaller = plan(rect(1500, 1000), {
      mode: 'tiles',
      split: { tileSize: 500 },
      vlosM: 200,
      zone: i.params.need,
    })
    expect(sightItem(smaller, { vlosM: 200, zoneRadiusM: i.params.need })).toBeUndefined()
    // uma zona de menos de 10 m não se propõe; com alcance de sobra, também não
    expect(zoneRemedyM({ worstM: 190, allowedM: 100 }, 200)).toBe(10)
    expect(zoneRemedyM({ worstM: 191, allowedM: 100 }, 200)).toBeNull()
    expect(zoneRemedyM({ worstM: 420, allowedM: 400 }, 500)).toBeNull()
  })

  test('a zona chega ao preflight da área', () => {
    const m = plan(rect(200, 150), { mode: 'none' })
    const state = { plan: m.planOk, blocks: [route(420)], zones: {}, vlosM: 500 }
    const has = (zoneRadiusM) =>
      preflightFor('area', { ...state, zoneRadiusM }).some((i) => i.code === 'vlos-no-base')
    expect(has(100)).toBe(true)
    expect(has(50)).toBe(false)
  })
})

test('cada causa tem o seu texto, e a ajuda não promete o que o cartão desmente', () => {
  for (const cause of ['cells', 'lines', 'zone', 'other'])
    for (const lang of ['pt', 'en'])
      expect(dictionary[`cp.split.outOfSight.${cause}`][lang]).toBeTruthy()
  expect(splitOutOfSight([], { vlosM: 500, mode: 'tiles' })).toBeNull()
  const out = [{ waypoints: [P([0, 0]), P([1000, 0])] }]
  // as células da âncora são do operador, em qualquer modo
  expect(splitOutOfSight(out, { vlosM: 500, mode: 'lines', grid: true }).cause).toBe('other')
  expect(dictionary['cp.split.batteryHelp'].pt).not.toContain('cada voo cabe no alcance')
})

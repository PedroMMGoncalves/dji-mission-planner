/**
 * Zonas a nao sobrevoar fora da area ou a atravessar o contorno (#279): do projecto ao
 * KMZ de cada voo, da descolagem a aterragem, amostrado a 1 m e medido contra a zona
 * desenhada com contas proprias (tests/lib/missao-com-zonas.mjs).
 *
 * O que NAO se verifica aqui: o voo; e os cliques no mapa, o cartao e a importacao
 * (tests/e2e/cenarios/zonas-fora.mjs).
 */
import { readFileSync } from 'node:fs'
import * as fc from 'fast-check'
import * as turf from '@turf/turf'
import { describe, expect, test } from 'vitest'
import { noFlyInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { calibrationFile } from '../../src/mission/calibrationFile.js'
import { ZONE_AREA_REACH_M } from '../../src/mission/limits/zones.js'
import { calibrationFor } from '../../src/mission/magnetometer.js'
import { noFlyPlan, noFlyZones, zonesInReach } from '../../src/mission/noFly.js'
import { openArea, releaseZones, zoneNames, zonePlace } from '../../src/mission/outsideZones.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightPlan } from '../../src/mission/preflight.js'
import { normalizeProject, serializeProject } from '../../src/mission/project.js'
import { terrainFollowOptions } from '../../src/mission/terrainFollow.js'
import { ringToPolygon } from '../../src/utils/geo.js'
import {
  AREA,
  BASE,
  KY,
  LOCAL,
  MARGIN,
  P,
  RELIEF,
  closest,
  finish,
  metres,
  mission,
  rect,
} from '../lib/missao-com-zonas.mjs'

const codes = (items, re = /nofly/) =>
  items.filter((i) => re.test(i.code)).map((i) => `${i.level}:${i.code}`)
const nearest = (r, zones, o) =>
  Math.min(
    ...r.flights.map((f) =>
      closest(
        f.whole,
        zones.map((z) => z.map(P)),
        o,
      ),
    ),
  )
const routes = (r) => r.flights.map((f) => f.waypoints)

/* -------------------------------- a rota -------------------------------- */
const MODES = [
  ['magnetometro por linhas', { mode: 'lines' }],
  ['magnetometro em blocos', { mode: 'blocks' }],
  ['magnetometro em blocos por bateria', { mode: 'battery' }],
  ['magnetometro numa so rota', { mode: 'none', batteryMin: 400 }],
  ['camara por linhas', { mode: 'lines', mag: false }],
  ['camara em quadricula', { mode: 'tiles', mag: false }],
  ['camara com margem', { mode: 'none', mag: false, batteryMin: 400, params: { bufferPct: 20 } }],
  ['magnetometro com margem', { mode: 'blocks', params: { magMargin: true, magMarginM: 60 } }],
  ['uma grelha', { mode: 'none', cells: [rect(0, 0, 450, 900), rect(450, 0, 900, 900)] }],
]
const PLACES = [
  ['entre a base e a area', rect(380, -160, 520, -80)],
  ['ao lado do contorno, onde as viragens passam', rect(300, -45, 600, -15)],
  ['na ponta das linhas', rect(-60, 300, -15, 600)],
  ['num canto, a atravessar o contorno', rect(-60, -60, 100, 90)],
  ['a entrar pela area dentro', rect(400, -80, 500, 250)],
]
describe.each(MODES)('%s', (_, o) => {
  test.each(PLACES)('uma casa %s: o voo inteiro respeita a distancia', (_nome, zone) => {
    const r = mission({ ...o, outside: [zone] })
    expect(r.flights.length).toBeGreaterThan(0)
    expect(nearest(r, [zone])).toBeGreaterThanOrEqual(MARGIN)
    expect(codes(r.items).filter((c) => c.startsWith('block'))).toEqual([])
  })
  test('e sem ela declarada passava-lhe por cima', () => {
    const open = mission(o)
    expect(Math.min(...PLACES.map(([, z]) => nearest(open, [z])))).toBeLessThan(0)
  })
  test('uma longe de tudo nao muda nada da rota, nem da que falar', () => {
    const open = mission(o)
    const far = mission({ ...o, outside: [rect(8000, 8000, 8100, 8100)] })
    expect(routes(far)).toEqual(routes(open))
    // e não se diz que fica uma faixa por levantar à volta dela
    expect(codes(far.items)).toEqual(['info:nofly-zones-away'])
  })
})

test('zonas, base e direccao ao acaso: ou se respeita a distancia, ou fica bloqueado', () => {
  const at = fc.integer({ min: -250, max: 1100 })
  const size = fc.integer({ min: 15, max: 250 })
  const seen = { around: 0, blocked: 0 }
  fc.assert(
    fc.property(
      fc.array(fc.tuple(at, at, size, size), { minLength: 1, maxLength: 3 }),
      fc.tuple(fc.integer({ min: -400, max: 1300 }), fc.integer({ min: -400, max: 1300 })),
      fc.constantFrom(0, 37, 90),
      fc.constantFrom('lines', 'blocks', 'none', 'battery'),
      fc.boolean(),
      fc.constantFrom(2, MARGIN, 30),
      (boxes, base, angle, mode, mag, margin) => {
        const outside = boxes.map(([x, y, w, h]) => rect(x, y, x + w, y + h))
        const split = { noFlyMarginM: margin }
        const r = mission({ outside, bases: [base], mode, mag, split, params: { angle } })
        if (!r.m.planOk || codes(r.items).some((c) => c.startsWith('block'))) {
          seen.blocked += 1
          return
        }
        if (r.m.transits.some((t) => t.way || t.back)) seen.around += 1
        expect(nearest(r, outside)).toBeGreaterThanOrEqual(margin - 0.05)
      },
    ),
    { numRuns: 60 },
  )
  expect(seen.around).toBeGreaterThan(0)
})

test('uma zona de dentro e outra de fora, juntas, contam as duas', () => {
  const inside = rect(380, 100, 520, 220)
  const beyond = rect(380, -160, 520, -80)
  const r = mission({ zones: [inside], outside: [beyond] })
  expect(nearest(r, [inside, beyond])).toBeGreaterThanOrEqual(MARGIN)
  expect(r.items.find((i) => i.code === 'nofly-zones').params.n).toBe(2)
  expect(r.m.noFly.indices).toEqual([0, 1])
  expect(r.m.noFly.zones.map((z) => [z.index, Boolean(z.outside)])).toEqual([
    [0, false],
    [1, true],
  ])
})

test('uma linha electrica de lado a lado: planeia-se o lado maior, e diz-se o que fica', () => {
  const line = rect(590, -200, 620, 1100)
  const r = mission({ outside: [line], mode: 'none', batteryMin: 400 })
  expect(nearest(r, [line])).toBeGreaterThanOrEqual(MARGIN)
  expect(codes(r.items)).toContain('warn:nofly-area-lost')
  const xs = routes(r)
    .flat()
    .map((p) => metres(p, LOCAL)[0])
  expect(Math.max(...xs)).toBeLessThan(590 - MARGIN)
})

test('uma zona por cima da area toda: nao ha rota, e a area nao rebenta', () => {
  expect(mission({ outside: [rect(-50, -50, 950, 950)] }).m.planOk).toBeNull()
})

/* ------------------------------- o preflight ------------------------------- */
describe('o preflight conta-as', () => {
  const HOUSE = rect(380, -160, 520, -80)
  test('a base dentro de uma, ou a menos da distancia, bloqueia', () => {
    const blocks = (at) => codes(mission({ outside: [HOUSE], bases: [at] }).items)
    expect(blocks([450, -120])).toContain('block:nofly-transit-inside')
    expect(blocks([450, -168])).toContain('block:nofly-transit-base')
  })
  test('uma cerca em volta da base: nenhum contorno serve', () => {
    const fence = [
      rect(300, -400, 600, -360),
      rect(300, -240, 600, -200),
      rect(300, -355, 340, -245),
      rect(560, -355, 600, -245),
    ]
    expect(codes(mission({ outside: fence }).items)).toContain('block:nofly-transit-path')
  })
  test('sem seguimento de terreno bloqueia, e diz para o ligar', () => {
    const r = mission({ outside: [HOUSE], tf: false, mag: false })
    expect(codes(r.items)).toContain('block:nofly-transit-flat')
  })
  test('o regresso a meio do voo que a atravessa diz-se', () => {
    expect(codes(mission({ outside: [HOUSE] }).items)).toContain('info:nofly-rth')
  })
  test('sem base marcada: avisa com uma ao alcance, e cala-se com uma longe de tudo', () => {
    const said = (z) => codes(mission({ outside: [z], bases: [] }).items)
    expect(said(HOUSE)).toContain('warn:nofly-no-base')
    expect(said(rect(8000, 8000, 8100, 8100))).toEqual(['info:nofly-zones-away'])
    const zones = noFlyZones([HOUSE.map(P)], [0], MARGIN).map((z) => ({ ...z, outside: true }))
    expect(zonesInReach(zones, [], 1000)).toBe(false)
    // sem alcance conhecido, conta
    expect(zonesInReach(zones, [P([90000, 0])], 0)).toBe(true)
  })
  test('nos outros modos conta-se o transito que a atravessa, sem contorno', () => {
    const { noFly } = mission({ outside: [HOUSE] }).m
    const input = noFlyInput(noFly, {
      isArea: false,
      waypoints: [P([450, 100]), P([600, 100])],
      breaks: null,
      baseOf: () => P(BASE),
      sensor: { type: 'camera' },
      overshootM: 0,
      flightOfIndex: null,
    })
    expect(input).toMatchObject({ checkOnly: true, zones: 1, crossings: 0 })
    expect(input.transit).toBeGreaterThan(0)
    const items = preflightPlan({ plan: { stats: {} }, noFly: input })
    expect(codes(items)).toContain('warn:nofly-transit-mode')
  })
})

test('o voo de calibracao contorna uma zona de fora', () => {
  const HOUSE = rect(300, -200, 420, -100)
  const [lon, lat] = P([360, 150])
  const calibration = calibrationFor(
    {
      magCalibration: true,
      magCalPlaced: true,
      magCalLon: lon,
      magCalLat: lat,
      magCalSideM: 50,
      magCalHeightM: 40,
      altitude: 40,
      angle: 0,
    },
    'magnetometer',
  )
  const f = calibrationFile({
    calibration,
    terrain: RELIEF,
    tf: terrainFollowOptions({
      sensorType: 'magnetometer',
      altitudeM: 40,
      toleranceM: 5,
      spacingM: 50,
      speed: 10,
      maxDescentMS: 5,
    }),
    speed: 10,
    lineChangeS: 41,
    noFly: noFlyPlan(AREA.map(P), [], { outsideZones: [HOUSE.map(P)], noFlyMarginM: MARGIN }, 0),
    base: { id: 'a', label: 'A', point: P([360, -300]), radiusM: 20, zone: null, refElev: 100 },
    vlosM: 1000,
  })
  expect(f.error).toBeNull()
  const path = [P([360, -300]), ...f.terrainResult.waypoints, P([360, -300])]
  expect(closest(path, [HOUSE.map(P)])).toBeGreaterThanOrEqual(MARGIN)
})

/* ----------------------------- a area do plano ----------------------------- */
describe('noFlyPlan com zonas de fora', () => {
  const ring = AREA.map(P)
  const plan = (outsideZones, mais = {}, cells = null) =>
    noFlyPlan(ring, mais.holes ?? [], { noFlyMarginM: MARGIN, ...mais, outsideZones }, 0, cells)
  test('uma que nao chega a area nao lhe mexe: nem o contorno, nem os buracos', () => {
    const holes = [rect(100, 100, 200, 200).map(P)]
    const p = plan([rect(300, -200, 400, -100).map(P)], { holes })
    expect(p.ring).toBe(ring)
    expect(p.holes).toBe(holes)
    // perto, entra no que a margem das linhas nao pode cobrir; longe, nem isso
    expect(p.strips).toHaveLength(1)
    const y = -ZONE_AREA_REACH_M - 200
    expect(plan([rect(300, y, 400, y + 100).map(P)]).strips).toBeNull()
  })
  test('uma que a atravessa tira-lhe o que tapa, mais a distancia', () => {
    const p = plan([rect(-50, 300, 100, 500).map(P)])
    const lost = turf.area(ringToPolygon(ring)) - turf.area(ringToPolygon(p.ring))
    expect(lost).toBeGreaterThan(110 * 220)
    expect(lost).toBeLessThan(115 * 230)
  })
  test('junto de outra parte do ficheiro, conta para as linhas dela', () => {
    const other = rect(9000, 0, 9300, 300).map(P)
    const z = rect(9310, 100, 9350, 200).map(P)
    expect(plan([z]).strips).toBeNull()
    expect(plan([z], {}, [ring, other]).strips).toHaveLength(1)
  })
  test('sem zonas nao ha nada, e uma lista vazia e o mesmo que nenhuma', () => {
    expect(plan([])).toBeNull()
    expect(plan(undefined)).toBeNull()
    expect(noFlyPlan(null, [], { outsideZones: [ring] }, 0)).toBeNull()
  })
  test('com a area toda tapada por uma de dentro, a de fora ja nao lhe tira nada', () => {
    const p = plan([rect(-50, 0, 20, 100).map(P)], {
      holes: [rect(5, 5, 895, 895).map(P)],
      noFlyZones: [0],
    })
    expect(p.ring).toBeNull()
  })
})

/* ------------------------------ as contas ------------------------------ */
describe('outsideZones.js', () => {
  const ring = AREA.map(P)
  test('onde fica cada uma, e a que distancia', () => {
    const at = (z, cells) => zonePlace(z.map(P), ring, cells)
    expect(at(rect(10, 10, 20, 20))).toEqual({ place: 'inside', awayM: 0 })
    expect(at(rect(-10, 10, 20, 20))).toEqual({ place: 'across', awayM: 0 })
    const away = at(rect(100, -160, 200, -120))
    expect(away.place).toBe('outside')
    expect(away.awayM).toBeCloseTo(120, 0)
    const part = rect(3000, 0, 3300, 300)
    expect(at(rect(3100, 100, 3150, 150), [part.map(P)]).place).toBe('inside')
  })
  test('um contorno novo larga as «nao sobrevoar» que deixa de conter', () => {
    const [a, b, c] = [rect(10, 10, 50, 50), rect(500, 10, 550, 50), rect(850, 10, 880, 50)].map(
      (z) => z.map(P),
    )
    const half = rect(0, 0, 520, 900).map(P)
    const o = { ring: half, holes: [a, b, c], marks: [0, 1, 2], outside: [] }
    expect(releaseZones(o)).toEqual({ holes: [a], marks: [0], outside: [b, c], moved: [1, 2] })
    expect(releaseZones({ ...o, marks: [2] })).toEqual({
      holes: [a, b],
      marks: [],
      outside: [c],
      moved: [2],
    })
    const same = releaseZones({ ...o, ring })
    expect([same.holes, same.moved]).toEqual([o.holes, []])
  })
  test('os nomes, com os seguidos juntos', () => {
    expect(['', [3], [3, 4], [2, 4, 5]].map((n) => zoneNames([...n]))).toEqual([
      '',
      'Z3',
      'Z3–Z4',
      'Z2, Z4–Z5',
    ])
  })
  test('a area por tapar: sem alvos nem blocos debaixo de uma que atravessa o contorno', () => {
    const holes = [rect(700, 700, 750, 750).map(P)]
    const across = rect(-50, 300, 100, 500).map(P)
    const open = openArea(ring, holes, [rect(100, -160, 200, -120).map(P)])
    expect(open).toEqual({ ring, holes })
    const cut = openArea(ring, holes, [across])
    const ha = (r, h) => turf.area(ringToPolygon(r, h)) / 1e4
    expect(ha(ring, holes) - ha(cut.ring, cut.holes)).toBeCloseTo(2, 1)
    expect(cut.holes).toHaveLength(1)
    expect(openArea(null, [], [across]).ring).toBeNull()
  })
})

/* ------------------------------- o projecto ------------------------------- */
describe('o ficheiro de projecto', () => {
  const base = { version: 2, missionName: 'p', ring: AREA.map(P), areaOrigin: 'draw' }
  const house = rect(380, -160, 520, -80).map(P)
  test('vai e volta', () => {
    const n = normalizeProject({ ...base, split: { outsideZones: [house] } })
    expect(n.split.outsideZones).toEqual([house])
    expect(n.migration.corrected).toEqual([])
    const again = normalizeProject(JSON.parse(JSON.stringify(serializeProject(n))))
    expect(again.split.outsideZones).toEqual([house])
  })
  test('uma que nao se le recusa o ficheiro: aberto sem ela, voava-se por cima', () => {
    for (const outsideZones of ['x', [[1, 2]], [[...house, ['a', 1]]], {}])
      expect(normalizeProject({ ...base, split: { outsideZones } })).toBeNull()
  })
  test('um projecto antigo, sem o campo, da a mesma missao', () => {
    const old = JSON.parse(
      readFileSync(new URL('../fixtures/projecto-lousal-bases.json', import.meta.url), 'utf8'),
    )
    expect(old.split).not.toHaveProperty('outsideZones')
    const fly = (p) => {
      const m = planMissionFromProject(normalizeProject(p), { vlosM: 1000, zoneRadiusM: 100 })
      return [m.blocks.map((b) => b.waypoints), m.noFly, m.transits]
    }
    expect(fly({ ...old, split: { ...old.split, outsideZones: [] } })).toEqual(fly(old))
  })
})

/* --------------------------- o projecto real --------------------------- */
test('Lousal: uma zona fora da area, no caminho de um voo, fica livre do voo inteiro', () => {
  const read = (name) =>
    JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'))
  const { west, south, dLon, dLat, nx, ny, zDm } = read('relevo-lousal.json')
  const raw = Buffer.from(zDm, 'base64')
  const z = (i, j) => raw.readInt16LE((j * nx + i) * 2) / 10
  const elevationAt = (lon, lat) => {
    const [x, y] = [(lon - west) / dLon, (lat - south) / dLat]
    const [i, j] = [Math.floor(x), Math.floor(y)]
    if (!(i >= 0 && j >= 0 && i < nx - 1 && j < ny - 1)) return null
    const [u, v] = [x - i, y - j]
    return (
      (1 - v) * ((1 - u) * z(i, j) + u * z(i + 1, j)) +
      v * ((1 - u) * z(i, j + 1) + u * z(i + 1, j + 1))
    )
  }
  const saved = read('projecto-lousal-bases.json')
  const [lon0, lat0] = saved.ring[0]
  const o = { lon0, lat0, kx: KY * Math.cos((lat0 * Math.PI) / 180) }
  const back = ([u, v]) => [o.lon0 + u / o.kx, o.lat0 + v / KY]
  const opts = { vlosM: 1000, zoneRadiusM: 100 }
  // a base A passa para 250 m a fora do lado da area mais perto dela
  const ring = saved.ring.map((p) => metres(p, o))
  const [cx, cy] = [0, 1].map((k) => ring.reduce((s, p) => s + p[k], 0) / ring.length)
  const A = metres(saved.bases[0].point, o)
  const poly = ringToPolygon(saved.ring)
  const out = [A[0] - cx, A[1] - cy].map((v, _, u) => v / Math.hypot(...u))
  let far = 0
  while (turf.booleanPointInPolygon(back([A[0] + far * out[0], A[1] + far * out[1]]), poly))
    far += 5
  const beyond = (m) => [A[0] + (far + m) * out[0], A[1] + (far + m) * out[1]]
  const bases = [{ ...saved.bases[0], point: back(beyond(250)) }, ...saved.bases.slice(1)]
  const fly = (outsideZones) => {
    const project = normalizeProject({
      ...saved,
      bases,
      split: { ...saved.split, outsideZones, noFlyMarginM: 10 },
      terrainFollow: { ...saved.terrainFollow, enabled: true },
    })
    const terrain = {
      elevationAt,
      resolutionM: 30,
      bbox: [west, south, west + dLon * nx, south + dLat * ny],
    }
    const m = planMissionFromProject(project, { ...opts, terrain })
    return finish(m, project, { ...opts, elevationAt, maxReliefM: 1000 })
  }
  const [x, y] = beyond(110)
  const zone = rect(x - 40, y - 40, x + 40, y + 40).map(back)
  expect(turf.booleanDisjoint(ringToPolygon(zone), poly)).toBe(true)
  const low = (r) => Math.min(...r.flights.map((f) => closest(f.whole, [zone], o)))
  expect(low(fly([]))).toBeLessThan(0)
  const r = fly([zone])
  expect(codes(r.items).filter((c) => c.startsWith('block'))).toEqual([])
  expect(r.m.transits.some((t) => t.way || t.back)).toBe(true)
  expect(low(r)).toBeGreaterThanOrEqual(10)
})

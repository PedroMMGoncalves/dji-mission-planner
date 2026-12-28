/**
 * Zonas de exclusao a nao sobrevoar (#86) e aviso de velocidade com o
 * magnetometro (#87): area de planeamento, contorno das ligacoes no
 * seguimento de terreno, limite das linhas de controlo e itens do preflight.
 *
 * O que NAO se verifica aqui: a interface, o desenho no mapa e o transito
 * entre a base e a rota (transito-zonas.test.mjs).
 */
import { describe, expect, test } from 'vitest'
import * as turf from '@turf/turf'
import { planArea } from '../../src/mission/areaPlan.js'
import { planBlocks } from '../../src/mission/blocks.js'
import { DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import {
  detourFor,
  noFlyIndices,
  noFlyMarginM,
  noFlyPlan,
  noFlyStripM,
  noFlyZones,
  planningArea,
  routeCrossings,
} from '../../src/mission/noFly.js'
import { planMissionFromProject as planProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { buildSquareMosaic } from '../../src/mission/squareMosaic.js'
import { planTerrainFollow } from '../../src/mission/terrainFollow.js'
import { terrainFollowLines } from '../../src/utils/terrain.js'

const lon0 = -8
const lat0 = 38
const kx = 111320 * Math.cos((lat0 * Math.PI) / 180)
const P = (x, y) => [lon0 + x / kx, lat0 + y / 110540]
const ring = [P(0, 0), P(1000, 0), P(1000, 800), P(0, 800)]
const ZONES = {
  quadrado: [P(400, 300), P(600, 300), P(600, 500), P(400, 500)],
  losango: [P(500, 250), P(650, 400), P(500, 550), P(350, 400)],
  emL: [P(300, 300), P(700, 300), P(700, 400), P(450, 400), P(450, 600), P(300, 600)],
}
const terrain = {
  verticalDatum: {},
  resolutionM: 10,
  elevationAt: (lon) => 100 + 20 * Math.sin(((lon - lon0) * kx) / 150),
}
const MARGIN = 10
const OVER = 20

/** Distancia minima (m) de uma rota a um anel, amostrada de 3 em 3 m. */
function minDistance(routes, zoneRing) {
  const poly = turf.polygon([[...zoneRing, zoneRing[0]]])
  const edge = turf.polygonToLine(poly)
  let min = Infinity
  for (const w of routes)
    for (let k = 0; k + 1 < w.length; k++) {
      const n = Math.max(1, Math.ceil(turf.distance(w[k], w[k + 1], { units: 'meters' }) / 3))
      for (let j = 0; j <= n; j++) {
        const p = [
          w[k][0] + ((w[k + 1][0] - w[k][0]) * j) / n,
          w[k][1] + ((w[k + 1][1] - w[k][1]) * j) / n,
        ]
        const d = turf.booleanPointInPolygon(p, poly)
          ? 0
          : turf.pointToLineDistance(p, edge, { units: 'meters' })
        if (d < min) min = d
      }
    }
  return min
}

/** Plano e rota com seguimento de terreno, com e sem contorno. */
function mission(zone, angleDeg, mode) {
  const holes = [zone]
  const area = planningArea(ring, holes, [0], noFlyStripM(MARGIN, OVER))
  const zones = noFlyZones(holes, [0], MARGIN)
  const plan = planArea(area.ring, null, {
    spacingM: 50,
    angleDeg,
    bufferPct: 0,
    photoIntervalM: 0,
    speed: 10,
    overshootM: OVER,
    tieLine: true,
    tieEveryM: 250,
    holes: area.holes,
    lineChangeS: 41,
    keepOut: zones.map((z) => z.inner),
  })
  const blocks =
    mode === 'lines'
      ? planBlocks(plan, {
          split: { mode: 'lines', reservePct: 0 },
          batteryMin: 12,
          speed: 10,
          spacingM: 50,
          overshootM: OVER,
          lineChangeS: 41,
          overheadS: 210,
          tiePerBlock: true,
          overlapLines: 1,
        })
      : null
  const run = (linkVia) => {
    const r = planTerrainFollow(terrain, plan, {
      blocks,
      refElev: 100,
      agl: 40,
      toleranceM: 2,
      linkVia,
    })
    return r.blocks3 ? r.blocks3.map((b) => b.waypoints) : [r.waypoints]
  }
  const crossings = (routes) => routes.reduce((s, w) => s + routeCrossings(w, zones).n, 0)
  return { zones, plan, blocks, straight: run(null), around: run(detourFor(zones)), crossings }
}

describe('zonas a nao sobrevoar: escolha e area de planeamento', () => {
  test('indices validos e margem em uso', () => {
    const holes = [ZONES.quadrado, ZONES.losango]
    expect(noFlyIndices({ noFlyZones: [1, 1, 5, -1, 0.5] }, holes)).toEqual([1])
    expect(noFlyIndices(DEFAULT_SPLIT, holes)).toEqual([])
    expect(noFlyIndices(null, null)).toEqual([])
    expect(noFlyMarginM(DEFAULT_SPLIT)).toBe(10)
    expect(noFlyMarginM({ noFlyMarginM: 0 })).toBe(10)
    expect(noFlyMarginM({ noFlyMarginM: 9999 })).toBe(500)
    expect(noFlyMarginM({ noFlyMarginM: 25 })).toBe(25)
    expect(noFlyStripM(10, 20)).toBeCloseTo(33, 6)
    expect(noFlyStripM(10)).toBeCloseTo(13, 6)
  })

  test('sem zonas a nao sobrevoar a area fica como veio', () => {
    const holes = [ZONES.quadrado]
    const a = planningArea(ring, holes, [], 30)
    expect(a.ring).toBe(ring)
    expect(a.holes).toBe(holes)
    expect(planningArea(null, holes, [0], 30).ring).toBeNull()
    expect(detourFor([])).toBeNull()
    expect(detourFor(null)).toBeNull()
    expect(routeCrossings(null, [])).toEqual({ n: 0, at: null, index: null })
  })

  test('a zona alargada sai da area; a zona a nao levantar fica como buraco', () => {
    const holes = [ZONES.quadrado, [P(100, 100), P(150, 100), P(150, 150), P(100, 150)]]
    const a = planningArea(ring, holes, [0], 33)
    expect(a.holes).toHaveLength(2)
    expect(a.lostHa).toBe(0)
    const areaHa = turf.area(
      turf.polygon([[...a.ring, a.ring[0]], ...a.holes.map((h) => [...h, h[0]])]),
    )
    // a area, menos o quadrado alargado (266 m de lado, cantos em arco) e o
    // buraco pequeno, a menos de 0,1 % (a area do turf e na esfera)
    const whole = turf.area(turf.polygon([[...ring, ring[0]]]))
    const expected = whole - (whole / 800000) * (266 * 266 - (4 - Math.PI) * 33 * 33 + 2500)
    expect(Math.abs(areaHa - expected) / expected).toBeLessThan(0.001)
  })

  test('uma zona junto ao limite recorta o contorno', () => {
    const edge = [P(900, 300), P(990, 300), P(990, 500), P(900, 500)]
    const a = planningArea(ring, [edge], [0], 33)
    expect(a.holes).toHaveLength(0)
    expect(a.ring.length).toBeGreaterThan(4)
    expect(a.lostHa).toBe(0)
  })

  test('uma zona que corta a area em duas deixa a parte maior e diz quanto perdeu', () => {
    const wall = [P(600, 5), P(620, 5), P(620, 795), P(600, 795)]
    const a = planningArea(ring, [wall], [0], 33)
    expect(a.lostHa).toBeGreaterThan(25)
    expect(a.lostHa).toBeLessThan(30)
    // o pedaço que fica de fora, para o mapa o mostrar: a leste da parede
    expect(a.lost).toHaveLength(1)
    expect(a.lost[0].ha).toBeCloseTo(a.lostHa, 6)
    expect(a.lost[0].rings).toHaveLength(1)
    const leste = a.lost[0].rings[0].map((p) => (p[0] - lon0) * kx)
    expect(Math.min(...leste)).toBeGreaterThan(650)
    expect(turf.booleanPointInPolygon(a.lost[0].at, turf.polygon(a.lost[0].rings))).toBe(true)
    const xs = a.ring.map((p) => (p[0] - lon0) * kx)
    expect(Math.max(...xs)).toBeLessThan(570)
  })

  test('uma de fora que atravessa a area de lado a lado conta o mesmo, com a perdida de dentro', () => {
    const dentro = [P(780, -5), P(800, -5), P(800, 805), P(780, 805)]
    const fora = [P(300, -50), P(320, -50), P(320, 850), P(300, 850)]
    const split = { noFlyZones: [0], outsideZones: [fora], noFlyMarginM: 10 }
    const plano = noFlyPlan(ring, [dentro], split, 0)
    expect(plano.lost).toHaveLength(2)
    const soma = plano.lost.reduce((n, p) => n + p.ha, 0)
    expect(soma).toBeCloseTo(plano.lostHa, 2)
    expect(noFlyPlan(ring, [ZONES.quadrado], { noFlyZones: [0] }, 0).lost).toEqual([])
  })

  test('uma zona que cobre a area toda deixa-a sem plano', () => {
    const all = [P(-50, -50), P(1050, -50), P(1050, 850), P(-50, 850)]
    const a = planningArea(ring, [all], [0], 10)
    expect(a.ring).toBeNull()
    expect(a.lostHa).toBeGreaterThan(79)
    expect(a.lost.map((p) => p.ha)).toEqual([a.lostHa])
  })
})

describe('contorno das ligacoes', () => {
  test('uma ligacao que nao cruza a zona fica recta', () => {
    const via = detourFor(noFlyZones([ZONES.quadrado], [0], MARGIN))
    expect(via(P(0, 0), P(1000, 0))).toEqual([])
    expect(via(P(100, 100), P(100, 700))).toEqual([])
  })

  test('uma ligacao que cruza a zona contorna-a pelo lado mais curto', () => {
    const zones = noFlyZones([ZONES.quadrado], [0], MARGIN)
    const via = detourFor(zones)
    const a = P(300, 320)
    const b = P(700, 320)
    const pts = via(a, b)
    expect(pts.length).toBeGreaterThan(0)
    const path = [a, ...pts, b]
    expect(routeCrossings(path, zones).n).toBe(0)
    expect(minDistance([path], ZONES.quadrado)).toBeGreaterThanOrEqual(MARGIN)
    // pelo lado de baixo, que fica a 20 m, e nao pelo de cima, a 180 m
    expect(Math.max(...pts.map((p) => (p[1] - lat0) * 110540))).toBeLessThan(320)
  })

  test('duas zonas seguidas sao as duas contornadas', () => {
    const second = [P(700, 300), P(800, 300), P(800, 500), P(700, 500)]
    const holes = [ZONES.quadrado, second]
    const zones = noFlyZones(holes, [0, 1], MARGIN)
    const a = P(300, 400)
    const b = P(900, 400)
    const path = [a, ...detourFor(zones)(a, b), b]
    expect(routeCrossings(path, zones).n).toBe(0)
    expect(minDistance([path], ZONES.quadrado)).toBeGreaterThanOrEqual(MARGIN)
    expect(minDistance([path], second)).toBeGreaterThanOrEqual(MARGIN)
  })

  test('routeCrossings conta os trocos e diz onde', () => {
    const zones = noFlyZones([ZONES.quadrado], [0], MARGIN)
    const r = routeCrossings([P(0, 400), P(1000, 400), P(1000, 0), P(500, 0), P(500, 800)], zones)
    expect(r.n).toBe(2)
    expect(r.index).toBe(0)
    expect((r.at[0] - lon0) * kx).toBeCloseTo(500, 0)
  })

  test('terrainFollowLines: os pontos do contorno ficam na ligacao (perLink)', () => {
    const zones = noFlyZones([ZONES.quadrado], [0], MARGIN)
    const lines = [
      [P(100, 400), P(350, 400)],
      [P(650, 400), P(900, 400)],
    ]
    const flat = { verticalDatum: {}, elevationAt: () => 100 }
    const opts = { agl: 40, refElev: 100, toleranceM: 2 }
    const a = terrainFollowLines(flat, lines, opts)
    const b = terrainFollowLines(flat, lines, { ...opts, linkVia: detourFor(zones) })
    expect(a.perLink).toEqual([0, 0])
    expect(b.perLink[0]).toBe(0)
    expect(b.perLink[1]).toBeGreaterThan(0)
    expect(b.perLine[1]).toBe(b.perLink[1] + 2)
    expect(routeCrossings(a.waypoints, zones).n).toBe(1)
    expect(routeCrossings(b.waypoints, zones).n).toBe(0)
    // um contorno que nao devolve nada e uma ligacao recta
    const c = terrainFollowLines(flat, lines, { ...opts, linkVia: () => null })
    expect(c.waypoints).toEqual(a.waypoints)
  })
})

describe('missao com uma zona a nao sobrevoar', () => {
  for (const [name, zone] of Object.entries(ZONES))
    for (const angleDeg of [0, 37, 90])
      for (const mode of ['none', 'lines'])
        test(`${name}, linhas a ${angleDeg} graus, divisao ${mode}: a rota fica fora e a ${MARGIN} m`, () => {
          const m = mission(zone, angleDeg, mode)
          expect(m.crossings(m.around)).toBe(0)
          expect(minDistance(m.around, zone)).toBeGreaterThanOrEqual(MARGIN)
        })

  test('sem contorno a rota cruza a zona: e o que o preflight bloqueia', () => {
    const m = mission(ZONES.quadrado, 37, 'none')
    expect(m.crossings(m.straight)).toBeGreaterThan(0)
  })

  test('as linhas de controlo nao se prolongam para dentro da margem', () => {
    const m = mission(ZONES.losango, 37, 'none')
    expect(minDistance(m.plan.lines, ZONES.losango)).toBeGreaterThanOrEqual(MARGIN)
  })

  test('por celulas: nenhuma celula entra na faixa da zona', () => {
    const area = planningArea(ring, [ZONES.quadrado], [0], noFlyStripM(MARGIN, 0))
    const mosaic = buildSquareMosaic(area.ring, {
      holes: area.holes,
      sideM: 300,
      orientationDeg: 0,
    })
    const cells = mosaic.cells.map((c) => c.ring)
    const plan = planArea(area.ring, cells, {
      spacingM: 50,
      angleDeg: 90,
      bufferPct: 0,
      photoIntervalM: 0,
      speed: 10,
      overshootM: 0,
      holes: area.holes,
      cellHoles: mosaic.cells.map((c) => c.holes ?? []),
    })
    expect(plan.cellPlans.length).toBeGreaterThan(3)
    expect(
      minDistance(plan.cellPlans.map((p) => p.lines).flat(), ZONES.quadrado),
    ).toBeGreaterThanOrEqual(MARGIN)
  })

  test('planProject: o projecto com a zona marcada planeia fora dela', () => {
    const project = (noFly) => ({
      version: 2,
      ring,
      holes: [ZONES.quadrado],
      params: { altitude: 80, speed: 10, angle: 90, overshoot: 0 },
      split: { ...DEFAULT_SPLIT, noFlyZones: noFly },
    })
    const open = planProject(project([]))
    const closed = planProject(project([0]))
    expect(open.noFly).toBeNull()
    expect(closed.noFly.indices).toEqual([0])
    expect(closed.noFly.zones).toHaveLength(1)
    expect(minDistance(open.plan.lines, ZONES.quadrado)).toBeLessThan(1)
    expect(minDistance(closed.plan.lines, ZONES.quadrado)).toBeGreaterThanOrEqual(MARGIN)
  })
})

describe('preflight', () => {
  const codes = (items) => items.map((i) => `${i.level}:${i.code}`)
  const base = mission(ZONES.quadrado, 90, 'none')
  const ctx = {
    plan: base.plan,
    blocks: null,
    speed: 10,
    batteryMin: 200,
    reservePct: 0,
    terrainFollow: { enabled: true },
    terrainCovers: true,
    terrainResult: {},
  }
  const zone = {
    zones: 1,
    marginM: 10,
    stripM: 33,
    lostHa: 0,
    crossings: 0,
    at: null,
    flight: null,
    transit: 0,
  }
  const only = (c) => codes(preflightArea(c)).filter((x) => /nofly/.test(x))

  test('sem zonas nao ha itens', () => {
    expect(only(ctx)).toEqual([])
    expect(only({ ...ctx, noFly: { ...zone, zones: 0 } })).toEqual([])
  })

  test('rota fora da zona: so a nota', () => {
    const items = preflightArea({ ...ctx, noFly: zone }).filter((i) => /nofly/.test(i.code))
    expect(codes(items)).toEqual(['info:nofly-zones'])
    expect(items[0].params).toEqual({ n: 1, margin: 10, strip: 33 })
  })

  test('rota que cruza a zona bloqueia, com e sem seguimento de terreno', () => {
    const crossed = { ...zone, crossings: 3, at: P(500, 400), flight: 'A-2' }
    const items = preflightArea({ ...ctx, noFly: crossed })
    const it = items.find((i) => i.code === 'nofly-crossed')
    expect(it.level).toBe('block')
    expect(it.params).toMatchObject({ n: 3, flight: 'A-2', lat: P(500, 400)[1].toFixed(5) })
    expect(
      only({ ...ctx, terrainFollow: { enabled: false }, terrainResult: null, noFly: crossed }),
    ).toContain('block:nofly-crossed-flat')
    // sem ponto nem voo conhecidos
    const bare = preflightArea({ ...ctx, noFly: { ...zone, crossings: 1 } }).find(
      (i) => i.code === 'nofly-crossed',
    )
    expect(bare.params).toMatchObject({ lat: '', lon: '', flight: '1' })
  })

  test('area perdida avisa; o transito dos outros modos tambem', () => {
    const noFly = { ...zone, transit: 2, lostHa: 1.234 }
    expect(only({ ...ctx, noFly: { ...noFly, checkOnly: true } })).toContain(
      'warn:nofly-transit-mode',
    )
    expect(only({ ...ctx, noFly })).toEqual(['warn:nofly-area-lost', 'info:nofly-zones'])
  })

  test('magnetometro acima de 10 m/s avisa (#87)', () => {
    const mag = {
      overshootM: 20,
      cutS: 2,
      lineChangeS: 41,
      overheadMin: 3.5,
      shortLines: 0,
      altitudeM: 50,
      spacingM: 50,
      objective: 'map',
      minSourceM: 50,
      controlEvery: 5,
      margin: true,
      flights: 1,
    }
    const speedItems = (speed) =>
      preflightArea({ ...ctx, magnetometer: { ...mag, speed } }).filter(
        (i) => i.code === 'mag-speed-unvalidated',
      )
    expect(speedItems(10)).toEqual([])
    expect(speedItems(8)).toEqual([])
    expect(speedItems(undefined)).toEqual([])
    const [it] = speedItems(12)
    expect(it.level).toBe('warn')
    expect(it.params).toEqual({ v: 12, max: 10 })
  })
})

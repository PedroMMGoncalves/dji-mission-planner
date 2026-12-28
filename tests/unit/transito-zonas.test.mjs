/**
 * O transito entre a base e a rota a volta das zonas a nao sobrevoar (#279): o que
 * vai no KMZ de cada voo, da descolagem a aterragem, amostrado a 1 m e medido contra a
 * zona desenhada com contas proprias deste ficheiro (nao as do modulo que se testa).
 *
 * O que NAO se verifica aqui: o voo. Que a aeronave vai a direito ate ao primeiro
 * waypoint e regressa a direito vem da especificacao.
 */
import { readFileSync } from 'node:fs'
import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { areaExportInput } from '../../src/mission/areaPipeline/exportInput.js'
import { flightLabelsOf, noFlyInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { computeZones, layoutBlocks, withFlownSight } from '../../src/mission/baseLayout.js'
import { calibrationFile } from '../../src/mission/calibrationFile.js'
import { calibrationFor } from '../../src/mission/magnetometer.js'
import { insideMargin, noFlyZones } from '../../src/mission/noFly.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { normalizeProject } from '../../src/mission/project.js'
import { flownRoutes, surveyWaypoints } from '../../src/mission/reliefTimes.js'
import { terrainFollowOptions } from '../../src/mission/terrainFollow.js'
import { transitLength, withTransits } from '../../src/mission/transitDetour.js'

const [LON0, LAT0] = [-8, 38]
const KY = (2 * Math.PI * 6371008.8) / 360
const KX = KY * Math.cos((LAT0 * Math.PI) / 180)
const P = ([x, y]) => [LON0 + x / KX, LAT0 + y / KY]
const rect = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
]
const LOCAL = { lon0: LON0, lat0: LAT0, kx: KX }
const metres = (p, o) => [(p[0] - o.lon0) * o.kx, (p[1] - o.lat0) * KY]

/* ---- a medida deste ficheiro: distancia com sinal a uma zona, em metros ---- */
function distance([x, y], ring) {
  let inside = false
  let d = Infinity
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)))
    d = Math.min(d, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy))
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * dx) / dy) inside = !inside
  })
  return inside ? -d : d
}
/** A menor distancia (m) de um caminho as zonas, amostrado a 1 m; negativa la dentro. */
function closest(path, holes, o = LOCAL) {
  const rings = holes.map((h) => h.map((p) => metres(p, o)))
  const pts = path.map((p) => metres(p, o))
  let min = Infinity
  pts.slice(1).forEach((b, i) => {
    const a = pts[i]
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])))
    for (let k = 0; k <= n; k++) {
      const p = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
      for (const r of rings) min = Math.min(min, distance(p, r))
    }
  })
  return min
}

/* ------------------------------ as missoes ------------------------------ */
const RELIEF = {
  elevationAt: (lon, lat) =>
    100 + 8 * Math.sin((lon - LON0) * 300) + 6 * Math.cos((lat - LAT0) * 400),
  resolutionM: 10,
  bbox: [-9, 37, -7, 39],
}
const MARGIN = 10
const AREA = rect(0, 0, 900, 900)
const ZONE = rect(380, 100, 520, 220)
const BASE = [450, 30]

function mission({
  zones = [ZONE],
  bases = [BASE],
  area = AREA,
  mode = 'lines',
  mag = true,
  tf = true,
  params = {},
  split = {},
  safety = null,
  vlosM = 1000,
  zoneRadiusM = 20,
  batteryMin = 25,
} = {}) {
  const project = normalizeProject({
    version: 2,
    missionName: 'm',
    drone: { aircraftId: 'M300RTK', payloadId: mag ? 'R3' : 'P1' },
    ring: area.map(P),
    holes: zones.map((z) => z.map(P)),
    bases: bases.map((p, i) => ({ id: `b${i}`, label: 'ABC'[i], point: P(p), radiusM: null })),
    params: { altitude: 40, speed: 10, angle: 90, manualSpacing: 60, ...params },
    split: {
      mode,
      tileSize: 450,
      noFlyZones: zones.map((_, i) => i),
      noFlyMarginM: MARGIN,
      ...split,
    },
    battery: { batteryId: 'x', usefulMin: batteryMin },
    terrainFollow: { enabled: tf, tolerance: 5 },
    ...(safety ? { safety } : {}),
  })
  const m = planMissionFromProject(project, { vlosM, zoneRadiusM, terrain: tf ? RELIEF : null })
  return finish(m, project, { vlosM, zoneRadiusM, elevationAt: tf ? RELIEF.elevationAt : null })
}

/** O que o painel faz com o plano: a base de cada voo, a exportacao e o preflight. */
function finish(m, project, { vlosM, zoneRadiusM, elevationAt, maxReliefM = 30 }) {
  // (zonas a tapar a area toda: nao ha plano, nem exportacao)
  if (!m.planOk) return { m, flights: [], items: [] }
  const { bases } = project
  const zones = computeZones(bases, { elevationAt, radiusM: zoneRadiusM, maxReliefM })
  const layout = withFlownSight(
    layoutBlocks({
      blocks: m.blocks,
      bases,
      zones,
      vlosM,
      defaultRadiusM: zoneRadiusM,
      speed: m.speed,
      elevationAt,
      manual: project.blockBase ?? {},
    }),
    flownRoutes(m.blocks, m.terrainResult),
    vlosM,
  )
  const out = buildAreaExport(
    areaExportInput({
      missionName: 'm',
      plan: m.planOk,
      terrainResult: m.terrainResult,
      blocks: m.blocks,
      layout,
      options: m.options.export,
      wpml: null,
      intervalS: null,
      safety: project.safety,
    }),
  )
  const files = out.blocks ?? [{ ...out.params, id: m.blocks?.[0]?.id ?? null }]
  const flights = files.map((f) => {
    const info = layout?.byBlock[f.id]
    const base = info?.takeoff ?? bases.find((b) => b.id === info?.baseId)?.point ?? bases[0]?.point
    return { ...f, base, whole: base ? [base, ...f.waypoints, base] : f.waypoints }
  })
  const whole = files.flatMap((f) => f.waypoints)
  const breaks = files
    .slice(1)
    .map((_, i) => files.slice(0, i + 1).flatMap((f) => f.waypoints).length)
  const noFly = noFlyInput(m.noFly, {
    isArea: true,
    waypoints: whole,
    breaks,
    baseOf: () => null,
    sensor: m.sensor,
    overshootM: m.params.overshoot,
    flightOfIndex: null,
    transits: m.transits,
    labels: flightLabelsOf(layout),
  })
  const items = preflightArea({
    plan: m.planOk,
    blocks: m.blocks,
    terrainFollow: { enabled: Boolean(elevationAt) },
    terrainCovers: true,
    terrainResult: m.terrainResult,
    baseLayout: layout?.hasBases ? layout : null,
    layout,
    vlosM,
    zoneRadiusM,
    speed: m.speed,
    batteryMin: m.batteryMin,
    reservePct: 0,
    noFly,
    rthHeightM: 100,
  })
  return { m, layout, flights, items, project }
}
const codes = (items, re = /nofly/) =>
  items.filter((i) => re.test(i.code)).map((i) => `${i.level}:${i.code}`)
/** O menor intervalo (m) entre pontos seguidos do contorno, com a ponta da linha. */
const tightest = ({ waypoints: w, transit: t }) => {
  const gap = (from, to) =>
    Math.min(
      ...w.slice(from, to).map((p, i) => {
        const [a, b] = [metres(p, LOCAL), metres(w[from + i + 1], LOCAL)]
        return Math.hypot(b[0] - a[0], b[1] - a[1])
      }),
    )
  return t ? Math.min(gap(0, t.entry), gap(w.length - 1 - t.exit, w.length - 1)) : Infinity
}
const detoured = (r) => r.m.transits.filter((t) => t.way || t.back)

/* -------------------------------- a rota -------------------------------- */
describe('uma zona entre a base e a rota', () => {
  const MODES = [
    ['magnetometro por linhas', { mode: 'lines' }],
    ['magnetometro em blocos', { mode: 'blocks' }],
    ['magnetometro numa so rota', { mode: 'none', batteryMin: 400 }],
    ['camara por linhas', { mode: 'lines', mag: false }],
    ['camara numa so rota', { mode: 'none', mag: false, batteryMin: 400 }],
    ['camara em quadricula', { mode: 'tiles', mag: false }],
    ['paragem em todos os pontos', { mode: 'lines', mag: false, params: { waypointStops: 'all' } }],
  ]
  test.each(MODES)('%s: nenhum ponto do voo inteiro fica a menos da distancia', (_, o) => {
    // sem a zona marcada, algum voo passava-lhe por cima no transito
    const open = mission({ ...o, split: { noFlyZones: [] } })
    expect(Math.min(...open.flights.map((f) => closest(f.whole, [ZONE.map(P)])))).toBeLessThan(0)
    const r = mission(o)
    expect(detoured(r).length).toBeGreaterThan(0)
    for (const f of r.flights)
      expect(closest(f.whole, [ZONE.map(P)])).toBeGreaterThanOrEqual(MARGIN)
    expect(codes(r.items).filter((c) => c.startsWith('block'))).toEqual([])
  })

  test('duas casas perto uma da outra contornam-se juntas', () => {
    const zones = [rect(330, 110, 440, 200), rect(460, 120, 570, 210)]
    const r = mission({ zones })
    expect(detoured(r).length).toBeGreaterThan(0)
    for (const f of r.flights)
      expect(
        closest(
          f.whole,
          zones.map((z) => z.map(P)),
        ),
      ).toBeGreaterThanOrEqual(MARGIN)
  })

  test('com zonas, base e direccao ao acaso: ou se respeita a distancia, ou fica bloqueado', async () => {
    const at = fc.integer({ min: 20, max: 880 })
    const box = fc.tuple(
      at,
      at,
      fc.integer({ min: 15, max: 250 }),
      fc.integer({ min: 15, max: 250 }),
    )
    let around = 0
    await fc.assert(
      fc.property(
        fc.array(box, { minLength: 1, maxLength: 3 }),
        fc.tuple(fc.integer({ min: -200, max: 1100 }), fc.integer({ min: -200, max: 1100 })),
        fc.constantFrom(0, 37, 90),
        fc.constantFrom('lines', 'blocks', 'none'),
        fc.boolean(),
        fc.constantFrom(2, MARGIN, 30),
        (boxes, base, angle, mode, mag, margin) => {
          const zones = boxes.map(([x, y, w, h]) =>
            rect(x, y, Math.min(890, x + w), Math.min(890, y + h)),
          )
          const split = { noFlyMarginM: margin }
          const r = mission({ zones, bases: [base], mode, mag, split, params: { angle } })
          if (!r.m.planOk) return
          if (codes(r.items).some((c) => /^block:/.test(c))) {
            return
          }
          if (detoured(r).length) around += 1
          const holes = zones.map((z) => z.map(P))
          for (const f of r.flights) {
            expect(closest(f.whole, holes)).toBeGreaterThanOrEqual(margin - 0.05)
            expect(tightest(f)).toBeGreaterThan(2)
          }
        },
      ),
      { numRuns: 40 },
    )
    expect(around).toBeGreaterThan(0)
  })

  test('entre duas zonas a 15 m, a ligacao entre linhas nao salta de uma para a outra', () => {
    const zones = [rect(123, 105, 138, 196), rect(93, 20, 108, 90)]
    const r = mission({ zones, mode: 'none', params: { angle: 0 }, bases: [[0, 0]] })
    const [f] = r.flights
    expect(
      closest(
        f.whole,
        zones.map((z) => z.map(P)),
      ),
    ).toBeGreaterThanOrEqual(MARGIN)
    const at = f.waypoints.map((w) => w.slice(0, 2).join())
    // (eram 90 pontos a ir e vir entre os mesmos dois)
    expect(at.length - new Set(at).size).toBeLessThan(3)
  })

  test('uma linha que acaba um cabelo dentro do anel do contorno nao bloqueia o voo', () => {
    const zones = [rect(664, 423, 890, 594), rect(339, 701, 542, 846)]
    const r = mission({ zones, mode: 'blocks', params: { angle: 0 }, bases: [[494, 527]] })
    const holes = zones.map((z) => z.map(P))
    const ends = r.flights.flatMap((f) => [surveyWaypoints(f)[0], surveyWaypoints(f).at(-1)])
    const ringed = noFlyZones(holes, [0, 1], MARGIN)
    expect(ends.some((p) => insideMargin(p, ringed))).toBe(true)
    expect(codes(r.items).filter((c) => c.startsWith('block'))).toEqual([])
    for (const f of r.flights) expect(closest(f.whole, holes)).toBeGreaterThanOrEqual(MARGIN)
  })

  test('sem zonas a missao e a mesma, e nao ha relatorio de transito', () => {
    const r = mission({ zones: [] })
    expect(r.m.transits).toBeNull()
    expect(r.flights.every((f) => !f.transit)).toBe(true)
  })

  test('os pontos novos nao disparam, passam-se sem parar e respeitam a altura', () => {
    const r = mission({ mag: false, mode: 'lines' })
    const f = r.flights.find((x) => x.transit?.entry > 0 && x.transit?.exit > 0)
    const { entry, exit } = f.transit
    const n = f.waypoints.length
    const survey = [entry, n - exit - 1]
    expect(f.triggerRanges[0][0]).toBe(entry)
    expect(f.triggerRanges.at(-1)[1]).toBe(survey[1])
    expect(f.passThrough.slice(0, entry)).toEqual(Array(entry).fill(true))
    expect(f.passThrough[entry]).toBe(false)
    expect(f.passThrough.slice(n - exit)).toEqual([...Array(exit - 1).fill(true), false])
    // nunca abaixo da altura de seguranca da descolagem, nem do seguimento de terreno
    const own = r.m.terrainResult.blocks3.find((b) => b.id === f.id)
    for (const [i, w] of f.waypoints.entries()) {
      if (i >= survey[0] && i <= survey[1]) continue
      expect(w[2]).toBeGreaterThanOrEqual(30)
      const agl = own.refElev + w[2] - RELIEF.elevationAt(w[0], w[1])
      expect(agl).toBeGreaterThanOrEqual(35)
    }
  })

  test('voo baixo: o contorno sobe a altura de seguranca com uma rampa que se voa', () => {
    const r = mission({ params: { altitude: 12 } })
    const f = r.flights.find((x) => x.transit?.entry > 0)
    const [first] = f.waypoints
    expect(first[2]).toBeGreaterThanOrEqual(30)
    const speed = r.m.speed
    const way = f.waypoints.slice(0, f.transit.entry + 1)
    way.slice(1).forEach((b, i) => {
      const [p, q] = [metres(way[i], LOCAL), metres(b, LOCAL)]
      const s = Math.hypot(q[0] - p[0], q[1] - p[1]) / speed
      expect(Math.abs(b[2] - way[i][2]) / s).toBeLessThanOrEqual(5)
    })
  })
})

describe('os indices da rota, com os pontos da ida a frente', () => {
  const zones = noFlyZones([rect(-100, 100, 100, 200).map(P)], [0], MARGIN)
  const own = [
    [...P([0, 300]), 40],
    [...P([0, 500]), 40],
  ]
  const run = (route, o = {}) =>
    withTransits(
      { waypoints: own, perLine: [2], perWaypoint: null, refElev: 100, ...route },
      {
        noFly: { zones, marginM: MARGIN },
        terrain: RELIEF,
        plan: { waypoints: own },
        blocks: null,
        layout: null,
        single: { point: P([0, 0]), radiusM: 10, label: 'A' },
        follow: { agl: 40, toleranceM: 5 },
        speed: 10,
        vlosM: 1000,
        ...o,
      },
    )
  test('o marcador nadir, os vertices e as accoes por waypoint andam com os seus pontos', () => {
    const { terrainResult: r, transits } = run({
      nadirMarkerAt: 1,
      vertexIndex: [[0, 1]],
      perWaypoint: [{ a: 1 }, { a: 2 }],
      perLink: [0],
    })
    const n = r.transit.entry
    expect(n).toBeGreaterThan(0)
    expect(r.nadirMarkerAt).toBe(n + 1)
    expect(r.vertexIndex).toEqual([[n, n + 1]])
    expect([r.perWaypoint[n], r.perWaypoint[n + 1]]).toEqual([{ a: 1 }, { a: 2 }])
    expect([r.perLine, r.perLink]).toEqual([[2 + n], [n]])
    expect(r.waypoints.slice(n, n + 2)).toEqual(own)
    expect(transits[0]).toMatchObject({ problem: null, baseLabel: 'A', returns: true })
  })
  test('sem velocidade nao ha tempo; sem alcance escolhe-se o mais curto; sem pontos nada', () => {
    const { terrainResult: r } = run({}, { speed: 0, vlosM: 0 })
    expect(r.transit.transitS).toBe(0)
    expect(r.transit.transitM).toBeGreaterThan(100)
    const empty = { waypoints: own.slice(0, 0) }
    expect(run(empty).transits).toBeNull()
  })
  test('uma volta sem caminho tambem bloqueia', () => {
    const at = [0, 500]
    const ring = [
      rect(-60, 530, 60, 560),
      rect(-60, 440, 60, 470),
      rect(-60, 480, -30, 520),
      rect(30, 480, 60, 520),
    ]
    const closed = noFlyZones(
      ring.map((z) => z.map(P)),
      [0, 1, 2, 3],
      MARGIN,
    )
    const line = [P([0, 300]), P(at)].map((p) => [...p, 40])
    const { transits } = run({ waypoints: line }, { noFly: { zones: closed, marginM: MARGIN } })
    expect(transits[0]).toMatchObject({ problem: 'path', way: null, back: null })
  })
})

describe('a accao no fim da missao', () => {
  const last = (r) => r.flights.map((f) => f.waypoints.at(-1))
  test('voltar ao primeiro waypoint: a volta contorna ate ele', () => {
    const r = mission({ safety: { finishAction: 'gotoFirstWaypoint' } })
    for (const f of r.flights) {
      const path = [f.base, ...f.waypoints, f.waypoints[0], f.base]
      expect(closest(path, [ZONE.map(P)])).toBeGreaterThanOrEqual(MARGIN)
    }
  })
  test('aterrar no local: nao ha volta', () => {
    const r = mission({ safety: { finishAction: 'autoLand' } })
    expect(detoured(r).length).toBeGreaterThan(0)
    expect(r.flights.every((f) => !f.transit?.exit)).toBe(true)
    for (const [i, f] of r.flights.entries()) expect(last(r)[i]).toEqual(surveyWaypoints(f).at(-1))
  })
})

/* --------------------------- tempo e alcance --------------------------- */
describe('o que o contorno custa', () => {
  test.each([
    ['magnetometro', true],
    ['camara', false],
  ])('%s: o tempo do voo leva o contorno', (_, mag) => {
    // um so voo com as mesmas linhas: muda so o transito
    // (larga, para o contorno ser comprido com qualquer ordem das linhas)
    const zones = [rect(100, 80, 800, 180)]
    const o = { mode: 'none', mag, batteryMin: 400, zones }
    const r = mission(o)
    const t = r.m.terrainResult
    const survey = { ...t, waypoints: surveyWaypoints(t) }
    const len = (pts) =>
      pts.slice(1).reduce((s, b, i) => {
        const [p, q] = [metres(pts[i], LOCAL), metres(b, LOCAL)]
        return s + Math.hypot(q[0] - p[0], q[1] - p[1], b[2] - pts[i][2])
      }, 0)
    const extraM =
      len(t.waypoints.slice(0, t.transit.entry + 1)) +
      len(t.waypoints.slice(t.waypoints.length - t.transit.exit - 1))
    expect(extraM).toBeGreaterThan(50)
    const flight = r.flights[0]
    const own = mission({ ...o, bases: [] })
    const s = flight.durationS - own.flights[0].durationS
    expect(Math.abs(s - extraM / r.m.speed)).toBeLessThan(1)
    expect(survey.waypoints.length).toBe(own.flights[0].waypoints.length)
  })

  test('o caminho que o corte conta e o que se voa, e sem zonas nao ha nenhum', () => {
    const zones = noFlyZones([ZONE.map(P)], [0], MARGIN)
    const wayM = transitLength({ zones, marginM: MARGIN }, 1000)
    const base = { point: P(BASE), radiusM: 20 }
    expect(wayM(base, P([450, 300]))).toBeGreaterThan(275)
    expect(wayM(base, P([100, 30]))).toBeCloseTo(350, 0)
    expect(transitLength(null, 1000)).toBeNull()
  })

  test('um contorno que sai do alcance da base avisa como outro troco qualquer', () => {
    // uma zona larga e as linhas logo atras: do que se voa, o mais longe e o contorno
    const o = {
      area: rect(0, 0, 900, 330),
      zones: [rect(100, 80, 800, 180)],
      mode: 'tiles',
      mag: false,
      split: { tileSize: 180 },
    }
    const far = (pts) =>
      Math.max(...pts.map((p) => Math.hypot(...metres(p, LOCAL).map((v, i) => v - BASE[i]))))
    const wide = mission({ ...o, vlosM: 5000 })
    const reach = wide.flights
      .filter((f) => f.transit)
      .map((f) => ({ id: f.id, own: far(surveyWaypoints(f)), whole: far(f.waypoints) }))
      .sort((a, b) => b.whole - b.own - (a.whole - a.own))[0]
    expect(reach.whole - reach.own).toBeGreaterThan(20)
    expect(wide.layout.byBlock[reach.id].worstVlosM).toBeCloseTo(reach.whole + 20, 0)
    // um alcance que chega para as linhas e nao para o contorno (20 m: a zona da base)
    const near = mission({ ...o, vlosM: (reach.own + reach.whole) / 2 + 20 })
    expect(near.layout.byBlock[reach.id].withinVlos).toBe(false)
    // e o aviso diz que a causa é o contorno, e não as linhas
    const own = near.items.filter((i) => i.params?.id === reach.id && /vlos/.test(i.code))
    expect(own.map((i) => i.code)).toEqual(['block-vlos-detour'])
    expect(own[0].params.m).toBeGreaterThan(own[0].params.vlos)
  })

  test('entre os dois lados, o que se ve da base', () => {
    const zones = noFlyZones([rect(-300, 100, 100, 200).map(P)], [0], MARGIN)
    const run = (vlosM) =>
      withTransits(null, {
        noFly: { zones, marginM: MARGIN },
        terrain: null,
        plan: { waypoints: [P([-150, 260]), P([-150, 300])] },
        blocks: null,
        layout: null,
        single: { point: P([-150, 40]), radiusM: 0 },
        follow: null,
        speed: 10,
        vlosM,
      }).transits[0]
    // em plano so se diz que a recta nao serve
    expect(run(1000)).toMatchObject({ problem: 'flat', way: null, back: null })
  })
})

/* ------------------------------ sem caminho ------------------------------ */
describe('sem caminho, a exportacao fica bloqueada', () => {
  const find = (r, code) => r.items.find((i) => i.code === code)
  test('a base dentro da zona, ou a menos da distancia', () => {
    const near = mission({ bases: [[450, 92]] })
    expect(codes(near.items)).toContain('block:nofly-transit-base')
    expect(find(near, 'nofly-transit-base').params).toMatchObject({ base: 'A', margin: MARGIN })
    expect(detoured(near)).toEqual([])
    // dentro dela, reduzir a distancia nao serve: diz so para mudar a base
    const inside = mission({ bases: [[450, 150]] })
    expect(codes(inside.items)).toContain('block:nofly-transit-inside')
    expect(codes(inside.items)).not.toContain('block:nofly-transit-base')
    expect(find(inside, 'nofly-transit-inside').params.base).toBe('A')
    expect(detoured(inside)).toEqual([])
  })

  test('uma zona em volta da base: nenhum contorno serve', () => {
    const ring = [
      rect(300, 100, 600, 140),
      rect(300, 260, 600, 300),
      rect(300, 145, 340, 255),
      rect(560, 145, 600, 255),
    ]
    const closed = mission({ zones: ring, bases: [[450, 200]] })
    expect(codes(closed.items)).toContain('block:nofly-transit-path')
    expect(find(closed, 'nofly-transit-path').params.flights).toMatch(/A-1/)
  })

  test('sem seguimento de terreno: diz para o ligar', () => {
    const r = mission({ tf: false, mag: false })
    expect(codes(r.items)).toContain('block:nofly-transit-flat')
    expect(r.flights.every((f) => !f.transit)).toBe(true)
  })
})

/* ----------------------- o que a aplicacao nao controla ----------------------- */
describe('o que o preflight diz do que nao garante', () => {
  test('o regresso a meio do voo, com a altura; e calado sem zona no caminho', () => {
    const r = mission()
    const it = r.items.find((i) => i.code === 'nofly-rth')
    expect(it.level).toBe('info')
    expect(it.params.rth).toBe(100)
    const away = mission({ zones: [rect(20, 840, 60, 880)] })
    expect(away.m.transits.some((t) => t.returnCrosses)).toBe(false)
    expect(codes(away.items)).not.toContain('info:nofly-rth')
  })

  test('de onde se pode descolar: dentro desse raio a primeira recta respeita a zona', () => {
    const r = mission({ zoneRadiusM: 100 })
    const it = r.items.find((i) => i.code === 'nofly-transit-zone')
    expect(it.level).toBe('warn')
    expect(it.params.r).toBeLessThan(100)
    const from = (radius) =>
      Math.min(
        ...r.flights.flatMap((f) =>
          Array.from({ length: 72 }, (_, k) => {
            const a = (k * Math.PI) / 36
            const at = P([BASE[0] + radius * Math.cos(a), BASE[1] + radius * Math.sin(a)])
            return closest([at, f.waypoints[0]], [ZONE.map(P)])
          }),
        ),
      )
    expect(from(it.params.r)).toBeGreaterThanOrEqual(MARGIN)
    expect(from(100)).toBeLessThan(MARGIN)
  })

  test('zonas sem base marcada avisam', () => {
    const r = mission({ bases: [] })
    expect(codes(r.items)).toContain('warn:nofly-no-base')
  })
})

/* ------------------------- a figura de calibracao ------------------------- */
describe('o ficheiro avulso de calibracao', () => {
  const file = (o = {}) => {
    const { zone = rect(300, 100, 420, 200), base = [360, 30], at = [360, 450], safety = null } = o
    const [lon, lat] = P(at)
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
    return { calibration, zone, base, safety }
  }
  const run = ({ calibration, zone, zones = [zone], base, safety }, radiusM = 20) =>
    calibrationFile({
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
      noFly: {
        zones: noFlyZones(
          zones.map((z) => z.map(P)),
          zones.map((_, i) => i),
          MARGIN,
        ),
        marginM: MARGIN,
      },
      base: base && { id: 'a', label: 'A', point: P(base), radiusM, zone: null, refElev: 100 },
      safety,
      vlosM: 1000,
    })
  test('da base a figura e de volta, a volta da zona', () => {
    const o = file()
    expect(o.calibration).not.toBeNull()
    const f = run(o)
    expect(f.error).toBeNull()
    const { waypoints, transit } = f.terrainResult
    expect(transit.entry).toBeGreaterThan(0)
    expect(closest([P(o.base), ...waypoints, P(o.base)], [o.zone.map(P)])).toBeGreaterThanOrEqual(
      MARGIN,
    )
  })
  test('sem caminho, ou com a base dentro da zona, nao exporta, e o preflight diz porque', () => {
    const plan = mission({ mode: 'none' }).m.planOk
    const said = (o, radiusM) => {
      const f = run(o, radiusM)
      const items = preflightArea({
        plan,
        magnetometer: { calibration: { on: true, applied: false } },
        calibrationFile: f,
        vlosM: 1000,
      })
      return [f.error, ...codes(items, /mag-cal-file-nofly/)]
    }
    expect(said(file({ base: [360, 150] }))).toEqual([
      'calibration-nofly-base',
      'warn:mag-cal-file-nofly-base',
    ])
    // quatro zonas em volta da base, com intervalos mais estreitos do que duas distancias
    const fence = [
      rect(260, -50, 460, -10),
      rect(260, 110, 460, 150),
      rect(260, 0, 300, 100),
      rect(420, 0, 460, 100),
    ]
    expect(said({ ...file({ base: [360, 50] }), zones: fence })).toEqual([
      'calibration-nofly-path',
      'warn:mag-cal-file-nofly-path',
    ])
    // ate 20 m da marca sai sem aviso; ate 80 m nao, que a zona comeca a 70
    expect(said(file())).toEqual([null])
    expect(said(file(), 80)).toEqual([null, 'warn:mag-cal-file-nofly-zone'])
  })
})

/* --------------------------- o projecto real --------------------------- */
describe('Lousal: uma zona entre a base A e os seus voos', () => {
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
  const A = saved.bases[0].point
  const o = { lon0: A[0], lat0: A[1], kx: KY * Math.cos((A[1] * Math.PI) / 180) }
  const opts = { vlosM: 1000, zoneRadiusM: 100 }
  const fly = (holes) => {
    const project = normalizeProject({
      ...saved,
      holes,
      split: { ...saved.split, noFlyZones: holes.map((_, i) => i), noFlyMarginM: 10 },
      terrainFollow: { ...saved.terrainFollow, enabled: true },
    })
    const terrain = {
      elevationAt,
      resolutionM: 30,
      bbox: [west, south, west + dLon * nx, south + dLat * ny],
    }
    const m = planMissionFromProject(project, { ...opts, terrain })
    return finish(m, project, { ...opts, elevationAt, maxReliefM: 10 })
  }
  test('do projecto aos ficheiros: a zona fica livre do voo inteiro', () => {
    const open = fly([])
    const mine = open.flights.filter((f) => f.baseId === saved.bases[0].id)
    expect(mine.length).toBeGreaterThan(0)
    // um quadrado de 60 m, a meio do caminho do voo que comeca mais longe da base
    const starts = mine.map((f) => metres(f.waypoints[0], o))
    const [x, y] = starts.sort((a, b) => Math.hypot(...b) - Math.hypot(...a))[0].map((v) => v / 2)
    const back = ([u, v]) => [o.lon0 + u / o.kx, o.lat0 + v / KY]
    const zone = rect(x - 30, y - 30, x + 30, y + 30).map(back)
    expect(Math.min(...open.flights.map((f) => closest(f.whole, [zone], o)))).toBeLessThan(0)
    const r = fly([zone])
    expect(r.m.planOk).not.toBeNull()
    expect(codes(r.items).filter((c) => c.startsWith('block'))).toEqual([])
    expect(detoured(r).length).toBeGreaterThan(0)
    for (const f of r.flights) expect(closest(f.whole, [zone], o)).toBeGreaterThanOrEqual(10)
  })
})

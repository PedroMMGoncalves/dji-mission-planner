/**
 * Divisão por linhas da câmara e do LiDAR (#173) e tempo dos voos com o
 * relevo (#178): cada voo cabe no tempo útil com tudo o que o preflight
 * conta, com o menor número de voos e o mais longo o mais curto possível.
 */
import { describe, expect, test } from 'vitest'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { cutLines, lineFlights, lineTimes } from '../../src/mission/lineFlights.js'
import { computeZones, layoutBlocks, measuredBases } from '../../src/mission/baseLayout.js'
import { flightOwnS } from '../../src/mission/opsSummary.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { distanceM } from '../../src/mission/takeoffZones.js'
import { flownStats, reliefRouteFor, withReliefTimes } from '../../src/mission/reliefTimes.js'
import { planTerrainFollow, terrainFollowOptions } from '../../src/mission/terrainFollow.js'
import { planBlocks } from '../../src/mission/blocks.js'
import { planSplit } from '../../src/mission/batteryPlan.js'
import { densityProposal, planLidar } from '../../src/mission/lidarProposal.js'
import { longestEdgeBearing, stripRouteStats } from '../../src/utils/geo.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const O = [-8, 39]
const KX = metersPerDegLon(O[1])
const P = (x, y) => [O[0] + x / KX, O[1] + y / M_PER_DEG_LAT]
const rng = (seed) => {
  let s = seed
  return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296
}

const mission = ({
  ac = 'M300RTK',
  pl = 'P1',
  min = 28,
  ring,
  holes = [],
  bases = [],
  mode = 'lines',
  params = {},
  terrainFollow = null,
  ...opts
}) =>
  planMissionFromProject(
    {
      drone: { aircraftId: ac, payloadId: pl },
      battery: { usefulMin: min },
      ring,
      holes,
      bases,
      split: { ...DEFAULT_SPLIT, mode },
      params: { ...DEFAULT_PARAMS, bufferPct: 0, ...params },
      ...(terrainFollow ? { terrainFollow } : {}),
    },
    opts,
  )

/** O que o preflight conta para cada voo (s): rota, tempo fixo e trânsito. */
const totals = (r, bases, radiusM = 100) => {
  const L = layoutBlocks({
    blocks: r.blocks,
    bases,
    vlosM: 1000,
    defaultRadiusM: radiusM,
    speed: r.speed,
  })
  return r.blocks.map((b) => flightOwnS(b) + L.byBlock[b.id].transitS)
}

/** Relevo ondulado: amplitude `h` e comprimento de onda `w` (m). */
const waves = (h, w) => ({
  resolutionM: 30,
  verticalDatum: {},
  elevationAt: (lon, lat) =>
    200 +
    (h / 2) *
      Math.sin((2 * Math.PI * (lon - O[0]) * KX) / w) *
      Math.cos((2 * Math.PI * (lat - O[1]) * M_PER_DEG_LAT) / w),
})

/** Área irregular com 3 a 8 vértices. */
const blob = (rnd, size) => {
  const n = 3 + Math.floor(rnd() * 6)
  return Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * (i + 0.1 + 0.8 * rnd())) / n
    const d = size * (0.5 + 0.5 * rnd())
    return P(d * Math.cos(t), d * Math.sin(t))
  })
}

const HARDWARE = [
  ['M300RTK', 'P1', {}],
  ['M300RTK', 'MAPPER_PLUS', {}],
  ['M400', 'L3', {}],
  ['M3E', 'M3E_WIDE', {}],
  // foto por waypoint, com paragem em todos
  ['M300RTK', 'P1', { triggerMode: 'waypoint', waypointStops: 'all' }],
]

describe('corte por linhas: cada voo cabe', () => {
  test('300 áreas ao acaso, com buracos, dupla grelha, nadir, L3, paragens e bases', () => {
    const rnd = rng(173)
    const pick = (l) => l[Math.floor(rnd() * l.length)]
    let flights = 0
    let alone = 0
    let cross = 0
    for (let k = 0; k < 300; k++) {
      const [ac, pl, extra] = pick(HARDWARE)
      const size = 250 + 900 * rnd()
      const min = 14 + 24 * rnd()
      const crosshatch = rnd() < 0.4
      const nBases = pick([0, 0, 1, 2, 3])
      // perto (junto à área) ou longe (até 2 km)
      const far = pick([0.6, 1, 2])
      const bases = Array.from({ length: nBases }, (_, i) => ({
        id: `b${i}`,
        label: 'ABC'[i],
        point: P((rnd() * 2 - 1) * size * far, (rnd() * 2 - 1) * size * far),
        ...(rnd() < 0.3 ? { radiusM: 30 } : {}),
      }))
      const r = mission({
        ac,
        pl,
        min,
        ring: blob(rnd, size),
        holes: rnd() < 0.35 ? [[P(-50, -40), P(60, -50), P(50, 60), P(-40, 40)]] : [],
        bases,
        params: {
          altitude: 50 + 60 * rnd(),
          speed: 5 + 9 * rnd(),
          angle: 180 * rnd(),
          crosshatch,
          includeNadir: crosshatch && rnd() < 0.5,
          ...extra,
        },
      })
      if (!r.planOk) continue
      if (crosshatch) cross += 1
      // as linhas do plano, todas, uma vez e pela ordem
      expect(r.blocks.flatMap((b) => b.lines)).toEqual(r.planOk.lines)
      expect(r.blocks.flatMap((b) => b.waypoints)).toEqual(r.planOk.waypoints)
      expect(r.blocks.every((b) => b.transitS === 0)).toBe(true)
      const t = totals(r, bases)
      t.forEach((s, i) => {
        const b = r.blocks[i]
        flights += 1
        // o trânsito do corte é o que layoutBlocks mostra
        expect(flightOwnS(b) + b.selfTransitS).toBeCloseTo(s, 6)
        if (b.lines.length > 1) expect(s).toBeLessThanOrEqual(min * 60)
        else if (s > min * 60) alone += 1
      })
    }
    expect(flights).toBeGreaterThan(900)
    expect(cross).toBeGreaterThan(80)
    // (há mesmo linhas que sozinhas não cabem, com bases a 2 km)
    expect(alone).toBeGreaterThan(0)
    expect(alone).toBeLessThan(flights / 10)
  }, 120000)

  test('é o melhor corte possível: contra todos os cortes de 2 a 12 linhas', () => {
    const rnd = rng(5)
    for (let k = 0; k < 150; k++) {
      const n = 2 + Math.floor(rnd() * 11)
      // linhas soltas, de comprimentos e distâncias quaisquer
      const lines = Array.from({ length: n }, () => {
        const x = 1500 * rnd()
        const y = 1500 * rnd()
        return [P(x, y), P(x + 900 * rnd(), y + 200 * rnd())]
      })
      const speed = 10
      const zones = Array.from({ length: k % 3 }, () => ({
        point: P(1500 * rnd(), 1500 * rnd()),
        radiusM: 100 * rnd(),
      }))
      const radiusM = 80
      const capS = 300 + 500 * rnd()
      const times = lineTimes({ waypoints: lines.flat() }, n, { speed })
      const cost = (i, j) => {
        const a = lines[i][0]
        const b = lines[j - 1][1]
        let m = distanceM(a, b) + 2 * radiusM
        if (zones.length) {
          const pts = lines.slice(i, j).flat()
          const reach = zones.map(
            (z) => Math.max(...pts.map((p) => distanceM(z.point, p))) + z.radiusM,
          )
          const z = zones[reach.indexOf(Math.min(...reach))]
          m = distanceM(z.point, a) + distanceM(z.point, b) + 2 * z.radiusM
        }
        const { flightTimeS } = stripRouteStats(lines.slice(i, j).flat(), {
          speed,
          lineCount: j - i,
        })
        return flightTimeS + m / speed
      }
      let best = null
      for (let mask = 0; mask < 1 << (n - 1); mask++) {
        const cuts = [0]
        for (let i = 1; i < n; i++) if (mask & (1 << (i - 1))) cuts.push(i)
        cuts.push(n)
        const c = cuts.slice(1).map((to, i) => [cost(cuts[i], to), to - cuts[i]])
        if (c.some(([s, size]) => s > capS && size > 1)) continue
        const longest = Math.max(0, ...c.map(([s]) => (s > capS ? 0 : s)))
        if (!best || c.length < best.n || (c.length === best.n && longest < best.longest - 1e-6))
          best = { n: c.length, longest }
      }
      const cuts = cutLines({ lines, times, speed, capS, zones, radiusM })
      const mine = cuts.slice(1).map((to, i) => cost(cuts[i], to))
      expect(mine).toHaveLength(best.n)
      expect(Math.max(0, ...mine.map((s) => (s > capS ? 0 : s)))).toBeCloseTo(best.longest, 4)
    }
  })

  test('dupla grelha: a ligação comprida entre as grelhas conta', () => {
    const ring = [
      [0, 200],
      [900, 0],
      [2100, 300],
      [2600, 1300],
      [1900, 2100],
      [700, 1900],
      [-200, 1100],
    ].map(([x, y]) => P(x, y))
    const r = mission({
      pl: 'MAPPER_PLUS',
      ring,
      params: {
        altitude: 80,
        speed: 10,
        sideOverlap: 50,
        crosshatch: true,
        angle: Math.round(longestEdgeBearing(ring)),
      },
    })
    const u = totals(r, []).map((s) => s / (28 * 60))
    // antes: 11 voos entre 4 e 115 % com o trânsito
    expect(r.blocks).toHaveLength(11)
    expect(Math.max(...u)).toBeLessThanOrEqual(1)
    expect(Math.min(...u)).toBeGreaterThan(0.6)
  })

  test('uma linha que sozinha não cabe fica num voo só dela, sem mandar nos outros', () => {
    const line = (y, len) => [P(0, y), P(len, y)]
    const lines = [
      line(0, 600),
      line(50, 600),
      line(100, 9000),
      ...[150, 200, 250, 300].map((y) => line(y, 600)),
    ]
    const plan = { lines, waypoints: lines.flat() }
    const out = lineFlights(plan, { batteryMin: 5.5, speed: 10, spacingM: 50 })
    const long = out.find((b) => b.lines.includes(lines[2]))
    expect(long.lines).toHaveLength(1)
    const after = out.slice(out.indexOf(long) + 1)
    expect(after.map((b) => b.lines.length)).toEqual([2, 2])
    expect(lineFlights({ lines: [] }, { batteryMin: 5, speed: 10, spacingM: 50 })).toBeNull()
    // sem velocidade nem bateria, os valores de recurso: 10 m/s e 60 s
    const odd = lineFlights(plan, { batteryMin: 0, speed: 0, spacingM: 50 })
    expect(odd).toHaveLength(7)
  })

  test('2500 linhas: depressa, porque se refaz enquanto se escreve', () => {
    const lines = Array.from({ length: 2500 }, (_, i) =>
      i % 2 ? [P(300, i * 10), P(0, i * 10)] : [P(0, i * 10), P(300, i * 10)],
    )
    const plan = { lines, waypoints: lines.flat() }
    const zones = [0, 1, 2, 3].map((i) => ({ point: P(400, i * 6000), radiusM: 100 }))
    const t0 = performance.now()
    const out = lineFlights(plan, { batteryMin: 38, speed: 10, spacingM: 10, zones })
    const ms = performance.now() - t0
    expect(out.length).toBeGreaterThan(20)
    expect(ms).toBeLessThan(1500)
  })
})

describe('bases do corte e da disposição', () => {
  const ring = [P(0, 0), P(1500, 0), P(1500, 900), P(0, 900)]
  const bases = [
    { id: 'z', label: 'B', point: P(1600, 100) },
    { id: 'a', label: 'A', point: P(-300, 300), radiusM: 60 },
  ]

  test('sem bases, o trânsito é o de uma base junto do voo, e o preflight avisa', () => {
    const r = mission({ ring, params: { speed: 10 } })
    for (const b of r.blocks)
      expect(b.selfTransitS).toBeCloseTo(
        (distanceM(b.waypoints[0], b.waypoints.at(-1)) + 200) / 10,
        6,
      )
    const L = layoutBlocks({ blocks: r.blocks, vlosM: 1000, speed: 10 })
    const [b] = r.blocks
    const ctx = (usable) => ({
      plan: r.planOk,
      blocks: [b],
      baseLayout: null,
      batteryMin: usable / 60,
      speed: 10,
    })
    const codes = (c) => preflightArea(c).map((i) => i.code)
    expect(L.byBlock[1].transitS).toBe(b.selfTransitS)
    expect(codes(ctx(b.timeS + b.selfTransitS + 1))).not.toContain('battery-block')
    expect(codes(ctx(b.timeS + b.selfTransitS - 1))).toContain('battery-block')
    // e a nota diz que deslocação se contou
    expect(codes(ctx(5000))).toContain('no-base-beside')
    const { selfTransitS: _s, ...cell } = b
    expect(codes({ ...ctx(5000), blocks: [cell] })).toContain('no-base')
  })

  test('a zona reduzida pelo relevo conta com o raio efectivo, pela ordem dos rótulos', () => {
    // um degrau de 40 m a 50 m da base A
    const elevationAt = (lon) => ((lon - O[0]) * KX < -350 ? 60 : 100)
    const zones = computeZones(bases, { elevationAt, radiusM: 100, maxReliefM: 10 })
    const m = measuredBases(bases, zones, 100)
    expect(m.map((z) => z.point)).toEqual([bases[1].point, bases[0].point])
    expect(m[0].radiusM).toBe(zones.a.radiusM)
    expect(m[0].radiusM).toBeLessThan(60)
    expect(measuredBases(null)).toEqual([])
    const r = mission({ ring, params: { speed: 10 } })
    const blocks = planBlocks(r.planOk, {
      split: { mode: 'lines' },
      batteryMin: 20,
      speed: 10,
      spacingM: r.spacingM,
      baseZones: m,
    })
    const L = layoutBlocks({ blocks, bases, zones, vlosM: 1000, speed: 10 })
    for (const b of blocks) expect(L.byBlock[b.id].transitS).toBeCloseTo(b.selfTransitS, 6)
  })
})

describe('tempo com o relevo', () => {
  /** Ondas de `h` metros, de crista a crista a `w` metros. */
  const follow = { enabled: true, tolerance: 5 }
  const ring = [P(0, 0), P(2000, 0), P(2000, 1500), P(0, 1500)]
  const params = { altitude: 100, speed: 10, angle: 90 }

  test('o corte refaz-se com o relevo, cabe, e o tempo é o do KMZ', () => {
    const terrain = waves(120, 600)
    for (const [ac, pl, extra] of HARDWARE)
      for (const bases of [[], [{ id: 'a', label: 'A', point: P(900, 700) }]]) {
        const opts = { ac, pl, ring, bases, params: { ...params, ...extra } }
        const flat = mission(opts)
        const r = mission({ ...opts, terrainFollow: follow, terrain })
        const t = totals(r, bases)
        for (const s of t) expect(s).toBeLessThanOrEqual(28 * 60)
        expect(r.blocks.length).toBeGreaterThanOrEqual(flat.blocks.length)
        // noutra cota de referência (a de outra base) os voos continuam a caber
        const fo = terrainFollowOptions({
          sensorType: r.sensor.type,
          altitudeM: 100,
          toleranceM: 5,
          spacingM: r.spacingM,
          speed: r.speed,
        })
        const tf = planTerrainFollow(terrain, r.planOk, {
          ...fo,
          blocks: r.blocks,
          refElev: 151.37,
          blockRefs: r.blocks.map((_, i) => 150 + i * 1.13),
        })
        const timed = withReliefTimes(r.blocks, tf, {
          speed: r.speed,
          waypointStops: r.params.waypointStops,
        })
        timed.forEach((b, i) => {
          expect(Math.abs(b.timeS - r.blocks[i].timeS)).toBeLessThan(1)
          const { flightTimeS } = stripRouteStats(tf.blocks3[i].waypoints, {
            speed: r.speed,
            lineCount: b.lines.length,
            perLine: tf.blocks3[i].perLine,
            waypointStops: r.params.waypointStops,
            perWaypoint: tf.blocks3[i].perWaypoint,
          })
          expect(b.timeS).toBeCloseTo(flightTimeS, 9)
        })
        for (const s of totals({ ...r, blocks: timed }, bases))
          expect(s).toBeLessThanOrEqual(28 * 60)
      }
  }, 60000)

  test('um voo cheio em planta passa do tempo útil com o relevo: corta-se de novo', () => {
    const terrain = waves(120, 600)
    const flat = mission({ ring, params })
    const longest = Math.max(...totals(flat, []))
    // uma bateria à justa do corte em planta
    const min = (longest + 0.5) / 60
    const plain = mission({ ring, params, min })
    expect(plain.blocks).toHaveLength(flat.blocks.length)
    const r = mission({ ring, params, min, terrainFollow: follow, terrain })
    expect(r.blocks.length).toBeGreaterThan(plain.blocks.length)
    for (const s of totals(r, [])) expect(s).toBeLessThanOrEqual(min * 60)
    // e com folga o corte em planta fica como estava
    const loose = mission({ ring, params, min: min * 1.12 })
    const kept = mission({ ring, params, min: min * 1.12, terrainFollow: follow, terrain })
    expect(kept.blocks.map((b) => b.lines.length)).toEqual(loose.blocks.map((b) => b.lines.length))
    // refeito, dá o mesmo: não há volta entre o corte e o relevo
    expect(mission({ ring, params, min, terrainFollow: follow, terrain }).blocks).toEqual(r.blocks)
  })

  test('magnetómetro: o corte não muda, o tempo de cada voo leva o relevo', () => {
    const terrain = waves(120, 600)
    const opts = {
      pl: 'R3',
      min: 25,
      ring,
      params: { altitude: 60, speed: 10, manualSpacing: 50, spacingMode: 'manual', tieLine: true },
    }
    for (const mode of ['lines', 'blocks']) {
      const flat = mission({ ...opts, mode })
      const r = mission({ ...opts, mode, terrainFollow: follow, terrain })
      const { timeS: _a, ...first } = flat.blocks[0]
      const { timeS: _b, ...firstRelief } = r.blocks[0]
      expect(firstRelief).toEqual(first)
      expect(r.blocks.map((b) => b.waypoints)).toEqual(flat.blocks.map((b) => b.waypoints))
      r.blocks.forEach((b, i) => {
        expect(b.timeS).toBeGreaterThan(flat.blocks[i].timeS)
        expect(b.timeS).toBeLessThan(flat.blocks[i].timeS * 1.15)
      })
      // o total da missão é a soma dos voos que se mostram
      expect(r.planOk.stats.flightTimeS).toBeCloseTo(
        r.blocks.reduce((s, b) => s + b.timeS, 0),
        6,
      )
    }
  })

  test('o modelo medido conta o contorno de uma zona só no que passa do tempo da curva', () => {
    const opts = { speed: 10, lineChangeS: 40 }
    const lines = [
      [P(0, 0), P(500, 0)],
      [P(500, 50), P(0, 50)],
    ]
    const at = (p, h) => [...p, h]
    const straight = lines.flat().map((p) => at(p, 50))
    const base = flownStats({ waypoints: straight, lines, perLine: [2, 2] }, opts).flightTimeS
    const via = (x) => ({
      waypoints: [straight[0], straight[1], at(P(500 + x, 25), 50), straight[2], straight[3]],
      lines,
      perLine: [2, 3],
      perLink: [0, 1],
    })
    // 2 × ~54 m cabem nos 200 m da curva; 2 × ~401 m não
    expect(flownStats(via(50), opts).flightTimeS).toBeCloseTo(base, 6)
    expect(flownStats(via(400), opts).flightTimeS - base).toBeCloseTo((801.6 - 200) / 10, 0)
    // sem as linhas da rota, ou sem velocidade, fica o tempo em planta
    expect(flownStats({ waypoints: straight, lines }, opts).flightTimeS).toBeCloseTo(base, 6)
    expect(flownStats({ lines }, { speed: 0, lineChangeS: 40 }).flightTimeS).toBeNull()
  })

  test('sem relevo, com erro ou sem blocos correspondentes, os blocos ficam', () => {
    const r = mission({ ring, params })
    const o = { speed: 10 }
    expect(withReliefTimes(r.blocks, null, o)).toBe(r.blocks)
    expect(withReliefTimes(r.blocks, { error: 'x' }, o)).toBe(r.blocks)
    expect(withReliefTimes(r.blocks, { blocks3: [] }, o)).toBe(r.blocks)
    expect(withReliefTimes(null, { blocks3: [] }, o)).toBeNull()
    const blocks3 = r.blocks
    expect(withReliefTimes(r.blocks, { blocks3 }, { speed: 0 })[0]).toBe(r.blocks[0])
    const fo = terrainFollowOptions({
      sensorType: 'camera',
      altitudeM: 100,
      toleranceM: 5,
      spacingM: 30,
      speed: 0,
    })
    expect(fo.descentPerM).toBe(Infinity)
    expect(reliefRouteFor(null, r.planOk, fo)).toBeNull()
    expect(reliefRouteFor({ elevationAt: () => null }, r.planOk, fo)).toBeNull()
    // a cota das zonas das bases, a mais baixa
    const zones = { a: { refElev: 120 }, b: { refElev: 90 }, c: { error: 'no-terrain' } }
    expect(reliefRouteFor(waves(20, 600), r.planOk, fo, zones).refElev).toBe(90)
  })

  test('o resultado já feito aproveita-se só na mesma cota', () => {
    const r = mission({ ring, params })
    const terrain = waves(60, 800)
    const o = { agl: 100, toleranceM: 5 }
    const full = planTerrainFollow(terrain, r.planOk, { ...o, refElev: 170 })
    const again = planTerrainFollow(terrain, r.planOk, {
      ...o,
      refElev: 170,
      blocks: r.blocks,
      full,
    })
    expect(again.waypoints).toBe(full.waypoints)
    expect(again).toEqual(
      planTerrainFollow(terrain, r.planOk, { ...o, refElev: 170, blocks: r.blocks }),
    )
    const other = planTerrainFollow(terrain, r.planOk, { ...o, refElev: 150, full })
    expect(other.waypoints[0][2]).toBeCloseTo(full.waypoints[0][2] + 20, 6)
  })
})

describe('a comparação das divisões e as propostas do LiDAR contam o mesmo relevo (#177, #175)', () => {
  const terrain = waves(120, 600)
  const n = {
    drone: { aircraftId: 'M400', payloadId: 'L3' },
    ring: [P(0, 0), P(2400, 0), P(2400, 1500), P(0, 1500)],
    bases: [{ id: 'a', label: 'A', point: P(0, 0), radiusM: null }],
    params: { ...DEFAULT_PARAMS, altitude: 80, speed: 8, angle: 90 },
    split: { ...DEFAULT_SPLIT, mode: 'lines' },
    terrainFollow: { enabled: true, tolerance: 2 },
  }
  // uma zona encolhida pelo relevo: também entra no trânsito do corte
  const zones = { a: { radiusM: 20, refElev: 60 } }
  const at = (min, opts) =>
    planMissionFromProject({ ...n, battery: { usefulMin: min } }, { vlosM: 1000, zones, ...opts })
  // tempos úteis em que o relevo muda o número de voos
  const mins = Array.from({ length: 30 }, (_, i) => 20 + i / 2).filter(
    (m) => at(m, { terrain }).blocks.length > at(m).blocks.length,
  )

  test('comparar dá os voos do plano com o relevo', () => {
    // e outros em que o muda a zona encolhida
    const byZone = Array.from({ length: 30 }, (_, i) => 20 + i / 2).filter(
      (m) => at(m, { terrain }).blocks.length !== at(m, { terrain, zones: {} }).blocks.length,
    )
    expect(mins.length).toBeGreaterThan(0)
    expect(byZone.length).toBeGreaterThan(0)
    for (const min of [...mins.slice(0, 4), ...byZone.slice(0, 2)])
      expect(
        planSplit({ ...n, battery: { usefulMin: min } }, 'lines', { vlosM: 1000, zones, terrain })
          .use.flights,
      ).toBe(at(min, { terrain }).blocks.length)
  }, 60000)

  test('apertar e a densidade pretendida dizem os voos com o relevo', () => {
    for (const min of mins.slice(0, 2)) {
      const ctx = {
        project: { ...n, battery: { usefulMin: min } },
        equipment: { vlosM: 1000, zones },
        terrain,
        terrainFollow: n.terrainFollow,
        refElev: null,
      }
      expect(planLidar(ctx).flights).toBe(at(min, { terrain }).blocks.length)
      const p = densityProposal(ctx, 400)
      expect(p.flightsNow).toBe(at(min, { terrain }).blocks.length)
      const applied = { ...n, battery: { usefulMin: min }, params: { ...n.params, ...p.patch } }
      expect(p.flights).toBe(
        planMissionFromProject(applied, { vlosM: 1000, zones, terrain }).blocks.length,
      )
    }
  }, 120000)
})

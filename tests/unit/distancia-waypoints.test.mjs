/**
 * #283: a DJI pede mais de 2 m entre dois waypoints seguidos, senão a aeronave salta um.
 * As funções que os separam, a mensagem do preflight em cada modo, e missões ao acaso em
 * todos os modos: nenhuma rota exportada tem um par mais perto do que isso, a não ser que
 * os parâmetros o peçam, e aí o preflight bloqueia.
 */
import { describe, expect, test } from 'vitest'
import { PAYLOADS } from '../../src/data/drones.js'
import { corridorFlightRoutes, planCorridorFlights } from '../../src/mission/corridorFlights.js'
import { MIN_WAYPOINT_DIST_M } from '../../src/mission/limits/terrain.js'
import {
  allApart,
  detourFor,
  noFlyZones,
  pathClear,
  routeTooClose,
} from '../../src/mission/noFly.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { hasBlockers, preflightArea, preflightPlan } from '../../src/mission/preflight.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { normalizeProject } from '../../src/mission/project.js'
import { routeChecks } from '../../src/mission/uncertainty.js'
import { applyCircularTerrain, generateCircularPlan } from '../../src/utils/circular.js'
import { apartVertices, generateCorridorPlan } from '../../src/utils/corridor.js'
import { generateFacePlan } from '../../src/utils/faceMode.js'
import { computeFootprint, resolveSensor, shortDistM } from '../../src/utils/geo.js'
import {
  farApart,
  maxPointsPerTurn,
  separateLines,
  separatePlan,
  stepsFor,
} from '../../src/utils/geo/separate.js'
import { generateOrbitPlan } from '../../src/utils/orbit.js'
import { spacedProfile } from '../../src/utils/terrain.js'

const KY = 110950
const KX = 111320 * Math.cos((38.04 * Math.PI) / 180)
const em = (x, y, ...z) => [-8.42 + x / KX, 38.04 + y / KY, ...z]
const emM = (p) => [(p[0] + 8.42) * KX, (p[1] - 38.04) * KY]
const repetidos = (w) => routeChecks(w).duplicates.length

/** Números ao acaso, sempre os mesmos (mulberry32). */
function acaso(semente) {
  let a = semente
  const f = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const entre = (lo, hi) => lo + (hi - lo) * f()
  return { entre, um: (l) => l[Math.floor(f() * l.length)] }
}

describe('separar as pontas das linhas', () => {
  const recta = (x0, y0, x1, y1) => [em(x0, y0), em(x1, y1)]
  test('o início da linha seguinte anda para dentro dela, e só ele', () => {
    const linhas = [recta(0, 0, 100, 0), recta(100, 1, 100, 200)]
    const r = separateLines(linhas)
    expect(r[0]).toBe(linhas[0])
    expect(r[1][1]).toEqual(linhas[1][1])
    expect(shortDistM(r[0][1], r[1][0])).toBeCloseTo(MIN_WAYPOINT_DIST_M, 3)
    const [x, y] = emM(r[1][0])
    expect(x).toBeCloseTo(100, 3)
    expect(y).toBeGreaterThan(1)
  })
  test('sem comprimento para isso, recua o fim da anterior; e só depois sai para fora', () => {
    const curta = recta(100, 0.5, 100, 2.7)
    const r = separateLines([recta(0, 0, 100, 0), curta])
    expect(r[1]).toBe(curta)
    expect(emM(r[0][1])[0]).toBeLessThan(98.1)
    const duas = separateLines([recta(98, 0, 100.2, 0), recta(100.2, 0.3, 100.2, 2.5)])
    expect(repetidos(duas.flat())).toBe(0)
    expect(emM(duas[1][0])[1]).toBeLessThan(0)
  })
  test('uma linha mais curta do que o mínimo cresce até ele, para os dois lados', () => {
    const [[a, b]] = separateLines([recta(0, 0, 1, 0)])
    expect(shortDistM(a, b)).toBeCloseTo(MIN_WAYPOINT_DIST_M, 3)
    expect(emM(a)[0]).toBeCloseTo(-0.55, 2)
    expect(emM(b)[0]).toBeCloseTo(1.55, 2)
  })
  test('nada a mudar: o mesmo plano; e as acções ficam nos seus waypoints', () => {
    const longe = { lines: [recta(0, 0, 100, 0), recta(100, 20, 0, 20)] }
    const igual = { ...longe, waypoints: longe.lines.flat() }
    expect(separatePlan(igual)).toBe(igual)
    const l2 = [em(100, 0.5), em(100, 50), em(100, 100)]
    const plano = {
      lines: [recta(0, 0, 100, 0), [l2[0], l2[2]]],
      waypoints: [em(0, 0), em(100, 0), ...l2],
      perLine: [2, 3],
      perWaypoint: [null, null, { a: 1 }, { a: 2 }, { a: 3 }],
    }
    const r = separatePlan(plano)
    expect(r.waypoints).toHaveLength(5)
    expect(r.perWaypoint).toBe(plano.perWaypoint)
    expect(r.lines[1]).toEqual([r.waypoints[2], r.waypoints[4]])
    expect(repetidos(r.waypoints)).toBe(0)
  })
  test('os passos: nunca mais curtos do que o mínimo, se o pedido também não é', () => {
    expect(stepsFor(100, 10)).toBe(10)
    expect(stepsFor(5, 2.3)).toBe(2)
    expect(stepsFor(1, 5)).toBe(1)
    expect(stepsFor(5, 1)).toBe(5)
    for (const r of [5, 8, 30]) {
      const n = maxPointsPerTurn(r)
      expect(2 * r * Math.sin(Math.PI / n)).toBeGreaterThanOrEqual(MIN_WAYPOINT_DIST_M - 1e-9)
      expect(2 * r * Math.sin(Math.PI / (n + 1))).toBeLessThan(MIN_WAYPOINT_DIST_M)
    }
  })
})

describe('separar os pontos do relevo', () => {
  const alturaEm = (nos, s) => {
    const j = Math.max(
      1,
      nos.findIndex((n) => n.s >= s),
    )
    const [a, b] = [nos[j - 1], nos[j]]
    return a.h + ((b.h - a.h) * (s - a.s)) / (b.s - a.s)
  }
  test('ao acaso: os fixos ficam, os outros respeitam a distância, e a rota não desce', () => {
    const { entre } = acaso(283)
    for (let k = 0; k < 400; k++) {
      const nos = [{ s: 0, h: entre(50, 90), fixed: true }]
      while (nos.length < 14)
        nos.push({ s: nos.at(-1).s + entre(0.3, 5), h: entre(50, 90), fixed: entre(0, 1) < 0.2 })
      nos.at(-1).fixed = true
      const antes = nos.map((n) => ({ ...n }))
      const r = spacedProfile(nos)
      expect(r.filter((n) => n.fixed).map((n) => n.s)).toEqual(
        antes.filter((n) => n.fixed).map((n) => n.s),
      )
      r.forEach((n, i) => {
        if (i > 0 && !(n.fixed && r[i - 1].fixed))
          expect(n.s - r[i - 1].s).toBeGreaterThanOrEqual(MIN_WAYPOINT_DIST_M)
      })
      for (const n of antes) expect(alturaEm(r, n.s)).toBeGreaterThanOrEqual(n.h - 1e-6)
    }
  })
  test('sem nada perto de mais, os mesmos pontos', () => {
    const nos = [0, 10, 20].map((s) => ({ s, h: 50, fixed: false }))
    expect(spacedProfile(nos)).toBe(nos)
  })
})

test('corredor: os vértices de um arco apertado saem, e as pontas ficam', () => {
  const pts = [0, 1, 2, 3, 4, 5, 6].map((x) => [x, 0])
  expect(apartVertices(pts)).toEqual([
    [0, 0],
    [3, 0],
    [6, 0],
  ])
})

test('contorno de uma zona: nenhum canto a menos de 2 m das pontas, e a margem respeita-se', () => {
  const casa = [em(0, 0), em(40, 0), em(40, 30), em(0, 30)]
  const zonas = noFlyZones([casa], [0], 10)
  const via = detourFor(zonas, 10)
  const { entre } = acaso(7)
  let contornos = 0
  for (let k = 0; k < 300; k++) {
    const p = em(entre(-14.5, -13), entre(-20, 50))
    const q = em(entre(53, 54.5), entre(-20, 50))
    if (!pathClear([p, p], zonas) || !pathClear([q, q], zonas)) continue
    const caminho = [p, ...via(p, q), q]
    if (caminho.length > 2) contornos++
    expect(allApart(caminho)).toBe(true)
    expect(pathClear(caminho, zonas)).toBe(true)
  }
  expect(contornos).toBeGreaterThan(100)
})

describe('o preflight', () => {
  const plan = { waypoints: [em(0, 0), em(1, 0)], lines: [], stats: { flightTimeS: 60 } }
  const estado = {
    route: { duplicates: [1], climb: [], longSegments: [] },
    routePoints: plan.waypoints,
    batteryMin: 30,
    reservePct: 0,
    corridorPlan: plan,
    circularPlan: plan,
    facePlan: plan,
    orbitPlan: plan,
  }
  test.each(['corridor', 'circular', 'face', 'orbit'])(
    '%s: bloqueia, com o que se muda nesse modo',
    (modo) => {
      const itens = preflightFor(modo, estado)
      const x = itens.find((i) => i.code === `route-duplicate-waypoint-${modo}`)
      expect(x).toMatchObject({ level: 'block', params: { n: 1, flight: '1' } })
    },
  )
})

/* ------------------------------ ao acaso ------------------------------ */

const CAMARA = resolveSensor(PAYLOADS.M3E_WIDE, null)

/** Relevo ondulado, com cristas mais curtas do que o passo entre fotos. */
const relevo = ({ entre }) => {
  const [a, b, c, d] = [entre(5, 25), entre(1, 6), entre(40, 200), entre(8, 25)]
  return {
    elevationAt: (lon, lat) => {
      const [x, y] = emM([lon, lat])
      return 200 + a * Math.sin(x / c) * Math.cos(y / c) + b * Math.sin((x + y) / d)
    },
    resolutionM: 5,
  }
}

/** Sem pares, ou o preflight bloqueia; e com um passo legal pedido, sem pares. */
function respeita(waypoints, passoPedidoM, itens, id) {
  const route = routeChecks(waypoints)
  if (passoPedidoM >= MIN_WAYPOINT_DIST_M) expect(route.duplicates, id).toEqual([])
  else if (route.duplicates.length) expect(hasBlockers(itens(route)), id).toBe(true)
}

describe('missões ao acaso: nenhuma rota exportada tem waypoints a menos de 2 m', () => {
  test('área, com zonas, buracos, relevo, bases e divisões', () => {
    const { entre, um } = acaso(1)
    let voos = 0
    for (let k = 0; k < 90; k++) {
      const [w, h] = [entre(150, 600), entre(120, 500)]
      const forma = um([
        [em(0, 0), em(w, 0), em(w, h), em(0, h)],
        [em(0, 0), em(w, 0), em(w, h), em(w / 2, entre(20, h - 20)), em(0, h)],
        [em(0, 0), em(w, entre(0, 60)), em(entre(0, w), h)],
      ])
      const [x, y, s] = [entre(0.2, 0.6) * w, entre(0.1, 0.3) * h, entre(12, 50)]
      const buraco = [em(x, y), em(x + s, y), em(x + s, y + s / 2), em(x, y + s)]
      const zona = um([null, 'buraco', 'proibida'])
      const mag = um([false, false, true])
      const projecto = normalizeProject({
        version: 2,
        missionName: 'm',
        drone: mag
          ? { aircraftId: 'M300RTK', payloadId: 'R3' }
          : { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
        params: {
          altitude: entre(35, 110),
          speed: 6,
          frontOverlap: entre(60, 88),
          sideOverlap: 70,
          angle: entre(0, 180),
          triggerMode: um(['distance', 'waypoint']),
          overshoot: um([0, 1, 2.5, 4, 20]),
          crosshatch: um([false, true]),
          tieLine: um([false, true]),
          ...(mag ? { spacingMode: 'manual', manualSpacing: entre(20, 50) } : {}),
        },
        split: {
          mode: um(['none', 'battery', 'blocks', 'lines']),
          tileSize: 250,
          ...(zona === 'proibida' ? { noFlyZones: [0], noFlyMarginM: um([1, 2, 5, 10, 20]) } : {}),
        },
        battery: { batteryId: 'x', usefulMin: 20 },
        ring: forma,
        holes: zona ? [buraco] : [],
        bases: [{ id: 'a', label: 'A', point: em(-30, -30) }],
        terrainFollow: { enabled: true, tolerance: um([1, 3, 5]) },
      })
      const m = planMissionFromProject(projecto, {
        vlosM: 500,
        zoneRadiusM: 20,
        terrain: relevo({ entre }),
      })
      if (!m.planOk) continue
      const rotas = m.terrainResult.blocks3 ?? [m.terrainResult]
      for (const r of rotas) {
        if (!(r.waypoints?.length >= 2)) continue
        voos++
        const passo = m.photoMode === 'waypoint' ? m.intervalM : Infinity
        const itens = (route) =>
          preflightArea({ plan: m.planOk, route, routePoints: r.waypoints, batteryMin: 20 })
        respeita(r.waypoints, passo, itens, `área ${k}`)
      }
      // separar os pontos não aproxima nenhuma linha de uma zona
      if (m.noFly)
        for (const l of (m.blocks ?? [m.planOk]).flatMap((b) => b.lines))
          expect(routeTooClose(l, m.noFly.zones, m.noFly.marginM), `área ${k}`).toBe(null)
    }
    expect(voos).toBeGreaterThan(90)
  }, 120000)

  test('corredor, inteiro e partido em voos', () => {
    const { entre, um } = acaso(2)
    let voos = 0
    for (let k = 0; k < 120; k++) {
      const eixo = [em(0, 0)]
      for (let i = 0, [x, y] = [0, 0]; i < um([1, 2, 4]); i++) {
        x += entre(30, 300)
        y += entre(-200, 200)
        eixo.push(em(x, y))
      }
      const terreno = relevo({ entre })
      const waypointStops = um(['corners', 'all'])
      const o = {
        sensor: CAMARA,
        altitude: 60,
        bufferM: entre(10, 80),
        sideOverlapPct: 70,
        photoIntervalM: um([1.5, 2.2, 4, 12]),
        speed: 8,
        photoMode: um(['distance', 'waypoint']),
        simplifyM: um([0.2, 1]),
        waypointStops,
      }
      const plan = generateCorridorPlan(eixo, o)
      if (!plan || plan.error) continue
      const partido = um([false, true]) && planCorridorFlights(eixo, o, { usableS: 400 })
      const { routes } = corridorFlightRoutes(
        partido && !partido.error ? partido.flights : [{ label: '1', plan }],
        {
          bases: [],
          elevationAt: terreno.elevationAt,
          zoneConfig: null,
          terrainFollow: { enabled: true, tolerance: um([1, 5]) },
          terrainData: terreno,
          altitude: 60,
          speed: 8,
          waypointStops,
        },
      )
      for (const f of routes) {
        voos++
        const passo = o.photoMode === 'waypoint' ? o.photoIntervalM : Infinity
        const itens = (route) => preflightPlan({ mode: 'corridor', plan, route, batteryMin: 30 })
        respeita(f.route.waypoints, passo, itens, `corredor ${k}`)
      }
    }
    expect(voos).toBeGreaterThan(90)
  }, 120000)

  test('circular, órbita e fachada', () => {
    const { entre, um } = acaso(3)
    const vistos = { circular: 0, orbit: 0, face: 0 }
    const ve = (mode, plan, waypoints, passo, id) => {
      vistos[mode]++
      const itens = (route) => preflightPlan({ mode, plan, route, batteryMin: 30 })
      respeita(waypoints, passo, itens, `${mode} ${id}`)
    }
    for (let k = 0; k < 150; k++) {
      const anel = [em(0, 0), em(200, 0), em(200, 150), em(0, 150)]
      const radiusM = entre(10, 80)
      const circular = generateCircularPlan(anel, {
        sensor: CAMARA,
        radiusM,
        overlapPct: entre(0, 60),
        altitude: 60,
        gimbalPitch: -60,
        frontOverlapPct: entre(60, 85),
        speed: 6,
        angleDeg: null,
        holes: [],
      })
      if (circular && !circular.error) {
        const { elevationAt } = relevo({ entre })
        const t = applyCircularTerrain(circular, { elevationAt, refElev: 200, agl: 60, speed: 6 })
        ve('circular', circular, t.waypoints, Infinity, `${k} r ${radiusM}`)
      }

      const [r, ov, capture] = [entre(5, 60), entre(50, 90), um(['photo', 'video'])]
      const orbita = generateOrbitPlan(em(0, 0), {
        sensor: CAMARA,
        radiusM: r,
        levels: { count: um([1, 3]), startM: 10, stepM: entre(1, 10) },
        horizontalOverlapPct: ov,
        poiHeightM: 5,
        speed: 3,
        capture,
      })
      const corda = computeFootprint(CAMARA, r).across * (1 - ov / 100)
      if (!orbita.error)
        ve('orbit', orbita, orbita.waypoints, capture === 'video' ? Infinity : corda, `${k} r ${r}`)

      const standoffM = entre(5, 40)
      const [v, h] = [entre(50, 90), entre(50, 90)]
      const face = generateFacePlan(
        [em(0, 0), em(entre(10, 90), 0), em(entre(20, 120), entre(-80, 80))],
        {
          sensor: CAMARA,
          faceHeightM: entre(5, 60),
          standoffM,
          side: um(['left', 'right']),
          verticalOverlapPct: v,
          horizontalOverlapPct: h,
          speed: 3,
          extendEnds: um([true, false]),
        },
      )
      const fp = computeFootprint(CAMARA, standoffM)
      const passo = Math.min(fp.along * (1 - v / 100), fp.across * (1 - h / 100))
      if (face && !face.error) ve('face', face, face.waypoints, passo, `${k}`)
    }
    for (const [modo, n] of Object.entries(vistos)) expect(n, modo).toBeGreaterThan(50)
  }, 120000)
})

test('farApart: o arredondamento não conta', () => {
  expect(farApart(em(0, 0), em(2.12, 0))).toBe(true)
  expect(farApart(em(0, 0), em(2.05, 0))).toBe(false)
})

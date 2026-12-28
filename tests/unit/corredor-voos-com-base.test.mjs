/**
 * O corredor dividido por bateria, com uma base marcada: cada voo conta a ida do pior ponto da
 * zona da base de onde sai e a volta. Sem base, ou quando já cabia tudo, a divisão é a de
 * sempre. Um troço a que a base não chega fica inteiro, com o aviso, e não se desfaz em voos.
 */
import * as fc from 'fast-check'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { DEFAULT_CUSTOM_SENSOR, PAYLOADS } from '../../src/data/drones.js'
import { syncFlightLog } from '../../src/data/checklist.js'
import { nearestBase } from '../../src/mission/bases.js'
import {
  CORRIDOR_SPLIT_MARGIN,
  corridorFlightsForBases,
  MAX_CORRIDOR_FLIGHTS,
  planCorridorFlights,
} from '../../src/mission/corridorFlights.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { planFlights } from '../../src/mission/flownBlock.js'
import { blockWorstTransitM } from '../../src/mission/takeoffZones.js'
import { DEFAULT_CORRIDOR_CONFIG } from '../../src/utils/corridor.js'
import { resolveSensor } from '../../src/utils/geo.js'
import { em, rect } from '../lib/limiares.mjs'
import { rotasDoModo } from '../lib/rotas.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

vi.setConfig({ testTimeout: 120000 })
const sensor = resolveSensor(PAYLOADS.M3E_WIDE, DEFAULT_CUSTOM_SENSOR)
const opcoes = (o = {}) => ({
  ...{ sensor, altitude: 60, bufferM: 60, sideOverlapPct: 70, photoIntervalM: 20, speed: 8 },
  ...o,
})
const base = (id, x, y, radiusM = 50) => ({ id, label: id.toUpperCase(), point: em(x, y), radiusM })

/** A ida e a volta (s) de um voo, da base de onde sai: a mais próxima do seu troço. */
const transito = (bases, speed) => (waypoints) =>
  blockWorstTransitM(nearestBase(bases, waypoints), waypoints[0], waypoints.at(-1)) / speed

const dividir = (axis, o, { usableS, bases }) => {
  const r = planCorridorFlights(axis, o, { usableS })
  const transitOf = transito(bases, o.speed)
  const flights = corridorFlightsForBases(axis, r.flights, o, { usableS, transitOf })
  const total = (f) => f.plan.stats.flightTimeS + transitOf(f.plan.waypoints)
  return { antes: r.flights, flights, total }
}
const comprimento = (axis) =>
  axis.slice(1).reduce((n, p, i) => n + blockWorstTransitM({ point: p, radiusM: 0 }, p, axis[i]), 0)

describe('a divisão com base', () => {
  const eixo = [em(0, 0), em(2500, 300), em(5000, 0)]

  test('cada voo cabe com a ida e a volta, e sem base não cabia', () => {
    const usableS = 20 * 60
    const { antes, flights, total } = dividir(eixo, opcoes(), {
      usableS,
      bases: [base('a', 2500, 0)],
    })
    expect(antes.some((f) => total(f) > usableS)).toBe(true)
    for (const f of flights) expect(total(f), f.label).toBeLessThanOrEqual(usableS)
    expect(flights.map((f) => f.label)).toEqual(flights.map((_, i) => `C-${i + 1}`))
    // os troços continuam contíguos, de uma ponta à outra do eixo
    expect(flights[0].axis[0]).toEqual(eixo[0])
    for (const [i, f] of flights.slice(1).entries())
      expect(comprimento([flights[i].axis.at(-1), f.axis[0]])).toBeLessThan(0.05)
  })

  test('se já cabia tudo, é a mesma divisão', () => {
    const { antes, flights } = dividir(eixo, opcoes(), {
      usableS: 30 * 60,
      bases: [base('a', 800, 0), base('b', 2500, 200), base('c', 4200, 0)],
    })
    expect(flights).toBe(antes)
  })

  test('com a base longe de tudo, a divisão não muda nem se desfaz', () => {
    const { antes, flights, total } = dividir(eixo, opcoes(), {
      usableS: 20 * 60,
      bases: [base('a', 0, 20000)],
    })
    expect(flights).toBe(antes)
    for (const f of flights) expect(total(f)).toBeGreaterThan(20 * 60)
  })

  test('a base numa ponta de um corredor longo: os troços perto cabem, os outros ficam inteiros', () => {
    const longo = [em(0, 0), em(12000, 0)]
    const usableS = 20 * 60
    const { antes, flights, total } = dividir(longo, opcoes(), {
      usableS,
      bases: [base('a', 0, 100)],
    })
    const cabem = flights.map((f) => total(f) <= usableS)
    expect(cabem[0]).toBe(true)
    expect(cabem.at(-1)).toBe(false)
    expect(flights.at(-1).plan).toBe(antes.at(-1).plan)
  })

  test('com o relevo a alongar a rota, a divisão conta o tempo que os voos têm', () => {
    const o = opcoes()
    const usableS = 20 * 60
    const bases = [base('a', 2500, 0)]
    const r = planCorridorFlights(eixo, o, { usableS })
    const transitOf = transito(bases, o.speed)
    const plano = corridorFlightsForBases(eixo, r.flights, o, { usableS, transitOf })
    const timesS = r.flights.map((f) => f.plan.stats.flightTimeS * 1.15)
    const subir = corridorFlightsForBases(eixo, r.flights, o, { usableS, transitOf, timesS })
    expect(subir.length).toBeGreaterThanOrEqual(plano.length)
    for (const f of subir)
      expect(
        f.plan.stats.flightTimeS * 1.15 + transitOf(f.plan.waypoints),
        f.label,
      ).toBeLessThanOrEqual(usableS * CORRIDOR_SPLIT_MARGIN + 1e-6)
  })
})

test('eixos, larguras, bases e baterias ao acaso: cada voo cabe, ou o preflight avisa', () => {
  const conta = { iguais: 0, mudadas: 0, porCaber: 0 }
  fc.assert(
    fc.property(
      fc.record({
        L: fc.integer({ min: 600, max: 8000 }),
        dobra: fc.integer({ min: -600, max: 600 }),
        bufferM: fc.integer({ min: 20, max: 150 }),
        speed: fc.integer({ min: 5, max: 14 }),
        usefulMin: fc.integer({ min: 10, max: 40 }),
        zona: fc.integer({ min: 0, max: 150 }),
        bases: fc.array(
          fc.record({
            x: fc.integer({ min: -1500, max: 9000 }),
            y: fc.integer({ min: -2500, max: 2500 }),
          }),
          { minLength: 1, maxLength: 3 },
        ),
      }),
      (c) => {
        const axis = [em(0, 0), em(c.L / 2, c.dobra), em(c.L, 0)]
        const o = opcoes({ bufferM: c.bufferM, speed: c.speed })
        const usableS = c.usefulMin * 60
        const bases = c.bases.map((b, i) => base('abc'[i], b.x, b.y, c.zona))
        const r = planCorridorFlights(axis, o, { usableS })
        fc.pre(!r.error)
        const { antes, flights, total } = dividir(axis, o, { usableS, bases })
        // o eixo todo, e nenhum troço abaixo de um quarto dos de antes
        const metros = flights.map((f) => comprimento(f.axis))
        expect(metros.reduce((a, b) => a + b, 0)).toBeCloseTo(comprimento(axis), 0)
        expect(Math.min(...metros)).toBeGreaterThan(comprimento(axis) / antes.length / 4 - 1)
        expect(flights.length).toBeLessThanOrEqual(Math.min(4 * antes.length, MAX_CORRIDOR_FLIGHTS))
        const passam = flights.filter((f) => total(f) > usableS)
        if (antes.every((f) => total(f) <= usableS)) {
          expect(flights).toBe(antes)
          conta.iguais += 1
          return
        }
        if (flights !== antes) conta.mudadas += 1
        if (!passam.length) return
        conta.porCaber += 1
        // o que não cabe é um troço de antes, inteiro, ou um quarto dele ao lado de um que cabe
        const worstFlightS = Math.max(...flights.map(total))
        const itens = preflightFor('corridor', {
          corridorPlan: {
            waypoints: flights[0].plan.waypoints,
            stats: { flightTimeS: 1 },
            flights,
          },
          corridorRouteOps: { transitS: 0, worstFlightS },
          batteryMin: c.usefulMin,
          reservePct: 0,
          corridorSpeed: c.speed,
        })
        expect(itens.map((i) => i.code)).toContain('battery')
      },
    ),
    { numRuns: 150 },
  )
  // o ensaio passa mesmo pelos três casos
  for (const [k, n] of Object.entries(conta)) expect(n, k).toBeGreaterThan(5)
})

describe('pelos hooks da aplicação', () => {
  let s = null
  afterEach(async () => {
    await s?.fechar()
    s = null
  })
  const abrir = async (bases, terrain = null) => {
    s = await abrirSessao({ terrain, useExtra: rotasDoModo('corridor') })
    await s.abrir({
      app: 'dji-mission-planner',
      version: 2,
      ring: rect(0, 0, 300, 300),
      bases,
      terrainFollow: { enabled: Boolean(terrain), tolerance: 5 },
    })
    await s.act(() =>
      s.extra.corridor.setCorridorConfig({
        ...DEFAULT_CORRIDOR_CONFIG,
        centreline: [em(0, 0), em(9000, 0)],
        ...{ bufferM: 60, split: 'battery' },
      }),
    )
    return s.extra
  }
  const colinas = {
    bbox: [-9.4, 38.5, -8.8, 38.9],
    resolutionM: 10,
    elevationAt: (lon) => 100 + 20 * Math.sin(lon * 900),
  }

  test.each([
    ['sem relevo', null],
    ['a seguir o relevo', colinas],
  ])('%s: os voos do painel, do mapa e do ficheiro cabem na bateria', async (_, terrain) => {
    const usableS = () => s.hw.batteryMin * 60
    const { ops, corridorOnTerrain } = await abrir([base('a', 4500, 100, 100)], terrain)
    const voos = corridorOnTerrain.corridorRoute.flights
    expect(voos.length).toBeGreaterThan(1)
    expect(ops.corridorRouteOps.worstFlightS).toBeLessThanOrEqual(usableS())
    expect(corridorOnTerrain.corridorPreview.pieces).toHaveLength(voos.length)
    expect(corridorOnTerrain.buildExport().blocks).toHaveLength(voos.length)
  })

  test('marcar a base muda a divisão; os voos feitos de antes ficam como história', async () => {
    const sem = await abrir([])
    const linhas = (voos) =>
      voos.map((f, i) => ({
        id: i + 1,
        flownMission: { modo: 'corridor', rota: Math.round(f.route.stats.pathLengthM) },
        waypoints: f.route.waypoints,
        lines: [f.route.waypoints],
      }))
    const antes = sem.corridorOnTerrain.corridorRoute.flights
    const planoDeAntes = planFlights(linhas(antes), null)
    const feito = { n: planoDeAntes[0].label, fim: '10:30', bloco: planoDeAntes[0].bloco }
    await s.act(() => s.basesState.setBases([base('a', 4500, 100, 100)]))
    const depois = s.extra.corridorOnTerrain.corridorRoute.flights
    expect(depois.length).toBeGreaterThan(antes.length)
    const plano = planFlights(linhas(depois), null)
    const registo = syncFlightLog(
      [feito],
      plano.map((v) => ({ n: v.label, modo: 'corridor', bloco: v.bloco })),
      plano,
      { add: true },
    )
    expect(registo).toContain(feito)
    expect(registo.filter((l) => l.fim)).toEqual([feito])
    expect(registo).toHaveLength(plano.length + 1)
  })
})

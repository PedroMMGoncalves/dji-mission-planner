/**
 * Bateria e tempo de voo (#223, src/mission/limits/battery.js): cada limiar
 * com um caso logo aquém e outro logo além.
 */
import { describe, expect, test } from 'vitest'
import { slackSearch } from '../../src/mission/slackSearch.js'
import {
  AUTO_SLACK_FLIGHTS_MAX,
  AUTO_SLACK_TRIES,
  AUTO_SLACK_TRIES_MAX,
  MAX_SLACK_PCT,
} from '../../src/mission/limits/battery.js'
import { buildBatteryBlocks, slackPctOf } from '../../src/mission/batteryBlocks.js'
import { batteryUse, minimumBatteries, surveyWork } from '../../src/mission/batteryPlan.js'
import { lineFlights } from '../../src/mission/lineFlights.js'
import { squareSideForBattery } from '../../src/utils/geo/cells.js'
import { generateFlightLines } from '../../src/utils/geo/flightLines.js'
import { turnCostS } from '../../src/utils/geo/flightTime.js'
import { splitIntoBlocks } from '../../src/utils/geo/splitBlocks.js'
import { em, paraM, rect } from '../lib/limiares.mjs'

/** `n` linhas a leste de `m` metros, a `e` metros umas das outras. */
const linhas = (n, m, e = 20) => Array.from({ length: n }, (_, i) => [em(0, i * e), em(m, i * e)])
const plano = (ls) => ({ lines: ls, waypoints: ls.flat(), stats: {} })

test('TURN_ACCEL_MS2: uma inversão custa v / 1,7', () => {
  expect(turnCostS(17)).toBeCloseTo(10, 9)
})

describe('corte dos voos', () => {
  test('MIN_USABLE_S: com meio minuto de bateria, corta-se como se fosse um', () => {
    // cada linha leva m / 10 + 5,88 s: duas cabem em 60 s até 241 m
    const n = (m) =>
      splitIntoBlocks(plano(linhas(2, m)), {
        mode: 'battery',
        batteryMin: 0.5,
        speed: 10,
        spacingM: 20,
      }).length
    expect(n(240)).toBe(1)
    expect(n(243)).toBe(2)
    // e o lado de um quadrado é o mesmo com 0,5 e com 1 min
    const lado = (batteryMin) => squareSideForBattery({ batteryMin, speed: 10, spacingM: 100 })
    expect(lado(0.5)).toBe(lado(1))
    expect(lado(1.5)).toBeGreaterThan(lado(1))
  })
  test('MIN_BLOCK_HA: blocos de meio hectare, no mínimo', () => {
    const n = (m) =>
      splitIntoBlocks(plano(linhas(2, m)), {
        mode: 'area',
        maxAreaHa: 0.1,
        speed: 10,
        spacingM: 20,
      }).length
    expect(n(124)).toBe(1)
    expect(n(126)).toBe(2)
  })
  test('RELIEF_MARGIN_S: com o relevo, os voos ficam 1 s abaixo do tempo útil', () => {
    const p = generateFlightLines(rect(0, 0, 500, 100), { spacingM: 20, angleDeg: 90 })
    const corta = (batteryMin, reliefRoute = null) =>
      lineFlights(p, { batteryMin, speed: 10, spacingM: 20, reliefRoute })
    const [voo] = corta(60)
    const s = voo.timeS + (voo.selfTransitS ?? 0)
    expect(corta((s + 0.9) / 60)).toHaveLength(1)
    expect(corta((s + 0.9) / 60, p)).toHaveLength(2)
    expect(corta((s + 1.1) / 60, p)).toHaveLength(1)
  })
  test('MIN_CAP_M: o tecto do lado não desce de 50 m para caber no alcance', () => {
    const lados = []
    buildBatteryBlocks(rect(0, 0, 200, 200), {
      usableS: 600,
      maxSideM: 200,
      planOpts: { spacingM: 5, angleDeg: 90, speed: 5 },
      // nada fica à vista: experimenta-se cada lado, do maior para o menor
      inSight: (anel) => {
        const xs = anel.map((p) => paraM(p)[0])
        lados.push(Math.round(Math.max(...xs) - Math.min(...xs)))
        return false
      },
    })
    expect(lados).toContain(50)
    expect(Math.min(...lados)).toBe(50)
  })
})

describe('uso e mínimo de baterias', () => {
  test('OVER_USABLE_TOL_S: um voo conta como acima do tempo útil com mais de 0,5 s', () => {
    const acima = (timeS) => batteryUse([{ id: 1, timeS }], null, 600).over
    expect(acima(600.49)).toBe(0)
    expect(acima(600.51)).toBe(1)
  })
  test('MIN_COUNTED_M: troços de menos de 5 m não contam para o mínimo', () => {
    const n = (m) => surveyWork(linhas(1, m), 20).segments
    expect(n(4.9)).toBe(0)
    expect(n(5.1)).toBe(1)
  })
  const voos = (lines, spacingM, usableS) =>
    minimumBatteries({ lines, speed: 10, spacingM, usableS }).batteries
  test('LENGTH_TOLERANCE: o mínimo conta menos 0,5 % de linhas', () => {
    // 10 km a 10 m/s são 1000 s: cabem em 995
    expect(voos(linhas(1, 10_000), 1, 995.1)).toBe(1)
    expect(voos(linhas(1, 10_000), 1, 994.9)).toBe(2)
  })
  test('ROW_SHIFT_M: e filas 1,5 m mais perto', () => {
    // 2 × 99,5 s de linhas, uma inversão (5,882 s) e 1000 m de ligação: 304,882 s
    const l = linhas(2, 1000, 1001.5)
    expect(voos(l, 1001.5, 304.89)).toBe(1)
    expect(voos(l, 1001.5, 304.875)).toBe(2)
  })
  test('MAX_SLACK_PCT: até 30 % de folga por voo', () => {
    expect(slackPctOf({ slackPct: 29 })).toBe(29)
    expect(slackPctOf({ slackPct: 31 })).toBe(30)
  })
})

describe('a procura da folga (slackSearch)', () => {
  /** As folgas que se experimentam quando só servem as de `good`. */
  const tries = (good, { flights = 10, worst = 1.01, after = 1.01, max = 20, more = 12 } = {}) => {
    const tried = []
    const best = slackSearch({
      from: 0,
      now: { flights, worstFrac: worst },
      at: (pct) => {
        tried.push(pct)
        return { flights, worstFrac: good(pct) ? 0.99 : after }
      },
      fits: (d) => d.worstFrac <= 1,
      triesMax: max,
      tries: more,
      flightsMax: AUTO_SLACK_FLIGHTS_MAX,
    })
    return { tried, best }
  }
  test('HOPELESS_NOW: com o pior voo a 1,4 vezes o tempo útil ainda se procura', () => {
    expect(tries(() => true, { worst: 1.4 }).tried.length).toBeGreaterThan(0)
    expect(tries(() => true, { worst: 1.401 })).toEqual({ tried: [], best: null })
  })
  test('SLACK_CLIMB: seis folgas a subir, e depois a maior', () => {
    const { tried } = tries(() => false, { after: 1.001 })
    expect(tried.slice(0, 5)).toEqual([...tried.slice(0, 5)].sort((a, b) => a - b))
    expect(Math.max(...tried.slice(0, 6))).toBeLessThan(MAX_SLACK_PCT)
    expect(tried[6]).toBe(MAX_SLACK_PCT)
  })
  test('SLACK_CLIMB_FLIGHTS_MAX: com 1200 voos planeados já não se sobe', () => {
    const sobe = (flights) => tries(() => false, { after: 1.001, flights }).tried
    expect(sobe(400)).toHaveLength(2)
    expect(sobe(399)).toHaveLength(3)
  })
  test('AUTO_SLACK_TRIES_MAX: sete folgas além da pedida', () => {
    expect(tries(() => false, { max: AUTO_SLACK_TRIES_MAX }).tried).toHaveLength(7)
  })
  test('AUTO_SLACK_TRIES: encontrada à primeira, mais três', () => {
    const o = { worst: 1.2, max: AUTO_SLACK_TRIES_MAX, more: AUTO_SLACK_TRIES }
    expect(tries((p) => p >= 20, o).tried).toHaveLength(4)
  })
  test('AUTO_SLACK_FLIGHTS_MAX: com 300 voos planeados não se procuram menos', () => {
    const o = { worst: 1.2, more: AUTO_SLACK_TRIES }
    expect(tries(() => true, { ...o, flights: 149 }).tried.length).toBeGreaterThan(1)
    expect(tries(() => true, { ...o, flights: 150 }).tried).toHaveLength(1)
  })
})

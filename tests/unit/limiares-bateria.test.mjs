/**
 * Bateria e tempo de voo (#223, src/mission/limits/battery.js): cada limiar
 * com um caso logo aquém e outro logo além.
 */
import { describe, expect, test } from 'vitest'
import { divisionNeeds, fitSearch, sideSearch, slackSearch } from '../../src/mission/slackSearch.js'
import {
  AUTO_SLACK_COST_MS,
  AUTO_SLACK_FLIGHTS_MAX,
  AUTO_SLACK_NEED_MAX_PCT,
  AUTO_SLACK_TRIES,
  AUTO_SLACK_TRIES_MAX,
  KEPT_DIVISIONS,
  MAX_SLACK_PCT,
  SIDE_WORK_MIN,
  SLACK_COST_MS,
} from '../../src/mission/limits/battery.js'
import { buildBatteryBlocks, slackPctOf } from '../../src/mission/batteryBlocks.js'
import { batteryUse, minimumBatteries, surveyWork } from '../../src/mission/batteryPlan.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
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
  test('AUTO_SLACK_TRIES_MAX: três folgas além da pedida, a última é a maior', () => {
    const { tried } = tries(() => false, { max: AUTO_SLACK_TRIES_MAX })
    expect(tried).toHaveLength(3)
    expect(tried[2]).toBe(MAX_SLACK_PCT)
  })
  test('AUTO_SLACK_TRIES: encontrada à primeira, mais duas', () => {
    const o = { worst: 1.2, max: AUTO_SLACK_TRIES_MAX, more: AUTO_SLACK_TRIES }
    expect(tries((p) => p >= 20, o).tried).toHaveLength(3)
  })
  test('AUTO_SLACK_FLIGHTS_MAX: com 300 voos planeados não se procuram menos', () => {
    const o = { worst: 1.2, more: AUTO_SLACK_TRIES }
    expect(tries(() => true, { ...o, flights: 149 }).tried.length).toBeGreaterThan(1)
    expect(tries(() => true, { ...o, flights: 150 }).tried).toHaveLength(1)
  })
  /** As folgas que se experimentam com o que os voos de agora pedem. */
  const asked = (needs, o = {}) => {
    const tried = []
    slackSearch({
      from: 0,
      now: { flights: 10, worstFrac: 1.01, ...needs },
      at: (pct) => {
        tried.push(pct)
        return { flights: 10, worstFrac: 1.01, ...needs }
      },
      fits: () => false,
      triesMax: 20,
      tries: 12,
      flightsMax: 5000,
      ...o,
    })
    return tried
  }
  test('SLACK_NEED_MAX_PCT: a precisar de mais de 60 % não se procura', () => {
    expect(asked({ needPct: 60 }).length).toBeGreaterThan(0)
    expect(asked({ needPct: 60.1 })).toEqual([])
  })
  test('AUTO_SLACK_NEED_MAX_PCT: sozinha, com blocos cheios, até 36 %', () => {
    const o = { needMax: AUTO_SLACK_NEED_MAX_PCT }
    expect(asked({ full: true, needPct: 36 }, o).length).toBeGreaterThan(0)
    expect(asked({ full: true, needPct: 36.1 }, o)).toEqual([])
    // nos quadrados a estimativa é por excesso
    expect(asked({ full: false, needPct: 36.1 }, o).length).toBeGreaterThan(0)
  })
  test('SLACK_NEED_FACTOR: a primeira folga é a estimada e mais 10 %', () => {
    expect(asked({ needPct: 14.5 })[0]).toBe(16)
    expect(asked({ needPct: 14.6 })[0]).toBe(17)
  })
  test('SLACK_STRIDE: sozinha, a segunda folga é o dobro da primeira', () => {
    const o = { triesMax: AUTO_SLACK_TRIES_MAX, descend: false }
    expect(asked({ needPct: 7 }, o)).toEqual([8, 16, MAX_SLACK_PCT])
  })
  test('SLACK_LIKELY_PCT: até 25 % estimados, o tempo não pára a procura antes de achar uma', () => {
    const o = { triesMax: AUTO_SLACK_TRIES_MAX, descend: false, costMax: AUTO_SLACK_COST_MS }
    expect(asked({ needPct: 25, costMs: 1400 }, o)).toEqual([28, MAX_SLACK_PCT])
    expect(asked({ needPct: 25.1, costMs: 1400 }, o)).toEqual([28])
  })
  test('SLACK_COST_MS: a procura do botão pára aos 4 s estimados', () => {
    expect(asked({ needPct: 26, costMs: 2000 }, { costMax: SLACK_COST_MS })).toHaveLength(2)
    expect(asked({ needPct: 26, costMs: 2001 }, { costMax: SLACK_COST_MS })).toHaveLength(1)
  })
  test('as folgas que dão os mesmos blocos não se repetem', () => {
    expect(asked({ actsPct: 31 })).toEqual([])
    expect(asked({ actsPct: 25 }).every((p) => p >= 25)).toBe(true)
  })
})

describe('a procura do lado máximo (sideSearch)', () => {
  const now = { flights: 10, worstFrac: 1.1, workLeft: 1, sizeM: 500, costMs: 0 }
  /** Os lados que se experimentam quando só servem os até `good`. */
  const sides = (good, over = {}, o = {}) => {
    const tried = []
    const best = sideSearch({
      now: { ...now, ...over },
      at: (m) => {
        tried.push(m)
        return { flights: 10 + (500 - m) / 10, worstFrac: m <= good ? 0.99 : 1.01 }
      },
      fits: (d) => d.worstFrac <= 1,
      triesMax: 50,
      ...o,
    })
    return { tried, best }
  }
  test('SIDE_FIRST: o primeiro é 0,9 do que o trabalho pede', () => {
    expect(sides(500).tried[0]).toBe(450)
    expect(sides(500, { workLeft: 0.81 }).tried[0]).toBe(400)
  })
  test('SIDE_NEXT: cada um 0,9 do anterior, à dezena de metros', () => {
    expect(sides(0).tried.slice(0, 3)).toEqual([450, 400, 360])
  })
  test('SIDE_LEAST_FRAC: até metade do lado de agora', () => {
    // 450, 400, 360, 320, 280, 250
    expect(sides(0).tried.at(-1)).toBe(250)
    expect(sides(0, { sizeM: 560 }).tried.at(-1)).toBe(280)
    expect(sides(0, { sizeM: 570 }).tried.at(-1)).toBe(320)
  })
  test('encontrado um, experimenta-se a meio dos que não servem', () => {
    const { tried, best } = sides(430)
    expect(tried).toEqual([450, 400, 420, 430, 440])
    expect(best.sideM).toBe(430)
  })
  test('SIDE_WORK_MIN: sozinha, só se 65 % do trabalho do pior voo couber', () => {
    const o = { workMin: SIDE_WORK_MIN }
    expect(sides(0, { workLeft: 0.65 }, o).tried.length).toBeGreaterThan(0)
    expect(sides(0, { workLeft: 0.649 }, o).tried).toEqual([])
    expect(sides(0, { workLeft: 0.649 }).tried.length).toBeGreaterThan(0)
    // só a deslocação já enche a bateria
    expect(sides(0, { workLeft: 0 }).tried).toEqual([])
  })
  test('AUTO_SLACK_COST_MS: pára ao segundo e meio estimado', () => {
    const o = { costMax: AUTO_SLACK_COST_MS }
    expect(sides(0, { costMs: 750 }, o).tried).toHaveLength(2)
    expect(sides(0, { costMs: 751 }, o).tried).toHaveLength(1)
  })
  /** Quantos lados se experimentam depois de as folgas não servirem. */
  const afterSlack = (actsPct) => {
    const tried = []
    fitSearch({
      from: 0,
      now: { ...now, actsPct },
      at: ({ sideM }) => {
        if (sideM != null) tried.push(sideM)
        return { ...now, actsPct }
      },
      fits: () => false,
      limits: { triesMax: 3, tries: 4, flightsMax: 300, costMax: 1000 },
    })
    return tried
  }
  test('SIDE_SPARE_PCT: só quando aos blocos sobram 20 %', () => {
    expect(afterSlack(20).length).toBeGreaterThan(0)
    expect(afterSlack(19.9)).toEqual([])
  })
  test('SIDE_TRIES: quatro lados no máximo', () => {
    expect(afterSlack(50)).toHaveLength(4)
  })
})

describe('o custo estimado de uma divisão', () => {
  const cost = (points, bufferPct = 0) =>
    divisionNeeds({
      blocks: [
        {
          id: 1,
          waypoints: linhas(1, 100)
            .flat()
            .concat(Array(points - 2).fill(em(0, 0))),
        },
      ],
      byBlock: { 1: { transitS: 0 } },
      usableS: 1000,
      speed: 10,
      zoneRadiusM: 100,
      mosaic: { shape: 'square', cells: [] },
      sideM: 500,
      ring: rect(0, 0, 100, 100),
      bufferPct,
    }).costMs / Math.sqrt(points * rect(0, 0, 100, 100).length)
  test('DIVISION_COST_MS: 8 ms por raiz de pontos × vértices', () => {
    expect(cost(25)).toBeCloseTo(8, 9)
  })
  test('DIVISION_COST_MARGIN: com margem, 1,6 vezes', () => {
    expect(cost(25, 1) / cost(25)).toBeCloseTo(1.6, 9)
  })
})

describe('as divisões que se guardam', () => {
  /** O mosaico da mesma área pequena, a uma altitude. */
  const mosaic = (altitude) =>
    planMissionFromProject({
      drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
      battery: { usefulMin: 28 },
      ring: rect(0, 0, 300, 200),
      params: { ...DEFAULT_PARAMS, altitude },
      split: { ...DEFAULT_SPLIT, mode: 'battery' },
    }).mosaic
  test('KEPT_DIVISIONS: com mais 31 pelo meio ainda serve, com mais 32 faz-se de novo', () => {
    const others = (n) => Array.from({ length: n }, (_, i) => mosaic(50 + i / 10))
    const first = mosaic(49)
    others(KEPT_DIVISIONS - 1)
    expect(mosaic(49)).toBe(first)
    others(KEPT_DIVISIONS)
    const again = mosaic(49)
    expect(again).not.toBe(first)
    expect(again).toEqual(first)
  })
})

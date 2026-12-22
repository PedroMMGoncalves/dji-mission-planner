/**
 * Revisao da divisao por celulas (#115): linhas sobre a fronteira das
 * celulas (#118), dimensionamento com o modelo medido do magnetometro
 * (#117), margem em metros nas celulas (#119), duracao da dupla grelha
 * (#120) e tecto do lado pela distancia VLOS (#121).
 *
 * O que NAO se verifica aqui: o seguimento de terreno e a interface.
 */
import { describe, expect, test } from 'vitest'
import * as turf from '@turf/turf'
import { cellsWithMargin, planArea } from '../../src/mission/areaPlan.js'
import { cellFitsBattery, squareSideWithBaseTransit } from '../../src/mission/baseLayout.js'
import { planBlocks } from '../../src/mission/blocks.js'
import { DEFAULT_SPLIT, maxSideFor } from '../../src/mission/defaults.js'
import { opsSummary } from '../../src/mission/opsSummary.js'
import { buildSquareMosaic } from '../../src/mission/squareMosaic.js'
import {
  generateFlightPlan,
  ringToPolygon,
  squareFlightTimeS,
  squareSideForBattery,
  stripRouteStats,
} from '../../src/utils/geo.js'

const lat0 = 39.5
const mLon = 111320 * Math.cos((lat0 * Math.PI) / 180)
const em = (x, y) => [-8 + x / mLon, lat0 + y / 110574]
const rect = (w, h) => [em(0, 0), em(w, 0), em(w, h), em(0, h)]
const lenM = (seg) => turf.distance(seg[0], seg[1], { units: 'meters' })
const total = (lines) => lines.reduce((s, l) => s + lenM(l), 0)
const flight = { angleDeg: 90, bufferPct: 0, photoIntervalM: 0, speed: 10, overshootM: 0 }

/** Plano unico e plano por celulas da mesma area. */
function both(ring, { sideM, orientationDeg = 0, holes = [], ...opts }) {
  const mosaic = buildSquareMosaic(ring, { holes, sideM, orientationDeg })
  const cells = mosaic.cells.map((c) => c.ring)
  const cellHoles = mosaic.cells.map((c) => c.holes ?? [])
  const o = { ...flight, ...opts, holes }
  return {
    cells,
    single: generateFlightPlan(ring, o),
    split: planArea(ring, cells, { ...o, cellHoles, cellSideM: sideM }),
  }
}

describe('#118: uma linha sobre a fronteira de uma celula fica numa so celula', () => {
  test('a linha do bordo da area e voada (altura multipla do espacamento)', () => {
    const { single, split, cells } = both(rect(1000, 1000), { sideM: 500, spacingM: 50 })
    expect(cells).toHaveLength(4)
    expect(single.lines).toHaveLength(21)
    // 21 filas, cada uma em duas celulas
    expect(split.lines).toHaveLength(42)
    expect(total(split.lines)).toBeCloseTo(total(single.lines), -1)
  })

  test('rumo rodado com as celulas: nem linhas a dobrar nem em falta', () => {
    const ring = turf
      .transformRotate(ringToPolygon(rect(1200, 800)), 30, { pivot: em(0, 0) })
      .geometry.coordinates[0].slice(0, -1)
    const { single, split } = both(ring, {
      sideM: 500,
      orientationDeg: 30,
      spacingM: 50,
      angleDeg: 120,
    })
    expect(Math.abs(total(split.lines) - total(single.lines))).toBeLessThan(20)
  })

  test('zona de exclusao com a aresta sobre uma linha: nada se perde', () => {
    const holes = [[em(400, 300), em(650, 300), em(650, 600), em(400, 600)]]
    const { single, split } = both(rect(1200, 900), { sideM: 500, spacingM: 50, holes })
    // o plano unico pode ou nao voar a linha que corre sobre a aresta do
    // buraco; as celulas voam pelo menos o mesmo
    expect(total(split.lines)).toBeGreaterThan(total(single.lines) - 20)
    expect(total(split.lines)).toBeLessThan(total(single.lines) + 520)
  })
})

describe('#117: celulas do magnetometro dimensionadas com o modelo medido', () => {
  const mag = { speed: 10, spacingM: 50, overshootM: 20, maxSideM: 2000 }
  const medido = { lineChangeS: 41, fixedS: 210, tieEveryM: 250 }

  test('o tempo medido, o tempo fixo e as linhas de controlo encolhem o lado', () => {
    const semNada = squareSideForBattery({ ...mag, batteryMin: 25 })
    const comMudanca = squareSideForBattery({ ...mag, batteryMin: 25, lineChangeS: 41 })
    const comFixo = squareSideForBattery({ ...mag, batteryMin: 25, lineChangeS: 41, fixedS: 210 })
    const tudo = squareSideForBattery({ ...mag, batteryMin: 25, ...medido })
    expect(comMudanca).toBeLessThan(semNada)
    expect(comFixo).toBeLessThan(comMudanca)
    expect(tudo).toBeLessThan(comFixo)
  })

  test('uma celula cheia cabe no tempo util com o tempo que o plano lhe da', () => {
    for (const batteryMin of [20, 25, 30]) {
      for (const spacingM of [25, 50, 100]) {
        const opts = { ...mag, spacingM, batteryMin, ...medido, tieEveryM: 5 * spacingM }
        const { side, transitS } = squareSideWithBaseTransit(opts, { zoneRadiusM: 100 })
        const plan = generateFlightPlan(rect(side, side), {
          ...flight,
          spacingM,
          overshootM: 20,
          tieLine: true,
          tieEveryM: 5 * spacingM,
          lineChangeS: 41,
        })
        const air = plan.stats.flightTimeS + 210 + transitS
        expect(air).toBeLessThanOrEqual(batteryMin * 60)
        // e o modelo do quadrado nao fica abaixo do tempo do plano
        const { fixedS: _f, ...time } = opts
        expect(squareFlightTimeS(side, time)).toBeGreaterThanOrEqual(plan.stats.flightTimeS)
      }
    }
  })

  test('a fusao de tiras conta o tempo fixo', () => {
    const cell = rect(400, 400)
    const args = { usableS: 1200, spacingM: 50, speed: 10, lineAngleDeg: 90, zoneRadiusM: 0 }
    expect(cellFitsBattery({ ...args, lineChangeS: 41 })(cell, 160000)).toBe(true)
    expect(cellFitsBattery({ ...args, lineChangeS: 41, fixedS: 600 })(cell, 160000)).toBe(false)
  })

  test('os voos por celulas levam o tempo fixo para o resumo da operacao', () => {
    const ring = rect(1000, 1000)
    const mosaic = buildSquareMosaic(ring, { sideM: 500 })
    const cells = mosaic.cells.map((c) => c.ring)
    const plan = planArea(ring, cells, { ...flight, spacingM: 50, lineChangeS: 41 })
    const opts = { activeCells: cells, split: { ...DEFAULT_SPLIT, mode: 'battery' }, speed: 10 }
    const blocks = planBlocks(plan, { ...opts, lineChangeS: 41, overheadS: 210 })
    expect(blocks.every((b) => b.overheadS === 210)).toBe(true)
    const r = opsSummary({ blocks, usefulMin: 25 })
    // e o trânsito do centro da célula, como nas outras divisões (#144)
    expect(blocks.every((b) => b.selfTransitS > 0)).toBe(true)
    const own = blocks.map((b) => b.timeS + 210 + b.selfTransitS)
    expect(r.longest.timeS).toBeCloseTo(Math.max(...own), 6)
    // sem tempo fixo (camara, LiDAR) o campo nao aparece
    expect(planBlocks(plan, opts).some((b) => 'overheadS' in b)).toBe(false)
  })
})

describe('#119: a margem em metros chega as celulas', () => {
  const ring = rect(1500, 1000)
  const A = (r) => turf.area(ringToPolygon(r))
  const buffered = turf.area(turf.buffer(ringToPolygon(ring), 100, { units: 'meters' }))

  test('as celulas do bordo repartem a margem, uma so vez', () => {
    for (const sideM of [500, 300, 200]) {
      const cells = buildSquareMosaic(ring, { sideM }).cells.map((c) => c.ring)
      const grown = cellsWithMargin(ring, cells, 100)
      const soma = grown.reduce((s, r) => s + A(r), 0)
      // a soma das celulas e a area alargada (as pontes de meio metro pesam
      // menos de 0,1 %)
      expect(soma / buffered).toBeGreaterThan(0.999)
      expect(soma / buffered).toBeLessThan(1.002)
      // nenhuma celula encolhe
      grown.forEach((r, i) => expect(A(r)).toBeGreaterThanOrEqual(A(cells[i]) - 1))
    }
  })

  test('sem margem, ou sem celulas, nada muda', () => {
    const cells = buildSquareMosaic(ring, { sideM: 500 }).cells.map((c) => c.ring)
    expect(cellsWithMargin(ring, cells, 0)).toBe(cells)
    expect(cellsWithMargin(ring, null, 100)).toBe(null)
  })

  test('o plano por celulas voa o mesmo que o plano unico com margem', () => {
    const { single, split } = both(ring, { sideM: 500, spacingM: 50, bufferM: 100 })
    expect(total(split.lines) / total(single.lines)).toBeGreaterThan(0.97)
    expect(total(split.lines) / total(single.lines)).toBeLessThan(1.03)
    // sem a margem as celulas voavam 150 ha em vez de 203
    const semMargem = both(ring, { sideM: 500, spacingM: 50 })
    expect(total(split.lines)).toBeGreaterThan(1.25 * total(semMargem.split.lines))
  })
})

describe('#120: dupla grelha', () => {
  test('a duracao do plano e a que o KMZ calcula sobre a rota inteira', () => {
    for (const includeNadir of [false, true]) {
      const plan = generateFlightPlan(rect(600, 400), {
        ...flight,
        spacingM: 40,
        crosshatch: true,
        includeNadir,
      })
      const kmz = stripRouteStats(plan.waypoints, {
        speed: 10,
        lineCount: plan.lines.length,
        perLine: plan.perLine ?? plan.lines.map(() => 2),
      }).flightTimeS
      expect(plan.stats.flightTimeS).toBeCloseTo(kmz, 3)
    }
  })
})

describe('#121: tecto do lado pela distancia VLOS da aeronave', () => {
  test('por omissao le o VLOS; um valor escrito prevalece', () => {
    expect(maxSideFor(DEFAULT_SPLIT, 1000)).toBe(1000)
    expect(maxSideFor(DEFAULT_SPLIT, 500)).toBe(500)
    // os 500 m dos projectos anteriores eram a omissao fixa
    expect(maxSideFor({ maxSide: 500 }, 1000)).toBe(1000)
    expect(maxSideFor({ maxSide: 800 }, 1000)).toBe(800)
    expect(maxSideFor({ maxSide: 500, maxSideAuto: false }, 1000)).toBe(500)
    expect(maxSideFor({ maxSide: 800, maxSideAuto: true }, 1000)).toBe(1000)
    // sem VLOS conhecido fica o valor que houver, ou 500
    expect(maxSideFor({ maxSide: 800, maxSideAuto: true }, null)).toBe(800)
    expect(maxSideFor(null, null)).toBe(500)
    expect(maxSideFor({ maxSide: -1 }, 0)).toBe(500)
  })
})

/**
 * Divisão em células e passagem de escolhas (#223, src/mission/limits/division.js):
 * cada limiar com um caso logo aquém e outro logo além.
 */
import { describe, expect, test } from 'vitest'
import {
  areaShift,
  carryDisabled,
  carryOverCells,
  matchCells,
  sameArea,
} from '../../src/mission/cellCarryOver.js'
import { flownBlock, matchFlightLog, planFlights } from '../../src/mission/flownBlock.js'
import { gapText } from '../../src/mission/splitChoices.js'
import { buildSquareMosaic, withoutSpikes } from '../../src/mission/squareMosaic.js'
import { squareSideForBattery, tilePolygonWithSquares } from '../../src/utils/geo/cells.js'
import { em, rect } from '../lib/limiares.mjs'

describe('lado das células', () => {
  const lado = (batteryMin, maxSideM = 5000) =>
    squareSideForBattery({ batteryMin, speed: 10, spacingM: 20, maxSideM })
  test('MIN_SIDE_M: uma bateria pequena não desce o lado abaixo de 50 m', () => {
    // com linhas a 1 m, 60 s dão para muito menos
    expect(squareSideForBattery({ batteryMin: 1, speed: 1, spacingM: 1 })).toBe(50)
    expect(lado(6)).toBeGreaterThan(50)
  })
  test('SIDE_STEP_M: o lado vai à dezena de baixo', () => {
    expect(lado(60, 209.9)).toBe(200)
    expect(lado(60, 210)).toBe(210)
  })
  test('MIN_SIDE_CAP_M: um tecto pedido abaixo de 100 m vale 100', () => {
    expect(lado(60, 90)).toBe(100)
    expect(lado(60, 110)).toBe(110)
  })
  test('MIN_TILE_M: não há mosaico com menos de 10 m de lado', () => {
    const ring = rect(0, 0, 60, 60)
    expect(tilePolygonWithSquares(ring, 9.9, 0)).toBeNull()
    expect(tilePolygonWithSquares(ring, 10, 0)).not.toBeNull()
    expect(buildSquareMosaic(ring, { sideM: 9.9 })).toEqual({ error: 'invalid' })
    expect(buildSquareMosaic(ring, { sideM: 10 }).cells.length).toBeGreaterThan(1)
  })
  test('MAX_CELLS: 800 células passam, 801 recusam-se', () => {
    const fila = (n) => rect(0, 0, 10 * n - 4, 9)
    expect(tilePolygonWithSquares(fila(800), 10, 0).error).toBeUndefined()
    expect(tilePolygonWithSquares(fila(801), 10, 0)).toEqual({
      error: 'too-many-cells',
      count: 801,
    })
    expect(buildSquareMosaic(fila(800), { sideM: 10 }).cells).toHaveLength(800)
    expect(buildSquareMosaic(fila(801), { sideM: 10 }).error).toBe('too-many-cells')
  })
  test('BBOX_CELLS_FACTOR: uma tira enviesada cuja caixa passa de 40 000 células', () => {
    // 2 m de largura a 45°: poucas células, mas uma caixa de (n + 1)²
    const tira = (x) => [em(0, 0), em(2, 0), em(x, x - 2), em(x, x), em(x - 2, x), em(0, 2)]
    expect(buildSquareMosaic(tira(1985), { sideM: 10 }).error).toBeUndefined()
    expect(buildSquareMosaic(tira(1995), { sideM: 10 }).error).toBe('too-many-cells')
  })
  test('MIN_FILL_FRAC: abaixo de um quarto do quadrado, a tira funde-se na vizinha', () => {
    const n = (largura) => buildSquareMosaic(rect(0, 0, largura, 100), { sideM: 100 }).cells.length
    expect(n(124)).toBe(1)
    expect(n(126)).toBe(2)
  })
  test('SPIKE_EPS_DEG: ida e volta a menos de 1e-7° são um espinho', () => {
    const anel = (e) => [
      [0, 0],
      [1, 0],
      [1, 1],
      [0.5 + e, 1],
      [0.5, 2],
      [0.5, 1],
      [0, 1],
      [0, 0],
    ]
    expect(withoutSpikes(anel(0.9e-7)).some((p) => p[1] === 2)).toBe(false)
    expect(withoutSpikes(anel(1.1e-7)).some((p) => p[1] === 2)).toBe(true)
  })
})

describe('bloco voado', () => {
  /** O voo gravado com o bloco `a` ainda é o bloco `b` do plano? */
  const mesmo = (a, b) => {
    const linha = { n: '1', fim: '10:00', bloco: flownBlock({ id: 1, ...a }, '1') }
    return matchFlightLog([linha], planFlights([{ id: 1, ...b }])).done.size === 1
  }
  const linha = (x0, y0, x1, y1) => [em(x0, y0), em(x1, y1)]
  const celula = (w, lines) => ({ cellRing: rect(0, 0, w, 1000), lines })

  test('SAME_BLOCK_MIN_FRACTION: dois blocos com 98 % em comum são o mesmo', () => {
    expect(mesmo(celula(1000), celula(981))).toBe(true)
    expect(mesmo(celula(1000), celula(979))).toBe(false)
  })
  test('SAME_BEARING_DEG: a mesma direcção até 5° de diferença', () => {
    const a = (graus) => {
      const r = (graus * Math.PI) / 180
      return celula(1000, [linha(0, 0, 900 * Math.cos(r), 900 * Math.sin(r))])
    }
    expect(mesmo(a(0), a(4.8))).toBe(true)
    expect(mesmo(a(0), a(5.2))).toBe(false)
  })
  test('SAME_LENGTH_FRACTION: o comprimento das linhas até 2 % de diferença', () => {
    const c = (m) => celula(1000, [linha(0, 0, m, 0)])
    expect(mesmo(c(1000), c(981))).toBe(true)
    expect(mesmo(c(1000), c(979))).toBe(false)
  })
  test('LINE_WIDTH_M: um voo de uma só linha é o mesmo até 0,5 m ao lado', () => {
    const l = (y) => ({ lines: [linha(0, y, 1000, y)], waypoints: linha(0, y, 1000, y) })
    expect(mesmo(l(0), l(0.47))).toBe(true)
    expect(mesmo(l(0), l(0.53))).toBe(false)
  })
})

describe('escolhas que passam para a divisão nova', () => {
  const area = rect(0, 0, 1000, 1000)
  const uma = (id, ring) => [{ id, ring }]
  test('CARRY_MIN_FRACTION: herda da antiga que lhe cobre metade', () => {
    const herda = (dx) =>
      matchCells(uma('a', rect(0, 0, 100, 100)), uma('n', rect(dx, 0, 100, 100))).has('n')
    expect(herda(49)).toBe(true)
    expect(herda(51)).toBe(false)
  })
  const cobre = (m) =>
    carryDisabled({
      oldRing: area,
      newRing: area,
      oldCells: uma('a', rect(0, 0, m, 100)),
      newCells: uma('n', rect(0, 0, 100, 100)),
      disabled: ['a'],
    })
  test('OFF_MIN_FRACTION: desligada com dois terços debaixo das desligadas', () => {
    expect(cobre(66).disabled.has('n')).toBe(false)
    expect(cobre(67).disabled.has('n')).toBe(true)
  })
  test('OFF_WHOLE_TOL: até 1 % de uma célula, a escolha passou inteira', () => {
    expect(cobre(99.05).whole).toBe(true)
    expect(cobre(98.95).whole).toBe(false)
  })
  test('SAME_AREA_MIN_FRACTION: a mesma área com metade em comum', () => {
    // (um vértice a mais, para não ser a mesma área deslocada)
    const nova = (dx) => [...rect(dx, 0, 100, 100), em(dx, 50)]
    expect(sameArea(rect(0, 0, 100, 100), nova(49)).same).toBe(true)
    expect(sameArea(rect(0, 0, 100, 100), nova(51)).same).toBe(false)
  })
  test('SHIFT_TOL_M: uma translação, com cada vértice a 1 m dela', () => {
    // um vértice a `d` do sítio fica a 3/4 disso da translação média
    const nova = (d) => {
      const r = rect(500, 0, 100, 100)
      r[2] = em(600 + d, 100)
      return r
    }
    expect(areaShift(rect(0, 0, 100, 100), nova(1.3))).not.toBeNull()
    expect(areaShift(rect(0, 0, 100, 100), nova(1.36))).toBeNull()
  })

  /** O voo novo herda do antigo, só pelas linhas? */
  const herdaLinhas = (antigas, novas) =>
    'n' in
    carryOverCells({
      oldRing: area,
      newRing: area,
      oldCells: [{ id: 'a', ring: area, lines: antigas }],
      newCells: [{ id: 'n', ring: area, lines: novas }],
      manual: { a: 'b1' },
    }).manual
  const deitada = (y, x0 = 0, x1 = 200) => [em(x0, y), em(x1, y)]
  test('CARRY_LEAD_M: herda-se com mais de 1 m além de metade das linhas', () => {
    const com = (m) => herdaLinhas([deitada(0)], [deitada(0), deitada(500, 0, m)])
    expect(com(197)).toBe(true)
    expect(com(199)).toBe(false)
  })
  test('LONE_LINE_HALF_M: uma linha só vale 1 m para cada lado', () => {
    expect(herdaLinhas([deitada(0)], [deitada(0.95)])).toBe(true)
    expect(herdaLinhas([deitada(0)], [deitada(1.05)])).toBe(false)
  })
  test('SAME_ROW_GAP_M: linhas a mais de 0,5 m são duas, com o espaçamento delas', () => {
    // a 0,48 m são a mesma: vale 1 m para cada lado; a 0,52, metade disso
    expect(herdaLinhas([deitada(0), deitada(0.48)], [deitada(-0.8)])).toBe(true)
    expect(herdaLinhas([deitada(0), deitada(0.52)], [deitada(-0.8)])).toBe(false)
  })
  test('PARALLEL_COS: até 2,56° duas linhas contam como paralelas', () => {
    const com = (graus) => {
      const r = (graus * Math.PI) / 180
      const outra = [em(0, 20), em(200 * Math.cos(r), 20 + 200 * Math.sin(r))]
      return herdaLinhas([deitada(0), outra], [deitada(5)])
    }
    expect(com(2.5)).toBe(true)
    expect(com(2.62)).toBe(false)
  })
  // 180 m das linhas novas vêm do voo antigo, 120 m são novos, e as outras,
  // através, só contam se não for uma segunda grelha
  const antigas = [0, 20, 40, 60, 80, 100, 120].map((y) => deitada(y))
  const comOutra = (m, graus) => {
    const r = (graus * Math.PI) / 180
    const outra = [em(50, 0), em(50 + m * Math.cos(r), m * Math.sin(r))]
    return herdaLinhas(antigas, [deitada(40, 0, 180), deitada(500, 0, 120), outra])
  }
  test('TWO_GRIDS_FRACTION: com um quarto das linhas através, há duas grelhas', () => {
    expect(comOutra(99, 90)).toBe(true)
    expect(comOutra(101, 90)).toBe(false)
  })
  test('SAME_GRID_COS: a mais de 45°, as linhas são de outra grelha', () => {
    expect(comOutra(110, 44)).toBe(true)
    expect(comOutra(110, 46)).toBe(false)
  })
  test('GAP_TEXT_MIN_M2: abaixo de 50 m² só se diz se não houver mais nada', () => {
    expect(gapText({ backM2: 49, takenM2: 1000 }).kind).toBe('taken')
    expect(gapText({ backM2: 50, takenM2: 1000 }).kind).toBe('both')
    expect(gapText({ backM2: 49, takenM2: 0 }).kind).toBe('back')
  })
})

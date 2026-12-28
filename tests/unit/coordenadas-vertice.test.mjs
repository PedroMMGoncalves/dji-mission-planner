/**
 * Coordenadas escritas e copiadas de um vertice (#274, src/mission/coordinates.js):
 * PT-TM06 e graus, a ida e volta a menos de 1 cm, o que se recusa, o vertice pelo lado
 * que la chega e a lista para colar. E a caixa do vertice, que nao o tapa.
 *
 * O que NAO se verifica aqui: os campos, o mapa e a area de transferencia
 * (tests/e2e/cenarios/desenho-precisao.mjs).
 */
import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import {
  coordTexts,
  coordsTable,
  defaultSystem,
  linkProblem,
  previousOf,
  sideTexts,
  toCoords,
  typedNumber,
  typedPoint,
  typedSide,
} from '../../src/mission/coordinates.js'
import { rulerClick } from '../../src/hooks/useRuler.js'
import { pointAt, sideOf } from '../../src/mission/drawMeasure.js'
import { SAME_POINT_M } from '../../src/mission/limits/geometry.js'
import { DRAFT_SIDE_MAX_M } from '../../src/mission/limits/interface.js'
import {
  PT_TM06_LAT_DEG,
  PT_TM06_LON_DEG,
  TYPED_LAT_MAX_DEG,
} from '../../src/mission/limits/precision.js'
import { distanceM } from '../../src/mission/zones.js'
import { barPlace } from '../../src/utils/mapFit.js'

const O = [-8.2, 38.5]
const SISTEMAS = ['pttm06', 'wgs84']
const continente = fc.tuple(
  fc.double({ min: PT_TM06_LON_DEG[0] + 1e-6, max: PT_TM06_LON_DEG[1] - 1e-6, noNaN: true }),
  fc.double({ min: PT_TM06_LAT_DEG[0] + 1e-6, max: PT_TM06_LAT_DEG[1] - 1e-6, noNaN: true }),
)

describe('os sistemas', () => {
  test('a origem do PT-TM06 e (0, 0), e a escala e 1 no meridiano central', () => {
    const origem = [-8.13310833333333, 39.6682583333333]
    expect(coordTexts(origem, 'pttm06').map(Number).map(Math.abs)).toEqual([0, 0])
    // um grau de meridiano no GRS80 a 40 graus: 111 035 m
    const [, y0] = toCoords([origem[0], 39.5], 'pttm06')
    const [, y1] = toCoords([origem[0], 40.5], 'pttm06')
    expect(y1 - y0).toBeGreaterThan(111030)
    expect(y1 - y0).toBeLessThan(111040)
  })

  test('ida e volta pelo texto dos campos: menos de 1 cm em todo o continente', () => {
    for (const system of SISTEMAS)
      fc.assert(
        fc.property(continente, (p) => {
          const { point } = typedPoint(coordTexts(p, system), system)
          expect(distanceM(p, point)).toBeLessThan(0.01)
        }),
      )
  })

  test('por omissao, PT-TM06 no continente e graus fora dele (Acores, Badajoz)', () => {
    expect(defaultSystem()).toBe('pttm06')
    expect(defaultSystem(O)).toBe('pttm06')
    expect(defaultSystem([-25.67, 37.74])).toBe('wgs84')
    expect(defaultSystem([-3.7, 40.4])).toBe('wgs84')
    const [w, e] = PT_TM06_LON_DEG
    const [s, n] = PT_TM06_LAT_DEG
    for (const p of [
      [w, s],
      [e, n],
    ])
      expect(defaultSystem(p)).toBe('pttm06')
    for (const p of [
      [w - 0.01, s],
      [e + 0.01, n],
      [w, s - 0.01],
      [e, n + 0.01],
    ])
      expect(defaultSystem(p)).toBe('wgs84')
  })
})

describe('o que se escreve', () => {
  test('virgula ou ponto, espacos de milhar e o sinal de menos tipografico', () => {
    expect(['-87 654,32', '−87654.32', ' 12 ', '+.5', '7,'].map(typedNumber)).toEqual([
      -87654.32, -87654.32, 12, 0.5, 7,
    ])
    for (const mau of ['', '-', 'abc', '1.234,5', '1e5', '12-3']) expect(typedNumber(mau)).toBeNaN()
  })

  test('recusa o que nao e numero, os graus fora do mapa e o PT-TM06 fora do continente', () => {
    expect(typedPoint(['', '100'], 'pttm06')).toEqual({ error: 'number' })
    expect(typedPoint(['181', '0'], 'wgs84')).toEqual({ error: 'degrees' })
    expect(typedPoint(['0', String(TYPED_LAT_MAX_DEG + 0.1)], 'wgs84')).toEqual({
      error: 'degrees',
    })
    expect(typedPoint(['-180', String(-TYPED_LAT_MAX_DEG)], 'wgs84').point).toEqual([
      -180,
      -TYPED_LAT_MAX_DEG,
    ])
    // graus escritos com o PT-TM06 escolhido ficam perto da origem dele; um UTM nao
    expect(typedPoint(['500000', '4260000'], 'pttm06')).toEqual({ error: 'pttm06' })
    expect(typedPoint(['1e9', '0'], 'pttm06')).toEqual({ error: 'number' })
    expect(typedPoint(['999999999', '999999999'], 'pttm06')).toEqual({ error: 'pttm06' })
  })

  test('a coordenada em que nao se mexeu fica exacta, sem o arredondamento do campo', () => {
    const p = [-8.123456789, 38.987654321]
    const [x, y] = coordTexts(p, 'pttm06')
    const { point } = typedPoint([String(Number(x) + 10), y], 'pttm06', p)
    const [antes, depois] = [toCoords(p, 'pttm06'), toCoords(point, 'pttm06')]
    expect(Math.abs(depois[1] - antes[1])).toBeLessThan(1e-5)
    expect(depois[0] - antes[0]).toBeCloseTo(10, 1)
    expect(typedPoint(coordTexts(p, 'wgs84'), 'wgs84', p).point).toEqual(p)
  })

  test('em cima de um vizinho, ou a mais de um lado dele, nao serve', () => {
    const perto = pointAt(O, SAME_POINT_M - 0.01, 90)
    expect(linkProblem(perto, [pointAt(O, 200, 0), O])).toBe('same')
    expect(linkProblem(pointAt(O, SAME_POINT_M + 0.01, 90), [O])).toBeNull()
    expect(linkProblem(pointAt(O, DRAFT_SIDE_MAX_M + 10, 90), [O])).toBe('far')
    expect(linkProblem(pointAt(O, DRAFT_SIDE_MAX_M - 10, 90), [O])).toBeNull()
  })
})

describe('pelo lado que chega ao vertice', () => {
  const v = pointAt(O, 250.123, 37.456)
  test('a distancia ou o azimute escritos movem-no a partir do anterior', () => {
    expect(sideTexts(O, v)).toEqual(['250.12', '37.46'])
    const { point } = typedSide(['400', '37.46'], O, v)
    const lado = sideOf(O, point)
    expect(lado.m).toBeCloseTo(400, 6)
    // o azimute em que nao se mexeu e o do vertice, e nao o texto arredondado
    expect(lado.deg).toBeCloseTo(37.456, 6)
    const rodado = sideOf(O, typedSide(['250.12', ' 90 '], O, v).point)
    expect([rodado.m, rodado.deg]).toEqual([expect.closeTo(250.123, 6), expect.closeTo(90, 6)])
    expect(distanceM(typedSide(sideTexts(O, v), O, v).point, v)).toBeLessThan(1e-6)
  })

  test('quase a norte o azimute le-se 0.00, e nao 360.00', () => {
    expect(sideTexts(O, pointAt(O, 100, 359.999))[1]).toBe('0.00')
  })

  test('recusa um lado nulo, sem fim ou por escrever, e um azimute que nao ha', () => {
    for (const d of ['', '0', '-5', 'x', String(DRAFT_SIDE_MAX_M + 1)])
      expect(typedSide([d, '90'], O, v)).toEqual({ error: 'distance' })
    for (const a of ['', '360,5', '-1', 'x'])
      expect(typedSide(['100', a], O, v)).toEqual({ error: 'azimuth' })
  })

  test('o anterior do primeiro vertice e o ultimo', () => {
    expect([0, 1, 2].map((i) => previousOf(['a', 'b', 'c'], i))).toEqual(['c', 'a', 'b'])
  })
})

test('a lista para colar: titulos com o sistema e uma linha por vertice, com tabulacoes', () => {
  const anel = [O, pointAt(O, 100, 90), pointAt(O, 100, 180)]
  for (const system of SISTEMAS) {
    const linhas = coordsTable(anel, system, ['N', 'x', 'y']).split('\n')
    const epsg = system === 'pttm06' ? 'EPSG:3763' : 'EPSG:4326'
    expect(linhas[0]).toBe(`N\tx ${epsg}\ty ${epsg}`)
    expect(linhas).toHaveLength(4)
    linhas.slice(1).forEach((l, i) => {
      const [n, ...xy] = l.split('\t')
      expect(n).toBe(String(i + 1))
      expect(distanceM(typedPoint(xy, system).point, anel[i])).toBeLessThan(0.01)
    })
  }
})

describe('a barra em baixo no mapa', () => {
  const mapa = { x: 1000, y: 800 }
  const barra = { w: 500, h: 120 }
  const alto = (x, y, m = mapa) => barPlace(barra, m, { point: { x, y } }).bottom

  test('sobe para cima do vertice so quando o tapava', () => {
    expect(alto(500, 300)).toBe(68)
    expect(alto(100, 700)).toBe(68)
    expect(alto(500, 790)).toBe(68)
    // a 100 px do fundo: a barra acaba 24 px acima dele
    expect(alto(500, 700)).toBe(124)
    // num mapa baixo de mais nao ha sitio por cima
    expect(alto(500, 80, { x: 1000, y: 220 })).toBe(68)
  })

  test('sem sitio entre o vertice e a barra de cima fica em baixo, e o mapa sobe o que falta', () => {
    const o = { point: { x: 500, y: 700 } }
    const cimo = mapa.y - 124 - barra.h
    expect(barPlace(barra, mapa, { ...o, top: cimo })).toMatchObject({ bottom: 124, lift: 0 })
    // o vertice fica 24 px acima da barra: a 68 + a altura dela + 24 do fundo
    expect(barPlace(barra, mapa, { ...o, top: cimo + 1 })).toMatchObject({
      bottom: 68,
      lift: 68 + barra.h + 24 - 100,
    })
  })

  test('com a coluna da direita a chegar a altura dela, fica ao centro do que sobra', () => {
    const com = (bottom, o) => barPlace(barra, mapa, { column: { left: 700, bottom }, ...o })
    expect(com(612)).toEqual({ x: 500, bottom: 68, width: 1000, lift: 0 })
    expect(com(613)).toEqual({ x: 350, bottom: 68, width: 700, lift: 0 })
    // subida por causa do vertice, ja a encontra
    expect(com(600, { point: { x: 500, y: 700 } })).toEqual({
      x: 350,
      bottom: 124,
      width: 700,
      lift: 0,
    })
  })
})

test('a regua: dois pontos, e o terceiro clique comeca outra medida', () => {
  const p = pointAt(O, 100, 45)
  let m = rulerClick({ a: null, b: null }, O)
  expect(m).toEqual({ a: O, b: null })
  // o segundo clique de um duplo clique nao mede
  expect(rulerClick(m, O)).toEqual(m)
  m = rulerClick(m, p)
  expect(m).toEqual({ a: O, b: p })
  expect(rulerClick(m, O)).toEqual({ a: O, b: null })
})

describe('a nota das distâncias (draw.modelNote) diz o tamanho certo', () => {
  /** Uma distância escrita, medida pelas coordenadas PT-TM06 das pontas. */
  const pelasCoordenadas = (o, deg) => {
    const [a, b] = [o, pointAt(o, 1000, deg)].map((p) => toCoords(p, 'pttm06'))
    return Math.hypot(b[0] - a[0], b[1] - a[1])
  }

  test('1000 m para norte são 998 a 999 m, e para leste 1002 a 1003 m', () => {
    for (const lat of [37, 38, 39, 40, 41, 42])
      for (const lon of [-9.4, -8.13, -7, -6.3]) {
        for (const deg of [0, 180]) {
          expect(pelasCoordenadas([lon, lat], deg)).toBeGreaterThan(998)
          expect(pelasCoordenadas([lon, lat], deg)).toBeLessThan(999.2)
        }
        for (const deg of [90, 270]) {
          expect(pelasCoordenadas([lon, lat], deg)).toBeGreaterThan(1002)
          expect(pelasCoordenadas([lon, lat], deg)).toBeLessThan(1003)
        }
      }
  })
})

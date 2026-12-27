/**
 * O rectângulo pela linha de base e a profundidade (#280): a âncora que sai dos dois
 * pontos e do lado, e a ida e volta com `anchorArea`, que é quem depois faz a área.
 */
import * as fc from 'fast-check'
import * as turf from '@turf/turf'
import { describe, expect, test } from 'vitest'
import { anchorArea } from '../../src/utils/geo.js'
import { pointAt, sideOf, worstBase } from '../../src/mission/drawMeasure.js'
import {
  depthAt,
  pullOf,
  pulledRing,
  rectFromBaseline,
} from '../../src/mission/rectFromBaseline.js'

const A = [-9.14, 38.7]
const metros = (p, q) => turf.distance(p, q, { units: 'meters' })
const hectares = (ring) => turf.area(turf.polygon([[...ring, ring[0]]])) / 10000
/** A distância de `p` ao canto mais próximo do anel. */
const aoCanto = (p, ring) => Math.min(...ring.map((v) => metros(p, v)))
const LIVRE = { typed: { d: '' }, side: /** @type {1} */ (1) }

describe('a âncora de uma linha de base e de uma profundidade', () => {
  test('400 m a 90° e 300 m para cada lado: 12,00 ha, com as medidas escritas', () => {
    const b = pointAt(A, 400, 90)
    for (const [depth, rumo] of [
      [300, 180],
      [-300, 0],
    ]) {
      const rect = rectFromBaseline(A, b, depth)
      expect(rect).toMatchObject({ length: 400, width: 300, orientation: 90 })
      const { ring, cells } = anchorArea(rect)
      expect(cells).toBeNull()
      expect(hectares(ring).toFixed(2)).toBe('12.00')
      // os dois pontos são cantos, e os outros dois ficam a 300 m, para esse lado
      expect(aoCanto(A, ring)).toBeLessThan(0.01)
      expect(aoCanto(b, ring)).toBeLessThan(0.01)
      expect(aoCanto(pointAt(A, 300, rumo), ring)).toBeLessThan(0.02)
      expect(aoCanto(pointAt(b, 300, rumo), ring)).toBeLessThan(0.02)
      // e o centro, a meia profundidade do meio da linha de base
      const meio = pointAt(A, 200, 90)
      expect(metros(pointAt(meio, 150, rumo), rect.center)).toBeLessThan(0.02)
    }
  })

  test('a orientação é a do primeiro ponto para o segundo, de 0 a 360°', () => {
    for (const deg of [0, 37.4, 135, 270, 359.997]) {
      const { orientation, length } = rectFromBaseline(A, pointAt(A, 250, deg), 80)
      expect(Math.abs(((orientation - deg + 540) % 360) - 180)).toBeLessThan(0.01)
      expect(orientation).toBeGreaterThanOrEqual(0)
      expect(orientation).toBeLessThan(360)
      expect(length).toBeCloseTo(250, 1)
    }
  })

  test('ida e volta: os dois pontos ficam nos cantos, a 1 cm ou à fracção do lado maior', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -60, max: 65, noNaN: true }),
        fc.double({ min: 10, max: 6000, noNaN: true }),
        fc.double({ min: 0, max: 360, noNaN: true }),
        fc.double({ min: 10, max: 3000, noNaN: true }),
        fc.constantFrom(1, -1),
        (lat, m, deg, depth, side) => {
          const a = [-9.14, lat]
          const b = pointAt(a, m, deg)
          const rect = rectFromBaseline(a, b, side * depth)
          const { ring } = anchorArea(rect)
          const tol = Math.max(0.01, 5e-5 * Math.max(m, depth)) + 0.001
          expect(aoCanto(a, ring)).toBeLessThan(tol)
          expect(aoCanto(b, ring)).toBeLessThan(tol)
          expect(rect.width).toBeCloseTo(depth, 1)
          // o lado de lá fica do lado pedido, à profundidade pedida
          const { far } = pulledRing(a, b, side * depth)
          for (const p of far) expect(depthAt(a, b, p) * side).toBeCloseTo(depth, -1)
        },
      ),
      { numRuns: 200 },
    )
  })

  test('uma linha de base comprida: os cantos mandam mais do que os números redondos', () => {
    const b = pointAt(A, 8000, 90)
    const rect = rectFromBaseline(A, b, 500)
    const { ring } = anchorArea(rect)
    expect(rect.orientation).not.toBe(90)
    expect(aoCanto(A, ring)).toBeLessThan(0.41)
    expect(aoCanto(b, ring)).toBeLessThan(0.41)
  })
})

describe('puxar o rectângulo', () => {
  const b = pointAt(A, 400, 90)
  const vertices = [A, b]
  const sul = pointAt(pointAt(A, 100, 90), 120, 180)
  const norte = pointAt(pointAt(A, 300, 90), 70, 0)

  test('a profundidade é a distância à linha de base, com o sinal do lado', () => {
    expect(depthAt(A, b, sul)).toBeCloseTo(120, 0)
    expect(depthAt(A, b, norte)).toBeCloseTo(-70, 0)
    // para lá das pontas conta a recta, e não o ponto mais próximo
    expect(depthAt(A, b, pointAt(pointAt(A, 900, 90), 50, 180))).toBeCloseTo(50, 0)
  })

  test('até ao cursor, do lado dele', () => {
    const pull = pullOf({ vertices, cursor: norte, ...LIVRE })
    expect(pull).toMatchObject({ side: -1, lock: false, on: null })
    expect(pull.m).toBeCloseTo(70, 0)
  })

  test('escrita: o lado é o do cursor; sem ele, o último', () => {
    const typed = { d: '300' }
    expect(pullOf({ vertices, cursor: norte, typed, side: 1 })).toMatchObject({
      m: 300,
      side: -1,
      lock: true,
    })
    expect(pullOf({ vertices, cursor: null, typed, side: 1 })).toMatchObject({ m: 300, side: 1 })
    expect(pullOf({ vertices, cursor: null, typed, side: -1 })).toMatchObject({ m: 300, side: -1 })
  })

  test('preso a um vértice, o lado de lá passa por ele; o que se escreve manda mais', () => {
    const hit = { point: sul, kind: /** @type {'vertex'} */ ('vertex') }
    const pull = pullOf({ vertices, cursor: norte, ...LIVRE, hit })
    expect(pull).toMatchObject({ side: 1, on: 'vertex', point: sul })
    expect(pullOf({ vertices, cursor: norte, typed: { d: '50' }, side: 1, hit })).toMatchObject({
      m: 50,
      side: -1,
      on: null,
    })
  })

  test('sem cursor nem número, em cima da linha ou com um número que não serve: nada', () => {
    expect(pullOf({ vertices, cursor: null, ...LIVRE })).toBeNull()
    expect(pullOf({ vertices, cursor: A, ...LIVRE })).toBeNull()
    expect(pullOf({ vertices, cursor: sul, typed: { d: '0' }, side: 1 })).toBeNull()
  })

  test('a base de que se avisa é a do canto pior', () => {
    const base = { point: A, reachM: 200 }
    const { far } = pulledRing(A, b, 100)
    const pior = worstBase(far, [base])
    expect(pior.beyond).toBe(true)
    expect(pior.m).toBeCloseTo(sideOf(A, pointAt(b, 100, 180)).m, 0)
    expect(worstBase([A, sul], [base])).toMatchObject({ beyond: false })
    expect(worstBase(far, [])).toBeNull()
  })
})

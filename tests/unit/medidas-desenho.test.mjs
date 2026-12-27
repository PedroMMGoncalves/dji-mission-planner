/**
 * Medidas de um desenho por acabar (#274, src/mission/drawMeasure.js): o vértice
 * seguinte a partir do cursor, do que se escreveu e dos ângulos de 45°, os
 * totais e a distância às bases.
 */
import * as turf from '@turf/turf'
import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import {
  NO_ENTRY,
  azimuthText,
  canPlace,
  draftShapeOf,
  draftSides,
  draftTotals,
  eraseTyped,
  hasTyped,
  nearestBase,
  nextVertex,
  pointAt,
  radiusOf,
  setTyped,
  shapeTotals,
  sideOf,
  sightReachM,
  typedRadius,
  typedValue,
} from '../../src/mission/drawMeasure.js'
import { ZONE_RADIUS_LIMITS_M } from '../../src/mission/limits/zones.js'
import { ZONE_SHAPES } from '../../src/mission/zones.js'
import { flightRadiusFor } from '../../src/mission/takeoffZones.js'

const O = [-8.2, 38.5]
/** Diferença entre dois azimutes, com a volta dos 360°. */
const volta = (a, b) => Math.abs(((a - b + 540) % 360) - 180)
/** Preso a um vertice existente, `hit`. */
const preso = (o) =>
  nextVertex({ cursor: [-8.1, 38.6], hit: { point: [-8.15, 38.55], kind: 'vertex' }, ...o })
const escreve = (vertices, d, a) => nextVertex({ vertices, cursor: null, typed: { d, a } })

describe('comprimento e azimute de um lado', () => {
  test('os quatro pontos cardeais, no sentido dos ponteiros a partir do norte', () => {
    for (const deg of [0, 90, 180, 270]) {
      const s = sideOf(O, pointAt(O, 250, deg))
      expect(s.m).toBeCloseTo(250, 5)
      expect(volta(s.deg, deg)).toBeLessThan(1e-6)
    }
    expect(sideOf(O, [O[0], O[1] + 0.01]).m).toBeCloseTo(1111.95, 1)
  })

  test('ida e volta: o que se escreve é o que se mede, de 0,5 m a 100 km', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.5, max: 100000, noNaN: true }),
        fc.double({ min: 0, max: 359.999, noNaN: true }),
        (m, deg) => {
          const s = sideOf(O, pointAt(O, m, deg))
          expect(Math.abs(s.m - m)).toBeLessThan(1e-3)
          expect(volta(s.deg, deg)).toBeLessThan(0.001)
        },
      ),
    )
  })

  test('o azimute escreve-se com uma casa, sem 360.0', () => {
    expect([0, 90, 359.94, 359.97, 360].map(azimuthText)).toEqual([
      '0.0',
      '90.0',
      '359.9',
      '0.0',
      '0.0',
    ])
  })
})

describe('o que se escreve', () => {
  test('vírgula ou ponto; vazio é null e o que não serve é NaN', () => {
    expect(typedValue('d', '12,5')).toBe(12.5)
    expect(typedValue('d', '12.5')).toBe(12.5)
    expect(typedValue('d', '400.')).toBe(400)
    expect(typedValue('d', ',5')).toBe(0.5)
    expect(typedValue('d', '')).toBeNull()
    expect(typedValue('a', '')).toBeNull()
    for (const t of ['0', ',', '1,2,3', 'abc']) expect(typedValue('d', t)).toBeNaN()
  })

  test('DRAFT_SIDE_MAX_M: até 100 km; o azimute de 0 a 360°, e 360 é 0', () => {
    expect(typedValue('d', '100000')).toBe(100000)
    expect(typedValue('d', '100000,1')).toBeNaN()
    expect(typedValue('a', '0')).toBe(0)
    expect(typedValue('a', '360')).toBe(0)
    expect(typedValue('a', '360,1')).toBeNaN()
  })

  test('o campo fica só com algarismos e um separador, e passa a activo', () => {
    const e = setTyped(NO_ENTRY, 'a', '4x5,2.7 m')
    expect(e).toEqual({ typed: { d: '', a: '45,27' }, field: 'a' })
    expect(setTyped(e, 'd', '10').typed).toEqual({ d: '10', a: '45,27' })
    expect([hasTyped(NO_ENTRY), hasTyped(e)]).toEqual([false, true])
  })

  test('apagar: o campo activo, depois o outro, e null sem nada escrito', () => {
    let e = { typed: { d: '40', a: '9' }, field: 'a' }
    const passos = []
    while ((e = eraseTyped(e))) passos.push(`${e.typed.d}|${e.typed.a}|${e.field}`)
    expect(passos).toEqual(['40||a', '4||d', '||d'])
    expect(eraseTyped({ typed: { d: '', a: '12' }, field: 'd' })).toEqual({
      typed: { d: '', a: '1' },
      field: 'a',
    })
  })
})

describe('o vértice seguinte', () => {
  const cursor = pointAt(O, 200, 30)

  test('o primeiro é o cursor; sem ele não há', () => {
    expect(nextVertex({ vertices: [], cursor })).toMatchObject({ point: cursor, m: null })
    expect(canPlace(nextVertex({ vertices: [], cursor }))).toBe(true)
    expect(nextVertex({ vertices: [], cursor: null })).toBeNull()
  })

  test('sem nada escrito é o próprio cursor', () => {
    const n = nextVertex({ vertices: [O], cursor })
    expect(n.point).toBe(cursor)
    expect(n.m).toBeCloseTo(200, 5)
    expect(n).toMatchObject({ lockD: false, lockA: false, snapped: false })
  })

  test('a distância escrita fica e o rato só dá a direcção; e ao contrário', () => {
    const d = nextVertex({ vertices: [O], cursor, typed: { d: '400', a: '' } })
    expect(sideOf(O, d.point).m).toBeCloseTo(400, 5)
    expect(sideOf(O, d.point).deg).toBeCloseTo(30, 5)
    expect(d).toMatchObject({ lockD: true, lockA: false })
    const a = nextVertex({ vertices: [O], cursor, typed: { d: '', a: '90' } })
    expect(a.m).toBeCloseTo(200, 5)
    expect(a.deg).toBe(90)
    expect(a).toMatchObject({ lockD: false, lockA: true })
  })

  test('sem direcção (sem rato, ou o rato no último vértice) ou com um valor que não serve', () => {
    for (const c of [null, O]) {
      expect(nextVertex({ vertices: [O], cursor: c })).toBeNull()
      expect(nextVertex({ vertices: [O], cursor: c, typed: { d: '400', a: '' } })).toBeNull()
      expect(nextVertex({ vertices: [O], cursor: c, typed: { d: '', a: '90' } })).toBeNull()
      expect(nextVertex({ vertices: [O], cursor: c, typed: { d: '400', a: '90' } })).not.toBeNull()
    }
    expect(nextVertex({ vertices: [O], cursor, typed: { d: '0', a: '' } })).toBeNull()
    expect(nextVertex({ vertices: [O], cursor, typed: { d: '', a: '400' } })).toBeNull()
  })

  test('SAME_POINT_M: a menos de 0,5 m do anterior não se põe', () => {
    expect(canPlace(escreve([O], '0,49', '0'))).toBe(false)
    expect(canPlace(escreve([O], '0,5', '0'))).toBe(true)
    expect(canPlace(null)).toBe(false)
  })

  test('400 m a 90°, 300 m a 180° e 400 m a 270° dão um rectângulo de 12,00 ha', () => {
    const v = [O]
    for (const [d, a] of [
      ['400', '90'],
      ['300', '180'],
      ['400', '270'],
    ])
      v.push(escreve(v, d, a).point)
    const { areaM2, lengthM } = draftTotals(v, true)
    expect(areaM2 / 10000).toBeCloseTo(12, 2)
    expect(lengthM).toBeCloseTo(1400, 1)
    // o lado que o fecha
    expect(sideOf(v[3], v[0]).m).toBeCloseTo(300, 1)
    expect(volta(sideOf(v[3], v[0]).deg, 0)).toBeLessThan(0.05)
  })
})

describe('ângulos de 45°', () => {
  const preso = (vertices, cursor, typed) => nextVertex({ vertices, cursor, typed, snap: true })

  test('DRAFT_SNAP_DEG: o primeiro lado fica num múltiplo de 45° a contar do norte', () => {
    for (const [deg, para] of [
      [2, 0],
      [22, 0],
      [23, 45],
      [100, 90],
      [350, 0],
    ]) {
      const n = preso([O], pointAt(O, 200, deg))
      expect(volta(n.deg, para)).toBeLessThan(1e-6)
      expect(n.snapped).toBe(true)
      // o comprimento é a projecção do cursor no lado
      expect(n.m).toBeCloseTo(200 * Math.cos(((deg - para) * Math.PI) / 180), 5)
      expect(volta(sideOf(O, n.point).deg, para)).toBeLessThan(1e-6)
    }
  })

  test('os seguintes contam do lado anterior', () => {
    const b = pointAt(O, 300, 20)
    const n = preso([O, b], pointAt(b, 150, 105))
    expect(volta(n.deg, 110)).toBeLessThan(0.01)
    const volta180 = preso([O, b], pointAt(b, 150, 198))
    expect(volta(volta180.deg, 200)).toBeLessThan(0.01)
  })

  test('com a distância escrita fica essa; o azimute escrito manda no ângulo', () => {
    const d = preso([O], pointAt(O, 200, 80), { d: '55', a: '' })
    expect(d.m).toBe(55)
    expect(volta(d.deg, 90)).toBeLessThan(1e-6)
    const a = preso([O], pointAt(O, 200, 80), { d: '', a: '77' })
    expect(a).toMatchObject({ deg: 77, snapped: false, lockA: true })
  })
})

describe('lados e totais', () => {
  const v = [O, pointAt(O, 100, 0), pointAt(pointAt(O, 100, 0), 50, 90)]

  test('um rótulo por lado, a meio dele', () => {
    const lados = draftSides(v)
    expect(lados.map((s) => Math.round(s.m))).toEqual([100, 50])
    expect(sideOf(O, lados[0].mid).m).toBeCloseTo(50, 3)
    expect(draftSides([O])).toEqual([])
  })

  test('uma linha não fecha nem tem área; um polígono, a partir de três pontos', () => {
    expect(draftTotals(v, false)).toEqual({ lengthM: expect.closeTo(150, 3), areaM2: null })
    expect(draftTotals(v.slice(0, 2), true)).toEqual({
      lengthM: expect.closeTo(100, 3),
      areaM2: null,
    })
    const t = draftTotals(v, true)
    expect(t.lengthM).toBeCloseTo(150 + Math.hypot(100, 50), 2)
    expect(t.areaM2).toBeCloseTo(2500, 0)
    expect(t.areaM2).toBeCloseTo(turf.area(turf.polygon([[...v, O]])), 6)
  })
})

describe('alcance visual das bases', () => {
  test('o alcance é o da aeronave menos a zona, como flightRadiusFor mas sem o mínimo', () => {
    expect(sightReachM(500, 100)).toBe(flightRadiusFor(500, 100))
    expect(sightReachM(500, 100)).toBe(400)
    // com pouco alcance, o mínimo de 150 m daria por visível o que não se vê
    expect(sightReachM(200, 100)).toBe(100)
    expect(sightReachM(80, 100)).toBe(0)
    expect(sightReachM(null, 100)).toBeNull()
  })

  const base = (label, dist, reachM) => ({ label, point: pointAt(O, dist, 200), reachM })

  test('OUT_OF_SIGHT_TOL_M: fora do alcance com mais de 1 m a mais', () => {
    expect(nearestBase(O, [base('A', 400.9, 400)])).toMatchObject({ beyond: false })
    expect(nearestBase(O, [base('A', 401.1, 400)])).toMatchObject({ beyond: true })
    // sem alcance conhecido não se diz que está fora
    expect(nearestBase(O, [base('A', 9000, null)])).toMatchObject({ beyond: false })
    expect(nearestBase(O, [])).toBeNull()
  })

  test('a mais próxima; se essa não alcança e outra sim, a que alcança', () => {
    const perto = base('A', 300, 400)
    const longe = base('B', 350, 400)
    expect(nearestBase(O, [longe, perto]).base.label).toBe('A')
    expect(nearestBase(O, [{ ...perto, reachM: 200 }, longe])).toMatchObject({
      base: { label: 'B' },
      beyond: false,
    })
    expect(
      nearestBase(O, [
        { ...perto, reachM: 200 },
        { ...longe, reachM: 200 },
      ]).base.label,
    ).toBe('A')
  })
})

describe('as medidas de uma zona (#274)', () => {
  const area = draftShapeOf('draw')
  const [polygon, circle, strip] = ZONE_SHAPES.map((s) => draftShapeOf('draw', s))
  const base = { cursor: null, typed: { d: '', a: '' }, radiusM: 25, widthM: 40 }
  const leste = pointAt(O, 500, 90)

  test('cada desenho tem a sua forma, sempre o mesmo objecto; os outros modos, nenhuma', () => {
    expect(polygon).toMatchObject({ closed: true, min: 3 })
    expect(strip).toMatchObject({ closed: false, min: 2, strip: true })
    expect(circle).toMatchObject({ min: 1, circle: true })
    // passar da área para uma zona em polígono é outro desenho
    expect(polygon).not.toBe(area)
    expect(draftShapeOf('draw', 'strip')).toBe(strip)
    expect(draftShapeOf('idle')).toBeNull()
  })

  test('ZONE_RADIUS_LIMITS_M: o raio escrito tem os limites do campo do cartão', () => {
    const [min, max] = ZONE_RADIUS_LIMITS_M
    expect(typedRadius('')).toBeNull()
    expect(typedRadius(String(min))).toBe(min)
    expect(typedRadius('12,5')).toBe(12.5)
    expect(typedRadius(String(max))).toBe(max)
    for (const mau of [min - 1, max + 1]) expect(typedRadius(String(mau))).toBeNaN()
  })

  test('o raio: o escrito, senão até ao cursor, senão o do campo', () => {
    const s = { ...base, vertices: [O] }
    expect(radiusOf(s)).toBe(25)
    expect(radiusOf({ ...s, cursor: leste })).toBeCloseTo(500, 3)
    expect(radiusOf({ ...s, cursor: leste, typed: { d: '60', a: '' } })).toBe(60)
    expect(radiusOf({ ...s, cursor: leste, typed: { d: '1', a: '' } })).toBeNull()
  })

  test('círculo: o perímetro e a área são os dele, e nenhum com um raio que não serve', () => {
    const t = shapeTotals({ ...base, shape: circle, vertices: [O], radiusM: 100 }, leste)
    // o polígono de 32 lados por fora do círculo: mais 0,3 %
    expect(t.lengthM / (2 * Math.PI * 100)).toBeCloseTo(1.003, 2)
    expect(t.areaM2 / (Math.PI * 100 ** 2)).toBeCloseTo(1.003, 2)
    expect(shapeTotals({ ...base, shape: circle, vertices: [O], radiusM: null })).toBeNull()
  })

  test('faixa: o comprimento da linha e a área que ocupa, com as pontas redondas', () => {
    const s = { ...base, shape: strip, vertices: [O] }
    expect(shapeTotals(s)).toEqual({ lengthM: 0, areaM2: null })
    const t = shapeTotals(s, leste)
    expect(t.lengthM).toBeCloseTo(500, 3)
    expect(t.areaM2 / (500 * 40 + Math.PI * 20 ** 2)).toBeCloseTo(1, 2)
    // uma linha que se fecha sobre si própria não dá faixa nenhuma
    const volta4 = [O, leste, pointAt(leste, 500, 180), pointAt(O, 500, 180), O]
    expect(shapeTotals({ ...s, vertices: volta4 }).areaM2).toBeNull()
  })

  test('polígono: até ao vértice seguinte, como a área', () => {
    const v = [O, leste]
    const next = pointAt(leste, 100, 180)
    const t = shapeTotals({ ...base, shape: polygon, vertices: v }, next)
    expect(t).toEqual(draftTotals([...v, next], true))
  })
})

describe('preso a um vertice ou lado existente', () => {
  test('o vertice seguinte, ou o primeiro, fica la, com as medidas do lado', () => {
    expect(preso({ vertices: [] })).toMatchObject({ point: [-8.15, 38.55], on: 'vertex', m: null })
    const next = preso({ vertices: [O] })
    expect(next).toMatchObject({ point: [-8.15, 38.55], on: 'vertex', lockD: false })
    expect(next.m).toBeCloseTo(sideOf(O, [-8.15, 38.55]).m, 6)
  })

  test('o que esta escrito e os 45 graus mandam mais, e sem cursor nao ha prisao', () => {
    for (const o of [{ typed: { d: '100', a: '' } }, { typed: { d: '', a: '90' } }, { snap: true }])
      expect(preso({ vertices: [O], ...o })).toMatchObject({ on: null })
    expect(preso({ vertices: [O], typed: { d: '100', a: '' } }).m).toBe(100)
    expect(preso({ vertices: [O], cursor: null })).toBeNull()
    expect(preso({ vertices: [], cursor: null })).toBeNull()
  })
})

/**
 * Zonas de exclusao desenhadas e editadas no mapa (#274, src/mission/zones.js):
 * as tres formas, o que uma zona tem de cumprir e o alinhamento das marcas
 * «nao sobrevoar» com os buracos.
 *
 * O que NAO se verifica aqui: os cliques, o teclado e o desenho no mapa
 * (tests/e2e/cenarios/zonas-desenhadas.mjs).
 */
import * as fc from 'fast-check'
import * as turf from '@turf/turf'
import { describe, expect, test } from 'vitest'
import { ZONE_MITRE_MAX, ZONE_TOUCH_M } from '../../src/mission/limits/precision.js'
import {
  ZONE_CIRCLE_VERTICES,
  ZONE_INSET_M,
  ZONE_MIN_AREA_M2,
} from '../../src/mission/limits/zones.js'
import { noFlyPlan } from '../../src/mission/noFly.js'
import {
  circleRing,
  distanceM,
  drawInside,
  editProblem,
  fitZone,
  makeZones,
  marksAfterAdd,
  marksAfterDelete,
  numbered,
  offsetPoint,
  stripRing,
  withMark,
  zoneLeftOut,
  zoneProblems,
} from '../../src/mission/zones.js'
import { ringToPolygon, validateRing } from '../../src/utils/geo.js'
import { em, paraM, rect } from '../lib/limiares.mjs'

const AREA = rect(0, 0, 1000, 800)
const Z1 = rect(100, 100, 100, 100)
const Z2 = rect(400, 100, 100, 100)
const areaM2 = (r) => turf.area(ringToPolygon(r))
const contem = (r, p) => turf.booleanPointInPolygon(p, ringToPolygon(r))
const desenhar = (shape, points, mais = {}) =>
  makeZones({ shape, points, radiusM: 50, widthM: 30, ring: AREA, holes: [], ...mais })
const erro = (res) => res.error?.code

describe('as formas', () => {
  test('o circulo fica por fora do pedido: nenhum ponto do circulo sai da zona', () => {
    const c = em(500, 400)
    const r = circleRing(c, 100)
    expect(r).toHaveLength(ZONE_CIRCLE_VERTICES)
    for (let a = 0; a < 360; a += 1) {
      const p = offsetPoint(
        c,
        99.9 * Math.sin((a * Math.PI) / 180),
        99.9 * Math.cos((a * Math.PI) / 180),
      )
      expect(contem(r, p)).toBe(true)
    }
    for (const v of r) expect(distanceM(c, v)).toBeLessThan(100.6)
  })

  test('a faixa contem a linha alargada de metade da largura, pontas incluidas', () => {
    const r = stripRing([em(100, 100), em(500, 100), em(500, 400)], 30)
    for (const [x, y] of [
      [100, 114.9],
      [300, 85.1],
      [514.9, 300],
      [500, 414.9],
      [85.1, 100],
    ])
      expect(contem(r, em(x, y)), `${x},${y}`).toBe(true)
    expect(contem(r, em(300, 116))).toBe(false)
  })

  test('uma faixa que se fecha sobre si propria nao serve, nem uma de um so ponto', () => {
    const volta = [em(100, 100), em(400, 100), em(400, 400), em(100, 400), em(100, 100)]
    expect(stripRing(volta, 20)).toBeNull()
    expect(erro(desenhar('strip', volta))).toBe('loop')
  })
})

describe('desenhar uma zona', () => {
  test('dentro da area fica tal como se desenhou', () => {
    expect(desenhar('polygon', Z1)).toEqual({ rings: [Z1], clipped: false })
    expect(desenhar('circle', [em(500, 400)])).toMatchObject({ clipped: false })
    const { rings } = desenhar('strip', [em(100, 400), em(900, 400)])
    expect(rings).toHaveLength(1)
  })

  test('os vertices repetidos do duplo clique saem, e com poucos nao ha zona', () => {
    const [a, b, c] = Z1
    expect(desenhar('polygon', [a, b, c, [...c]]).rings).toEqual([[a, b, c]])
    expect(erro(desenhar('polygon', [a, b, [...b]]))).toBe('few-polygon')
    expect(erro(desenhar('strip', [a, [...a]]))).toBe('few-strip')
    expect(erro(desenhar('circle', []))).toBe('few-circle')
  })

  test('um poligono a sair da area, ou fora dela, fica inteiro, a parte', () => {
    for (const z of [rect(-50, 100, 200, 100), rect(-300, 100, 200, 100)])
      expect(desenhar('polygon', z)).toEqual({ rings: [], outside: [z], clipped: false })
    // encostado ao contorno por fora: nao tem de lhe fugir
    const colado = rect(-200, 100, 200, 100)
    expect(desenhar('polygon', colado).outside).toEqual([colado])
  })

  test('um poligono encostado ao contorno recua meio metro para dentro de si, e so ai', () => {
    // no canto da area (a prisao a vertices), com dois lados em cima dos dela
    const res = desenhar('polygon', rect(0, 0, 200, 100))
    expect(res).toMatchObject({ clipped: false, inset: true })
    const [r] = res.rings
    const esperado = [
      [ZONE_INSET_M, ZONE_INSET_M],
      [200 - ZONE_INSET_M, ZONE_INSET_M],
      [200, 100],
      [ZONE_INSET_M, 100 - ZONE_INSET_M],
    ]
    r.forEach((p, i) => esperado[i].forEach((v, e) => expect(paraM(p)[e]).toBeCloseTo(v, 2)))
    expect(validateRing(AREA, [r]).valid).toBe(true)
    // desenhado ao contrario da o mesmo
    const volta = desenhar('polygon', rect(0, 0, 200, 100).reverse()).rings[0].reverse()
    volta.forEach((p, i) => expect(distanceM(p, r[i])).toBeLessThan(1e-6))
    // dentro, nada muda; e um a mais de ZONE_TOUCH_M do contorno fica onde esta
    const perto = rect(ZONE_TOUCH_M + 0.01, 100, 200, 100)
    expect(desenhar('polygon', perto)).toEqual({ rings: [perto], clipped: false })
    expect(desenhar('polygon', rect(ZONE_TOUCH_M - 0.01, 100, 200, 100)).inset).toBe(true)
  })

  test('a meio de um lado comprido tambem encosta: o lado e direito em graus', () => {
    const grande = rect(0, 0, 20000, 8000)
    const { rings, inset } = desenhar('polygon', rect(9000, 0, 500, 300), { ring: grande })
    expect(inset).toBe(true)
    expect(validateRing(grande, rings).valid).toBe(true)
  })

  test('num canto agudo o recuo tem um limite, e uma edicao so recua o vertice mexido', () => {
    const agudo = [em(0, 400), em(300, 401), em(300, 399)]
    const ctx = { ring: AREA, others: [] }
    const { ring: r } = drawInside(agudo, ctx)
    expect(distanceM(agudo[0], r[0])).toBeCloseTo(ZONE_MITRE_MAX * ZONE_INSET_M, 2)
    const encostada = rect(0, 100, 200, 100)
    const um = drawInside(encostada, ctx, 0)
    expect(um.moved).toBe(true)
    expect(um.ring.slice(1)).toEqual(encostada.slice(1))
    expect(drawInside(encostada, ctx, 1)).toEqual({ ring: encostada, moved: false })
    // dois vertices no mesmo sitio nao dao direccao: a conta nao rebenta
    const repetido = [em(0, 100), em(0, 100), em(200, 100), em(200, 200)]
    expect(drawInside(repetido, ctx).ring.flat().every(Number.isFinite)).toBe(true)
  })

  test('os vertices todos dentro e um lado por fora, numa area concava', () => {
    const emU = [em(0, 0), em(1000, 0), em(1000, 800), em(600, 800), em(600, 200), em(400, 200)]
    emU.push(em(400, 800), em(0, 800))
    const z = [em(200, 600), em(800, 600), em(800, 700), em(200, 700)]
    expect(desenhar('polygon', z, { ring: emU }).outside).toEqual([z])
    // e uma faixa «nao levantar» que a atravessa da duas zonas, nenhuma perdida
    const [inteira] = desenhar('strip', [em(-50, 600), em(1050, 600)], { ring: emU }).outside
    const faixa = fitZone(inteira, { ring: emU, others: [] })
    expect(faixa.clipped).toBe(true)
    expect(faixa.rings).toHaveLength(2)
    expect(validateRing(emU, faixa.rings).valid).toBe(true)
  })

  test('um laco e uma zona sem area sao recusados', () => {
    const [a, b, c, d] = Z1
    expect(erro(desenhar('polygon', [a, c, b, d]))).toBe('cross')
    expect(erro(desenhar('polygon', rect(100, 100, 0.9, 0.9)))).toBe('small')
    expect(ZONE_MIN_AREA_M2).toBe(1)
    expect(desenhar('polygon', rect(100, 100, 1.1, 1.1)).rings).toHaveLength(1)
  })

  test('um circulo ou uma faixa a sair da area ficam inteiros; «nao levantar», cortam-se', () => {
    const zonas = [
      desenhar('circle', [em(0, 400)]),
      desenhar('strip', [em(500, -100), em(500, 900)]),
    ].map((r) => {
      expect([r.rings, r.outside.length, r.clipped]).toEqual([[], 1, false])
      return r.outside[0]
    })
    const cortadas = zonas.map((z) => fitZone(z, { ring: AREA, others: [] }))
    for (const res of cortadas) {
      expect(res.clipped).toBe(true)
      expect(res.rings).toHaveLength(1)
      expect(validateRing(AREA, res.rings).valid).toBe(true)
      const borda = turf.polygonToLine(ringToPolygon(AREA))
      const ds = res.rings[0].map((p) => turf.pointToLineDistance(p, borda, { units: 'meters' }))
      expect(Math.min(...ds)).toBeCloseTo(ZONE_INSET_M, 1)
    }
    expect(areaM2(cortadas[0].rings[0]) / (Math.PI * 50 ** 2)).toBeCloseTo(0.5, 1)
  })

  test('«nao levantar» fora da area, ou so a rocar nela: recusada; por cima dela toda, sempre', () => {
    const corta = (x) => fitZone(circleRing(em(x, 400), 50), { ring: AREA, others: [] })
    expect(erro(corta(-200))).toBe('outside')
    expect(erro(corta(-49.9))).toBe('outside')
    expect(erro(desenhar('circle', [em(500, 400)], { radiusM: 900 }))).toBe('covers')
  })

  test('uma zona que toque, cruze ou contenha outra e recusada, com o numero dela', () => {
    const holes = [Z1, Z2]
    const recusa = (r) => desenhar('polygon', r, { holes }).error
    expect(recusa(rect(450, 150, 100, 100))).toEqual({ code: 'overlap', n: 2 })
    // encostada a um lado da Z2 (a prisao aos lados): recua, e nao se tocam
    const ao_lado = desenhar('polygon', rect(500, 100, 50, 100), { holes })
    expect(ao_lado.inset).toBe(true)
    expect(validateRing(AREA, [...holes, ...ao_lado.rings]).valid).toBe(true)
    expect(recusa(rect(50, 50, 200, 200))).toEqual({ code: 'overlap', n: 1 })
    expect(recusa(rect(120, 120, 20, 20))).toEqual({ code: 'overlap', n: 1 })
    // tambem uma a sair da area, ou fora dela
    expect(recusa([em(-50, 150), em(150, 150), em(-50, 160)])).toEqual({ code: 'overlap', n: 1 })
    const cortada = desenhar('strip', [em(150, -50), em(150, 150)], { holes })
    expect(cortada.error).toEqual({ code: 'overlap', n: 1 })
    expect(desenhar('polygon', rect(250, 100, 100, 100), { holes }).rings).toHaveLength(1)
  })

  test('nas outras partes de um ficheiro usadas como celulas tambem ha zonas', () => {
    const outra = rect(2000, 0, 500, 500)
    const zona = rect(2100, 100, 100, 100)
    expect(desenhar('polygon', zona).outside).toEqual([zona])
    expect(desenhar('polygon', zona, { cells: [AREA, outra] }).rings).toEqual([zona])
    // as celulas de uma grelha estao dentro da area: uma zona passa de uma para a outra
    const grelha = [rect(0, 0, 500, 800), rect(500, 0, 500, 800)]
    expect(desenhar('polygon', rect(450, 300, 100, 100), { cells: grelha }).rings).toHaveLength(1)
  })

  test('uma faixa a nao sobrevoar cortada pela area parte-a mesmo: nao fica passagem', () => {
    const { outside } = desenhar('strip', [em(500, -100), em(500, 900)])
    const plano = noFlyPlan(AREA, [], { outsideZones: outside, noFlyMarginM: 1 }, 0)
    expect(plano.lostHa).toBeGreaterThan(30)
    expect(turf.booleanIntersects(ringToPolygon(plano.ring), ringToPolygon(outside[0]))).toBe(false)
  })
})

describe('editar uma zona', () => {
  const ctx = { ring: AREA, others: numbered([Z1, Z2], 0) }
  test('o que a edicao estraga', () => {
    const com = (i, p) => Z1.map((v, k) => (k === i ? p : v))
    expect(editProblem(Z1, com(0, em(80, 80)), ctx)).toBeNull()
    expect(editProblem(Z1, com(0, em(-10, 80)), ctx)).toEqual({ code: 'partly' })
    expect(editProblem(Z1, com(1, em(450, 150)), ctx)).toEqual({ code: 'overlap', n: 2 })
    expect(editProblem(Z1, com(0, em(300, 190)), ctx)).toEqual({ code: 'cross' })
  })

  test('um problema que ja la estava nao impede de acertar a zona', () => {
    const encostada = rect(0, 300, 100, 100)
    const menos = encostada.map((v, k) => (k === 0 ? em(20, 300) : v))
    expect(zoneProblems(encostada, ctx)).toEqual([{ code: 'partly' }])
    expect(editProblem(encostada, menos, ctx)).toBeNull()
  })

  test('a area que deixa uma zona toda de fora diz qual', () => {
    const metade = rect(300, 0, 700, 800)
    expect(zoneLeftOut(AREA, metade, [Z2, Z1])).toBe(1)
    // atravessada por ele, ve-se no mapa (validateRing)
    expect(zoneLeftOut(AREA, rect(150, 0, 850, 800), [Z2, Z1])).toBe(-1)
    // e uma que ja estava fora (a de outra parte) nao conta
    expect(zoneLeftOut(AREA, metade, [rect(2000, 0, 10, 10)])).toBe(-1)
  })
})

describe('as marcas «nao sobrevoar» ficam com a sua zona', () => {
  test('marcar e desmarcar, com mais de dez zonas', () => {
    const holes = Array.from({ length: 12 }, (_, i) => rect(i * 60, 0, 30, 30))
    expect(withMark([9], holes, 10, true)).toEqual([9, 10])
    expect(withMark([9, 10], holes, 9, false)).toEqual([10])
    expect(withMark(undefined, holes, 2, true)).toEqual([2])
  })

  test('uma marca sem zona nao passa para a zona nova', () => {
    expect(marksAfterAdd([0, 3], [], 1, false)).toEqual([])
    expect(marksAfterAdd([1], [Z1, Z2], 2, true)).toEqual([1, 2, 3])
  })

  test('qualquer sequencia de criar, apagar e marcar', () => {
    const passo = fc.oneof(
      fc.record({ op: fc.constant('criar'), n: fc.integer({ min: 1, max: 3 }), nf: fc.boolean() }),
      fc.record({ op: fc.constant('apagar'), i: fc.nat(20) }),
      fc.record({ op: fc.constant('marcar'), i: fc.nat(20), nf: fc.boolean() }),
    )
    fc.assert(
      fc.property(fc.array(passo, { maxLength: 40 }), (passos) => {
        // cada zona e um anel com nome; a verdade e o conjunto de nomes marcados
        let holes = []
        let marks = []
        const verdade = new Set()
        let nome = 0
        for (const p of passos) {
          if (p.op === 'criar') {
            const novas = Array.from({ length: p.n }, () => [nome++])
            marks = marksAfterAdd(marks, holes, p.n, p.nf)
            if (p.nf) novas.forEach(([k]) => verdade.add(k))
            holes = [...holes, ...novas]
          } else if (holes.length) {
            const i = p.i % holes.length
            const [k] = holes[i]
            if (p.op === 'apagar') {
              marks = marksAfterDelete(marks, holes, i)
              holes = holes.filter((_, j) => j !== i)
              verdade.delete(k)
            } else {
              marks = withMark(marks, holes, i, p.nf)
              if (p.nf) verdade.add(k)
              else verdade.delete(k)
            }
          }
          expect(marks.map((m) => holes[m][0]).sort((a, b) => a - b)).toEqual(
            [...verdade].sort((a, b) => a - b),
          )
        }
      }),
    )
  })
})

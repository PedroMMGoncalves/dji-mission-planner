/**
 * Prender o cursor a vertices e lados existentes (#274, src/mission/vertexSnap.js): a
 * tolerancia em pixeis, o vertice antes do lado, e a que aneis se prende o que.
 *
 * O que NAO se verifica aqui: o rato, o Alt e a marca no mapa
 * (tests/e2e/cenarios/desenho-precisao.mjs).
 */
import { describe, expect, test } from 'vitest'
import { VERTEX_SNAP_PX } from '../../src/mission/limits/precision.js'
import { snapRings, snapTo } from '../../src/mission/vertexSnap.js'
import { em, paraM, rect } from '../lib/limiares.mjs'

const AREA = rect(0, 0, 1000, 800)
const Z1 = rect(100, 100, 100, 100)
const Z2 = rect(400, 100, 100, 100)
/** Um pixel por cada `m` metros. */
const ecra =
  (m = 1) =>
  (p) => {
    const [x, y] = paraM(p)
    return { x: x / m, y: -y / m }
  }
const prende = (x, y, o = {}) => snapTo(em(x, y), { rings: [AREA], project: ecra(), ...o })
const T = VERTEX_SNAP_PX

describe('a que se prende um ponto', () => {
  test('ao vertice, exactamente, ate a tolerancia', () => {
    expect(prende(5, 5)).toEqual({ point: AREA[0], kind: 'vertex' })
    expect(prende(-(T - 0.01), 0)?.kind).toBe('vertex')
    expect(prende(-(T + 0.01), 0)).toBeNull()
    // o ponto e uma copia: mexer nele nao mexe na area
    expect(prende(5, 5).point).not.toBe(AREA[0])
  })

  test('longe dos vertices, ao ponto mais proximo do lado, em cima dele', () => {
    const hit = prende(300, T - 1)
    expect(hit.kind).toBe('side')
    expect(paraM(hit.point)[0]).toBeCloseTo(300, 6)
    expect(paraM(hit.point)[1]).toBeCloseTo(0, 6)
    expect(prende(300, T + 0.01)).toBeNull()
    // tambem no lado que fecha o anel
    expect(paraM(prende(3, 400).point)[0]).toBeCloseTo(0, 6)
  })

  test('o vertice ganha ao lado, mesmo com o lado mais perto', () => {
    expect(prende(T - 2, 0)).toEqual({ point: AREA[0], kind: 'vertex' })
  })

  test('de varios, o mais proximo', () => {
    const rings = [rect(0, 0, 10, 10), rect(16, 0, 10, 10)]
    expect(prende(14, 0, { rings }).point).toEqual(rings[1][0])
    expect(prende(11, 0, { rings }).point).toEqual(rings[0][1])
    const lados = [rect(0, 0, 500, 100), rect(0, 110, 500, 100)]
    expect(paraM(prende(250, 107, { rings: lados }).point)[1]).toBeCloseTo(110, 6)
    expect(paraM(prende(250, 103, { rings: lados }).point)[1]).toBeCloseTo(100, 6)
  })

  test('a tolerancia e do ecra: com o mapa ao longe apanha de mais longe', () => {
    expect(prende(-60, 0)).toBeNull()
    expect(prende(-60, 0, { project: ecra(10) })).toEqual({ point: AREA[0], kind: 'vertex' })
  })

  test('sem aneis, ou com dois vertices no mesmo sitio, nao rebenta', () => {
    expect(prende(0, 0, { rings: [] })).toBeNull()
    const repetido = [em(0, 0), em(0, 0), em(100, 0), em(100, 100)]
    expect(prende(50, 5, { rings: [repetido] })?.kind).toBe('side')
  })
})

describe('os aneis', () => {
  const tudo = { ring: AREA, holes: [Z1, Z2], cells: [Z1] }
  test('a desenhar ou a medir: a area, as zonas e as partes a vista', () => {
    expect(snapRings(tudo)).toEqual([AREA, Z1, Z2, Z1])
    expect(snapRings({ ring: null, holes: null, cells: null })).toEqual([])
  })

  test('a arrastar: nunca o proprio anel, nem uma zona a um vertice da area', () => {
    expect(snapRings({ ...tudo, cells: null }, { zone: 1 })).toEqual([AREA, Z1])
    expect(snapRings({ ...tudo, cells: null }, { zone: null })).toEqual([])
  })
})

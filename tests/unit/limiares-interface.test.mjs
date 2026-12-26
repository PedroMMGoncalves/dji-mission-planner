/**
 * Cena 3D na fronteira (#223, src/mission/limits/interface.js). As esperas,
 * as fatias de cálculo e o tamanho do histórico e da memória das bacias
 * vivem dentro dos hooks (temporizadores do browser) e não têm aqui teste.
 */
import { describe, expect, test } from 'vitest'
import { focusBox, meshSegments, snapToGrid } from '../../src/utils/scene3d.js'
import { em, paraM, rect } from '../lib/limiares.mjs'

describe('malha de pormenor', () => {
  test('TARGET_CELL_M, MIN_SEGMENTS e MAX_SEGMENTS: quadrículas de 2 m, entre 200 e 400', () => {
    expect(meshSegments(300)).toBe(200)
    expect(meshSegments(400)).toBe(200)
    expect(meshSegments(402)).toBe(201)
    expect(meshSegments(798)).toBe(399)
    expect(meshSegments(800)).toBe(400)
    expect(meshSegments(810)).toBe(400)
  })

  const relevo = [...em(-20000, -20000), ...em(20000, 20000)]
  const margem = (lado) => {
    const c = focusBox(relevo, rect(0, 0, lado, lado))
    return -paraM([c[0], c[1]])[1]
  }
  test('FOCUS_MIN_MARGIN_M e FOCUS_MARGIN_FRAC: 300 m, ou 35 % do lado se for mais', () => {
    expect(margem(100)).toBeCloseTo(300, 3)
    expect(margem(850)).toBeCloseTo(300, 3)
    expect(margem(1000)).toBeCloseTo(350, 3)
  })

  const caixa = [0, 0, 1, 1]
  test('OUTER_SEGMENTS: a grelha em volta tem 128 quadrículas de lado', () => {
    const s = snapToGrid([10 / 128, 10 / 128, 20 / 128, 20 / 128], caixa)
    expect([s.ix0, s.ix1]).toEqual([10, 20])
  })
  test('SNAP_FULL_FRAC: com 60 % do relevo, a cena é o relevo inteiro', () => {
    const lado = (n) => snapToGrid([0, 0, n / 100, n / 100], caixa, 100)
    expect(lado(59)).not.toBeNull()
    expect(lado(60)).toBeNull()
  })
})

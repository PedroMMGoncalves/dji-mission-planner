/** Os ângulos que se escrevem dão a volta ao círculo (src/mission/angles.js). */
import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { turnOf, wrapAngle } from '../../src/mission/angles.js'

describe('ângulos num círculo', () => {
  test.each([
    [270, -90],
    [360, 0],
    [-450, -90],
    [181, -179],
    [180, 180],
    [-180, 180],
    [400.1, 40.1],
    [0, 0],
  ])('rodar %f° é rodar %f°', (escrito, fica) => {
    expect(turnOf(escrito)).toBe(fica)
  })

  test.each([
    [400, 360, 40],
    [-20, 360, 340],
    [360, 360, 0],
    [359.9999999, 360, 0],
    [190, 180, 10],
    [180, 180, 0],
  ])('%f° numa volta de %f° é %f°', (escrito, volta, fica) => {
    expect(wrapAngle(escrito, volta)).toBe(fica)
  })

  test('é sempre o mesmo ângulo, dentro da volta, e não volta a mudar', () => {
    const grau = fc.double({ min: -1e4, max: 1e4, noNaN: true })
    fc.assert(
      fc.property(grau, fc.constantFrom(180, 360), (deg, volta) => {
        const w = wrapAngle(deg, volta)
        const voltas = (deg - w) / volta
        expect(w >= 0 && w < volta).toBe(true)
        expect(Math.abs(voltas - Math.round(voltas))).toBeLessThan(1e-6)
        expect(wrapAngle(w, volta)).toBe(w)
        const r = turnOf(deg)
        expect(r > -180 && r <= 180).toBe(true)
        expect(turnOf(r)).toBe(r)
      }),
    )
  })
})

/** A janela de sol (#187, src/mission/sun.js). */
import { describe, expect, test } from 'vitest'
import {
  NEAR_MAX_DEG,
  localDate,
  localNoon,
  shadowPerMetre,
  sunElevation,
  sunWindow,
} from '../../src/mission/sun.js'

const LISBON = [-9.14, 38.72]
const noon = (y, m, d) => Date.UTC(y, m - 1, d, 12)
const utcMin = (ms) => new Date(ms).getUTCHours() * 60 + (new Date(ms).getUTCMinutes() % 60)

describe('janela de sol', () => {
  test('a maior altura do dia nos solstícios e no equinócio', () => {
    // 90° − latitude ± obliquidade (23,44°)
    expect(sunWindow(noon(2026, 6, 21), LISBON).maxDeg).toBeCloseTo(90 - 38.72 + 23.44, 1)
    expect(sunWindow(noon(2026, 12, 21), LISBON).maxDeg).toBeCloseTo(90 - 38.72 - 23.44, 1)
    expect(Math.abs(sunWindow(noon(2026, 3, 20), LISBON).maxDeg - 51.28)).toBeLessThan(0.2)
  })

  test('o meio-dia solar segue a equação do tempo e a longitude', () => {
    // em Greenwich: cerca de +14 min em Fevereiro e −16 min em Novembro
    expect(utcMin(sunWindow(noon(2026, 2, 11), [0, 51.48]).noonMs)).toBe(12 * 60 + 14)
    expect(utcMin(sunWindow(noon(2026, 11, 3), [0, 51.48]).noonMs)).toBe(11 * 60 + 43)
    const east = sunWindow(noon(2026, 5, 1), [15, 40]).noonMs
    const west = sunWindow(noon(2026, 5, 1), [-15, 40]).noonMs
    expect((west - east) / 60000).toBeCloseTo(120, 0)
  })

  test('no início e no fim o sol está à altura pedida, e dentro da janela acima dela', () => {
    for (const point of [LISBON, [-25.6, 37.7], [18, -33.9]])
      for (let d = 1; d <= 365; d += 9)
        for (const min of [20, 30, 40, 50]) {
          const w = sunWindow(noon(2026, 1, d), point, min)
          expect(w.reached).toBe(w.maxDeg >= min)
          expect(w.limitDeg).toBeCloseTo(w.reached ? min : w.maxDeg - NEAR_MAX_DEG, 9)
          expect(w.startMs).toBeLessThanOrEqual(w.noonMs)
          expect(w.endMs).toBeGreaterThanOrEqual(w.noonMs)
          expect(sunElevation(w.startMs, point)).toBeCloseTo(w.limitDeg, 3)
          expect(sunElevation(w.endMs, point)).toBeCloseTo(w.limitDeg, 3)
          const mid = (w.startMs + w.noonMs) / 2
          expect(sunElevation(mid, point)).toBeGreaterThanOrEqual(w.limitDeg)
        }
  })

  test('noite polar, sol da meia-noite e entradas sem sentido', () => {
    const dark = sunWindow(noon(2026, 12, 21), [19, 69.6])
    expect(dark.maxDeg).toBeLessThan(0)
    expect([dark.startMs, dark.hours]).toEqual([null, 0])
    expect(sunWindow(noon(2026, 6, 21), [19, 69.6], 0)).toMatchObject({ startMs: null, hours: 24 })
    expect(sunWindow(NaN, LISBON)).toBeNull()
    expect(sunWindow(noon(2026, 6, 21), null)).toBeNull()
  })

  test('sombra e datas', () => {
    expect(shadowPerMetre(45)).toBeCloseTo(1, 9)
    expect(shadowPerMetre(0)).toBe(Infinity)
    expect(localDate(new Date(localNoon('2026-02-09')))).toBe('2026-02-09')
    for (const bad of ['', null, '2026-02-31', '9/2/2026']) expect(localNoon(bad)).toBeNull()
  })
})

/** O que os testes dos limiares (tests/unit/limiares-*.test.mjs) partilham. */
import { expect } from 'vitest'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

export const LAT0 = 38.7
export const LON0 = -9.14
const mLon = metersPerDegLon(LAT0)

/** Metros a leste e a norte da origem → [lon, lat] (com altura, se vier). */
export const em = (x, y, z) =>
  z == null
    ? [LON0 + x / mLon, LAT0 + y / M_PER_DEG_LAT]
    : [LON0 + x / mLon, LAT0 + y / M_PER_DEG_LAT, z]
/** [lon, lat] → metros a leste e a norte da origem. */
export const paraM = ([lon, lat]) => [(lon - LON0) * mLon, (lat - LAT0) * M_PER_DEG_LAT]
export const rect = (x, y, w, h) => [em(x, y), em(x + w, y), em(x + w, y + h), em(x, y + h)]
export const codes = (items) => items.map((i) => i.code)

/** O código do erro que `fn` lança, ou null. */
export const codigo = (fn) => {
  try {
    fn()
  } catch (err) {
    return err.code ?? String(err)
  }
  return null
}

/** Num intervalo fechado: os extremos e o que está logo dentro ficam, o que está fora volta. */
export const intervalo = (ler, [lo, hi], passo) => {
  expect(ler(lo), `${lo}`).toBe(lo)
  expect(ler(lo + passo), `${lo} + ${passo}`).toBe(lo + passo)
  expect(ler(lo - passo), `${lo} - ${passo}`).toBe(lo)
  expect(ler(hi), `${hi}`).toBe(hi)
  expect(ler(hi - passo), `${hi} - ${passo}`).toBe(hi - passo)
  expect(ler(hi + passo), `${hi} + ${passo}`).toBe(hi)
}

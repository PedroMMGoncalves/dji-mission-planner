/**
 * Avisos do preflight, sobreposições, sol e operação na fronteira (#223,
 * src/mission/limits/preflight.js). A folga ao solo e ao trânsito
 * (CLEARANCE_WARN_M) está em preflight-limiares.test.mjs.
 */
import { describe, expect, test } from 'vitest'
import { DEFAULT_CUSTOM_SENSOR, PAYLOADS } from '../../src/data/drones.js'
import { opsSummary } from '../../src/mission/opsSummary.js'
import { preflightArea, preflightPlan } from '../../src/mission/preflight.js'
import { groupPreflight } from '../../src/mission/preflightGroups.js'
import { sunWindow } from '../../src/mission/sun.js'
import { uncertaintyIntervals } from '../../src/mission/uncertainty.js'
import { computeFootprint, computeGSD, resolveSensor } from '../../src/utils/geo.js'
import { codes, em } from '../lib/limiares.mjs'

const sensor = resolveSensor(PAYLOADS.M3E_WIDE, DEFAULT_CUSTOM_SENSOR)
const plan = (n = 2) => ({
  waypoints: Array.from({ length: n }, (_, i) => em(i, 0)),
  lines: [[em(0, 0), em(n, 0)]],
  stats: { flightTimeS: 60, spacingM: 20 },
})
const area = (extra) => preflightArea({ plan: plan(), batteryMin: 30, reservePct: 0, ...extra })

describe('contagens e distâncias', () => {
  test('WAYPOINT_SOFT_LIMIT: aviso acima de 2000 waypoints', () => {
    const comFotos = (n) => codes(area({ plan: plan(n), photoMode: 'waypoint' }))
    expect(comFotos(2000)).not.toContain('waypoints-many')
    expect(comFotos(2001)).toContain('waypoints-many')
    const outroModo = (n) => codes(preflightPlan({ plan: plan(n), batteryMin: 30, reservePct: 0 }))
    expect(outroModo(2000)).not.toContain('waypoints-many')
    expect(outroModo(2001)).toContain('waypoints-many')
  })

  test('MAX_WAYPOINTS_PER_ROUTE: bloqueio acima de 65536', () => {
    const n = (k) => codes(preflightPlan({ plan: plan(k), batteryMin: 30, reservePct: 0 }))
    expect(n(65536)).not.toContain('too-many-waypoints')
    expect(n(65537)).toContain('too-many-waypoints')
  })

  test('BASE_FAR_M: base a mais de 2000 m da área', () => {
    const a = (m) => codes(area({ basePoint: em(0, 0), baseDistance: m, speed: 10 }))
    expect(a(2000)).not.toContain('base-far')
    expect(a(2001)).toContain('base-far')
  })

  test('MAX_TRANSITIONAL_SPEED_MS: aviso acima de 15 m/s', () => {
    expect(codes(area({ speed: 15 }))).not.toContain('speed-above-documented')
    expect(codes(area({ speed: 15.1 }))).toContain('speed-above-documented')
  })
})

describe('relevo', () => {
  test('NO_BASE_RELIEF_WARN_M: sem base, desnível acima de 10 m', () => {
    const com = (reliefM) =>
      codes(area({ basePoint: null, reference: { source: 'area-min', elev: 100, reliefM } }))
    expect(com(10)).not.toContain('no-base-relief')
    expect(com(10.1)).toContain('no-base-relief')
  })

  test('OPEN_CATEGORY_MAX_AGL_M: a rota e o regresso acima de 120 m', () => {
    expect(codes(area({ aglMaxM: 120, rthHeightM: 120 }))).not.toEqual(
      expect.arrayContaining(['open-category-agl']),
    )
    expect(codes(area({ aglMaxM: 120, rthHeightM: 120 }))).not.toContain('open-category-rth')
    expect(codes(area({ aglMaxM: 120.1 }))).toContain('open-category-agl')
    expect(codes(area({ rthHeightM: 120.1 }))).toContain('open-category-rth')
  })

  test('SAME_CLEARANCE_M: regresso a meio só se diz quando é pior do que o do fim por mais de 0,5 m', () => {
    const com = (fimM) =>
      codes(
        area({
          basePoint: em(0, 0),
          transitClearance: { minM: fimM, at: { leg: 'back' }, outHeightM: 30, backHeightM: 100 },
          returnClearance: { minM: 5, rthM: 100, needM: 100, at: { lat: 38.7, lon: -9.1 } },
        }),
      )
    expect(com(5.4)).not.toContain('return-low')
    expect(com(5.5)).not.toContain('return-low')
    expect(com(5.51)).toContain('return-low')
  })

  test('CLEARANCE_WARN_M: regresso a meio do voo com menos de 15 m', () => {
    const com = (minM) =>
      codes(
        area({
          basePoint: em(0, 0),
          returnClearance: { minM, rthM: 100, needM: 100, at: { lat: 38.7, lon: -9.1 } },
        }),
      )
    expect(com(14.9)).toContain('return-low')
    expect(com(15)).not.toContain('return-low')
  })
})

test('GROUP_MIN: dois itens do mesmo código fazem uma tabela', () => {
  const um = { level: 'warn', code: 'base-zone-reduced', params: { base: 'A', zone: 1, relief: 2 } }
  const tipos = (n) =>
    groupPreflight(Array(n).fill(um))
      .find((g) => g.level === 'warn')
      .entries.map((e) => e.kind)
  expect(tipos(1)).toEqual(['item'])
  expect(tipos(2)).toEqual(['group'])
})

describe('imagem', () => {
  const fp = computeFootprint(sensor, 80)
  const pior = (frente, lado) =>
    uncertaintyIntervals({
      sensor,
      altitude: 80,
      interval: fp.along * (1 - frente / 100),
      spacing: fp.across * (1 - lado / 100),
      posError: { verticalM: 0, horizontalM: 0 },
    }).belowMinimum
  test('MIN_FRONT_OVERLAP_PCT: frontal abaixo de 60 %', () => {
    expect(pior(60.1, 80)).toBe(false)
    expect(pior(59.9, 80)).toBe(true)
  })
  test('MIN_SIDE_OVERLAP_PCT: lateral abaixo de 50 %', () => {
    expect(pior(80, 50.1)).toBe(false)
    expect(pior(80, 49.9)).toBe(true)
  })
  test('GSD_MIN_PITCH_DEG: sem GSD com a câmara a menos de 20° da horizontal', () => {
    expect(computeGSD(sensor, 80, -20)).toBeGreaterThan(0)
    expect(computeGSD(sensor, 80, -19.9)).toBeNull()
  })
})

test('OPS_NEAR_FRAC: o voo mais longo fica a âmbar acima de 90 % do tempo útil', () => {
  const nivel = (s) => opsSummary({ singleTimeS: s, usefulMin: 10 }).level
  expect(nivel(540)).toBe('ok')
  expect(nivel(541)).toBe('near')
})

describe('sol', () => {
  // solstício de Inverno: a maior altura do dia é 90° − latitude − 23,44°
  const dia = Date.UTC(2026, 11, 21, 12)
  const janela = (lat, ...min) => sunWindow(dia, [0, lat], ...min)
  test('DEFAULT_SUN_LIMIT: 30° quando não se pede outra altura', () => {
    expect(janela(36.4)).toMatchObject({ reached: true, limitDeg: 30 })
    expect(janela(36.8).reached).toBe(false)
  })
  test('NEAR_MAX_DEG: sem lá chegar, as horas a menos de 5° da maior altura', () => {
    const j = janela(50, 30)
    expect(j.maxDeg - j.limitDeg).toBeCloseTo(5, 9)
  })
})

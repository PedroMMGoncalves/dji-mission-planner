/**
 * Alcance visual, bacias de visão e rádio na fronteira (#223,
 * src/mission/limits/sight.js).
 */
import { describe, expect, test } from 'vitest'
import { flightsOutOfSight, onContour, zoneRemedyM } from '../../src/mission/cellSight.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { flightRadiusFor } from '../../src/mission/takeoffZones.js'
import { blockVisibility, lineOfSight } from '../../src/mission/viewshed.js'
import {
  RADIO_CHECK,
  normalizeObstacleM,
  viewSummary,
  zoneEyePoints,
} from '../../src/mission/viewshedPlan.js'
import { codes, em, intervalo, paraM, rect } from '../lib/limiares.mjs'

const plano = () => 0

describe('o raio de um voo', () => {
  test('MIN_FLIGHT_RADIUS_M: não se corta abaixo de 150 m', () => {
    expect(flightRadiusFor(251, 100)).toBe(151)
    expect(flightRadiusFor(250, 100)).toBe(150)
    expect(flightRadiusFor(249, 100)).toBe(150)
    // e é só abaixo disso que o remédio é a zona
    expect(zoneRemedyM({ worstM: 160, allowedM: 149 }, 249)).toBe(89)
    expect(zoneRemedyM({ worstM: 160, allowedM: 150 }, 250)).toBeNull()
  })
  test('MIN_ZONE_RADIUS_M: não se propõe uma zona de menos de 10 m', () => {
    expect(zoneRemedyM({ worstM: 190, allowedM: 100 }, 200)).toBe(10)
    expect(zoneRemedyM({ worstM: 191, allowedM: 100 }, 200)).toBeNull()
  })
  test('OUT_OF_SIGHT_TOL_M: 1 m de folga', () => {
    const voo = (raio) =>
      flightsOutOfSight([{ waypoints: [em(-raio, 0), em(raio, 0)] }], {
        vlosM: 500,
        zoneRadiusM: 100,
      })
    expect(voo(400.9)).toBeNull()
    expect(voo(401.1)).toMatchObject({ n: 1, allowedM: 400 })
  })
  test('CONTOUR_NEAR_M: um vértice a menos de 0,5 m do contorno está nele', () => {
    const no = onContour(rect(0, 0, 100, 100))
    expect(no(em(50, 0.49))).toBe(true)
    expect(no(em(50, 0.51))).toBe(false)
  })
})

describe('linha de vista', () => {
  const ponto = (x, elev) => ({ lon: em(x, 0)[0], lat: em(x, 0)[1], elev })
  const vista = (alvo, opts) => lineOfSight(ponto(0, 2), alvo, { elevationAt: plano, ...opts })

  test('DEFAULT_LOS_STEP_M: 10 m de passo, e as pontas de fora', () => {
    expect(vista(ponto(105, 50)).samples).toBe(9)
    expect(vista(ponto(95, 50)).samples).toBe(8)
  })
  test('VIEW_MIN_STEP_M: o passo desce até à resolução, mas não abaixo de 1 m', () => {
    const n = (resolutionM) => vista(ponto(100.5, 50), { resolutionM }).samples
    expect(n(2)).toBe(41)
    expect(n(1)).toBe(81)
    expect(n(0.5)).toBe(81)
  })
  test('REFRACTION_K: a descida da linha com a refracção normal (0,13)', () => {
    // a meio de 2 km: (1 − 0,13)·1000²/(2·6371000) = 0,0683 m
    const m = (curvature) =>
      lineOfSight(ponto(0, 100), ponto(2000, 100), {
        elevationAt: plano,
        stepM: 1000,
        curvature,
      }).worstMarginM
    expect(m(false) - m(true)).toBeCloseTo(0.0683, 4)
  })
  test('DEFAULT_OBSTACLE_CLEAR_M: a vegetação só conta a mais de 30 m do olho', () => {
    // passo de 1 m: a última amostra fica a 1 m do alvo
    const ve = (d) => vista(ponto(d, 2), { stepM: 1, obstacleM: 5, curvature: false }).visible
    expect(ve(31.2)).toBe(true)
    expect(ve(32.2)).toBe(false)
  })
  test('RADIO_FREQ_GHZ e FRESNEL_FRACTION: 60 % da 1.ª zona a 2,4 GHz', () => {
    // a meio de 1 km: 0,6·√(0,12491·500·500/1000) = 3,353 m livres
    const passa = (h, fresnel) =>
      lineOfSight(ponto(0, h), ponto(1000, h), {
        elevationAt: plano,
        stepM: 500,
        curvature: false,
        fresnel,
      }).radioOk
    for (const f of [{}, RADIO_CHECK]) {
      expect(passa(3.36, f)).toBe(true)
      expect(passa(3.34, f)).toBe(false)
    }
  })
})

describe('bacia de visão de um bloco', () => {
  const bacia = (alvoM, extra) =>
    blockVisibility({
      eye: { point: em(0, 0) },
      blockRing: rect(200, -50, 100, 100),
      droneElevAt: () => alvoM,
      elevationAt: plano,
      ...extra,
    })
  test('DEFAULT_GRID_STEP_M: um ponto a cada 25 m', () => {
    expect(bacia(100)).toMatchObject({ total: 16, gridStepM: 25 })
  })
  test('DEFAULT_EYE_HEIGHT_M e DEFAULT_ANTENNA_HEIGHT_M: olhos a 1,7 m e antena a 1,5 m', () => {
    const r = bacia(100, { fresnel: RADIO_CHECK })
    expect(r.eyeElev).toBeCloseTo(1.7, 9)
    expect(r.antennaElev).toBeCloseTo(1.5, 9)
  })
  test('OBSTACLE_LIMITS_M: vegetação de 0 a 60 m', () =>
    intervalo(normalizeObstacleM, [0, 60], 0.5))
  test('EYE_ZONE_RINGS e EYE_ZONE_DIRS: três anéis de doze pontos, e o centro', () => {
    const p = zoneEyePoints(em(0, 0), 90).map(paraM)
    expect(p).toHaveLength(1 + 3 * 12)
    const raios = [...new Set(p.map(([x, y]) => Math.round(Math.hypot(x, y))))]
    expect(raios).toEqual([0, 30, 60, 90])
  })
  test('EYE_SHIFT_MIN_M: a menos de 5 m, o olho conta como no ponto da base', () => {
    const olho = (shiftM) =>
      viewSummary({ ...bacia(100), eye: { point: em(1, 1), shiftM, bearingDeg: 0 } }).eye
    expect(olho(4.9)).toBeNull()
    expect(olho(5)).not.toBeNull()
  })
})

test('VIEWSHED_WARN_FRAC: aviso a partir de 5 % do bloco, nota abaixo', () => {
  const com = (summary) =>
    codes(
      preflightArea({
        plan: { waypoints: [em(0, 0), em(100, 0)], stats: { flightTimeS: 60 } },
        blocks: [{ id: 1, waypoints: [em(0, 0), em(100, 0)] }],
        baseLayout: { hasBases: true, order: [1], byBlock: {}, bases: [] },
        viewsheds: { 1: { flightLabel: 'A-1', baseLabel: 'A', summary } },
      }),
    )
  const zero = { status: 'ok', hidden: 0, hiddenFrac: 0, radioOnly: 0, radioOnlyFrac: 0 }
  expect(com({ ...zero, hidden: 1, hiddenFrac: 0.049 })).toContain('block-viewshed-minor')
  expect(com({ ...zero, hidden: 1, hiddenFrac: 0.05 })).toContain('block-viewshed')
  expect(com({ ...zero, radioOnly: 1, radioOnlyFrac: 0.049 })).toContain('block-radio-minor')
  expect(com({ ...zero, radioOnly: 1, radioOnlyFrac: 0.05 })).toContain('block-radio')
})

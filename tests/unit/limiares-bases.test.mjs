/**
 * Zonas de descolagem e proposta de bases na fronteira (#223,
 * src/mission/limits/bases.js).
 */
import { describe, expect, test } from 'vitest'
import { normalizeRadius } from '../../src/mission/bases.js'
import { siteAccepts, siteEyes, siteInfo, highPointsStepper } from '../../src/mission/baseSites.js'
import { defaultEquipment } from '../../src/mission/equipment.js'
import {
  candidateCover,
  computeTakeoffZone,
  greedyBases,
  proposalSetup,
} from '../../src/mission/takeoffZones.js'
import { em, intervalo, paraM, rect } from '../lib/limiares.mjs'

/** Relevo plano a 100 m, com um degrau de `h` metros a partir de `r` metros do centro. */
const degrau =
  (r, h = 50) =>
  (lon, lat) =>
    100 + (Math.hypot(...paraM([lon, lat])) > r ? h : 0)
const zona = (elevationAt, extra) => computeTakeoffZone(em(0, 0), { elevationAt, ...extra })

describe('zona de descolagem', () => {
  test('BASE_RADIUS_MAX_M: raio próprio de 0 a 500 m', () =>
    intervalo(normalizeRadius, [0, 500], 1))
  test('DEFAULT_ZONE_RADIUS_M: 100 m quando não se diz outro', () => {
    expect(zona(degrau(1000)).radiusM).toBe(100)
    expect(zona(degrau(101)).radiusM).toBe(100)
    expect(zona(degrau(99)).radiusM).toBe(90)
  })
  test('DEFAULT_MAX_RELIEF_M: até 10 m de desnível', () => {
    expect(zona(degrau(50, 10)).reduced).toBe(false)
    expect(zona(degrau(50, 10.1)).reduced).toBe(true)
  })
  test('ZONE_RING_STEP_M: anéis de 10 em 10 m', () => {
    expect(zona(degrau(39)).radiusM).toBe(30)
    expect(zona(degrau(41)).radiusM).toBe(40)
  })
  test('ZONE_BEARINGS: dezasseis azimutes, de 22,5 em 22,5 graus', () => {
    // um pico estreito no anel dos 50 m, num azimute
    const pico = (deg) => (lon, lat) => {
      const [x, y] = paraM([lon, lat])
      const a = (deg * Math.PI) / 180
      return Math.hypot(x - 50 * Math.sin(a), y - 50 * Math.cos(a)) < 1 ? 150 : 100
    }
    expect(zona(pico(22.5)).reduced).toBe(true)
    expect(zona(pico(11.25)).reduced).toBe(false)
  })
})

describe('proposta de bases', () => {
  test('SITE_MIN_ZONE_FRAC: o sítio tem de manter metade do raio pedido', () => {
    const sitio = (r, radiusM = 100) => siteInfo(em(0, 0), { elevationAt: degrau(r), radiusM })
    expect(sitio(55)).toMatchObject({ radiusM: 50 })
    expect(sitio(45)).toBeNull()
    expect(sitio(55, 110)).toBeNull() // 50 em 110 m
  })
  test('SITE_RADIO_OK_FRAC: rádio livre em 95 % dos pontos', () => {
    expect(siteAccepts({ radio: 0.95, visible: 1, n: 100 })).toBe(true)
    expect(siteAccepts({ radio: 0.949, visible: 1, n: 100 })).toBe(false)
  })
  test('SITE_EYE_DIRS: o ponto e oito na beira da zona', () => {
    expect(siteEyes(em(0, 0), { radiusM: 80 })).toHaveLength(9)
  })
  test('DEFAULT_MAX_FLIGHTS_PER_BASE: sem limite', () => {
    expect(defaultEquipment().maxFlightsPerBase).toBe(0)
  })

  const altos = (extra) => {
    const s = highPointsStepper({
      rings: [rect(-100, -100, 200, 200)],
      elevationAt: plano,
      vlosM: 1000,
      ...extra,
    })
    while (!s.next());
    return s
  }
  const plano = () => 100
  test('SITE_HIGHPOINT_GRID_M e SITE_HIGHPOINTS_PER_BLOCK: três por bloco, na grelha de 100 m', () => {
    const s = altos()
    expect(s.gridM).toBe(100)
    expect(s.result()).toHaveLength(3)
  })
  test('SITE_HIGHPOINT_MAX_NODES: acima de 40 000 nós, o passo cresce', () => {
    // um bloco sem margem: lado/100 ao quadrado
    const passo = (lado) =>
      highPointsStepper({
        rings: [rect(0, 0, lado, lado)],
        elevationAt: plano,
        vlosM: 1000,
        marginM: 0,
      }).gridM
    expect(passo(19900)).toBe(100)
    expect(passo(20200)).toBe(110)
  })

  /** Qual de dois sítios iguais em tudo o resto ganha (o 2.º é o mais perto do bloco). */
  const escolhe = (a, b) => {
    const setup = proposalSetup([{ id: 1, ring: rect(-50, -50, 100, 100), timeS: 60 }], {
      vlosM: 1000,
    })
    const cand = (x, { radio = 1, visible = 1, elev = 100, reliefM = 1 }) => ({
      point: em(x, 0),
      info: { elev, reliefM },
      all: candidateCover(setup, em(x, 0)).map((e) => ({
        ...e,
        ok: true,
        view: { radio, visible, n: 100 },
      })),
    })
    const [base] = greedyBases(setup, [cand(300, a), cand(100, b)], { withSite: true })
    return Math.round(paraM(base.point)[0]) === 300 ? 'a' : 'b'
  }
  test('SITE_FRAC_TOL: meio por cento de rádio ou de vista não decide', () => {
    expect(escolhe({}, { radio: 0.9951 })).toBe('b')
    expect(escolhe({}, { radio: 0.9949 })).toBe('a')
    expect(escolhe({}, { visible: 0.9951 })).toBe('b')
    expect(escolhe({}, { visible: 0.9949 })).toBe('a')
  })
  test('SITE_ELEV_TOL_M: nem meio metro de cota', () => {
    expect(escolhe({ elev: 100.49 }, {})).toBe('b')
    expect(escolhe({ elev: 100.51 }, {})).toBe('a')
  })
  test('SITE_RELIEF_TOL_M: nem meio metro de desnível', () => {
    expect(escolhe({}, { reliefM: 1.49 })).toBe('b')
    expect(escolhe({}, { reliefM: 1.51 })).toBe('a')
  })
})

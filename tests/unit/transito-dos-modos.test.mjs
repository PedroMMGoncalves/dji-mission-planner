/**
 * O trânsito entre a base e a rota nos modos que não contornam as zonas a não sobrevoar
 * (corredor, circular, face, órbita): os quatro dizem o mesmo, na ida e na volta, quando
 * uma zona está no caminho ou perto de mais dele. Na face e na órbita não diziam nada.
 */
import { describe, expect, test } from 'vitest'
import { noFlyInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { modeFlights, modeTransit } from '../../src/mission/modeTransit.js'
import { noFlyZones } from '../../src/mission/noFly.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { generateOrbitPlan, orbitLevelsToBlocks } from '../../src/utils/orbit.js'
import { em, rect } from '../lib/limiares.mjs'

const MARGEM = 10
const base = { id: 'b1', label: 'A', point: em(-300, 0), radiusM: null }
const longe = { id: 'b2', label: 'B', point: em(-300, -900), radiusM: null }
// a rota começa a norte e acaba a sul: a ida e a volta são troços diferentes
const rota = [em(0, 200, 30), em(100, 200, 30), em(100, -200, 30), em(0, -200, 30)]
const plano = { waypoints: rota, stats: { flightTimeS: 60 } }

const MODOS = {
  corridor: { corridorBase: base },
  circular: { circularBase: base },
  // sem escolha, a base marcada mais próxima; com escolha, a escolhida
  face: { bases: [longe, base] },
  orbit: { bases: [longe, base] },
}

const dito = (modo, ring, extra = MODOS[modo], waypoints = rota) => {
  const zonas = { zones: noFlyZones([ring], [0], MARGEM), marginM: MARGEM, lostHa: 0 }
  const noFly = noFlyInput(zonas, {
    isArea: false,
    waypoints,
    breaks: null,
    baseOf: () => null,
    sensor: { type: 'camera' },
    overshootM: 0,
    flightOfIndex: null,
    legs: modeTransit(zonas, modeFlights(modo, { waypoints, ...extra }), 500),
  })
  return preflightFor(modo, {
    zones: {},
    [`${modo}Plan`]: plano,
    noFly,
  }).filter((i) => i.code.startsWith('nofly-'))
}
const codigos = (items) => items.map((i) => i.code)

// o meio da ida é (-150, 100) e o da volta (-150, -100); 1 m ao lado do troço são ~0,83 m
const ONDE = { ida: 100, volta: -100 }

describe.each(Object.keys(MODOS))('trânsito no modo %s', (modo) => {
  test.each(Object.entries(ONDE))('uma zona no caminho da %s avisa', (_, y) => {
    const items = dito(modo, rect(-165, y - 15, 30, 30))
    const aviso = items.find((i) => i.code === 'nofly-transit-mode')
    expect(aviso).toMatchObject({ level: 'warn', params: { n: 1 } })
    expect(codigos(items)).not.toContain('nofly-transit-near-mode')
  })
  test.each(Object.entries(ONDE))('uma zona perto de mais da %s avisa, com a medida', (_, y) => {
    // do lado de fora do V: o canto mais perto fica a 4 m do troço
    const s = Math.sign(y)
    const d = 4 / Math.cos(Math.atan2(200, 300))
    const canto = y + s * d
    const ring = [em(-150, canto), em(-150, canto + s * 40), em(-190, canto + s * 40)]
    const items = dito(modo, ring)
    expect(codigos(items)).not.toContain('nofly-transit-mode')
    const aviso = items.find((i) => i.code === 'nofly-transit-near-mode')
    expect(aviso?.level).toBe('warn')
    expect(aviso.params.margin).toBe(10)
    expect(aviso.params.m).toBeCloseTo(4, 1)
  })
  test('longe dos dois troços não há aviso', () => {
    expect(codigos(dito(modo, rect(-200, -20, 30, 40)))).toEqual(['nofly-zones-checked'])
  })
  test('sem base marcada não se sabe por onde vai: avisa, se a zona estiver ao alcance', () => {
    expect(codigos(dito(modo, rect(-165, 85, 30, 30), {}))).toContain('nofly-no-base')
    expect(codigos(dito(modo, rect(-5000, 85, 30, 30), {}))).toEqual(['nofly-zones-checked'])
  })
})

describe('a base e os ficheiros de cada modo', () => {
  test('na face e na órbita, a base de descolagem escolhida vale mais do que a próxima', () => {
    for (const modo of ['face', 'orbit'])
      expect(
        modeFlights(modo, { waypoints: rota, bases: [base, longe], takeoffBase: longe }),
      ).toEqual([{ base: longe.point, waypoints: rota }])
  })
  test('um corredor partido em voos conta o trânsito de cada um com a sua base', () => {
    const voos = [
      { base, plan: {}, route: { waypoints: rota.slice(0, 2) } },
      { base: longe, plan: {}, route: { waypoints: rota.slice(2) } },
    ]
    const flights = modeFlights('corridor', {
      waypoints: rota,
      corridorFlights: voos,
      corridorBase: base,
    })
    expect(flights.map((f) => f.base)).toEqual([base.point, longe.point])
    // a zona está só no caminho da base B
    const zonas = {
      zones: noFlyZones([rect(-165, -565, 30, 30)], [0], MARGEM),
      marginM: MARGEM,
    }
    expect(modeTransit(zonas, flights, 500).crossings).toBeGreaterThan(0)
    const uma = modeFlights('corridor', { waypoints: rota, corridorBase: base })
    expect(modeTransit(zonas, uma, 500).crossings).toBe(0)
  })
  test('com um KMZ por bloco, contam a ida e a volta de cada bloco', () => {
    const blocos = [{ waypoints: rota.slice(0, 2) }, { waypoints: rota.slice(1) }]
    const zonas = {
      zones: noFlyZones([rect(-115, 90, 30, 30)], [0], MARGEM),
      marginM: MARGEM,
    }
    // a volta do primeiro bloco e a ida do segundo, que não são da rota inteira, cruzam-na
    const de = (files) =>
      modeTransit(
        zonas,
        modeFlights('circular', { waypoints: rota, circularBase: base, files }),
        500,
      ).crossings
    expect(de(null)).toBe(0)
    expect(de(blocos)).toBe(2)
  })
  test('uma órbita a sério, com um ficheiro por nível', () => {
    const orbita = generateOrbitPlan(em(0, 0), {
      sensor: { sensorWidth: 35.7, focalLength: 35, imageWidth: 8192, imageHeight: 5460 },
      radiusM: 40,
      levels: { count: 3, startM: 10, stepM: 8 },
      horizontalOverlapPct: 70,
      poiHeightM: 5,
      speed: 3,
      capture: 'photo',
    })
    const files = orbitLevelsToBlocks(orbita)
    expect(files).toHaveLength(3)
    const zonas = { zones: noFlyZones([rect(-200, -30, 40, 60)], [0], MARGEM), marginM: MARGEM }
    const flights = modeFlights('orbit', { waypoints: orbita.waypoints, bases: [base], files })
    expect(flights).toHaveLength(4)
    expect(modeTransit(zonas, flights, 500).crossings).toBeGreaterThan(1)
  })
})

/**
 * O papel de cada separador (src/mission/modeMission.js): o relatório, as fichas e o registo
 * da face, da órbita, do corredor e do circular lêem-se do que se exporta. Cada número
 * compara-se aqui com o que está escrito no WPML do mesmo voo. E o registo de voos, que os
 * modos partilham: a marca de um voo da Área não se perde nem passa para o voo de outro modo.
 */
import { describe, expect, test } from 'vitest'
import { flightLogRows, syncFlightLog } from '../../src/data/checklist.js'
import { DEFAULT_CUSTOM_SENSOR, PAYLOADS } from '../../src/data/drones.js'
import { doneLabels, markFlightDone } from '../../src/mission/dayPlan.js'
import {
  circularExportParams,
  corridorExportParams,
  faceExportParams,
  orbitExportParams,
} from '../../src/mission/exportParams.js'
import { baseFieldSheets } from '../../src/mission/fieldSheet.js'
import { editedRow, planFlights } from '../../src/mission/flownBlock.js'
import { modeMission } from '../../src/mission/modeMission.js'
import { blockExportParams, buildWaylinesWPML } from '../../src/utils/exporters.js'
import { circularBlocks, generateCircularPlan } from '../../src/utils/circular.js'
import { generateCorridorPlan } from '../../src/utils/corridor.js'
import { generateFacePlan } from '../../src/utils/faceMode.js'
import { resolveSensor } from '../../src/utils/geo.js'
import { generateOrbitPlan } from '../../src/utils/orbit.js'

const sensor = resolveSensor(PAYLOADS.M3E_WIDE, DEFAULT_CUSTOM_SENSOR)
const wpml = { droneEnumValue: 77, payloadEnumValue: 66, payloadPositionIndex: 0 }
const comum = { missionName: 'Ensaio', wpml, sensorType: 'camera' }
const LON = -8
const LAT = 39
const ll = (x, y) => [LON + x / (111320 * Math.cos((LAT * Math.PI) / 180)), LAT + y / 110950]
const base = { id: 'b1', label: 'A', color: '#f00', point: ll(0, -80), radiusM: 100, refElev: 100 }

const facePlan = generateFacePlan([ll(0, 0), ll(90, 0)], {
  sensor,
  faceHeightM: 30,
  standoffM: 12,
  side: 'left',
  verticalOverlapPct: 70,
  horizontalOverlapPct: 70,
  gimbalPitch: 0,
  speed: 3,
})
const orbitPlan = generateOrbitPlan(ll(0, 0), {
  sensor,
  radiusM: 40,
  levels: { count: 2, startM: 20, stepM: 15 },
  horizontalOverlapPct: 70,
  poiHeightM: 10,
  clockwise: true,
  speed: 3,
})
const corridorPlan = generateCorridorPlan([ll(0, 0), ll(800, 0), ll(1200, 300)], {
  sensor,
  altitude: 100,
  bufferM: 150,
  sideOverlapPct: 70,
  photoIntervalM: 20,
  speed: 8,
})
const quadrado = [ll(0, 0), ll(500, 0), ll(500, 400), ll(0, 400), ll(0, 0)]
const circularPlan = generateCircularPlan(quadrado, {
  sensor,
  altitude: 80,
  radiusM: 120,
  overlapPct: 25,
  frontOverlapPct: 70,
  gimbalPitch: -45,
  speed: 6,
})

// alturas com relevo, uma delas abaixo da descolagem
const comRelevo = (wps) => wps.map((w, i) => [w[0], w[1], i === 1 ? -5 : 60 + (i % 7) * 7])

const SAIDAS = {
  face: { params: faceExportParams({ ...comum, plan: facePlan, speed: 3, gimbalPitch: 0 }) },
  orbit: { params: orbitExportParams({ ...comum, plan: orbitPlan, speed: 3 }) },
  corridor: {
    params: {
      ...corridorExportParams({
        ...comum,
        plan: corridorPlan,
        photoMode: 'distance',
        altitude: 100,
        speed: 8,
        photoIntervalM: 20,
      }),
      waypoints: comRelevo(corridorPlan.waypoints),
    },
  },
  circular: {
    params: circularExportParams({ ...comum, plan: circularPlan, altitude: 80, speed: 6 }),
    blocks: circularBlocks(circularPlan, circularPlan.waypoints, { usableS: 240, speed: 6 }).map(
      (b, i) => ({ ...b, name: `Ensaio_B${i + 1}` }),
    ),
  },
}

const lido = (params) => {
  const w = buildWaylinesWPML(params)
  const n = (tag) => Number(new RegExp(`<wpml:${tag}>([-\\d.]+)<`).exec(w)[1])
  const hs = [...w.matchAll(/<wpml:executeHeight>([-\d.]+)</g)].map((m) => Number(m[1]))
  return {
    distancia: n('distance'),
    duracao: n('duration'),
    rth: n('globalRTHHeight'),
    descolagem: n('takeOffSecurityHeight'),
    h1: hs[0],
    min: Math.min(...hs),
    max: Math.max(...hs),
  }
}
const missao = (mode, { target = null, comBase = true } = {}) => {
  const out = { blocks: null, ...SAIDAS[mode] }
  return modeMission({
    mode,
    out,
    flights: (out.blocks ?? [null]).map(() => ({ base: comBase ? base : null })),
    rows: [base],
    target,
    vlosM: 500,
    usefulMin: 25,
    mission: { altura: 60, espaco: null, sensor: 'M3E' },
  })
}

describe.each(Object.keys(SAIDAS))('%s: a missão do papel é a do ficheiro', (mode) => {
  const m = missao(mode)
  const { params, blocks } = SAIDAS[mode]
  const kmz = (blocks ?? [null]).map((b) => lido(b ? blockExportParams(params, b) : params))

  test('um voo por KMZ, com a distância, a duração, o RTH e as alturas escritas nele', () => {
    expect(m.blocks).toHaveLength(kmz.length)
    if (mode === 'circular') expect(kmz.length).toBeGreaterThan(1)
    kmz.forEach((k, i) => {
      const f = m.blocks[i].facts
      expect(f.distanceM).toBeCloseTo(k.distancia, 0)
      expect(f.routeS).toBeCloseTo(k.duracao, 0)
      expect(f.rthM).toBeCloseTo(k.rth, 1)
      expect(f.takeoffM).toBeCloseTo(k.descolagem, 1)
      expect(f.h1M).toBeCloseTo(k.h1, 1)
      expect(f.hminM).toBeCloseTo(k.min, 1)
      expect(f.hmaxM).toBeCloseTo(k.max, 1)
    })
  })

  test('os totais são a soma dos ficheiros, e o tempo na missão não passa do total', () => {
    const soma = (campo) => kmz.reduce((n, k) => n + k[campo], 0)
    expect(Math.abs(m.stats.pathLengthM - soma('distancia'))).toBeLessThan(kmz.length)
    expect(Math.abs(m.stats.flightTimeS - soma('duracao'))).toBeLessThan(kmz.length)
    expect(m.ops.totalS ?? m.stats.flightTimeS).toBeGreaterThanOrEqual(m.stats.flightTimeS)
  })

  test('a ficha da base tem esses voos, com a mínima, a máxima e o RTH de cada um', () => {
    const [s, ...mais] = baseFieldSheets({
      rows: m.rows,
      layout: m.layout,
      blocks: m.blocks,
      files: m.files,
      vlosM: 500,
      rthByFlight: m.rthInfo.byFlight,
      heightsOf: (id) => m.blocks[id - 1].facts,
    })
    expect(mais).toEqual([])
    expect(s.flights.map((f) => f.file)).toEqual(m.blocks.map((b) => `${b.name}.kmz`))
    s.flights.forEach((f, i) => {
      expect(f.hminM).toBeCloseTo(kmz[i].min, 1)
      expect(f.hmaxM).toBeCloseTo(kmz[i].max, 1)
      expect(f.rthM).toBeCloseTo(kmz[i].rth, 1)
    })
  })
})

test('sem base, a face e a órbita têm a ficha do alvo; sem alvo, nenhuma', () => {
  const alvo = missao('orbit', { comBase: false, target: { point: ll(0, 0), refElev: 90 } })
  expect(alvo.rows).toMatchObject([{ id: 'target', refElev: 90, blockIds: [1] }])
  expect(missao('orbit', { comBase: false }).rows).toEqual([])
})

test('sem nada para exportar não há missão', () => {
  expect(modeMission({ mode: 'face', out: null, flights: [] })).toBeNull()
})

describe('o registo de voos partilhado pelos modos', () => {
  const area = [
    { id: 1, cellRing: quadrado, timeS: 600, areaHa: 20 },
    { id: 2, cellRing: quadrado.map(([x, y]) => [x + 0.02, y]), timeS: 600, areaHa: 20 },
  ]
  const rot = { 1: { flight: 1, flightLabel: '1' }, 2: { flight: 2, flightLabel: '2' } }
  const daArea = { voos: planFlights(area, rot), linhas: flightLogRows(area, rot) }
  const de = (mode) => {
    const m = missao(mode)
    return {
      voos: planFlights(m.blocks, m.layout.byBlock),
      linhas: flightLogRows(m.blocks, m.layout.byBlock),
    }
  }
  const comArea = markFlightDone([], '1', '10:00', daArea.linhas, daArea.voos)

  test.each(Object.keys(SAIDAS))('o voo 1 da Área feito não dá por feito o 1 de %s', (mode) => {
    const p = de(mode)
    expect([...doneLabels(comArea, daArea.voos)]).toEqual(['1'])
    expect(p.voos[0].label).toBe('1')
    expect([...doneLabels(comArea, p.voos)]).toEqual([])
    // e uma linha antiga, só com o rótulo, também é da Área
    expect([...doneLabels([{ n: '1', fim: '10:00' }], p.voos)]).toEqual([])
  })

  test.each(Object.keys(SAIDAS))('%s: ir lá, voar e voltar deixa a marca da Área', (mode) => {
    const p = de(mode)
    const la = syncFlightLog(comArea, p.linhas, p.voos, { add: true })
    const linhaDaArea = comArea.find((l) => l.fim)
    expect(la).toContain(linhaDaArea)
    const feito = markFlightDone(la, '1', '11:00', p.linhas, p.voos)
    expect([...doneLabels(feito, p.voos)]).toEqual(['1'])
    expect([...doneLabels(feito, daArea.voos)]).toEqual(['1'])
    const volta = syncFlightLog(feito, daArea.linhas, daArea.voos, { add: true })
    expect([...doneLabels(volta, daArea.voos)]).toEqual(['1'])
    expect([...doneLabels(volta, p.voos)]).toEqual(['1'])
    expect(volta.filter((l) => l.fim)).toHaveLength(2)
  })

  test('um voo de um modo não conta para outro, nem para uma rota de outro comprimento', () => {
    const c = de('corridor')
    const feito = markFlightDone([], '1', '11:00', c.linhas, c.voos)
    expect([...doneLabels(feito, de('orbit').voos)]).toEqual([])
    const { rota, planta } = c.voos[0].bloco.missao
    const com = (missao) =>
      c.voos.map((v) => ({
        ...v,
        bloco: { ...v.bloco, missao: { ...v.bloco.missao, ...missao } },
      }))
    expect([...doneLabels(feito, com({ rota: rota * 2, planta: planta * 2 }))]).toEqual([])
    // só mais subidas, com outro relevo: em planta é a mesma rota
    expect([...doneLabels(feito, com({ rota: rota * 2 }))]).toEqual(['1'])
  })

  test('uma hora escrita numa linha de outro modo não leva o bloco deste', () => {
    const [linha] = de('orbit').linhas
    expect(editedRow(linha, 'fim', '12:00', daArea.voos).bloco).toBeUndefined()
  })
})

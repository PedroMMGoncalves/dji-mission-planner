/**
 * Várias bases marcadas e uma rota só: a aplicação escolhe uma (as alturas e o contorno
 * das zonas do ficheiro só valem dali) e di-lo no painel das bases, no preflight, nas
 * métricas e no nome do ficheiro, em todos os modos. Com uma só base os nomes não mudam.
 */
import { afterEach, describe, expect, test } from 'vitest'
import DICT from '../../src/i18n.jsx'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { areaExportInput } from '../../src/mission/areaPipeline/exportInput.js'
import {
  circularExportParams,
  corridorExportParams,
  faceExportName,
  orbitExportName,
} from '../../src/mission/exportParams.js'
import { exportedFlightFiles } from '../../src/mission/flightFiles.js'
import { noFlyZones } from '../../src/mission/noFly.js'
import { opsSummary } from '../../src/mission/opsSummary.js'
import { PREFLIGHT_ACTIONS } from '../../src/mission/preflightActions.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { takeoffAmong, takeoffFlights } from '../../src/mission/takeoffBases.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const A = { id: 'b1', label: 'A', point: em(-150, 100), radiusM: null }
const B = { id: 'b2', label: 'B', point: em(-150, -400), radiusM: null }
const C = { id: 'b3', label: 'C', point: em(900, 900), radiusM: null }

let sessao = null
afterEach(async () => {
  await sessao?.fechar()
  sessao = null
})
const abrir = async (bases, split = { mode: 'none' }) => {
  sessao = await abrirSessao()
  await sessao.abrir({
    app: 'dji-mission-planner',
    version: 2,
    ring: rect(0, 0, 200, 200),
    bases,
    split,
  })
  expect(sessao.project.projectError).toBeNull()
  return sessao
}

describe('a área numa rota só', () => {
  test('com duas bases: a linha de cada uma, o voo e o ficheiro dizem que sai da A', async () => {
    const { actions, area } = await abrir([A, B])
    expect(actions.baseRows.map((b) => [b.label, b.leaves])).toEqual([
      ['A', ['A-1']],
      ['B', []],
    ])
    expect(area.refBase.label).toBe('A')
    expect(area.onlyName).toBe(`${area.exportBaseName}_A-1`)
  })
  test('com uma só base: a linha dela tem o voo, e o nome do ficheiro é o de sempre', async () => {
    const { actions, area } = await abrir([A])
    expect(actions.baseRows.map((b) => b.leaves)).toEqual([['A-1']])
    expect(area.onlyName).toBe(area.exportBaseName)
  })
  test('o KMZ e a ficha têm o mesmo nome, e a rota não muda', async () => {
    const { area } = await abrir([A, B])
    const args = {
      missionName: 'x',
      plan: area.planOk,
      terrainResult: null,
      blocks: null,
      layout: null,
      options: { altitude: 80, speed: 8, spacingM: 30, sensorType: 'camera' },
      wpml: null,
      intervalS: null,
      safety: null,
    }
    const sem = buildAreaExport(areaExportInput(args)).params
    const com = buildAreaExport(areaExportInput({ ...args, onlyLabel: 'A-1' })).params
    expect(sem.name).toBe('x_area')
    expect(com).toEqual({ ...sem, name: 'x_area_A-1' })
    // uma divisão que dá um só voo
    const files = { baseName: 'x_area', blockIds: [1] }
    expect(exportedFlightFiles(files)[0].file).toBe('x_area.kmz')
    expect(exportedFlightFiles({ ...files, onlyLabel: 'B-1' })[0].file).toBe('x_area_B-1.kmz')
  })
})

describe('os outros modos', () => {
  const plano = { waypoints: [em(0, 0), em(100, 0)], stats: {} }
  test.each([
    ['corridor', { corridorBase: A }],
    ['circular', { circularBase: A }],
    ['face', { takeoffBase: A }],
    ['orbit', { takeoffBase: A }],
  ])('%s: o voo é da base de onde sai', (modo, extra) => {
    const um = [{ label: 'A-1', baseId: 'b1', baseLabel: 'A' }]
    expect(takeoffFlights(modo, { plan: plano, ...extra })).toEqual(um)
    expect(takeoffFlights(modo, { plan: { error: 'x' }, ...extra })).toEqual([])
    // sem base, ou com a descolagem no chão do alvo, não se diz nenhuma
    expect(takeoffFlights(modo, { plan: plano })).toEqual([])
  })
  test('o corredor dividido: cada voo da sua, e o rótulo C-1 não é a base C', () => {
    const flights = [
      { label: 'C-1', base: A },
      { label: 'C-2', base: B },
    ]
    expect(
      takeoffFlights('corridor', { plan: { ...plano, flights } }).map((f) => [
        f.label,
        f.baseLabel,
      ]),
    ).toEqual([
      ['C-1', 'A'],
      ['C-2', 'B'],
    ])
  })
  test('os nomes dizem a base só com várias marcadas', () => {
    const from = { bases: [A, B], base: A }
    const uma = { bases: [A], base: A }
    const face = { stats: { passCount: 3 } }
    expect(faceExportName('x', face, from)).toBe('x_face_p1-3_A-1')
    expect(faceExportName('x', face, uma)).toBe('x_face_p1-3')
    expect(faceExportName('x', face, { bases: [A, B], base: null })).toBe('x_face_p1-3')
    const orbit = { stats: { capture: 'photo', levelCount: 2 } }
    expect(orbitExportName('x', orbit, from)).toBe('x_orbit_n2_A-1')
    expect(orbitExportName('x', orbit, { ...from, several: true })).toBe('x_orbit_n2_base-A')
    const circ = { ...plano, stats: { circleCount: 4 } }
    const c = (f) => circularExportParams({ missionName: 'x', plan: circ, altitude: 50, from: f })
    expect(c(from).name).toBe('x_circular_n4_A-1')
    expect(c({ ...from, several: true }).name).toBe('x_circular_n4_base-A')
    expect(c(uma).name).toBe('x_circular_n4')
    const cor = { ...plano, lines: [plano.waypoints], stats: { passCount: 1, spacingM: 20 } }
    const k = (f) => corridorExportParams({ missionName: 'x', plan: cor, altitude: 50, from: f })
    expect(k(from).name).toBe('x_corridor_n1_A-1')
    expect(k(uma)).toEqual(k(null))
  })
})

describe('o preflight', () => {
  const waypoints = [em(0, 0, 50), em(200, 0, 50), em(200, 200, 50), em(0, 200, 50)]
  const voos = [{ label: 'A-1', baseId: 'b1', baseLabel: 'A' }]
  const zona = (ring) => ({ zones: noFlyZones([ring], [0], 10), marginM: 10 })
  // entre a base B e o primeiro ponto
  const noMeio = zona(rect(-95, -220, 40, 40))
  const entre = (modo, bases, noFly = null, finishAction = 'goHome') =>
    takeoffAmong(modo, { flights: voos, bases, waypoints, noFly, vlosM: 500, finishAction })
  const itens = (modo, takeoff) =>
    preflightFor(modo, {
      zones: {},
      takeoff,
      noFly: { zones: 0, marginM: 10 },
      [modo === 'area' ? 'plan' : `${modo}Plan`]: { waypoints, stats: { flightTimeS: 60 } },
    }).filter((i) => i.code.startsWith('takeoff-'))

  test.each(['area', 'corridor', 'circular', 'face', 'orbit'])(
    '%s: diz a base, e avisa da outra de onde se atravessa uma zona',
    (modo) => {
      expect(itens(modo, entre(modo, [A, B]))).toEqual([
        { level: 'info', code: 'takeoff-base-one', params: { base: 'A', others: 'B' } },
      ])
      const ditos = itens(modo, entre(modo, [A, B, C], noMeio))
      expect(ditos.map((i) => [i.level, i.code, i.params.other ?? i.params.others])).toEqual([
        ['warn', 'takeoff-other-crosses', 'B'],
        ['info', 'takeoff-base', 'B, C'],
      ])
    },
  )
  test('perto de mais, com a medida', () => {
    // a recta da B ao primeiro ponto passa em (-75, -200); a zona fica a oeste dela
    const perto = entre('area', [A, B], zona(rect(-121, -210, 40, 10)), 'autoLand')
    expect(perto.unsafe).toHaveLength(1)
    expect(perto.unsafe[0].crosses).toBe(false)
    expect(perto.unsafe[0].m).toBeGreaterThan(0)
    expect(perto.unsafe[0].m).toBeLessThan(10)
    expect(itens('area', perto)[0].code).toBe('takeoff-other-near')
  })
  test('na área, a volta só conta quando a missão acaba na base', () => {
    // entre a B e o último ponto, longe da ida
    const volta = zona(rect(-100, -160, 20, 20))
    expect(entre('area', [A, B], volta).unsafe).toHaveLength(1)
    expect(entre('area', [A, B], volta, 'autoLand').unsafe).toEqual([])
  })
  test('com uma base, sem base sabida, ou com os voos repartidos, nada a dizer', () => {
    expect(entre('area', [A])).toBeNull()
    expect(takeoffAmong('face', { flights: [], bases: [A, B], waypoints, vlosM: 1 })).toBeNull()
    const dois = [...voos, { label: 'B-1', baseId: 'b2', baseLabel: 'B' }]
    expect(takeoffAmong('area', { flights: dois, bases: [A, B], waypoints, vlosM: 1 })).toBeNull()
  })
  test('cada código tem texto nas duas línguas e uma acção', () => {
    for (const c of ['base', 'base-one', 'other-crosses', 'other-near']) {
      expect(DICT[`preflight.takeoff-${c}`]?.pt).toBeTruthy()
      expect(DICT[`preflight.takeoff-${c}`]?.en).toBeTruthy()
      expect(PREFLIGHT_ACTIONS[`takeoff-${c}`]).toBeTruthy()
    }
  })
})

test('as métricas levam a base do único voo', () => {
  expect(opsSummary({ singleTimeS: 60, bases: 1, base: 'A' })).toMatchObject({
    bases: 1,
    base: 'A',
  })
  expect(opsSummary({ singleTimeS: 60, bases: 1 }).base).toBeNull()
})

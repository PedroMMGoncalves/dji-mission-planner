/**
 * Os passos do guia «Primeiros passos» (#162, src/mission/guide.js): cada
 * visto diz o que está na missão, o passo actual é o primeiro por fazer, os
 * opcionais não prendem os seguintes, e com bloqueios no preflight nada se
 * dá como pronto a exportar. E a assinatura da exportação, que diz se a
 * missão de agora é a que se exportou.
 */
import { describe, expect, test } from 'vitest'
import * as fc from 'fast-check'
import DICT from '../../src/i18n.jsx'
import { missionGuide } from '../../src/mission/guide.js'
import { exportSignature } from '../../src/mission/areaExport.js'
import { planArea } from '../../src/mission/areaPlan.js'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { missionSignature } from '../../src/mission/exportParams.js'
import { DEFAULT_FACE_CONFIG } from '../../src/utils/faceMode.js'
import { DEFAULT_ORBIT_CONFIG } from '../../src/utils/orbit.js'

/** A página vazia: sem área, sem relevo, o preflight a dizer que não há plano. */
const VAZIA = {
  magnetic: false,
  hasRing: false,
  ringValid: false,
  terrainStatus: 'idle',
  terrainCovers: false,
  terrainFollow: false,
  planOk: false,
  params: DEFAULT_PARAMS,
  bases: 0,
  blockers: 1,
  exported: false,
}
/** A área com o relevo e o plano, pronta a exportar, sem base. */
const PRONTA = {
  ...VAZIA,
  hasRing: true,
  ringValid: true,
  terrainStatus: 'ready',
  terrainCovers: true,
  planOk: true,
  blockers: 0,
}
const GEO = { ...PRONTA, magnetic: true, terrainFollow: true }
const comParams = (s, p) => ({ ...s, params: { ...s.params, ...p } })

const passo = (s, key) => missionGuide(s).steps.find((x) => x.key === key)
const feitos = (s) =>
  missionGuide(s)
    .steps.filter((x) => x.done)
    .map((x) => x.key)

describe('a ordem dos passos', () => {
  test('a Área: área, relevo, parâmetros, base e exportar', () => {
    const g = missionGuide(VAZIA)
    expect(g.steps.map((s) => s.key)).toEqual(['area', 'terrain', 'parameters', 'base', 'export'])
    expect(g).toMatchObject({ n: 1, total: 5, finished: false })
    expect(g.current.key).toBe('area')
  })

  test('a Geofísica: área, relevo, objectivo, calibração, base e exportar', () => {
    const g = missionGuide({ ...VAZIA, magnetic: true })
    expect(g.steps.map((s) => s.key)).toEqual([
      'area',
      'terrain',
      'objective',
      'calibration',
      'base',
      'export',
    ])
    expect(g.current.key).toBe('area')
  })

  test('sem área nada fica feito, mesmo com valores por omissão que serviam', () => {
    expect(feitos(VAZIA)).toEqual([])
    expect(feitos({ ...VAZIA, magnetic: true })).toEqual([])
    const semCal = comParams({ ...VAZIA, magnetic: true }, { magCalibration: false })
    expect(feitos(semCal)).toEqual([])
    // o relevo da área apagada continua carregado
    expect(feitos({ ...VAZIA, terrainStatus: 'ready', terrainCovers: true })).toEqual([])
  })
})

describe('área e relevo', () => {
  test('um contorno que se cruza não é uma área', () => {
    const s = { ...PRONTA, ringValid: false }
    expect(passo(s, 'area')).toMatchObject({ done: false, current: true, note: 'invalid' })
    expect(passo(s, 'terrain').done).toBe(false)
    expect(passo(PRONTA, 'area')).toMatchObject({ done: true, note: 'done' })
  })

  test('o relevo só está feito quando cobre a área, e diz o que falta', () => {
    expect(passo(PRONTA, 'terrain')).toMatchObject({ done: true, note: 'done' })
    for (const [terrainStatus, note] of [
      ['idle', 'todo'],
      ['loading', 'loading'],
      ['error', 'failed'],
      ['ready', 'outside'],
    ])
      expect(passo({ ...PRONTA, terrainStatus, terrainCovers: false }, 'terrain')).toMatchObject({
        done: false,
        current: true,
        note,
      })
  })

  test('com o magnetómetro conta também o seguimento de terreno; na Área não', () => {
    expect(passo(GEO, 'terrain').done).toBe(true)
    expect(passo({ ...GEO, terrainFollow: false }, 'terrain')).toMatchObject({
      done: false,
      note: 'follow',
    })
    expect(passo({ ...PRONTA, terrainFollow: false }, 'terrain').done).toBe(true)
  })
})

describe('parâmetros, objectivo e calibração', () => {
  test('os parâmetros estão feitos quando dão um plano', () => {
    expect(passo(PRONTA, 'parameters')).toMatchObject({ done: true, note: 'done' })
    expect(passo({ ...PRONTA, planOk: false }, 'parameters')).toMatchObject({
      done: false,
      note: 'failed',
    })
  })

  // Reid (1980): espaçamento até 2h para o mapa, h para as derivadas, h/2 para a modelação
  test.each([
    ['map', 200, true],
    ['map', 201, false],
    ['derivatives', 100, true],
    ['derivatives', 101, false],
    ['modelling', 50, true],
    ['modelling', 51, false],
  ])('objectivo %s a 100 m de altura, linhas a %i m: %s', (magObjective, manualSpacing, done) => {
    const s = comParams(GEO, { altitude: 100, manualSpacing, magObjective })
    expect(passo(s, 'objective')).toMatchObject({
      done,
      note: done ? 'done' : 'unfit',
      vars: { h: 100, s: manualSpacing, objective: magObjective },
    })
  })

  test('uma altura por preencher ou um objectivo desconhecido não estão feitos', () => {
    expect(passo(comParams(GEO, { altitude: null }), 'objective').done).toBe(false)
    expect(passo(comParams(GEO, { magObjective: 'outro' }), 'objective').done).toBe(false)
  })

  test('a calibração: ponto marcado, ou desligada; nunca só por estar ligada', () => {
    expect(passo(GEO, 'calibration')).toMatchObject({
      done: false,
      // sem o ponto o preflight avisa: ou se marca, ou se desliga
      optional: false,
      current: true,
      note: 'todo',
    })
    expect(passo(comParams(GEO, { magCalPlaced: true }), 'calibration')).toMatchObject({
      done: true,
      note: 'done',
    })
    // desligada fica feita, com ou sem ponto, e o texto di-lo
    for (const magCalPlaced of [false, true])
      expect(
        passo(comParams(GEO, { magCalibration: false, magCalPlaced }), 'calibration'),
      ).toMatchObject({ done: true, note: 'off' })
  })
})

describe('base e exportar', () => {
  test('a base é opcional: por fazer é o passo actual, saltada passa ao seguinte', () => {
    expect(missionGuide(PRONTA)).toMatchObject({ n: 4, current: { key: 'base', optional: true } })
    const saltada = missionGuide({ ...PRONTA, skipped: ['base'] })
    expect(saltada).toMatchObject({ n: 5, current: { key: 'export', note: 'ready' } })
    // saltar não é fazer
    expect(saltada.steps[3]).toMatchObject({ key: 'base', done: false })
    expect(missionGuide({ ...PRONTA, bases: 2 }).current.key).toBe('export')
    expect(passo({ ...PRONTA, bases: 2 }, 'base')).toMatchObject({ done: true, vars: { n: 2 } })
  })

  test('só os opcionais se saltam', () => {
    expect(missionGuide({ ...VAZIA, skipped: ['area', 'terrain'] }).current.key).toBe('area')
  })

  test('por fazer, os opcionais não prendem o exportar', () => {
    expect(passo(PRONTA, 'export')).toMatchObject({ done: false, note: 'ready' })
    expect(passo(GEO, 'export').note).toBe('ready')
    // exportada sem base nem calibração: o guia acaba, e o visto da base não aparece
    const g = missionGuide({ ...GEO, exported: true })
    expect(g).toMatchObject({ finished: true, current: null, n: 6, total: 6 })
    expect(g.steps.filter((s) => !s.done).map((s) => s.key)).toEqual(['calibration', 'base'])
    expect(g.steps.some((s) => s.current)).toBe(false)
  })

  test('com bloqueios não está pronto, nem feito, mesmo já exportada', () => {
    for (const exported of [false, true]) {
      const g = missionGuide({ ...PRONTA, bases: 1, blockers: 2, exported })
      expect(g).toMatchObject({ finished: false, current: { key: 'export', note: 'blocked' } })
      expect(g.current).toMatchObject({ done: false, vars: { n: 2 } })
    }
    // sem área, o bloqueio é só não haver plano: não se fala dele
    expect(passo(VAZIA, 'export').note).toBe('todo')
  })

  test('sem plano não há nada pronto, mesmo que ninguém bloqueie', () => {
    expect(passo({ ...PRONTA, planOk: false }, 'export')).toMatchObject({
      done: false,
      note: 'todo',
    })
  })

  test('mudar a missão depois de exportar volta a pôr o exportar por fazer', () => {
    const s = { ...PRONTA, bases: 1 }
    expect(missionGuide({ ...s, exported: true }).finished).toBe(true)
    expect(missionGuide({ ...s, exported: false }).current).toMatchObject({
      key: 'export',
      note: 'ready',
    })
  })
})

describe('qualquer estado', () => {
  const estado = fc.record({
    magnetic: fc.boolean(),
    hasRing: fc.boolean(),
    ringValid: fc.boolean(),
    terrainStatus: fc.constantFrom('idle', 'loading', 'ready', 'error'),
    terrainCovers: fc.boolean(),
    terrainFollow: fc.boolean(),
    planOk: fc.boolean(),
    params: fc.record({
      altitude: fc.integer({ min: 5, max: 300 }),
      manualSpacing: fc.integer({ min: 1, max: 600 }),
      magObjective: fc.constantFrom('map', 'derivatives', 'modelling'),
      magCalibration: fc.boolean(),
      magCalPlaced: fc.boolean(),
    }),
    bases: fc.nat(3),
    blockers: fc.nat(3),
    exported: fc.boolean(),
    skipped: fc.subarray(['base', 'calibration', 'area']),
  })

  test('o actual é o primeiro por fazer que não se saltou, e cada texto existe', () => {
    fc.assert(
      fc.property(estado, (s) => {
        const g = missionGuide(s)
        expect(g.finished).toBe(g.current === null)
        expect(g.steps.filter((x) => x.current)).toEqual(g.current ? [g.current] : [])
        if (g.current) {
          expect(g.current).toBe(g.steps[g.n - 1])
          for (const antes of g.steps.slice(0, g.n - 1))
            expect(antes.done || (antes.optional && s.skipped.includes(antes.key))).toBe(true)
        }
        for (const x of g.steps) {
          expect(DICT[`guide.${x.key}`], x.key).toBeTruthy()
          if (x.key === 'area' && x.note === 'todo') continue
          expect(DICT[`guide.${x.key}.${x.note}`], `${x.key}.${x.note}`).toBeTruthy()
          if (x.key === 'objective') expect(DICT[`guide.obj.${x.vars.objective}`]).toBeTruthy()
        }
      }),
    )
  })
})

describe('a assinatura da exportação', () => {
  const ring = [
    [0, 0],
    [0.003, 0],
    [0.003, 0.002],
    [0, 0.002],
    [0, 0],
  ]
  const args = (muda = {}, angleDeg = 90) => ({
    missionName: 'teste',
    plan: planArea(ring, null, { spacingM: 50, angleDeg, photoIntervalM: 20, speed: 10 }),
    spacingM: 50,
    sensorType: 'camera',
    altitude: 100,
    speed: 10,
    wpml: {},
    photoIntervalM: 20,
    triggerMode: 'distance',
    gimbalPitch: -90,
    ...muda,
  })

  test('a mesma missão, calculada de novo, dá a mesma assinatura', () => {
    expect(exportSignature(args())).toBe(exportSignature(args()))
    expect(exportSignature(args())).toEqual(expect.any(String))
  })

  test('muda com o nome, a altura, a velocidade e a rota', () => {
    const uma = exportSignature(args())
    for (const outra of [
      args({ missionName: 'outra' }),
      args({ altitude: 90 }),
      args({ speed: 8 }),
      args({}, 0),
    ])
      expect(exportSignature(outra)).not.toBe(uma)
  })

  test('sem plano exportável não há assinatura', () => {
    expect(exportSignature(args({ plan: null }))).toBeNull()
    expect(exportSignature(args({ plan: { waypoints: [] } }))).toBeNull()
  })
})

/* ---- Face, Órbita, Corredor e Circular (#167) --------------------------- */
const NOVO = { hasRing: false, ringValid: true, terrainStatus: 'idle', planOk: false }
const FEITO = { ...NOVO, hasRing: true, terrainStatus: 'ready', planOk: true, blockers: 0 }
const SEM = { bases: 0, blockers: 1, exported: false }
const FACE = {
  ...SEM,
  ...FEITO,
  mode: 'face',
  cameraOk: true,
  localTerrain: false,
  clearanceOk: null,
  takeoff: { mode: 'target' },
  params: DEFAULT_FACE_CONFIG,
}
const ORBITA = {
  ...SEM,
  ...FEITO,
  mode: 'orbit',
  takeoff: { mode: 'target' },
  params: DEFAULT_ORBIT_CONFIG,
}
const CORREDOR = { ...SEM, ...FEITO, mode: 'corridor', terrainCovers: true, params: {} }
const CIRCULAR = { ...CORREDOR, mode: 'circular', circles: 12, maxCircles: 2000 }

describe('os passos da Face, da Órbita, do Corredor e do Circular', () => {
  test.each([
    [FACE, 'foot,faceParams,clearance,takeoff,export'],
    [ORBITA, 'poi,orbitParams,takeoff,export'],
    [CORREDOR, 'axis,terrain,parameters,base,export'],
    [CIRCULAR, 'area,terrain,circles,base,export'],
  ])('sem geometria nada está feito, nem com o que ficou de outro modo', (s, passos) => {
    const g = missionGuide({ ...s, hasRing: false, planOk: false, blockers: 1 })
    expect(g.steps.map((x) => x.key).join()).toBe(passos)
    expect(g).toMatchObject({ n: 1, finished: false })
    expect(g.steps.filter((x) => x.done)).toEqual([])
    expect(g.steps.every((x) => x.note === 'todo')).toBe(true)
  })

  test('o lado do voo e a descolagem por omissão ficam por fazer até se confirmarem', () => {
    expect(feitos(FACE)).toEqual(['foot'])
    expect(missionGuide(FACE).current).toMatchObject({
      key: 'faceParams',
      note: 'confirm',
      optional: false,
      vars: { side: 'left' },
    })
    // não os prendem os saltos: não são opcionais
    expect(missionGuide({ ...FACE, skipped: ['faceParams'] }).current.key).toBe('faceParams')
    const lado = { ...FACE, confirmed: ['faceParams'], skipped: ['clearance'] }
    expect(missionGuide(lado).current).toMatchObject({ key: 'takeoff', note: 'confirm' })
    const tudo = { ...lado, confirmed: ['faceParams', 'takeoff'] }
    expect(missionGuide(tudo).current).toMatchObject({ key: 'export', note: 'ready' })
    // exportada sem confirmar: o guia acaba, sem o visto no que não se confirmou
    const g = missionGuide({ ...FACE, exported: true })
    expect(g.finished).toBe(true)
    expect(g.steps.filter((x) => x.done).map((x) => x.key)).toEqual(['foot', 'export'])
  })

  test('a face sem câmara ou sem plano não se confirma', () => {
    const s = { ...FACE, confirmed: ['faceParams', 'takeoff'], planOk: false }
    expect(passo(s, 'faceParams')).toMatchObject({ done: false, note: 'failed' })
    expect(passo({ ...s, cameraOk: false }, 'faceParams')).toMatchObject({
      done: false,
      note: 'camera',
    })
    expect(passo(s, 'takeoff').done).toBe(false)
  })

  test.each([
    [{}, 'todo', false, true],
    [{ terrainStatus: 'loading' }, 'loading', false, true],
    [{ terrainStatus: 'error' }, 'failed', false, true],
    [{ localTerrain: true }, 'outside', false, true],
    // curta de mais bloqueia a exportação: não se salta
    [{ localTerrain: true, clearanceOk: false }, 'short', false, false],
    [{ localTerrain: true, clearanceOk: true }, 'done', true, true],
  ])('a folga da face com %o: %s', (muda, note, done, optional) => {
    expect(passo({ ...FACE, ...muda }, 'clearance')).toMatchObject({ note, done, optional })
  })

  test.each([
    [{ mode: 'base', base: { label: 'B' } }, 'ready', 'onBase', true],
    [{ mode: 'base', error: 'base-missing' }, 'ready', 'failed', false],
    [{ mode: 'base', error: 'terrain-missing' }, 'loading', 'loading', false],
    [null, 'ready', 'confirm', false],
  ])('a descolagem %o com o relevo %s: %s', (takeoff, terrainStatus, note, done) => {
    for (const s of [FACE, ORBITA])
      expect(passo({ ...s, takeoff, terrainStatus }, 'takeoff')).toMatchObject({ note, done })
    // um erro não passa por se ter confirmado antes
    const antes = { ...FACE, takeoff, terrainStatus, confirmed: ['takeoff'] }
    if (takeoff?.error) expect(passo(antes, 'takeoff').done).toBe(false)
  })

  test('o alvo a 0 m confirma-se; uma altura escrita, ou várias inclinações, não', () => {
    expect(passo(ORBITA, 'orbitParams')).toMatchObject({ done: false, note: 'confirm' })
    expect(passo({ ...ORBITA, confirmed: ['orbitParams'] }, 'orbitParams').done).toBe(true)
    expect(passo(comParams(ORBITA, { poiHeightM: 12 }), 'orbitParams')).toMatchObject({
      done: true,
      vars: { h: 12 },
    })
    expect(passo(comParams(ORBITA, { capture: 'multi' }), 'orbitParams').done).toBe(true)
    expect(passo({ ...ORBITA, planOk: false }, 'orbitParams').note).toBe('failed')
  })

  test('o corredor: relevo da faixa, parâmetros com plano, base opcional', () => {
    expect(feitos(CORREDOR)).toEqual(['axis', 'terrain', 'parameters'])
    expect(missionGuide(CORREDOR).current).toMatchObject({ key: 'base', optional: true })
    expect(passo({ ...CORREDOR, terrainCovers: false }, 'terrain').note).toBe('outside')
    expect(passo({ ...CORREDOR, planOk: false }, 'parameters').note).toBe('failed')
    expect(missionGuide({ ...CORREDOR, skipped: ['base'] }).current.key).toBe('export')
  })

  test('o circular com círculos a mais não tem plano, e o passo diz quantos', () => {
    expect(feitos(CIRCULAR)).toEqual(['area', 'terrain', 'circles'])
    const s = { ...CIRCULAR, planOk: false, planError: 'too-many-circles', circles: 4100 }
    expect(missionGuide(s).current).toMatchObject({
      key: 'circles',
      done: false,
      note: 'tooMany',
      vars: { n: 4100, max: 2000 },
    })
    expect(passo({ ...s, planError: 'invalid-radius' }, 'circles').note).toBe('failed')
    expect(passo({ ...CIRCULAR, ringValid: false }, 'area').note).toBe('invalid')
  })

  test('com qualquer estado, cada passo tem título e texto em pt e en', () => {
    const estado = fc.record({
      mode: fc.constantFrom('face', 'orbit', 'corridor', 'circular'),
      hasRing: fc.boolean(),
      ringValid: fc.boolean(),
      terrainStatus: fc.constantFrom('idle', 'loading', 'ready', 'error'),
      terrainCovers: fc.boolean(),
      planOk: fc.boolean(),
      planError: fc.constantFrom(null, 'too-many-circles', 'outro'),
      cameraOk: fc.boolean(),
      localTerrain: fc.boolean(),
      clearanceOk: fc.constantFrom(null, true, false),
      takeoff: fc.constantFrom(
        null,
        { mode: 'target' },
        { mode: 'base', base: { label: 'A' } },
        { mode: 'base', error: 'terrain-missing' },
      ),
      params: fc.record({
        side: fc.constantFrom('left', 'right'),
        poiHeightM: fc.constantFrom(0, 10),
        capture: fc.constantFrom('photo', 'multi'),
      }),
      bases: fc.nat(1),
      blockers: fc.nat(1),
      exported: fc.boolean(),
      skipped: fc.subarray(['base', 'clearance']),
      confirmed: fc.subarray(['faceParams', 'orbitParams', 'takeoff']),
    })
    fc.assert(
      fc.property(estado, (s) => {
        const g = missionGuide(s)
        expect(g.finished).toBe(g.current === null)
        expect(DICT[`guide.${g.steps[0].key}.first`]).toBeTruthy()
        for (const x of g.steps) {
          expect(DICT[`guide.${x.key}`], x.key).toBeTruthy()
          const texto =
            DICT[`guide.${x.text}.${x.note}`] ??
            // o único texto em três frases: só na Área
            (x.text === 'area' && x.note === 'todo' ? null : DICT[`guide.${x.key}.${x.note}`])
          expect(texto?.pt && texto?.en, `${x.text}.${x.note}`).toBeTruthy()
          if (x.vars.side) expect(DICT[`guide.side.${x.vars.side}`]).toBeTruthy()
          // um valor por omissão por confirmar nunca leva o visto
          if (x.note === 'confirm') expect(x.done).toBe(false)
        }
      }),
    )
  })

  test('a assinatura muda com a rota e com os blocos, e só há com rota', () => {
    const params = {
      name: 'x',
      waypoints: [
        [0, 0],
        [0, 1],
      ],
      speed: 5,
    }
    const uma = missionSignature(params)
    expect(missionSignature({ ...params })).toBe(uma)
    expect(missionSignature({ ...params, speed: 6 })).not.toBe(uma)
    expect(missionSignature(params, [{ id: 1 }])).not.toBe(uma)
    expect(missionSignature(null)).toBeNull()
    expect(missionSignature({ waypoints: [[0, 0]] })).toBeNull()
  })
})

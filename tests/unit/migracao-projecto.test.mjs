/**
 * A migração dos projectos numa só camada (src/mission/projectMigration.js,
 * #222): cada formato antigo passa ao de agora uma vez, ao abrir, com a versão
 * de origem à vista; os valores inválidos passam à omissão e dizem-se; migrar
 * outra vez não muda nada; e o que se grava a seguir passa no esquema publicado.
 */
import { readFileSync } from 'node:fs'
import Ajv2020 from 'ajv/dist/2020.js'
import * as fc from 'fast-check'
import { afterEach, describe, expect, test } from 'vitest'
import { abrirSessao } from '../lib/sessao.mjs'
import { predictFromProject, renderMarkdown } from '../../tools/lib/planeado.mjs'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { noFlyZones, routeCrossings } from '../../src/mission/noFly.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject, serializeProject } from '../../src/mission/project.js'
import {
  BATTERY_RULES,
  CUSTOM_RULES,
  PARAM_RULES,
  SPLIT_RULES,
  TERRAIN_RULES,
  TUNING_RULES,
} from '../../src/mission/projectFields.js'
import {
  PROJECT_FORMAT,
  followsEquipment,
  migrateProject,
} from '../../src/mission/projectMigration.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const em = (x, y) => [-8 + x / metersPerDegLon(38.7), 38.7 + y / M_PER_DEG_LAT]
const ring = [em(0, 0), em(900, 0), em(900, 700), em(0, 700)]
const schema = JSON.parse(
  readFileSync(new URL('../../public/schema/project-v3.schema.json', import.meta.url), 'utf8'),
)
const ajv = new Ajv2020({ allErrors: true, strict: true })
const valida = ajv.compile(schema)
const erros = (f) => (valida(f) ? [] : valida.errors.map((e) => `${e.instancePath} ${e.message}`))
const json = (v) => JSON.parse(JSON.stringify(v))
const gravar = (n) => json(serializeProject(n))
/** Um projecto no formato de agora. */
const hoje = (mais = {}) => ({
  ...gravar({
    drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE', rtk: false },
    battery: { batteryId: 'padrao', usefulMin: 25 },
    params: DEFAULT_PARAMS,
    split: DEFAULT_SPLIT,
    ring,
    areaOrigin: 'draw',
    bases: [{ id: 'b1', label: 'A', point: em(0, 0), radiusM: null }],
  }),
  ...mais,
})

let sessao = null
afterEach(async () => {
  await sessao?.fechar()
  sessao = null
})

describe('os formatos, com a versão de origem', () => {
  const formato = (p) => migrateProject(p).from.format
  test('o de agora fica como está', () => {
    const p = hoje()
    const m = migrateProject(p)
    expect(m.from).toEqual({ version: 3, appVersion: null, format: PROJECT_FORMAT })
    expect(m.corrected).toEqual([])
    expect(json(m.project)).toEqual(json({ ...p, modeMemory: null }))
  })

  test('1: droneId e a duração na divisão', () => {
    const m = migrateProject({ version: 1, droneId: 'M300RTK', split: { batteryMin: 40 }, ring })
    expect(m.from).toEqual({ version: 1, appVersion: null, format: 1 })
    expect(m.project).toMatchObject({
      version: 3,
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      battery: { batteryId: null, usefulMin: 28 },
      split: { reservePct: 0, mosaic: 4 },
    })
    for (const k of ['droneId', 'batteryByCombo']) expect(m.project).not.toHaveProperty(k)
    expect(m.project.split).not.toHaveProperty('batteryMin')
  })

  test('2: sem bateria, ou com a reserva à parte', () => {
    const { reservePct: _r, ...split } = DEFAULT_SPLIT
    const { battery: _b, ...sem } = hoje({ version: 2, appVersion: '1.2.0', split })
    expect(migrateProject(sem).from).toEqual({ version: 2, appVersion: '1.2.0', format: 2 })
    expect(migrateProject(sem).project.battery.usefulMin).toBe(31.5) // 45 min, 30 %
    const reserva = hoje({ split: { ...DEFAULT_SPLIT, reservePct: 20 } })
    expect(formato(reserva)).toBe(2)
    expect(migrateProject(reserva).project.battery.usefulMin).toBe(20)
  })

  test('3: base única, outra divisão, escolhas sem ela e marcas em falta', () => {
    const { bases: _b, ...semBases } = hoje()
    const { tileOrientationAuto: _t, ...split } = DEFAULT_SPLIT
    for (const p of [
      { ...semBases, basePoint: em(5, 5) },
      hoje({ split: { ...DEFAULT_SPLIT, mosaic: 2 } }),
      hoje({ split }),
      hoje({ disabledTiles: [1] }),
      hoje({ blockBase: { 1: 'b1' } }),
      hoje({ missionMode: 'circular', circularConfig: { radiusM: 40 } }),
      hoje({ missionMode: 'corridor', drone: { aircraftId: 'M400', payloadId: 'R3' } }),
    ]) {
      expect(formato(p)).toBe(3)
      expect(formato(migrateProject(p).project)).toBe(PROJECT_FORMAT)
    }
  })

  test('o que não é um projecto recusa-se', () => {
    for (const p of [null, 'x', [], {}, { version: 4 }, { version: 2, ring: [em(0, 0)] }])
      expect(migrateProject(p)).toBeNull()
  })
})

describe('valores inválidos: passam à omissão, e dizem-se', () => {
  const mau = () => ({
    split: { ...DEFAULT_SPLIT, mode: 'tiles', tileSize: -250, maxSide: 1e300 },
    battery: { batteryId: 5, usefulMin: 'x' },
    params: { ...DEFAULT_PARAMS, altitude: -10, triggerMode: 'zz', crosshatch: 'sim' },
  })
  const campos = [
    { field: 'params.altitude', from: -10, to: 100 },
    { field: 'params.triggerMode', from: 'zz', to: 'distance' },
    { field: 'params.crosshatch', from: 'sim', to: false },
    { field: 'split.maxSide', from: 1e300, to: 500 },
    { field: 'split.tileSize', from: -250, to: 250 },
    { field: 'battery.batteryId', from: 5, to: null },
    { field: 'battery.usefulMin', from: 'x', to: null },
  ]
  const ordem = (l) => [...l].sort((a, b) => a.field.localeCompare(b.field))

  test('no motor sem interface: um aviso com os campos, e a bateria do equipamento', () => {
    const p = planMissionFromProject(normalizeProject(hoje(mau())))
    expect(p.warnings.map((w) => w.code)).toEqual(['values-corrected'])
    expect(ordem(p.warnings[0].fields)).toEqual(ordem(campos))
    expect(p.split.tileSize).toBe(250)
    expect(p.params.altitude).toBe(100)
    // o tempo util do equipamento, e nao a duracao nominal
    expect(p.batteryMin).toBeLessThan(45)
    const texto = renderMarkdown(predictFromProject(hoje(mau())), [], [])
    expect(texto).toContain('split.tileSize: -250 -> 250')
    expect(renderMarkdown(predictFromProject(hoje()), [], [])).not.toContain('Aviso')
  })

  test('no painel: a mesma lista, até se dispensar; o que se grava passa no esquema', async () => {
    sessao = await abrirSessao()
    await sessao.abrir(hoje(mau()))
    expect(ordem(sessao.project.corrected)).toEqual(ordem(campos))
    expect(sessao.geom.split.tileSize).toBe(250)
    const f = sessao.gravado()
    expect(erros(f)).toEqual([])
    expect(normalizeProject(f).migration.corrected).toEqual([])
    await sessao.act(() => sessao.project.dismissCorrected())
    expect(sessao.project.corrected).toEqual([])
    // outro projecto, sem erros, nao herda a lista
    await sessao.abrir(hoje(mau()))
    await sessao.abrir(hoje())
    expect(sessao.project.corrected).toEqual([])
  })

  test('uma parte inteira que não é um objecto', () => {
    const { corrected } = migrateProject(hoje({ split: 'x', params: [], battery: 7 }))
    expect(corrected.map((c) => c.field)).toEqual(['params', 'split', 'battery'])
  })

  test('nada fica menos seguro: as marcas e a margem das zonas, e a folga', () => {
    const split = { ...DEFAULT_SPLIT, noFlyZones: [0, 'x', -1], noFlyMarginM: 900, slackPct: 90 }
    const m = migrateProject(hoje({ split }))
    expect(m.project.split).toMatchObject({ noFlyZones: [0], noFlyMarginM: 500, slackPct: 30 })
    expect(m.corrected.map((c) => c.field)).toEqual([
      'split.slackPct',
      'split.noFlyMarginM',
      'split.noFlyZones',
    ])
    const baixa = migrateProject(hoje({ split: { ...split, noFlyMarginM: 0 } }))
    expect(baixa.project.split.noFlyMarginM).toBe(DEFAULT_SPLIT.noFlyMarginM)
  })

  // #264: fora de `params`, `split`, `battery` e `terrainFollow`
  describe('a âncora, as bases, os pontos e a aeronave', () => {
    const anchor = { center: em(450, 350), length: 1500, width: 900, orientation: 90 }
    const daAncora = (a, mais = {}) => hoje({ areaOrigin: 'anchor', anchor: a, ...mais })
    const corrigidos = (p) => migrateProject(p).corrected
    const campo = (p) => corrigidos(p).map((c) => c.field)
    const avisado = (p) => planMissionFromProject(normalizeProject(p)).warnings.map((w) => w.code)

    test('com contorno gravado, uma âncora inválida não muda a área, e diz-se', async () => {
      for (const [k, v] of [
        ['length', '1500'],
        ['width', -1],
        ['orientation', 'norte'],
        ['center', ['-8', '38.7']],
        ['cols', '2'],
        ['rows', 0],
      ]) {
        const p = daAncora({ ...anchor, [k]: v })
        const n = normalizeProject(p)
        expect(campo(p), k).toEqual([`anchor.${k}`, 'areaOrigin'])
        expect(n.areaOrigin).toBe('draw')
        expect(n.anchor.center).toBeNull()
        expect(planMissionFromProject(n).ring).toEqual(ring)
        expect(avisado(p)).toEqual(['values-corrected'])
      }
      expect(campo(daAncora('x'))).toEqual(['anchor', 'areaOrigin'])
      expect(campo(daAncora([]))).toEqual(['anchor', 'areaOrigin'])
      sessao = await abrirSessao()
      await sessao.abrir(daAncora({ ...anchor, length: '1500' }))
      expect(sessao.geom.ring).toEqual(ring)
      expect(sessao.project.corrected.map((c) => c.field)).toEqual(['anchor.length', 'areaOrigin'])
      const f = sessao.gravado()
      expect(erros(f)).toEqual([])
      expect(normalizeProject(f).migration.corrected).toEqual([])
    })

    test('só a forma inválida, ou sem contorno gravado: a área é a da âncora', () => {
      const forma = daAncora({ ...anchor, shape: 'tri' })
      expect(campo(forma)).toEqual(['anchor.shape'])
      expect(normalizeProject(forma).areaOrigin).toBe('anchor')
      const sem = daAncora({ ...anchor, width: 'x' }, { ring: null })
      expect(corrigidos(sem)).toEqual([{ field: 'anchor.width', from: 'x', to: 300 }])
      expect(planMissionFromProject(normalizeProject(sem)).ring).toHaveLength(4)
      // sem área da âncora, a âncora inválida também se diz
      expect(campo(hoje({ anchor: { center: null, cols: 1.5 } }))).toEqual(['anchor.cols'])
      expect(campo(daAncora(anchor))).toEqual([])
    })

    test('a grelha tem as células de uma divisão, no máximo', () => {
      const grelha = (cols, rows) => daAncora({ ...anchor, cols, rows })
      expect(campo(grelha(40, 20))).toEqual([])
      expect(planMissionFromProject(normalizeProject(grelha(4, 2))).activeCells).toHaveLength(8)
      expect(campo(grelha(800, 1))).toEqual([])
      expect(campo(grelha(801, 1))).toEqual(['anchor.cols', 'areaOrigin'])
      expect(campo(grelha(41, 20))).toEqual(['anchor.cols', 'anchor.rows', 'areaOrigin'])
      expect(campo(grelha(3000, 3000))).toEqual(['anchor.cols', 'anchor.rows', 'areaOrigin'])
      expect(normalizeProject(grelha(3000, 3000)).anchor).toMatchObject({ cols: 1, rows: 1 })
      expect(erros(grelha(801, 1))).toHaveLength(1)
    })

    test('células ao lado de uma área da âncora: uma só regra, no painel e no motor', async () => {
      const cells = [
        [em(0, 0), em(450, 0), em(450, 700), em(0, 700)],
        [em(450, 0), em(900, 0), em(900, 700), em(450, 700)],
      ]
      const split = { ...DEFAULT_SPLIT, mode: 'none' }
      for (const [p, campos, n] of [
        // a âncora refaz a área: as células são as dela
        [daAncora({ ...anchor, cols: 2, rows: 2 }, { cells, split }), ['cells'], 4],
        // sem centro não a refaz: vale o que está gravado
        [daAncora({ ...anchor, center: null }, { cells, split }), ['areaOrigin'], 2],
        [daAncora({ ...anchor, cols: 'x' }, { cells, split }), ['anchor.cols', 'areaOrigin'], 2],
      ]) {
        expect(campo(p)).toEqual(campos)
        const motor = planMissionFromProject(normalizeProject(p))
        expect(motor.activeCells).toHaveLength(n)
        sessao = await abrirSessao()
        await sessao.abrir(p)
        expect(sessao.geom.activeCells).toEqual(motor.activeCells)
        expect(sessao.geom.ring).toEqual(motor.ring)
        expect(sessao.area.blocks?.length).toBe(motor.blocks?.length)
        await sessao.fechar()
        sessao = null
      }
    })

    test('buracos ou células que não são uma lista: o ficheiro recusa-se', () => {
      for (const v of [{ 0: ring }, 'x', 5, false]) {
        expect(normalizeProject(hoje({ holes: v }))).toBeNull()
        expect(normalizeProject(hoje({ cells: v }))).toBeNull()
      }
      expect(normalizeProject(hoje({ holes: null, cells: null })).holes).toEqual([])
    })

    test('bases sem ponto e raios fora do intervalo', () => {
      const base = { id: 'b1', label: 'A', point: em(0, 0) }
      const texto = { id: 'b2', label: 'B', point: ['-8', '38.7'] }
      const p = hoje({
        bases: [
          texto,
          { ...base, radiusM: 900 },
          { ...base, id: 'c', label: 'C', radiusM: '40' },
          { ...base, id: 'd', label: 'D', radiusM: 'x' },
          null,
        ],
      })
      expect(corrigidos(p)).toEqual([
        { field: 'bases.0', from: texto, to: null },
        { field: 'bases.1.radiusM', from: 900, to: 500 },
        { field: 'bases.3.radiusM', from: 'x', to: null },
        { field: 'bases.4', from: null, to: null },
      ])
      expect(normalizeProject(p).bases.map((b) => b.radiusM)).toEqual([500, 40, null])
      expect(campo(hoje({ bases: 'x' }))).toEqual(['bases'])
      expect(campo(hoje({ bases: undefined, basePoint: ['a', 1] }))).toEqual(['basePoint'])
      expect(campo(hoje({ bases: undefined, basePoint: em(1, 1) }))).toEqual([])
      expect(['bases.3.radiusM', 'battery.usefulMin'].every(followsEquipment)).toBe(true)
      expect(['bases.0', 'cells', 'batteryByCombo'].some(followsEquipment)).toBe(false)
    })

    test('pontos de inspecção: sem coordenadas saem; altura, rumo e inclinação na omissão', () => {
      const ok = { id: 1, label: 'P01', point: em(1, 1), heightM: 40, heading: null, photo: true }
      const p = hoje({
        inspectPoints: [
          ok,
          { id: 2, point: ['-8', '38'] },
          { id: 3, point: em(2, 2), heightM: '55', heading: 'n', gimbalPitch: -130, hoverS: 2 },
          { id: 4, point: em(3, 3), heightM: 'x' },
        ],
      })
      expect(corrigidos(p)).toEqual([
        { field: 'inspectPoints.1', from: { id: 2, point: ['-8', '38'] }, to: null },
        { field: 'inspectPoints.2.heading', from: 'n', to: null },
        { field: 'inspectPoints.2.gimbalPitch', from: -130, to: null },
        { field: 'inspectPoints.3.heightM', from: 'x', to: 30 },
      ])
      const { inspectPoints } = normalizeProject(p)
      expect(inspectPoints[0]).toEqual(ok)
      expect(inspectPoints.map((q) => q.heightM)).toEqual([40, 55, 30])
      expect(campo(hoje({ inspectPoints: {} }))).toEqual(['inspectPoints'])
      expect(normalizeProject(hoje({ inspectPoints: {} })).inspectPoints).toBeUndefined()
    })

    test('a duração por combinação: em texto lê-se como número; ilegível, a do catálogo, e diz-se', () => {
      const p = (v, key = 'M3E:M3E_WIDE') =>
        hoje({
          battery: undefined,
          batteryByCombo: key ? { [key]: v } : v,
          split: { ...DEFAULT_SPLIT, reservePct: 20 },
        })
      const util = (q) => normalizeProject(q).battery.usefulMin
      expect(util(p('30'))).toBe(24)
      expect(util(p(30))).toBe(24)
      expect(campo(p('30'))).toEqual([])
      expect(util(p('trinta'))).toBe(36)
      expect(corrigidos(p('trinta'))).toEqual([
        { field: 'batteryByCombo.M3E:M3E_WIDE', from: 'trinta', to: 45 },
      ])
      expect(campo(p(' '))).toEqual(['batteryByCombo.M3E:M3E_WIDE'])
      expect(campo(p('x', null))).toEqual(['batteryByCombo'])
      // a de outra combinação, ou ao lado de `battery`, não conta para nada
      expect(campo(p('x', 'M300RTK:P1'))).toEqual([])
      expect(campo(hoje({ batteryByCombo: 'x' }))).toEqual([])
    })

    test('uma aeronave ou um payload que não são do catálogo', () => {
      expect(corrigidos(hoje({ drone: { aircraftId: 'M4X', payloadId: 'M3E_WIDE' } }))).toEqual([
        { field: 'drone.aircraftId', from: 'M4X', to: 'M3E' },
      ])
      expect(campo(hoje({ drone: { aircraftId: 'M300RTK', payloadId: 'L9' } }))).toEqual([
        'drone.payloadId',
      ])
      const suporte = { aircraftId: 'M3E', payloadId: 'M3E_WIDE', payloadPositionIndex: 2 }
      expect(corrigidos(hoje({ drone: suporte }))).toEqual([
        { field: 'drone.payloadPositionIndex', from: 2, to: 0 },
      ])
      expect(campo(hoje({ drone: 7 }))).toEqual(['drone'])
      expect(corrigidos({ version: 1, droneId: 'X9', ring })).toEqual([
        { field: 'droneId', from: 'X9', to: 'M3E' },
      ])
      expect(campo({ version: 1, droneId: 'M300RTK', ring })).toEqual([])
      expect(avisado(hoje({ drone: 7 }))).toEqual(['values-corrected'])
    })
  })

  // #264, o que faltava: fora da âncora, das bases sem ponto e dos pontos
  describe('o separador, o sensor próprio, as afinações, os GCP, a segurança e as bases', () => {
    const corrigidos = (p) => migrateProject(p).corrected
    const campo = (p) => corrigidos(p).map((c) => c.field)
    const avisado = (p) => planMissionFromProject(normalizeProject(p)).warnings.map((w) => w.code)

    test('missionMode e wpmlVersion', () => {
      expect(corrigidos(hoje({ missionMode: 'zz' }))).toEqual([
        { field: 'missionMode', from: 'zz', to: 'area' },
      ])
      expect(normalizeProject(hoje({ missionMode: 'zz' })).missionMode).toBeUndefined()
      expect(corrigidos(hoje({ wpmlVersion: '9.9' }))).toEqual([
        { field: 'wpmlVersion', from: '9.9', to: '1.0.2' },
      ])
      expect(normalizeProject(hoje({ wpmlVersion: '9.9' })).wpmlVersion).toBe('1.0.2')
      for (const k of ['missionMode', 'wpmlVersion'])
        expect(avisado(hoje({ [k]: 7 })), k).toEqual(['values-corrected'])
      // em falta, vale a da aeronave e não é uma correcção
      const m400 = hoje({
        drone: { aircraftId: 'M400', payloadId: 'L3' },
        wpmlVersion: undefined,
      })
      expect(campo(m400)).toEqual([])
      expect(normalizeProject(m400).wpmlVersion).toBe('1.0.6')
    })

    test('custom: a óptica na omissão, os enums por declarar e a confirmação com eles', () => {
      const custom = {
        mode: 'radar',
        sensorWidth: -1,
        focalLength: '50',
        fov: 200,
        payloadEnumValue: '66',
        droneSubEnumValue: 1.5,
        enumsConfirmed: true,
      }
      expect(corrigidos(hoje({ custom }))).toEqual([
        { field: 'custom.mode', from: 'radar', to: 'camera' },
        { field: 'custom.sensorWidth', from: -1, to: 17.3 },
        { field: 'custom.fov', from: 200, to: 179 },
        { field: 'custom.droneSubEnumValue', from: 1.5, to: null },
        { field: 'custom.payloadEnumValue', from: '66', to: null },
        { field: 'custom.enumsConfirmed', from: true, to: false },
      ])
      // um número em texto lê-se como número, sem nota
      expect(normalizeProject(hoje({ custom })).custom).toMatchObject({
        focalLength: 50,
        sensorWidth: 17.3,
        payloadEnumValue: null,
        enumsConfirmed: false,
      })
      expect(corrigidos(hoje({ custom: 'x' }))).toEqual([{ field: 'custom', from: 'x', to: null }])
      expect(campo(hoje({ custom: { focalLength: 50, payloadEnumValue: null } }))).toEqual([])
    })

    test('payloadTuning: o que o LiDAR não tem fica no que ele voaria', () => {
      const payloadTuning = {
        L3: { rateKhz: 240, returns: 3, scanMode: 'zz', photoSize: '25mp', imuCalibration: 1 },
        P1: { effectiveFov: 'x' },
        CUSTOM: 7,
      }
      const p = hoje({ payloadTuning })
      expect(corrigidos(p)).toEqual([
        { field: 'payloadTuning.L3.rateKhz', from: 240, to: 350 },
        { field: 'payloadTuning.L3.returns', from: 3, to: 4 },
        { field: 'payloadTuning.L3.scanMode', from: 'zz', to: 'nonRepetitive' },
        { field: 'payloadTuning.L3.imuCalibration', from: 1, to: true },
        { field: 'payloadTuning.P1.effectiveFov', from: 'x', to: null },
        { field: 'payloadTuning.CUSTOM', from: 7, to: null },
      ])
      expect(normalizeProject(p).payloadTuning).toEqual({
        L3: {
          rateKhz: 350,
          returns: 4,
          scanMode: 'nonRepetitive',
          photoSize: '25mp',
          imuCalibration: true,
        },
        P1: {},
      })
      const tuning = (v) => normalizeProject(hoje({ payloadTuning: v })).payloadTuning
      expect(tuning({ L3: { effectiveFov: '60' }, P1: null })).toEqual({ L3: { effectiveFov: 60 } })
      expect(campo(hoje({ payloadTuning: { L3: { rateKhz: 1000, returns: 8 } } }))).toEqual([])
      expect(campo(hoje({ payloadTuning: { L3: { effectiveFov: null } } }))).toEqual([])
      expect(campo(hoje({ payloadTuning: [] }))).toEqual(['payloadTuning'])
    })

    test('gcpConfig: ligado, o número e os alvos movidos à mão', () => {
      const manual = { GCP1: em(1, 1), GCP2: ['x', 1], 'a b': em(2, 2), GCP3: null }
      const p = hoje({ gcpConfig: { enabled: 'sim', count: -3, manual } })
      expect(corrigidos(p)).toEqual([
        { field: 'gcpConfig.enabled', from: 'sim', to: false },
        { field: 'gcpConfig.count', from: -3, to: null },
        { field: 'gcpConfig.manual.GCP2', from: ['x', 1], to: null },
        { field: 'gcpConfig.manual.a b', from: em(2, 2), to: null },
        { field: 'gcpConfig.manual.GCP3', from: null, to: null },
      ])
      expect(normalizeProject(p).gcpConfig).toEqual({
        enabled: false,
        count: null,
        manual: { GCP1: em(1, 1) },
      })
      // com casas decimais, o inteiro que se planeava com ele (planGcps)
      for (const [de, para] of [
        [7.8, 7],
        [0.5, 1],
        ['8', null],
      ])
        expect(corrigidos(hoje({ gcpConfig: { count: de } }))).toEqual([
          { field: 'gcpConfig.count', from: de, to: para },
        ])
      expect(campo(hoje({ gcpConfig: { enabled: true, manual: 'x' } }))).toEqual([
        'gcpConfig.manual',
      ])
      expect(campo(hoje({ gcpConfig: 5 }))).toEqual(['gcpConfig'])
      expect(campo(hoje({ gcpConfig: { enabled: true, count: null } }))).toEqual([])
    })

    test('safety: as acções na omissão, e as alturas nos limites', () => {
      const safety = {
        finishAction: 'explode',
        exitOnRCLost: 'goContinue',
        executeRCLostAction: 3,
        takeOffSecurityHeightM: 'x',
        rthHeightM: 5,
      }
      const p = hoje({ safety })
      expect(corrigidos(p)).toEqual([
        { field: 'safety.finishAction', from: 'explode', to: 'goHome' },
        { field: 'safety.executeRCLostAction', from: 3, to: 'goBack' },
        { field: 'safety.takeOffSecurityHeightM', from: 'x', to: 30 },
        { field: 'safety.rthHeightM', from: 5, to: 20 },
      ])
      expect(normalizeProject(p).safety).toEqual({
        finishAction: 'goHome',
        exitOnRCLost: 'goContinue',
        executeRCLostAction: 'goBack',
        rthHeightM: 20,
      })
      expect(corrigidos(hoje({ safety: { rthHeightM: 'x', takeOffSecurityHeightM: 1 } }))).toEqual([
        { field: 'safety.takeOffSecurityHeightM', from: 1, to: 1.2 },
        { field: 'safety.rthHeightM', from: 'x', to: null },
      ])
      expect(campo(hoje({ safety: 'x' }))).toEqual(['safety'])
      expect(campo(hoje({ safety: { finishAction: 'autoLand', rthHeightM: null } }))).toEqual([])
    })

    test('modeMemory: a aeronave, e o resto do que ela lembra', () => {
      const params = { altitude: 40, manualSpacing: 40 }
      const memoria = (mais) =>
        hoje({ modeMemory: { drone: { aircraftId: 'M400', payloadId: 'R3' }, params, ...mais } })
      expect(campo(memoria({}))).toEqual([])
      expect(corrigidos(memoria({ drone: { aircraftId: 'M4X', payloadId: 'M3E_WIDE' } }))).toEqual([
        { field: 'modeMemory.drone.aircraftId', from: 'M4X', to: 'M3E' },
      ])
      expect(
        campo(
          memoria({ drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE', payloadPositionIndex: 1 } }),
        ),
      ).toEqual(['modeMemory.drone.payloadPositionIndex'])
      // sem o payload não se sabe de que lado era: sai inteira
      const outra = memoria({ drone: { aircraftId: 'M3E', payloadId: 'R3' } })
      expect(corrigidos(outra)).toEqual([{ field: 'modeMemory', from: outra.modeMemory, to: null }])
      expect(normalizeProject(outra).modeMemory).toBeNull()
      expect(campo(hoje({ modeMemory: 'x' }))).toEqual(['modeMemory'])

      const p = memoria({
        params: { altitude: -4, speed: 9, frontOverlap: 'x' },
        splitMode: 'zz',
        battery: { usefulMin: 'x' },
        terrainFollow: { enabled: 1, tolerance: 50 },
        areaRing: 'x',
      })
      expect(corrigidos(p)).toEqual([
        { field: 'modeMemory.params.altitude', from: -4, to: 100 },
        { field: 'modeMemory.splitMode', from: 'zz', to: 'none' },
        { field: 'modeMemory.terrainFollow.enabled', from: 1, to: false },
        { field: 'modeMemory.terrainFollow.tolerance', from: 50, to: 20 },
        { field: 'modeMemory.battery.usefulMin', from: 'x', to: null },
        { field: 'modeMemory.areaRing', from: 'x', to: null },
      ])
      expect(followsEquipment('modeMemory.battery.usefulMin')).toBe(true)
      expect(campo(memoria({ battery: 3, terrainFollow: 'x' }))).toEqual([
        'modeMemory.terrainFollow',
        'modeMemory.battery',
      ])
      expect(campo(memoria({ areaRing: ring }))).toEqual([])
      expect(campo(memoria({ areaRing: null }))).toEqual([])
    })

    test('ids e nomes das bases: vazios, repetidos e de outro tipo; em falta, sem nota', () => {
      const base = (id, label, x) => ({ id, label, point: em(x, 0) })
      const p = hoje({
        bases: [
          base('b1', 'A', 0),
          base('b1', 'A', 10),
          { point: ['x', 0] },
          base('', '', 20),
          base(7, 'Norte', 30),
          base(' c ', 'z', 40),
          { point: em(50, 0) },
        ],
      })
      expect(corrigidos(p).filter((c) => c.field !== 'bases.2')).toEqual([
        { field: 'bases.1.id', from: 'b1', to: 'b2' },
        { field: 'bases.1.label', from: 'A', to: 'B' },
        { field: 'bases.3.id', from: '', to: 'b3' },
        { field: 'bases.3.label', from: '', to: 'C' },
        { field: 'bases.4.id', from: 7, to: 'b4' },
        { field: 'bases.4.label', from: 'Norte', to: 'D' },
      ])
      const { bases } = normalizeProject(p)
      expect(bases.map((b) => b.id)).toEqual(['b1', 'b2', 'b3', 'b4', 'c', 'b5'])
      expect(bases.map((b) => b.label)).toEqual(['A', 'B', 'C', 'D', 'Z', 'E'])
    })

    test('blockBase: bases que não existem e chaves que não são números de voo', () => {
      const p = hoje({ blockBase: { 1: 'b1', 2: 'b9', 0: 'b1', x: 'b1', 3: 5 } })
      expect(corrigidos(p)).toEqual([
        { field: 'blockBase.0', from: 'b1', to: null },
        { field: 'blockBase.2', from: 'b9', to: null },
        { field: 'blockBase.3', from: 5, to: null },
        { field: 'blockBase.x', from: 'b1', to: null },
      ])
      expect(campo(hoje({ blockBase: 'x' }))).toEqual(['blockBase'])
      expect(campo(hoje({ blockBase: {} }))).toEqual([])
      // a base única de antes é a base b1
      const antigo = hoje({ bases: undefined, basePoint: em(1, 1), blockBase: { 1: 'b1', 2: 'z' } })
      expect(campo(antigo)).toEqual(['blockBase.2'])
    })

    test('em falta ou a null, nenhuma destas partes é uma correcção', () => {
      const partes = [
        'missionMode',
        'custom',
        'payloadTuning',
        'gcpConfig',
        'safety',
        'wpmlVersion',
        'wpmlChosen',
        'modeMemory',
        'blockBase',
      ]
      for (const v of [undefined, null])
        expect(campo(hoje(Object.fromEntries(partes.map((k) => [k, v]))))).toEqual([])
      expect(campo({ version: 2, ring })).toEqual([])
    })
  })

  // #264: refeita da âncora, a área ficava sem as zonas de exclusão do ficheiro
  describe('buracos ao lado de uma área da âncora', () => {
    const anchor = { center: em(450, 350), length: 900, width: 700, orientation: 90 }
    const hole = [em(400, 300), em(500, 300), em(500, 400), em(400, 400)]
    const split = { ...DEFAULT_SPLIT, noFlyZones: [0], noFlyMarginM: 20 }
    const p = (mais = {}) => hoje({ areaOrigin: 'anchor', anchor, holes: [hole], split, ...mais })
    const campo = (q) => migrateProject(q).corrected.map((c) => c.field)
    /** Os troços da rota que cruzam a zona, medidos na que o ficheiro trazia. */
    const cruzam = (plan) => routeCrossings(plan.plan.waypoints, noFlyZones([hole], [0], 20)).n

    test('a área fica como desenhada, com o contorno e as zonas, no painel e no motor', async () => {
      expect(migrateProject(p()).corrected).toEqual([
        { field: 'areaOrigin', from: 'anchor', to: 'draw' },
      ])
      const motor = planMissionFromProject(normalizeProject(p()))
      expect(motor.warnings.map((w) => w.code)).toEqual(['values-corrected'])
      expect(motor.ring).toEqual(ring)
      expect(motor.holes).toEqual([hole])
      expect(motor.noFly.indices).toEqual([0])
      sessao = await abrirSessao()
      await sessao.abrir(p())
      expect(sessao.geom.ring).toEqual(ring)
      expect(sessao.geom.holes).toEqual([hole])
      expect(sessao.geom.noFly.indices).toEqual([0])
      expect(sessao.project.corrected.map((c) => c.field)).toEqual(['areaOrigin'])
      const f = sessao.gravado()
      expect(erros(f)).toEqual([])
      expect(f).toMatchObject({ areaOrigin: 'draw', holes: [hole] })
      expect(normalizeProject(f).migration.corrected).toEqual([])
    })

    test('sem contorno gravado, o contorno é o da âncora', () => {
      const n = normalizeProject(p({ ring: null }))
      expect(n.areaOrigin).toBe('draw')
      expect(n.ring).toHaveLength(4)
      expect(planMissionFromProject(n).noFly.indices).toEqual([0])
      expect(campo(p({ ring: null }))).toEqual(['areaOrigin'])
    })

    test('a grelha da âncora continua uma grelha, com as zonas', async () => {
      const grelha = { ...anchor, cols: 2, rows: 1 }
      const { ring: contorno, activeCells } = planMissionFromProject(
        normalizeProject(p({ ring: null, holes: [], anchor: grelha })),
      )
      for (const r of [null, contorno]) {
        const q = p({ ring: r, anchor: grelha })
        expect(campo(q)).toEqual(['areaOrigin'])
        const motor = planMissionFromProject(normalizeProject(q))
        expect(motor.activeCells.map((c) => c.ring)).toEqual(activeCells.map((c) => c.ring))
        expect(motor.holes).toEqual([hole])
        sessao = await abrirSessao()
        await sessao.abrir(q)
        expect(sessao.geom.activeCells).toEqual(motor.activeCells)
        expect(sessao.geom.noFly.indices).toEqual([0])
        await sessao.fechar()
        sessao = null
      }
      // o contorno do ficheiro é outro: vale ele, e diz-se que a grelha saiu
      const outro = p({ anchor: { ...grelha, length: 800 } })
      expect(campo(outro)).toEqual(['areaOrigin', 'anchor.cols'])
      expect(normalizeProject(outro)).toMatchObject({ ring, areaOrigin: 'draw', holes: [hole] })
      expect(normalizeProject(outro).cells).toBeUndefined()
    })

    test('com células gravadas, ficam as do ficheiro', () => {
      const cells = [ring]
      const n = normalizeProject(p({ cells }))
      expect(n.cells).toEqual(cells)
      expect(campo(p({ cells }))).toEqual(['areaOrigin'])
      expect(campo(p({ cells, ring: null }))).toEqual(['areaOrigin', 'cells'])
    })

    test('sem área nenhuma, os buracos e as marcas saem, e diz-se', () => {
      const q = p({ ring: null, anchor: { ...anchor, center: null } })
      expect(migrateProject(q).corrected).toEqual([
        { field: 'holes', from: [hole], to: null },
        { field: 'split.noFlyZones', from: [0], to: [] },
      ])
      const n = normalizeProject(q)
      expect(n.holes).toEqual([])
      expect(n.split.noFlyZones).toEqual([])
      expect(campo(p({ ring: null, anchor: null, split: undefined }))).toEqual(['holes'])
    })

    test('sem buracos, a âncora continua a ser a âncora (marcas antigas incluídas)', () => {
      for (const holes of [[], null, undefined]) {
        expect(campo(p({ holes }))).toEqual([])
        expect(normalizeProject(p({ holes })).areaOrigin).toBe('anchor')
      }
    })

    test('a rota contorna a zona; sem o buraco, passava-lhe por cima', () => {
      expect(cruzam(planMissionFromProject(normalizeProject(p())))).toBe(0)
      expect(cruzam(planMissionFromProject(normalizeProject(p({ holes: [] }))))).toBeGreaterThan(0)
    })
  })

  // os valores de fronteira de cada campo, e lixo
  const VALORES = [
    -1e9,
    -91,
    -90,
    -51,
    -50,
    -1,
    -0.5,
    0,
    0.5,
    1,
    5,
    30,
    31,
    90,
    100,
    101,
    120,
    121,
    180,
    181,
    360,
    361,
    500,
    501,
    5000,
    5001,
    1e9,
    true,
    false,
    null,
    'x',
    '',
    'auto',
    'time',
    'rect',
    'tiles',
    [],
    [0],
    [-1],
    ['x'],
    {},
  ]
  test.each([
    ['params', PARAM_RULES],
    ['split', SPLIT_RULES],
    ['battery', BATTERY_RULES],
    ['terrainFollow', TERRAIN_RULES],
  ])('as regras de `%s` são as do esquema', (parte, regras) => {
    const campo = ajv.compile({
      $defs: schema.$defs,
      ...schema.properties[parte],
    })
    for (const [k, { ok }] of Object.entries(regras)) {
      expect(Object.keys(schema.properties[parte].properties), k).toContain(k)
      for (const v of VALORES) {
        // sem tempo util escrito, vale o do equipamento: o campo nao se grava;
        // um texto vazio no tipo de bateria e o mesmo que nenhum
        if (parte === 'battery' && (v === null || v === '')) continue
        expect(ok(v), `${parte}.${k} = ${JSON.stringify(v)}`).toBe(campo({ [k]: v }))
      }
    }
  })

  test('e as do sensor próprio e das afinações', () => {
    const afinacao = schema.properties.payloadTuning.additionalProperties
    for (const [regras, props] of [
      [CUSTOM_RULES, schema.properties.custom.properties],
      [TUNING_RULES, afinacao.properties],
    ]) {
      expect(Object.keys(regras).sort()).toEqual(Object.keys(props).sort())
      for (const [k, { ok }] of Object.entries(regras)) {
        const campo = ajv.compile({ $defs: schema.$defs, ...props[k] })
        for (const v of [...VALORES, 'camera', 'linear', '25mp'])
          expect(ok(v), `${k} = ${JSON.stringify(v)}`).toBe(campo(v))
      }
    }
  })

  test('nenhum campo das omissões fica sem regra', () => {
    for (const k of Object.keys(DEFAULT_SPLIT))
      if (k !== 'mosaic') expect(SPLIT_RULES, k).toHaveProperty(k)
  })
})

describe('migrar duas vezes é o mesmo que uma', () => {
  const LIXO = [
    -5,
    0,
    0.5,
    2,
    45,
    250,
    1e300,
    'x',
    '',
    null,
    true,
    false,
    [],
    [0, 'x'],
    {},
    'tiles',
  ]
  const valor = fc.constantFrom(...LIXO)
  const parte = (regras, extra = {}) =>
    fc.oneof(
      { weight: 8, arbitrary: fc.record({ ...regras, ...extra }, { requiredKeys: [] }) },
      { weight: 1, arbitrary: valor },
    )
  const comLixo = (regras) => Object.fromEntries(Object.keys(regras).map((k) => [k, valor]))
  const modos = fc.constantFrom('none', 'area', 'lines', 'blocks', 'battery', 'tiles', 'x')
  const drones = fc.constantFrom(
    { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
    { aircraftId: 'M4X', payloadId: 'M3E_WIDE' },
    { aircraftId: 'M400', payloadId: 'R3', rtk: true },
    { aircraftId: 'M300RTK', payloadId: 'P1', payloadPositionIndex: 1 },
  )
  const layout = { key: 't1:x', ring, cells: [{ id: 1, ring }] }
  const params = parte(comLixo(PARAM_RULES))
  const terrainFollow = parte(comLixo(TERRAIN_RULES))
  const battery = parte({ ...comLixo(BATTERY_RULES), aircraftId: valor })
  const projectos = fc.record(
    {
      version: fc.constantFrom(1, 2),
      drone: drones,
      droneId: fc.constantFrom('M3E', 'M300RTK'),
      missionMode: fc.constantFrom('area', 'corridor', 'circular', 'x'),
      circularConfig: fc.constantFrom({ radiusM: 40 }, { enabled: false }),
      params,
      split: parte(comLixo(SPLIT_RULES), {
        mode: modos,
        // uma lista que nao se le recusa o ficheiro, como a dos buracos
        outsideZones: fc.constantFrom([ring], [], undefined),
        mosaic: fc.constantFrom(undefined, 1, 2, 3, 'x'),
        batteryMin: valor,
      }),
      battery,
      batteryByCombo: fc.constantFrom({ 'M3E:M3E_WIDE': 30 }, { 'M3E:M3E_WIDE': 'z' }, 'x'),
      terrainFollow,
      modeMemory: fc.oneof(
        valor,
        fc.record(
          {
            drone: fc.oneof(drones, valor),
            params,
            splitMode: fc.oneof(modos, valor),
            battery,
            terrainFollow,
            areaRing: fc.constantFrom(ring, [], [[1]], 'x'),
          },
          { requiredKeys: [] },
        ),
      ),
      ring: fc.constantFrom(ring, null),
      areaOrigin: fc.constantFrom('draw', 'anchor', 'x'),
      anchor: fc.constantFrom(
        { center: em(0, 0), cols: 2, rows: 1 },
        { center: em(0, 0), length: '500', cols: 3000, rows: 3000 },
        { center: null },
        'x',
      ),
      cells: fc.constantFrom([ring], [], undefined),
      holes: fc.constantFrom([[em(10, 10), em(90, 10), em(90, 90)]], [], undefined),
      custom: parte(comLixo(CUSTOM_RULES)),
      payloadTuning: fc.oneof(
        valor,
        fc.record({ L3: parte(comLixo(TUNING_RULES)), P1: parte(comLixo(TUNING_RULES)) }),
      ),
      gcpConfig: parte({
        enabled: valor,
        count: valor,
        manual: fc.constantFrom({ GCP1: em(1, 1), 'a b': em(1, 1) }, { GCP1: 'x' }, 'x'),
      }),
      safety: parte({
        finishAction: valor,
        exitOnRCLost: valor,
        executeRCLostAction: valor,
        takeOffSecurityHeightM: valor,
        rthHeightM: valor,
      }),
      wpmlVersion: fc.constantFrom('1.0.2', '1.0.6', 'x', 7, null),
      inspectPoints: fc.constantFrom(
        [{ id: 1, point: em(1, 1), heightM: '40', heading: 'x' }, { id: 2 }, null],
        'x',
      ),
      basePoint: fc.constantFrom(em(1, 1), 'x'),
      bases: fc.constantFrom(
        [{ id: 'a', label: 'A', point: em(1, 1) }],
        [{ id: 'a', label: 'A', point: em(1, 1), radiusM: 900 }, { point: ['x', 1] }],
        [
          { id: 'a', label: 'A', point: em(1, 1) },
          { id: 'a', label: 'a', point: em(2, 1) },
          { id: 3, label: '', point: em(3, 1) },
        ],
        'x',
        undefined,
      ),
      blockBase: fc.constantFrom({ 1: 'a' }, { 1: 'b1', 7: 'b1' }, { 1: 'z', x: 'a' }, 'x'),
      blockBaseLayout: fc.constantFrom(layout, { by: { tiles: layout } }, 'x'),
      disabledTiles: fc.constantFrom([1], [1, 9], [-1, 'x'], 'x'),
      disabledTilesLayout: fc.constantFrom(layout, { by: { battery: layout } }, 'x'),
      confirmChoices: fc.constantFrom(true, false, 'x'),
      divisionNote: fc.constantFrom('dropped', 'redone', 'x'),
    },
    { requiredKeys: ['version'] },
  )

  test('e o ficheiro gravado a seguir passa no esquema', () => {
    fc.assert(
      fc.property(projectos, (p) => {
        const uma = migrateProject(p)
        const duas = migrateProject(json(uma.project))
        expect(json(duas.project)).toEqual(json(uma.project))
        expect(duas.from.format).toBe(PROJECT_FORMAT)
        expect(duas.corrected).toEqual([])
        // (`oldCells` é a divisão por decidir com a checklist, e não se grava)
        const { migration: _m, oldCells: _o, ...n } = normalizeProject(p)
        const f = gravar(n)
        expect(erros(f)).toEqual([])
        const { migration, ...outra } = normalizeProject(f)
        expect(migration.corrected).toEqual([])
        expect(gravar(outra)).toEqual(f)
        // o que se le do gravado e o que se tinha, menos a contagem das escolhas
        // sem célula (`missing`): diz-se ao abrir, e essas escolhas não se gravam
        const contas = (_k, v) => (v?.missing === undefined ? v : { ...v, missing: undefined })
        const lido = (q) => JSON.parse(JSON.stringify({ ...q, missionMode: 0 }, contas))
        expect(lido(outra)).toEqual(lido(n))
      }),
      { numRuns: 1500 },
    )
  })
})

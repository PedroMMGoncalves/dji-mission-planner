/**
 * A checklist de campo e o registo de voos no ficheiro de projecto (v3): o que
 * se escreve e se lê, e a junção com o que o browser já tem (fieldLog.js).
 */
import { readFileSync } from 'node:fs'
import Ajv2020 from 'ajv/dist/2020.js'
import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { fieldLogCounts, mergeFieldLogs, readFieldLog } from '../../src/mission/fieldLog.js'
import { MAX_LOG_ROWS, MAX_LOG_TEXT } from '../../src/mission/limits/fieldLog.js'
import { DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { PROJECT_RING_VERTICES } from '../../src/mission/limits/projectFile.js'
import {
  PROJECT_VERSION,
  normalizeProject,
  projectFileText,
  serializeProject,
} from '../../src/mission/project.js'

const ler = (v) =>
  JSON.parse(
    readFileSync(new URL(`../../public/schema/project-v${v}.schema.json`, import.meta.url), 'utf8'),
  )
const valida = (v) => new Ajv2020({ allErrors: true, strict: false }).compile(ler(v))

const M = 111320
const ll = ([x, y]) => [-8 + x / (M * Math.cos((38 * Math.PI) / 180)), 38 + y / M]
const rect = (x, w) =>
  [
    [x, 0],
    [x + w, 0],
    [x + w, 300],
    [x, 300],
  ].map(ll)
/** Um voo feito, com o seu bloco. */
const voo = (n, x, fim, extra = {}) => ({
  n,
  area: '9.0',
  previsto: '5',
  inicio: '',
  fim,
  obs: '',
  bloco: {
    id: 1,
    voo: n,
    contorno: rect(x, 300),
    missao: { altura: 100, espaco: 50, sensor: 'P1' },
  },
  ...extra,
})
const porVoar = (n) => ({ n, area: '9.0', previsto: '5', inicio: '', fim: '', obs: '' })
const lista = (voos, resto = {}) => ({
  checked: {},
  missao: {},
  voos,
  gcps: [],
  notas: {},
  ...resto,
})
const horas = (log) => log.voos.filter((r) => r.fim).map((r) => `${r.n} ${r.fim}`)

describe('o ficheiro leva a checklist e o registo de voos', () => {
  const log = lista([{ ...voo('A-1', 0, '10:05'), _id: 7, plano: 'anterior' }, porVoar('A-2')], {
    missionName: 'm',
    savedAt: '2026-12-01',
    checked: { '0-0-0': true, '0-0-1': false },
    missao: { operador: 'Rita' },
    notas: { anomalias: 'vento' },
    gcps: [{ n: '1', ident: 'G1' }],
  })

  test('vai e vem, e valida contra o esquema publicado', () => {
    const file = JSON.parse(projectFileText({ missionName: 'm' }, log))
    expect(file.version).toBe(3)
    expect(PROJECT_VERSION).toBe(3)
    const v3 = valida(3)
    expect(v3(file), JSON.stringify(v3.errors)).toBe(true)
    expect(file.checklist.voos[0]).not.toHaveProperty('_id')
    expect(file.checklist.voos[0]).not.toHaveProperty('plano')
    const n = normalizeProject(file)
    expect(n.checklist).toEqual(file.checklist)
    expect(n.checklist.voos[0].bloco).toEqual(log.voos[0].bloco)
    expect(n.migration.corrected).toEqual([])
    expect(fieldLogCounts(n.checklist)).toEqual({ flights: 1, items: 1 })
  })

  test('as zonas cortadas, a lente da P1 e a afinação da L3 vão e vêm no mesmo ficheiro', () => {
    const cutZones = [
      { zones: [1], ring: rect(-100, 300) },
      { zones: [2], ring: null },
    ]
    const payloadTuning = {
      P1: { lensMm: 50 },
      L3: { rateKhz: 350, returns: 8, scanMode: 'linear', photoSize: '25mp' },
    }
    const file = JSON.parse(
      projectFileText(
        {
          missionName: 'm',
          ring: rect(0, 500),
          holes: [rect(0, 200), rect(300, 50)],
          split: {
            ...DEFAULT_SPLIT,
            zoneNumbers: { inside: [1, 2], outside: [], last: 2 },
            cutZones,
          },
          payloadTuning,
        },
        log,
      ),
    )
    const v3 = valida(3)
    expect(v3(file), JSON.stringify(v3.errors)).toBe(true)
    const n = normalizeProject(file)
    expect(n.migration.corrected).toEqual([])
    expect(n.split.cutZones).toEqual(cutZones)
    expect(n.payloadTuning).toEqual(payloadTuning)
    expect(n.checklist).toEqual(file.checklist)
    // uma forma com vértices a mais recusa-se antes de qualquer conta, como as outras
    file.split.cutZones[0].ring = Array(PROJECT_RING_VERTICES + 1).fill([-8, 38])
    expect(normalizeProject(file)).toBeNull()
    // e uma que não se lê fica por saber, sem recusar o ficheiro
    file.split.cutZones[0].ring = [[1e300, 0], ...rect(0, 100)]
    expect(normalizeProject(file).split.cutZones[0]).toEqual({ zones: [1], ring: null })
  })

  test('sem checklist gravada, o ficheiro não a traz; a gravação automática nunca', () => {
    expect(JSON.parse(projectFileText({}, null))).not.toHaveProperty('checklist')
    expect(serializeProject({ checklist: log })).not.toHaveProperty('checklist')
  })

  test('um ficheiro das versões 1 e 2 abre como abria, e a v2 valida contra os dois esquemas', () => {
    const v2 = {
      version: 2,
      missionName: 'antiga',
      ring: rect(0, 500),
      split: { mode: 'tiles', tileSize: 300, tileOrientationAuto: false, mosaic: 3 },
      battery: { batteryId: null, usefulMin: 20 },
    }
    expect(valida(2)(v2)).toBe(true)
    expect(valida(3)(v2)).toBe(true)
    const n = normalizeProject(v2)
    expect(n.migration).toEqual({
      from: { version: 2, appVersion: null, format: 4 },
      corrected: [],
    })
    expect(n).not.toHaveProperty('checklist')
    const { migration: _a, ...igual } = normalizeProject({ ...v2, version: 3 })
    const { migration: _b, ...antes } = n
    expect(igual).toEqual(antes)
    expect(normalizeProject({ version: 1, droneId: 'M3E' })).not.toBeNull()
    expect(normalizeProject({ version: 4 })).toBeNull()
  })

  test('uma checklist que não se lê diz-se, e o projecto abre', () => {
    for (const mau of ['x', 5, [], {}, { voos: 'x' }]) {
      const n = normalizeProject({ version: 3, checklist: mau })
      expect(n).not.toHaveProperty('checklist')
      expect(n.migration.corrected).toEqual([{ field: 'checklist', from: mau, to: null }])
    }
  })

  test('lê só o que é da checklist, com limites', () => {
    const r = readFieldLog({
      savedAt: 'x'.repeat(100),
      checked: { a: true, b: 'sim', ['k'.repeat(80)]: true },
      missao: { operador: 5, local: { a: 1 } },
      voos: [null, 'x', { n: 1, fim: { a: 1 }, bloco: 'x' }, ...Array(MAX_LOG_ROWS + 5).fill({})],
      notas: { anomalias: 'y'.repeat(MAX_LOG_TEXT + 9) },
      outra: 1,
    })
    expect(r.savedAt).toHaveLength(40)
    expect(r.checked).toEqual({ a: true })
    expect(r.missao).toEqual({ operador: '5' })
    expect(r.voos).toHaveLength(MAX_LOG_ROWS)
    expect(r.voos[0]).toEqual({ n: '1' })
    expect(r.notas.anomalias).toHaveLength(MAX_LOG_TEXT)
    expect(r).not.toHaveProperty('outra')
    expect(readFieldLog(null)).toBeNull()
  })
})

describe('abrir um ficheiro sobre o que o browser já tem', () => {
  test('sem nada no browser fica a do ficheiro; sem nada no ficheiro, a do browser', () => {
    const f = lista([voo('A-1', 0, '10:00')])
    expect(mergeFieldLogs(null, f)).toEqual({ log: f, conflict: false, changed: true })
    expect(mergeFieldLogs(f, null)).toEqual({ log: f, conflict: false, changed: false })
    expect(mergeFieldLogs(null, null)).toEqual({ log: null, conflict: false, changed: false })
  })

  test('a mesma checklist dos dois lados: nada muda', () => {
    const f = lista([voo('A-1', 0, '10:00'), porVoar('A-2')], { checked: { a: true, b: false } })
    expect(mergeFieldLogs(structuredClone(f), f)).toMatchObject({ conflict: false, changed: false })
  })

  test('voos feitos em dois computadores: ficam todos, um por voo', () => {
    const aqui = lista([voo('A-1', 0, '10:00'), porVoar('A-2'), porVoar('A-3')], {
      checked: { a: true },
      missao: { operador: 'Rita', data: '2026-12-01', plataforma: 'M300' },
      notas: { anomalias: 'vento' },
    })
    const la = lista([porVoar('A-1'), voo('A-2', 300, '11:00'), porVoar('A-3')], {
      checked: { b: true },
      missao: { local: 'Lousal', data: '2026-12-02', plataforma: 'M350' },
      notas: { qualidade: 'boa' },
    })
    const { log, conflict, changed } = mergeFieldLogs(aqui, la)
    expect([conflict, changed]).toEqual([false, true])
    expect(log.voos.map((r) => `${r.n} ${r.fim}`)).toEqual(['A-1 10:00', 'A-2 11:00', 'A-3 '])
    expect(log.voos[1].bloco).toEqual(la.voos[1].bloco)
    expect(log.checked).toEqual({ a: true, b: true })
    expect(log.missao).toMatchObject({ operador: 'Rita', local: 'Lousal', data: '2026-12-01' })
    expect(log.notas).toEqual({ anomalias: 'vento', qualidade: 'boa' })
  })

  test('o mesmo voo com o rótulo mudado é um só; o mesmo rótulo noutro bloco são dois', () => {
    const renomeado = mergeFieldLogs(
      lista([voo('A-1', 0, '10:00')]),
      lista([voo('B-7', 0, '10:00', { obs: 'ok' })]),
    )
    expect(renomeado.conflict).toBe(false)
    expect(renomeado.log.voos).toMatchObject([{ n: 'A-1', obs: 'ok' }])
    const dois = mergeFieldLogs(lista([voo('A-1', 0, '10:00')]), lista([voo('A-1', 900, '12:00')]))
    expect(dois.conflict).toBe(false)
    expect(horas(dois.log)).toEqual(['A-1 10:00', 'A-1 12:00'])
  })

  test('pergunta quando os dois dizem coisas diferentes', () => {
    const conflito = (a, b) => mergeFieldLogs(a, b).conflict
    // o mesmo voo a horas diferentes, com o bloco e só com o rótulo
    expect(conflito(lista([voo('A-1', 0, '10:00')]), lista([voo('A-1', 0, '11:00')]))).toBe(true)
    const rotulo = (fim) => ({ n: 'A-1', fim })
    expect(conflito(lista([rotulo('10:00')]), lista([rotulo('11:00')]))).toBe(true)
    expect(conflito(lista([rotulo('10:00')]), lista([rotulo('10:00')]))).toBe(false)
    // feito num lado e desmarcado no outro
    expect(conflito(lista([voo('A-1', 0, '')]), lista([voo('A-1', 0, '11:00')]))).toBe(true)
    expect(conflito(lista([voo('A-1', 0, '11:00')]), lista([voo('A-1', 0, '')]))).toBe(true)
    // um item, uma nota e um campo
    expect(
      conflito(lista([], { checked: { a: true } }), lista([], { checked: { a: false } })),
    ).toBe(true)
    expect(conflito(lista([], { notas: { q: 'x' } }), lista([], { notas: { q: 'y' } }))).toBe(true)
    expect(
      conflito(lista([], { missao: { operador: 'R' } }), lista([], { missao: { operador: 'S' } })),
    ).toBe(true)
    expect(
      conflito(
        lista([], { gcps: [{ ident: 'G1', alt: '10' }] }),
        lista([], { gcps: [{ ident: 'G1', alt: '12' }] }),
      ),
    ).toBe(true)
  })

  test('uma linha escrita e por voar junta-se à do mesmo voo; a de outra área fica à parte', () => {
    const aqui = lista([{ ...porVoar('A-1'), obs: 'sombra' }])
    const feito = mergeFieldLogs(aqui, lista([voo('A-1', 0, '10:00')]))
    expect(feito.conflict).toBe(false)
    expect(feito.log.voos).toMatchObject([{ n: 'A-1', fim: '10:00', obs: 'sombra' }])
    const outra = mergeFieldLogs(aqui, lista([voo('A-1', 0, '10:00', { area: '25.0' })]))
    expect(outra.log.voos).toHaveLength(2)
    const nota = mergeFieldLogs(aqui, lista([{ ...porVoar('A-1'), inicio: '9:00' }]))
    expect(nota.log.voos).toMatchObject([{ fim: '', obs: 'sombra', inicio: '9:00' }])
  })

  test('os GCP juntam-se pelo nome', () => {
    const { log, conflict } = mergeFieldLogs(
      lista([], { gcps: [{ n: '1', ident: 'G1', lat: '38' }, { n: '' }] }),
      lista([], { gcps: [{ n: '1', ident: 'G1', alt: '10' }, { ident: 'G2' }, { obs: 'x' }, {}] }),
    )
    expect(conflict).toBe(false)
    expect(log.gcps).toEqual([
      { n: '1', ident: 'G1', lat: '38', alt: '10' },
      { ident: 'G2' },
      { obs: 'x' },
    ])
  })

  test('propriedade: sem conflito, nenhum voo feito nem texto se perde, e repetir não muda nada', () => {
    const linha = fc.record({
      n: fc.constantFrom('A-1', 'A-2', 'A-3', ''),
      x: fc.constantFrom(0, 300, 900),
      fim: fc.constantFrom('', '10:00', '11:00'),
      obs: fc.constantFrom('', 'a', 'b'),
      com: fc.boolean(),
    })
    const registo = fc
      .array(linha, { maxLength: 5 })
      .map((rows) =>
        lista(
          rows.map(({ n, x, fim, obs, com }) =>
            com && n ? voo(n, x, fim, { obs }) : { ...porVoar(n), fim, obs },
          ),
        ),
      )
    fc.assert(
      fc.property(registo, registo, (a, b) => {
        const { log, conflict } = mergeFieldLogs(a, b)
        if (conflict) return
        for (const lado of [a, b])
          for (const r of lado.voos) {
            if (r.obs) expect(log.voos.some((l) => l.obs === r.obs)).toBe(true)
            if (r.n && r.fim) expect(log.voos.some((l) => l.fim === r.fim)).toBe(true)
          }
        expect(fieldLogCounts(log).flights).toBeGreaterThanOrEqual(fieldLogCounts(a).flights)
      }),
      { numRuns: 300 },
    )
  })
})

describe('a junção com pouco dos dois lados', () => {
  test('listas em falta, linhas sem bloco e GCP sem nome', () => {
    const so = (x) => ({ missao: { missao: 'm' }, ...x })
    expect(mergeFieldLogs(so({}), so({}))).toMatchObject({ conflict: false, changed: false })
    // um item só num dos lados junta-se; o mesmo item diferente pergunta
    expect(
      mergeFieldLogs(so({ checked: { a: true } }), so({ checked: { b: true } })),
    ).toMatchObject({
      conflict: false,
      changed: true,
      log: { checked: { a: true, b: true } },
    })
    expect(
      mergeFieldLogs(so({ checked: { a: true } }), so({ checked: { a: false } })).conflict,
    ).toBe(true)
    // sem bloco nos dois lados: a mesma hora é o mesmo voo, outra pergunta
    const semBloco = (fim) => so({ voos: [{ ...porVoar('A-1'), fim }] })
    expect(mergeFieldLogs(semBloco('10:00'), semBloco('10:00'))).toMatchObject({ conflict: false })
    expect(mergeFieldLogs(semBloco('10:00'), semBloco('10:30')).conflict).toBe(true)
    // um GCP sem nome nem número junta-se uma vez
    const gcps = [{ n: '', ident: '', obs: 'x' }]
    const { log } = mergeFieldLogs(
      so({ gcps }),
      so({ gcps: [...gcps, { n: '', ident: '', obs: 'y' }] }),
    )
    expect(log.gcps).toHaveLength(2)
    // o ficheiro traz o voo que aqui estava por fazer, sem área escrita
    const { log: feito } = mergeFieldLogs(
      so({ voos: [{ ...porVoar('A-1'), area: '', obs: 'vento' }] }),
      so({ voos: [{ n: 'A-1', fim: '11:00', obs: '' }] }),
    )
    expect(feito.voos).toMatchObject([{ n: 'A-1', fim: '11:00', obs: 'vento' }])
  })
})

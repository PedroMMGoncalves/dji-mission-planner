/*
 * O que o KMZ declara com «Personalizado»: a aeronave e a câmara que o Pilot
 * 2 mostra ao abrir a missão têm de ser ESCOLHIDAS. Nasciam em 60 e 50 (M300
 * RTK + Zenmuse P1) num grupo fechado do painel, e uma missão exportada
 * assim abria no comando como M300 + P1 sem ninguém o ter escolhido. Agora
 * não há omissão: por escolher, o preflight bloqueia e a fronteira da
 * exportação recusa; um projecto de uma versão anterior fica por confirmar.
 */
import { readFileSync } from 'node:fs'
import Ajv2020 from 'ajv/dist/2020.js'
import { describe, expect, test } from 'vitest'
import {
  AIRCRAFT,
  DECLARED_AIRCRAFT,
  DECLARED_CAMERAS,
  DEFAULT_CUSTOM_SENSOR,
  PAYLOADS,
  customEnumsStatus,
  declareEnums,
  declaredEntry,
  normalizeCustomEnums,
} from '../../src/data/drones.js'
import DICT from '../../src/i18n.jsx'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { hasBlockers, preflightArea, preflightPlan } from '../../src/mission/preflight.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { normalizeProject, serializeProject } from '../../src/mission/project.js'
import { MissionExportError, buildWaylinesWPML } from '../../src/utils/exporters.js'

const spec = JSON.parse(readFileSync(new URL('../spec/wpml-spec.json', import.meta.url), 'utf8'))
const schema = JSON.parse(
  readFileSync(new URL('../../public/schema/project-v2.schema.json', import.meta.url), 'utf8'),
)

const escolhido = (extra = {}) => ({
  ...DEFAULT_CUSTOM_SENSOR,
  droneEnumValue: 77,
  droneSubEnumValue: 0,
  payloadEnumValue: 66,
  payloadSubEnumValue: 0,
  enumsConfirmed: true,
  ...extra,
})
// um projecto de uma versão anterior: os enums de omissão de então, sem confirmação
const antigo = { ...DEFAULT_CUSTOM_SENSOR, droneEnumValue: 60, payloadEnumValue: 50 }
delete antigo.enumsConfirmed
delete antigo.droneSubEnumValue
delete antigo.payloadSubEnumValue

const rota = {
  name: 'm',
  waypoints: [
    [-8, 39, 60],
    [-8.001, 39, 60],
  ],
  altitude: 60,
  speed: 5,
}
const codes = (items) => items.map((i) => i.code)

describe('sem omissão', () => {
  test('o sensor próprio nasce sem enums e sem confirmação', () => {
    expect(DEFAULT_CUSTOM_SENSOR.droneEnumValue).toBeNull()
    expect(DEFAULT_CUSTOM_SENSOR.payloadEnumValue).toBeNull()
    expect(DEFAULT_CUSTOM_SENSOR.enumsConfirmed).toBe(false)
  })

  test('por escolher, o WPML fica sem enums e a exportação recusa', () => {
    for (const aircraft of [AIRCRAFT.CUSTOM, AIRCRAFT.M300RTK]) {
      const wpml = missionWpml(aircraft, PAYLOADS.CUSTOM, DEFAULT_CUSTOM_SENSOR)
      expect(wpml.payloadEnumValue).toBeUndefined()
      let erro = null
      try {
        buildWaylinesWPML({ ...rota, wpml })
      } catch (e) {
        erro = e
      }
      expect(erro).toBeInstanceOf(MissionExportError)
      expect(erro.code).toBe('wpml-enums-missing')
    }
    // na aeronave própria também o da aeronave fica em falta; no M300 é o dele
    expect(
      missionWpml(AIRCRAFT.CUSTOM, PAYLOADS.CUSTOM, DEFAULT_CUSTOM_SENSOR).droneEnumValue,
    ).toBeUndefined()
    expect(
      missionWpml(AIRCRAFT.M300RTK, PAYLOADS.CUSTOM, DEFAULT_CUSTOM_SENSOR).droneEnumValue,
    ).toBe(60)
  })

  test('os enums de um projecto antigo (60 e 50) não saem sem confirmação', () => {
    const wpml = missionWpml(AIRCRAFT.CUSTOM, PAYLOADS.CUSTOM, antigo)
    expect(wpml.droneEnumValue).toBeUndefined()
    expect(wpml.payloadEnumValue).toBeUndefined()
    expect(() => buildWaylinesWPML({ ...rota, wpml })).toThrow(MissionExportError)
  })

  test('escolhido, o ficheiro leva a aeronave, a câmara e os sub-enums escolhidos', () => {
    const wpml = missionWpml(
      AIRCRAFT.CUSTOM,
      PAYLOADS.CUSTOM,
      escolhido({ droneEnumValue: 99, droneSubEnumValue: 1, payloadEnumValue: 89 }),
    )
    const xml = buildWaylinesWPML({ ...rota, wpml })
    expect(xml).toContain('<wpml:droneEnumValue>99</wpml:droneEnumValue>')
    expect(xml).toContain('<wpml:droneSubEnumValue>1</wpml:droneSubEnumValue>')
    expect(xml).toContain('<wpml:payloadEnumValue>89</wpml:payloadEnumValue>')
    expect(xml).toContain('<wpml:payloadSubEnumValue>0</wpml:payloadSubEnumValue>')
  })

  test('os payloads de catálogo não mudam', () => {
    const m3e = missionWpml(AIRCRAFT.M3E, PAYLOADS.M3E_WIDE, DEFAULT_CUSTOM_SENSOR)
    expect([m3e.droneEnumValue, m3e.payloadEnumValue]).toEqual([77, 66])
    const p1 = missionWpml(AIRCRAFT.M300RTK, PAYLOADS.P1, DEFAULT_CUSTOM_SENSOR)
    expect([p1.droneEnumValue, p1.payloadEnumValue, p1.payloadSubEnumValue]).toEqual([60, 50, 1])
    expect(customEnumsStatus(AIRCRAFT.M3E, PAYLOADS.M3E_WIDE, DEFAULT_CUSTOM_SENSOR)).toBeNull()
  })
})

describe('customEnumsStatus', () => {
  test('por escolher: falta tudo; num M300 com payload próprio só falta a câmara', () => {
    const s = customEnumsStatus(AIRCRAFT.CUSTOM, PAYLOADS.CUSTOM, DEFAULT_CUSTOM_SENSOR)
    expect(s).toMatchObject({
      needsAircraft: true,
      aircraftSet: false,
      payloadSet: false,
      ok: false,
    })
    const m300 = customEnumsStatus(AIRCRAFT.M300RTK, PAYLOADS.CUSTOM, DEFAULT_CUSTOM_SENSOR)
    expect(m300).toMatchObject({
      needsAircraft: false,
      aircraftSet: true,
      payloadSet: false,
      ok: false,
    })
    expect(customEnumsStatus(AIRCRAFT.CUSTOM, PAYLOADS.CUSTOM, null).ok).toBe(false)
  })

  test('projecto antigo: escrito mas por confirmar, com os nomes do que declara', () => {
    const s = customEnumsStatus(AIRCRAFT.CUSTOM, PAYLOADS.CUSTOM, antigo)
    expect(s).toMatchObject({ aircraftSet: true, payloadSet: true, confirmed: false, ok: false })
    expect(s.aircraftName).toBe('Matrice 300 RTK')
    // 50/0 não é a P1 dos ficheiros do Pilot 2 (50/1): sai pelos números
    expect(s.payloadName).toBe('50/0')
  })

  test('escolhido: os nomes da lista; fora da lista, os números', () => {
    const s = customEnumsStatus(AIRCRAFT.CUSTOM, PAYLOADS.CUSTOM, escolhido())
    expect(s).toMatchObject({ ok: true, aircraftName: 'Mavic 3E', payloadName: 'Mavic 3E Camera' })
    const fora = customEnumsStatus(
      AIRCRAFT.CUSTOM,
      PAYLOADS.CUSTOM,
      escolhido({ droneEnumValue: 4321, payloadEnumValue: 1234, payloadSubEnumValue: 3 }),
    )
    expect(fora).toMatchObject({ ok: true, aircraftName: '4321/0', payloadName: '1234/3' })
  })

  test('confirmado sem a aeronave que a «Personalizado» precisa não chega', () => {
    const c = escolhido({ droneEnumValue: null })
    expect(customEnumsStatus(AIRCRAFT.CUSTOM, PAYLOADS.CUSTOM, c).ok).toBe(false)
    expect(customEnumsStatus(AIRCRAFT.M300RTK, PAYLOADS.CUSTOM, c).ok).toBe(true)
  })
})

describe('as listas: os valores da página de suporte de produtos da DJI', () => {
  test('cada aeronave da lista está no dicionário com o mesmo type e sub_type', () => {
    const tabela = spec.productSupport?.aircraft ?? spec.aircraft ?? null
    // o dicionário guarda a tabela; se mudar de sítio, este teste diz onde procurar
    expect(tabela, 'tabela das aeronaves no dicionário WPML').toBeTruthy()
    for (const a of DECLARED_AIRCRAFT) {
      const hit = tabela.some(
        (r) => Number(r.type) === a.value && Number(r.sub_type ?? r.subType) === a.sub,
      )
      expect(hit, `${a.label} ${a.value}/${a.sub}`).toBe(true)
    }
  })

  test('pares únicos, ids únicos, e declaredEntry encontra cada um', () => {
    for (const list of [DECLARED_AIRCRAFT, DECLARED_CAMERAS]) {
      expect(new Set(list.map((e) => e.id)).size).toBe(list.length)
      expect(new Set(list.map((e) => `${e.value}/${e.sub}`)).size).toBe(list.length)
      for (const e of list) expect(declaredEntry(list, e.value, e.sub)).toBe(e)
    }
    expect(declaredEntry(DECLARED_AIRCRAFT, null, null)).toBeNull()
    expect(declaredEntry(DECLARED_AIRCRAFT, 60, undefined)?.id).toBe('M300')
    expect(declaredEntry(DECLARED_CAMERAS, 50, 0)).toBeNull()
  })
})

describe('declareEnums: a escolha no painel', () => {
  test('aeronave própria: só confirma com as duas escolhidas', () => {
    const a = declareEnums(
      DEFAULT_CUSTOM_SENSOR,
      { droneEnumValue: 77, droneSubEnumValue: 0 },
      true,
    )
    expect(a.enumsConfirmed).toBe(false)
    const b = declareEnums(a, { payloadEnumValue: 66, payloadSubEnumValue: 0 }, true)
    expect(b.enumsConfirmed).toBe(true)
    // voltar a «— escolher —» desfaz a confirmação
    expect(declareEnums(b, { payloadEnumValue: null }, true).enumsConfirmed).toBe(false)
  })

  test('aeronave de catálogo: basta a câmara; confirmar um projecto antigo', () => {
    expect(
      declareEnums(DEFAULT_CUSTOM_SENSOR, { payloadEnumValue: 42 }, false).enumsConfirmed,
    ).toBe(true)
    expect(declareEnums(antigo, {}, true).enumsConfirmed).toBe(true)
  })
})

describe('preflight', () => {
  const P = { waypoints: rota.waypoints, stats: { flightTimeS: 60 } }
  const com = (customEnums) => preflightPlan({ plan: P, customEnums })

  test('por escolher bloqueia; por confirmar bloqueia e diz o que declara', () => {
    const falta = com(customEnumsStatus(AIRCRAFT.CUSTOM, PAYLOADS.CUSTOM, DEFAULT_CUSTOM_SENSOR))
    expect(codes(falta)).toContain('custom-enums-missing')
    expect(hasBlockers(falta)).toBe(true)
    const so = com(customEnumsStatus(AIRCRAFT.M300RTK, PAYLOADS.CUSTOM, DEFAULT_CUSTOM_SENSOR))
    expect(codes(so)).toContain('custom-enums-missing-payload')
    const velho = com(customEnumsStatus(AIRCRAFT.CUSTOM, PAYLOADS.CUSTOM, antigo))
    const it = velho.find((i) => i.code === 'custom-enums-confirm')
    expect(it).toMatchObject({
      level: 'block',
      params: { aircraft: 'Matrice 300 RTK', payload: '50/0' },
    })
  })

  test('escolhido: uma nota com o que o KMZ declara, sem bloqueio', () => {
    const ok = com(customEnumsStatus(AIRCRAFT.CUSTOM, PAYLOADS.CUSTOM, escolhido()))
    const it = ok.find((i) => i.code === 'custom-enums-declared')
    expect(it).toMatchObject({
      level: 'info',
      params: { aircraft: 'Mavic 3E', payload: 'Mavic 3E Camera' },
    })
    expect(codes(ok).some((c) => c.startsWith('custom-enums-missing'))).toBe(false)
    const m300 = com(customEnumsStatus(AIRCRAFT.M300RTK, PAYLOADS.CUSTOM, escolhido()))
    expect(codes(m300)).toContain('custom-enums-declared-payload')
  })

  test('payload de catálogo: nada; e a área e os outros modos dizem o mesmo', () => {
    expect(codes(com(null)).some((c) => c.startsWith('custom-enums'))).toBe(false)
    const s = customEnumsStatus(AIRCRAFT.CUSTOM, PAYLOADS.CUSTOM, DEFAULT_CUSTOM_SENSOR)
    const plano = { waypoints: rota.waypoints, lines: [rota.waypoints], stats: { flightTimeS: 60 } }
    expect(codes(preflightArea({ plan: plano, customEnums: s }))).toContain('custom-enums-missing')
    for (const modo of ['corridor', 'circular', 'face', 'orbit']) {
      const items = preflightFor(modo, {
        customEnums: s,
        corridorPlan: P,
        circularPlan: P,
        facePlan: P,
        orbitPlan: P,
        zones: {},
      })
      expect(codes(items), modo).toContain('custom-enums-missing')
    }
  })

  test('cada código tem texto PT e EN com as mesmas variáveis', () => {
    const vars = (s) => [...String(s).matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort()
    for (const code of [
      'custom-enums-missing',
      'custom-enums-missing-payload',
      'custom-enums-confirm',
      'custom-enums-confirm-payload',
      'custom-enums-declared',
      'custom-enums-declared-payload',
    ]) {
      const e = DICT[`preflight.${code}`]
      expect(e, code).toBeTruthy()
      expect(vars(e.pt)).toEqual(vars(e.en))
    }
  })
})

describe('projecto', () => {
  const ajv = new Ajv2020({ allErrors: true, strict: false })
  const validate = ajv.compile(schema)
  const base = { missionName: 'm', drone: { aircraftId: 'CUSTOM', payloadId: 'CUSTOM' } }
  const ida = (custom) => JSON.parse(JSON.stringify(serializeProject({ ...base, custom })))

  test('a escolha vai e volta, e o ficheiro cumpre o esquema (escolhido e por escolher)', () => {
    for (const custom of [escolhido({ droneSubEnumValue: 1 }), DEFAULT_CUSTOM_SENSOR]) {
      const json = ida(custom)
      expect(validate(json), JSON.stringify(validate.errors)).toBe(true)
      expect(normalizeProject(json).custom).toEqual(custom)
    }
  })

  test('um projecto antigo abre com os enums que tinha e por confirmar', () => {
    const n = normalizeProject({ version: 2, ...base, custom: antigo })
    expect(n.custom).toMatchObject({
      droneEnumValue: 60,
      payloadEnumValue: 50,
      enumsConfirmed: false,
    })
    expect(customEnumsStatus(AIRCRAFT.CUSTOM, PAYLOADS.CUSTOM, n.custom).ok).toBe(false)
  })

  test('lixo nos enums fica por declarar; a confirmação só vale com a câmara', () => {
    const n = normalizeCustomEnums({
      droneEnumValue: '60',
      payloadEnumValue: -1,
      payloadSubEnumValue: 1.5,
      enumsConfirmed: true,
    })
    expect(n).toMatchObject({
      droneEnumValue: null,
      payloadEnumValue: null,
      payloadSubEnumValue: null,
      enumsConfirmed: false,
    })
    expect(
      normalizeCustomEnums({ payloadEnumValue: 66, enumsConfirmed: 'sim' }).enumsConfirmed,
    ).toBe(false)
  })
})

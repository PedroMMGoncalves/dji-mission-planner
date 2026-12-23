/*
 * Modelos de missão (#163, src/mission/missionTemplates.js): o que um modelo
 * leva e o que é do local, a ida e volta pelo ficheiro e pelo browser, os
 * ficheiros inválidos, hostis e grandes demais, os modelos de uma versão
 * anterior, a bateria que falta noutro computador e o armazenamento que
 * recusa ou está cheio.
 */
import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { AIRCRAFT, DEFAULT_CUSTOM_SENSOR, PAYLOADS } from '../../src/data/drones.js'
import {
  DEFAULT_PARAMS,
  DEFAULT_SPLIT,
  DEFAULT_TERRAIN_FOLLOW,
  PARAM_CHOICES,
  PARAM_LIMITS,
} from '../../src/mission/defaults.js'
import { addBattery, defaultEquipment, updateBattery } from '../../src/mission/equipment.js'
import { normalizeProject, serializeProject } from '../../src/mission/project.js'
import { DEFAULT_SAFETY } from '../../src/mission/safety.js'
import {
  AREA_PARAMS,
  AREA_SPLIT,
  GEO_PARAMS,
  GEO_SPLIT,
  MAX_NAME_LENGTH,
  MAX_TEMPLATES,
  MAX_TEMPLATES_BYTES,
  SITE_PARAMS,
  SITE_SPLIT,
  TEMPLATES_KEY,
  TEMPLATES_KIND,
  TEMPLATES_VERSION,
  applyTemplate,
  captureTemplate,
  checkTemplatesSize,
  cleanTemplateName,
  deleteTemplate,
  freeTemplateName,
  isGeoTemplate,
  loadTemplates,
  readTemplate,
  saveTemplates,
  templateConflicts,
  templateKey,
  templatesFromJson,
  templatesToJson,
} from '../../src/mission/missionTemplates.js'

const DATE = new Date('2026-12-23T10:00:00Z')
const equipment = defaultEquipment()
const TB65 = equipment.aircraft.M300RTK.batteries.find((b) => b.id === 'TB65')

/** Todos os parâmetros fora da omissão, também os do local. */
const params = {
  ...DEFAULT_PARAMS,
  altitude: 62,
  speed: 7,
  frontOverlap: 75,
  sideOverlap: 65,
  angle: 33,
  bufferPct: 5,
  triggerMode: 'waypoint',
  spacingMode: 'manual',
  manualSpacing: 41,
  intervalMode: 'manual',
  manualIntervalM: 12,
  manualIntervalS: 3,
  crosshatch: true,
  includeNadir: true,
  gimbalPitch: -60,
  overshoot: 15,
  tieLine: true,
  waypointStops: 'all',
  headingMode: 'fixed',
  headingDeg: 210,
  magCutS: 3,
  magLineChangeS: 35,
  magOverheadMin: 4,
  magGroundMin: 3,
  magObjective: 'modelling',
  magMinSourceM: 60,
  magStrikeOn: true,
  magStrikeDeg: 70,
  magControlEvery: 6,
  magOverlapLines: 2,
  magReferenceLine: true,
  magReciprocal: true,
  magMargin: true,
  magMarginM: 150,
  magCalibration: false,
  magCalPlaced: true,
  magCalLon: -9,
  magCalLat: 39,
  magCalSideM: 200,
  magCalHeightM: 130,
}
const split = {
  ...DEFAULT_SPLIT,
  mode: 'battery',
  blockShape: 'square',
  blockLengthAuto: false,
  blockLengthM: 800,
  maxAreaHa: 12,
  maxSide: 700,
  maxSideAuto: false,
  noFlyZones: [1],
  noFlyMarginM: 40,
  tileSize: 300,
  tileOrientation: 15,
  tileOrientationAuto: false,
}
/** A configuração corrente, como o App a dá. */
const config = (over = {}) => ({
  drone: { aircraftId: 'M300RTK', payloadId: 'P1', rtk: true, payloadPositionIndex: 1 },
  custom: { ...DEFAULT_CUSTOM_SENSOR },
  payloadTuning: { L3: { effectiveFov: 50 } },
  battery: TB65,
  usefulMin: null,
  params,
  split,
  terrainFollow: { enabled: true, tolerance: 3 },
  safety: { ...DEFAULT_SAFETY, finishAction: 'autoLand', rthHeightM: 80 },
  ...over,
})
const geoConfig = (over = {}) =>
  config({
    drone: { aircraftId: 'M300RTK', payloadId: 'R3', rtk: true },
    split: { ...split, mode: 'blocks' },
    ...over,
  })
/** Outra área, com tudo na omissão e o seu ângulo, zonas e calibração. */
const site = () => ({
  custom: { ...DEFAULT_CUSTOM_SENSOR, focalLength: 24 },
  payloadTuning: { MAPPER_PLUS: { effectiveFov: 60 } },
  params: {
    ...DEFAULT_PARAMS,
    angle: 120,
    headingDeg: 5,
    magStrikeDeg: 10,
    magCalPlaced: true,
    magCalLon: -8,
    magCalLat: 40,
  },
  split: { ...DEFAULT_SPLIT, noFlyZones: [0, 2], noFlyMarginM: 25, tileOrientation: 7 },
})
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]))
const tpl = (name = 'Modelo', over = {}) => captureTemplate(name, config(over), DATE)
const geoTpl = (name = 'Modelo', over = {}) => captureTemplate(name, geoConfig(over), DATE)

/** localStorage em memória; `fail` recusa as gravações (cheio). */
function memory(initial = {}) {
  const data = new Map(Object.entries(initial))
  const storage = {
    fail: false,
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      if (storage.fail) throw new DOMException('cheio', 'QuotaExceededError')
      data.set(k, String(v))
    },
  }
  return storage
}
const names = (s) => s.templates.map((x) => x.name)
const codeOf = (fn) => {
  try {
    fn()
  } catch (err) {
    return err.code
  }
  return null
}
const file = (templates, over = {}) =>
  JSON.stringify({ kind: TEMPLATES_KIND, version: TEMPLATES_VERSION, templates, ...over })

describe('o que entra num modelo e o que é do local', () => {
  test('cada parâmetro de DEFAULT_PARAMS está num modelo ou é do local, nunca nos dois', () => {
    const inTemplate = new Set([...AREA_PARAMS, ...GEO_PARAMS])
    expect([...inTemplate, ...SITE_PARAMS].sort()).toEqual(Object.keys(DEFAULT_PARAMS).sort())
    expect(SITE_PARAMS.filter((k) => inTemplate.has(k))).toEqual([])
  })

  test('cada campo de DEFAULT_SPLIT também (maxSideAuto só existe depois de escrito)', () => {
    expect([...GEO_SPLIT, ...SITE_SPLIT].sort()).toEqual(
      [...Object.keys(DEFAULT_SPLIT), 'maxSideAuto'].sort(),
    )
    expect(AREA_SPLIT.every((k) => GEO_SPLIT.includes(k))).toBe(true)
  })

  test('cada parâmetro de um modelo tem limites ou escolhas para validar', () => {
    const semRegra = [...AREA_PARAMS, ...GEO_PARAMS].filter((k) => {
      if (k === 'speed') return false // a aeronave dá os limites
      if (typeof DEFAULT_PARAMS[k] === 'number') return !PARAM_LIMITS[k]
      if (typeof DEFAULT_PARAMS[k] === 'string') return !PARAM_CHOICES[k]
      return false
    })
    expect(semRegra).toEqual([])
    for (const [k, list] of Object.entries(PARAM_CHOICES)) expect(list[0]).toBe(DEFAULT_PARAMS[k])
  })

  test('o modelo da Área leva os parâmetros da Área, e o da Geofísica os do magnetómetro', () => {
    expect(tpl().params).toEqual(pick(params, AREA_PARAMS))
    expect(tpl().split).toEqual(pick(split, AREA_SPLIT))
    expect(geoTpl().params).toEqual(pick(params, GEO_PARAMS))
    expect(geoTpl().split).toEqual({ ...pick(split, GEO_SPLIT), mode: 'blocks' })
    expect(isGeoTemplate(tpl())).toBe(false)
    expect(isGeoTemplate(geoTpl())).toBe(true)
  })

  test('o ficheiro não tem nada do local, nem escondido', () => {
    const json = templatesToJson([tpl(), geoTpl()])
    const parsed = JSON.parse(json).templates
    for (const x of parsed) {
      expect(Object.keys(x).sort()).toEqual(
        [
          'battery',
          'custom',
          'drone',
          'name',
          'params',
          'safety',
          'savedAt',
          'split',
          'terrainFollow',
          'tuning',
        ].sort(),
      )
      expect(SITE_PARAMS.filter((k) => k in x.params)).toEqual([])
      expect(SITE_SPLIT.filter((k) => k in x.split)).toEqual([])
    }
  })
})

describe('aplicar', () => {
  test('noutra área dá os mesmos parâmetros, pela ida e volta do ficheiro', () => {
    for (const make of [tpl, geoTpl]) {
      const [read] = templatesFromJson(templatesToJson([make()])).templates
      expect(read).toEqual(make())
      const now = site()
      const next = applyTemplate(read, now, equipment)
      expect(pick(next.params, Object.keys(read.params))).toEqual(read.params)
      expect(pick(next.split, Object.keys(read.split))).toEqual(read.split)
      expect(next.terrainFollow).toEqual({ enabled: true, tolerance: 3 })
      expect(next.safety).toEqual({
        ...DEFAULT_SAFETY,
        finishAction: 'autoLand',
        rthHeightM: 80,
      })
      expect(next.battery).toEqual({
        aircraftId: 'M300RTK',
        batteryId: 'TB65',
        usefulMin: null,
      })
      expect(next.missingBattery).toBeNull()
      // o que é do local fica
      expect(pick(next.params, SITE_PARAMS)).toEqual(pick(now.params, SITE_PARAMS))
      expect(pick(next.split, SITE_SPLIT)).toEqual(pick(now.split, SITE_SPLIT))
      // e o estado corrente não se altera por baixo
      expect(now).toEqual(site())
    }
  })

  test('não mexe nos parâmetros que são só do outro modo', () => {
    const now = site()
    const mag = GEO_PARAMS.filter((k) => k.startsWith('mag'))
    expect(pick(applyTemplate(tpl(), now, equipment).params, mag)).toEqual(pick(now.params, mag))
    const camera = AREA_PARAMS.filter((k) => !GEO_PARAMS.includes(k))
    expect(pick(applyTemplate(geoTpl(), now, equipment).params, camera)).toEqual(
      pick(now.params, camera),
    )
  })

  test('valores do local escritos à mão no ficheiro ignoram-se', () => {
    const hostil = {
      ...tpl(),
      ring: [[0, 0]],
      bases: [1],
      params: { ...params, angle: 1 },
      split: { ...split, noFlyZones: [9], noFlyMarginM: 1 },
    }
    const next = applyTemplate(readTemplate(hostil), site(), equipment)
    expect(next.params.angle).toBe(120)
    expect(next.params.magCalLon).toBe(-8)
    expect(next.split.noFlyZones).toEqual([0, 2])
    expect(next.split.noFlyMarginM).toBe(25)
    expect(next).not.toHaveProperty('ring')
    expect(next).not.toHaveProperty('bases')
  })

  test('o resultado grava-se e relê-se num projecto tal e qual', () => {
    const next = applyTemplate(tpl(), site(), equipment)
    const p = normalizeProject(
      JSON.parse(
        JSON.stringify(
          serializeProject({ ...next, battery: { batteryId: 'TB65', usefulMin: 28 } }),
        ),
      ),
    )
    expect(p.params).toEqual(next.params)
    expect(p.split).toEqual(next.split)
    expect(p.drone).toEqual(next.drone)
    expect(p.safety).toEqual(next.safety)
  })

  test('o LiDAR leva a sua afinação e não mexe na dos outros; sem afinação, volta à nominal', () => {
    const l3 = tpl('L3', {
      drone: { aircraftId: 'M400', payloadId: 'L3', rtk: true },
      payloadTuning: { L3: { effectiveFov: 50, rateKhz: 350, returns: 8, scanMode: 'star' } },
    })
    expect(l3.tuning).toMatchObject({
      effectiveFov: 50,
      rateKhz: 350,
      returns: 8,
      scanMode: 'star',
    })
    const now = { ...site(), payloadTuning: { MAPPER_PLUS: { effectiveFov: 60 }, L3: { x: 1 } } }
    expect(applyTemplate(l3, now, equipment).payloadTuning).toEqual({
      MAPPER_PLUS: { effectiveFov: 60 },
      L3: l3.tuning,
    })
    const mapper = tpl('Mapper', {
      drone: { aircraftId: 'M300RTK', payloadId: 'MAPPER_PLUS' },
      payloadTuning: { MAPPER_PLUS: { effectiveFov: PAYLOADS.MAPPER_PLUS.fov } },
    })
    expect(mapper.tuning).toBeNull()
    expect(applyTemplate(mapper, now, equipment).payloadTuning).toEqual({ L3: { x: 1 } })
  })

  test('o sensor próprio vai no modelo; com um do catálogo, o do local fica', () => {
    const custom = {
      ...DEFAULT_CUSTOM_SENSOR,
      mode: 'lidar',
      fov: 75,
      payloadEnumValue: 65535,
      payloadSubEnumValue: 0,
      enumsConfirmed: true,
    }
    const own = tpl('Próprio', { drone: { aircraftId: 'M300RTK', payloadId: 'CUSTOM' }, custom })
    expect(applyTemplate(own, site(), equipment).custom).toEqual(custom)
    const aircraft = tpl('Aeronave', {
      drone: { aircraftId: 'CUSTOM', payloadId: AIRCRAFT.CUSTOM.payloads[0] },
      custom,
    })
    expect(aircraft.custom).toEqual(custom)
    expect(tpl().custom).toBeNull()
    expect(applyTemplate(tpl(), site(), equipment).custom.focalLength).toBe(24)
  })
})

describe('bateria', () => {
  test('sem acerto segue o tempo útil da Configuração; com acerto leva-o', () => {
    const shorter = updateBattery(equipment, 'M300RTK', 'TB65', { usefulMin: 22 })
    expect(applyTemplate(tpl(), site(), shorter).battery.usefulMin).toBeNull()
    const own = tpl('Acerto', { usefulMin: 24 })
    expect(applyTemplate(own, site(), equipment).battery.usefulMin).toBe(24)
    // igual ao da bateria deste browser: passa a segui-la
    const same = updateBattery(equipment, 'M300RTK', 'TB65', { usefulMin: 24 })
    expect(applyTemplate(own, site(), same).battery.usefulMin).toBeNull()
  })

  test('uma bateria que falta diz-se, e o tempo útil dela não passa para outra', () => {
    const mine = addBattery(equipment, 'M300RTK', 'TB65 velhas')
    const battery = mine.equipment.aircraft.M300RTK.batteries.at(-1)
    const t = tpl('Velhas', { battery, usefulMin: 19 })
    expect(applyTemplate(t, site(), mine.equipment)).toMatchObject({
      battery: { batteryId: mine.batteryId, usefulMin: 19 },
      missingBattery: null,
    })
    const elsewhere = applyTemplate(t, site(), equipment)
    expect(elsewhere.battery).toEqual({ aircraftId: 'M300RTK', batteryId: null, usefulMin: null })
    expect(elsewhere.missingBattery).toEqual({ id: battery.id, label: 'TB65 velhas' })
  })

  test('o mesmo id com outro nome é outra bateria; o mesmo nome com outro id é a mesma', () => {
    const a = addBattery(equipment, 'M300RTK', 'Verdes')
    const verdes = a.equipment.aircraft.M300RTK.batteries.at(-1)
    const t = tpl('Verdes', { battery: verdes })
    const outra = addBattery(equipment, 'M300RTK', 'Azuis')
    expect(outra.batteryId).toBe(a.batteryId)
    expect(applyTemplate(t, site(), outra.equipment).missingBattery?.label).toBe('Verdes')
    const depois = addBattery(outra.equipment, 'M300RTK', 'Verdes')
    expect(applyTemplate(t, site(), depois.equipment)).toMatchObject({
      battery: { batteryId: depois.batteryId },
      missingBattery: null,
    })
  })

  test('um ficheiro sem bateria, só com o id ou só com o nome', () => {
    const with_ = (battery) => applyTemplate(readTemplate({ ...tpl(), battery }), site(), equipment)
    expect(with_(undefined)).toMatchObject({
      battery: { batteryId: null, usefulMin: null },
      missingBattery: null,
    })
    expect(with_({ usefulMin: 21 }).battery.usefulMin).toBe(21)
    expect(with_({ batteryId: 'TB65' }).battery.batteryId).toBe('TB65')
    expect(with_({ batteryId: 'xpto' }).missingBattery).toEqual({ id: 'xpto', label: 'xpto' })
    expect(with_({ label: 'xpto' }).missingBattery).toEqual({ id: 'xpto', label: 'xpto' })
  })
})

describe('ler um modelo', () => {
  test('uma aeronave ou um sensor desconhecidos recusam-se, sem trocar por outro', () => {
    const with_ = (drone) => codeOf(() => readTemplate({ ...tpl(), drone }))
    expect(with_({ aircraftId: 'M999', payloadId: 'P1' })).toBe('templates.unknown-aircraft')
    expect(with_({ aircraftId: '__proto__', payloadId: 'P1' })).toBe('templates.unknown-aircraft')
    expect(with_({ aircraftId: 'constructor' })).toBe('templates.unknown-aircraft')
    expect(with_({})).toBe('templates.unknown-aircraft')
    expect(with_({ aircraftId: 'M300RTK', payloadId: 'Z9' })).toBe('templates.unknown-sensor')
    expect(with_({ aircraftId: 'M300RTK' })).toBe('templates.unknown-sensor')
    // existe, mas não se monta nesta aeronave
    expect(with_({ aircraftId: 'M3E', payloadId: 'P1' })).toBe('templates.unknown-sensor')
  })

  test('sem nome, aeronave ou parâmetros não é um modelo', () => {
    for (const raw of [null, 3, 'x', [], {}, { ...tpl(), name: ' \n ' }, { ...tpl(), name: 5 }])
      expect(codeOf(() => readTemplate(raw))).toBe('templates.invalid')
    expect(codeOf(() => readTemplate({ ...tpl(), drone: 'M3E' }))).toBe('templates.invalid')
    expect(codeOf(() => readTemplate({ ...tpl(), params: null }))).toBe('templates.invalid')
  })

  test('valores fora dos limites recortam-se; tipos e escolhas errados ficam na omissão', () => {
    const r = readTemplate({
      ...tpl(),
      savedAt: 'ontem',
      params: {
        altitude: 1e9,
        speed: 500,
        sideOverlap: '70',
        triggerMode: 'foguete',
        crosshatch: 'sim',
        extra: 1,
      },
      split: { mode: 'xpto', maxAreaHa: -4, tileSize: Infinity, maxSide: '1' },
      terrainFollow: { enabled: 'sim', tolerance: 1e6 },
      safety: { finishAction: 'explodir', rthHeightM: 1e9 },
      tuning: { effectiveFov: 1 },
    })
    expect(r.savedAt).toBeNull()
    expect(r.params).toMatchObject({
      altitude: PARAM_LIMITS.altitude[1],
      speed: AIRCRAFT.M300RTK.speedRange.max,
      sideOverlap: DEFAULT_PARAMS.sideOverlap,
      triggerMode: 'distance',
      crosshatch: false,
    })
    expect(r.params).not.toHaveProperty('extra')
    expect(r.split).toEqual({
      mode: 'none',
      maxAreaHa: 0.5,
      maxSide: 500,
      maxSideAuto: true,
      tileSize: 250,
    })
    expect(r.terrainFollow).toEqual({ enabled: false, tolerance: 20 })
    expect(r.safety.finishAction).toBe('goHome')
    expect(r.tuning).toBeNull()
  })

  test('um modelo de uma versão anterior, com campos em falta, abre com as omissões', () => {
    const old = {
      name: 'Antigo',
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      params: { altitude: 45 },
    }
    const r = readTemplate(old)
    expect(r.params).toEqual({ ...pick(DEFAULT_PARAMS, GEO_PARAMS), altitude: 45 })
    expect(r.split).toEqual({ ...pick(DEFAULT_SPLIT, GEO_SPLIT), maxSideAuto: true })
    expect(r.terrainFollow).toEqual(DEFAULT_TERRAIN_FOLLOW)
    expect(r.safety).toEqual(DEFAULT_SAFETY)
    // o que a sessão tinha não passa para o modelo
    const now = { ...site(), params }
    expect(applyTemplate(r, now, equipment).params.magReciprocal).toBe(false)
    expect(readTemplate({ ...old, terrainFollow: {} }).terrainFollow.tolerance).toBe(5)
    // um tecto escrito, sem a marca de automático
    expect(readTemplate({ ...old, split: { maxSide: 700 } }).split.maxSideAuto).toBe(false)
  })

  test('a divisão em blocos é só da Geofísica', () => {
    expect(tpl('X', { split: { ...split, mode: 'blocks' } }).split.mode).toBe('lines')
  })

  test('sensor próprio com números impossíveis', () => {
    const custom = { mode: 'x', fov: 400, focalLength: -1, imageWidth: 'a', payloadEnumValue: 1.5 }
    const r = readTemplate({
      ...tpl(),
      drone: { aircraftId: 'M300RTK', payloadId: 'CUSTOM' },
      custom,
    })
    expect(r.custom).toMatchObject({
      mode: 'camera',
      fov: 179,
      focalLength: DEFAULT_CUSTOM_SENSOR.focalLength,
      imageWidth: DEFAULT_CUSTOM_SENSOR.imageWidth,
      payloadEnumValue: null,
      enumsConfirmed: false,
    })
    expect(
      readTemplate({ ...tpl(), drone: { aircraftId: 'CUSTOM', payloadId: 'CUSTOM' } }).custom,
    ).toMatchObject({ enumsConfirmed: false })
  })

  test('nomes: aparados, numa linha, sem controlos, com um máximo', () => {
    expect(cleanTemplateName('  a\n\tb\u202e  ')).toBe('a b')
    expect(cleanTemplateName(undefined)).toBe('')
    expect([...cleanTemplateName('😀'.repeat(200))]).toHaveLength(MAX_NAME_LENGTH)
  })

  test('qualquer JSON: ou se lê dentro dos limites, ou é um AppError', () => {
    const any = fc.jsonValue()
    fc.assert(
      fc.property(
        any,
        any,
        any,
        any,
        any,
        fc.dictionary(fc.constantFrom(...Object.keys(DEFAULT_PARAMS)), any),
        fc.constantFrom(
          ...Object.values(AIRCRAFT).flatMap((a) => a.payloads.map((p) => [a.id, p])),
        ),
        (custom, tuning, battery, sp, rest, ps, [aircraftId, payloadId]) => {
          const r = readTemplate({
            name: 'x',
            drone: { aircraftId, payloadId },
            custom,
            tuning,
            battery,
            split: sp,
            terrainFollow: rest,
            safety: rest,
            params: ps,
          })
          // lido outra vez é igual: o que se grava é o que se lê
          expect(readTemplate(JSON.parse(JSON.stringify(r)))).toEqual(r)
          for (const [k, v] of Object.entries(r.params)) {
            expect(typeof v).toBe(typeof DEFAULT_PARAMS[k])
            if (PARAM_LIMITS[k]) {
              expect(v).toBeGreaterThanOrEqual(PARAM_LIMITS[k][0])
              expect(v).toBeLessThanOrEqual(PARAM_LIMITS[k][1])
            }
          }
          applyTemplate(r, site(), equipment)
        },
      ),
    )
    fc.assert(
      fc.property(any, (v) => {
        expect(codeOf(() => templatesFromJson(JSON.stringify(v)))).toBe('templates.wrong-kind')
      }),
    )
  })
})

describe('ficheiro', () => {
  test('cada ficheiro inválido tem a sua razão', () => {
    const code = (text) => codeOf(() => templatesFromJson(text))
    expect(code('{')).toBe('templates.not-json')
    expect(code('')).toBe('templates.not-json')
    expect(code('null')).toBe('templates.wrong-kind')
    // um projecto não é um ficheiro de modelos
    expect(code(JSON.stringify(serializeProject({ missionName: 'x' })))).toBe(
      'templates.wrong-kind',
    )
    expect(code(file({}))).toBe('templates.wrong-kind')
    expect(code(file([tpl()], { version: 2 }))).toBe('templates.newer')
    expect(code(file([]))).toBe('templates.empty')
    expect(code(file(Array(MAX_TEMPLATES + 1).fill({})))).toBe('templates.too-many')
    expect(code(' '.repeat(MAX_TEMPLATES_BYTES + 1))).toBe('templates.too-big')
    expect(code(file([{ ...tpl(), drone: { aircraftId: 'M999' } }]))).toBe(
      'templates.unknown-aircraft',
    )
    expect(() => checkTemplatesSize(MAX_TEMPLATES_BYTES)).not.toThrow()
  })

  test('os válidos importam-se e os outros dizem porquê; nomes repetidos ficam os dois', () => {
    const r = templatesFromJson(
      file([tpl('A'), { ...tpl('B'), drone: { aircraftId: 'M999' } }, tpl('a'), geoTpl('A')]),
    )
    expect(names(r)).toEqual(['A', 'a (2)', 'A'])
    expect(r.rejected).toHaveLength(1)
    expect(r.rejected[0].error).toMatchObject({
      code: 'templates.unknown-aircraft',
      params: { name: 'B', id: 'M999' },
    })
  })
})

describe('browser', () => {
  test('gravar, reler e apagar; o mesmo nome em cada modo são dois modelos', () => {
    const s = memory()
    expect(loadTemplates(s)).toEqual({ templates: [], unread: [], rejected: [], corrupt: null })
    saveTemplates(s, [tpl('Costa')])
    saveTemplates(s, [geoTpl('Costa')])
    expect(names(loadTemplates(s))).toEqual(['Costa', 'Costa'])
    expect(loadTemplates(s).templates[0]).toEqual(tpl('Costa'))
    expect(names(deleteTemplate(s, templateKey(tpl('Costa'))))).toEqual(['Costa'])
    expect(isGeoTemplate(loadTemplates(s).templates[0])).toBe(true)
  })

  test('um nome que já existe pergunta antes: substituir, ou ficar com os dois', () => {
    const s = memory()
    const outro = tpl('COSTA', { terrainFollow: { enabled: false, tolerance: 5 } })
    saveTemplates(s, [tpl('Costa')])
    const asked = saveTemplates(s, [outro])
    expect(asked.conflicts).toEqual([outro])
    expect(loadTemplates(s).templates).toEqual([tpl('Costa')])
    expect(names(saveTemplates(s, [outro], 'both'))).toEqual(['Costa', 'COSTA (2)'])
    expect(names(saveTemplates(s, [outro], 'both'))).toEqual(['Costa', 'COSTA (2)', 'COSTA (3)'])
    const replaced = saveTemplates(s, [outro], 'replace')
    expect(replaced.templates[0]).toEqual(outro)
    expect(replaced.templates).toHaveLength(3)
  })

  test('um igual, com outra data, não pergunta nem se repete', () => {
    const s = memory()
    saveTemplates(s, [tpl('Costa')])
    const again = { ...tpl('Costa'), savedAt: null }
    expect(templateConflicts([tpl('Costa')], [again])).toEqual([])
    const r = saveTemplates(s, [again, tpl('Serra')])
    expect(r.templates).toEqual([tpl('Costa'), tpl('Serra')])
    expect(names({ templates: r.saved })).toEqual(['Serra'])
  })

  test('o nome proposto é livre, dentro do máximo', () => {
    expect(freeTemplateName(tpl('X'), [])).toBe('X')
    expect(freeTemplateName(tpl('X'), [tpl('x'), tpl('X (2)')])).toBe('X (3)')
    const long = 'n'.repeat(MAX_NAME_LENGTH)
    const free = freeTemplateName(tpl(long), [tpl(long)])
    expect(free).toHaveLength(MAX_NAME_LENGTH)
    expect(free.endsWith(' (2)')).toBe(true)
  })

  test('armazenamento recusado ou cheio: lê-se vazio, e gravar diz que não gravou', () => {
    const blocked = {
      getItem: () => {
        throw new DOMException('não', 'SecurityError')
      },
      setItem: () => {
        throw new DOMException('não', 'SecurityError')
      },
    }
    for (const s of [null, undefined, blocked]) {
      expect(loadTemplates(s).templates).toEqual([])
      expect(codeOf(() => saveTemplates(s, [tpl()]))).toBe('templates.not-saved')
    }
    const full = memory()
    saveTemplates(full, [tpl('A')])
    full.fail = true
    expect(codeOf(() => saveTemplates(full, [tpl('B')]))).toBe('templates.not-saved')
    expect(codeOf(() => deleteTemplate(full, templateKey(tpl('A'))))).toBe('templates.not-saved')
    expect(names(loadTemplates(full))).toEqual(['A'])
  })

  test('acima do limite não grava', () => {
    const s = memory()
    const many = Array.from({ length: MAX_TEMPLATES }, (_, i) => tpl(`m${i}`))
    saveTemplates(s, many)
    expect(codeOf(() => saveTemplates(s, [tpl('mais')]))).toBe('templates.too-many')
    expect(loadTemplates(s).templates).toHaveLength(MAX_TEMPLATES)
  })

  test('um gravado que esta versão não lê fica guardado quando se grava outro', () => {
    const futuro = { ...tpl('Futuro'), drone: { aircraftId: 'M999', payloadId: 'P9' } }
    const s = memory({ [TEMPLATES_KEY]: file([futuro, tpl('A')]) })
    expect(loadTemplates(s).rejected[0].code).toBe('templates.unknown-aircraft')
    saveTemplates(s, [tpl('B')])
    const stored = JSON.parse(s.getItem(TEMPLATES_KEY)).templates
    expect(stored.map((x) => x.name)).toEqual(['A', 'B', 'Futuro'])
    expect(stored[2]).toEqual(futuro)
  })

  test('um gravado que não é de modelos fica numa cópia antes de se escrever por cima', () => {
    for (const bad of ['{lixo', 'null', '[]', file([tpl()], { version: 9 }), file(5)]) {
      const s = memory({ [TEMPLATES_KEY]: bad })
      expect(loadTemplates(s)).toMatchObject({ templates: [], corrupt: bad })
      expect(names(saveTemplates(s, [tpl('B')]))).toEqual(['B'])
      const copy = [...s.data.keys()].find((k) => k.startsWith(`${TEMPLATES_KEY}:recusado:`))
      expect(s.getItem(copy)).toBe(bad)
      expect(loadTemplates(s).corrupt).toBeNull()
    }
  })
})

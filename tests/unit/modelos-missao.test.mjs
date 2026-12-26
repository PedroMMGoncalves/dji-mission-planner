/*
 * Modelos de missão (#163, #168, src/mission/missionTemplates.js): o que um modelo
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
import { DEFAULT_SAFETY, normalizeSafety } from '../../src/mission/safety.js'
import { generateCircularPlan, normalizeCircularConfig } from '../../src/utils/circular.js'
import { normalizeCorridorConfig } from '../../src/utils/corridor.js'
import { normalizeFaceConfig } from '../../src/utils/faceMode.js'
import { resolveSensor } from '../../src/utils/geo.js'
import { normalizeOrbitConfig } from '../../src/utils/orbit.js'
import {
  AREA_PARAMS,
  AREA_SPLIT,
  GEO_PARAMS,
  GEO_SPLIT,
  MAX_NAME_LENGTH,
  MAX_TEMPLATES,
  MAX_TEMPLATES_BYTES,
  MODE_CONFIGS,
  SITE_PARAMS,
  SITE_SAFETY,
  SITE_SPLIT,
  TEMPLATE_SAFETY,
  TEMPLATES_KEY,
  TEMPLATES_KIND,
  TEMPLATES_VERSION,
  TEMPLATES_VERSION_MODES,
  applyTemplate,
  captureTemplate,
  checkTemplatesSize,
  cleanTemplateName,
  configInUse,
  deleteTemplate,
  freeTemplateName,
  loadTemplates,
  readTemplate,
  saveTemplates,
  templateConflicts,
  templateKey,
  templateMode,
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
  // as alturas que os obstáculos deste local pedem
  safety: { ...DEFAULT_SAFETY, takeOffSecurityHeightM: 60, rthHeightM: 150 },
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
    expect(templateMode(tpl())).toBe('area')
    expect(templateMode(geoTpl())).toBe('geo')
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
      expect(x.safety).toEqual({ ...DEFAULT_SAFETY, finishAction: 'autoLand' })
    }
  })

  test('cada acção de segurança está num modelo ou é do local (as alturas)', () => {
    const all = normalizeSafety({ takeOffSecurityHeightM: 40, rthHeightM: 80 })
    expect([...TEMPLATE_SAFETY, ...SITE_SAFETY].sort()).toEqual(Object.keys(all).sort())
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
      // um modelo aplicado divide com os blocos de agora, mesmo num projecto antigo
      expect(
        applyTemplate(read, { ...now, split: { ...now.split, mosaic: 2 } }, equipment).split.mosaic,
      ).toBe(3)
      expect(next.terrainFollow).toEqual({ enabled: true, tolerance: 3 })
      expect(next.safety).toEqual({
        ...DEFAULT_SAFETY,
        finishAction: 'autoLand',
        // as do local, e não os 80 m de onde o modelo se gravou
        takeOffSecurityHeightM: 60,
        rthHeightM: 150,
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

  test('as alturas de segurança são do local: um modelo que as traga não as muda', () => {
    const heights = { takeOffSecurityHeightM: 20, rthHeightM: 80 }
    const old = { ...tpl(), safety: { ...config().safety, ...heights } }
    const stored = JSON.stringify({ kind: TEMPLATES_KIND, version: 1, templates: [old] })
    const reads = [
      templatesFromJson(stored).templates[0],
      loadTemplates(memory({ [TEMPLATES_KEY]: stored })).templates[0],
      tpl(),
    ]
    for (const read of reads) {
      expect(SITE_SAFETY.filter((k) => k in read.safety)).toEqual([])
      expect(applyTemplate(read, site(), equipment).safety).toEqual({
        ...site().safety,
        finishAction: 'autoLand',
      })
      // automáticas neste local, continuam automáticas
      const auto = { ...site(), safety: { ...DEFAULT_SAFETY } }
      expect(applyTemplate(read, auto, equipment).safety).toEqual({
        ...DEFAULT_SAFETY,
        finishAction: 'autoLand',
      })
    }
    // nem as de um modelo que não passou pela leitura
    expect(applyTemplate(old, site(), equipment).safety).toMatchObject({
      takeOffSecurityHeightM: 60,
      rthHeightM: 150,
    })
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
    expect(code(file([tpl()], { version: 3 }))).toBe('templates.newer')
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
    expect(templateMode(loadTemplates(s).templates[0])).toBe('geo')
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

/* ---- Face, Órbita, Corredor e Circular (#168) ---------------------------- */
const MODES = Object.keys(MODE_CONFIGS)
/** Uma configuração por modo com todos os campos fora da omissão. */
const MODE_VALUES = {
  face: {
    baseline: [
      [-9, 39],
      [-9.001, 39.001],
    ],
    heightM: 42,
    standoffM: 18,
    side: 'right',
    sideToConfirm: true,
    verticalOverlapPct: 75,
    horizontalOverlapPct: 65,
    gimbalPitch: -10,
    minClearanceM: 9,
    speedMS: 3,
    extendEnds: false,
    hoverS: 1.5,
    capture: 'multi',
    multiPitches: [-30, 10],
    takeoffBaseId: 'b1',
  },
  orbit: {
    poi: [-9, 39],
    radiusM: 35,
    levelCount: 5,
    levelStartM: 12,
    levelStepM: 8,
    horizontalOverlapPct: 70,
    poiHeightM: 22,
    clockwise: false,
    speedMS: 4,
    capture: 'multi',
    multiPitches: [-45, 0, 20],
    hoverS: 2,
    takeoffBaseId: 'b1',
  },
  corridor: {
    centreline: [
      [-9, 39],
      [-9.01, 39.01],
    ],
    bufferM: 45,
    speedMS: 6,
    photoMode: 'waypoint',
    simplifyM: 3,
    waypointStops: 'all',
    ownParams: true,
    altitude: 55,
    frontOverlap: 72,
    sideOverlap: 61,
    split: 'battery',
  },
  circular: {
    radiusM: 40,
    overlapPct: 35,
    gimbalPitch: -60,
    speedMS: 5,
    angleDeg: 33,
    enabled: true,
    ownParams: true,
    altitude: 65,
    frontOverlap: 74,
  },
}
/** O mesmo modo noutro local: as omissões e a sua geometria. */
const MODE_SITES = {
  face: { baseline: [[-8, 40], [-8, 40.001]], side: 'left', takeoffBaseId: 'b7' }, // prettier-ignore
  orbit: { poi: [-8, 40], poiHeightM: 7, takeoffBaseId: null },
  corridor: { centreline: [[-8, 40], [-8, 40.01]] }, // prettier-ignore
  circular: { angleDeg: 120, enabled: true },
}
const NORMALIZE = {
  face: normalizeFaceConfig,
  orbit: normalizeOrbitConfig,
  corridor: normalizeCorridorConfig,
  circular: normalizeCircularConfig,
}
const modeTpl = (mode, name = 'Modelo', over = {}) => {
  const { params: _p, split: _s, terrainFollow: _t, ...common } = config()
  return captureTemplate(name, { ...common, mode, config: MODE_VALUES[mode], ...over }, DATE)
}
const modeSite = (mode) => ({
  ...site(),
  config: { ...MODE_CONFIGS[mode].defaults, ...MODE_SITES[mode] },
})

describe('Face, Órbita, Corredor e Circular', () => {
  test.each(MODES)('%s: cada campo da configuração vai no modelo ou é do local', (mode) => {
    const { defaults, keys, site: local } = MODE_CONFIGS[mode]
    expect([...keys, ...local].sort()).toEqual(Object.keys(defaults).sort())
    // e a leitura do projecto conhece-os todos
    expect(Object.keys(NORMALIZE[mode](MODE_VALUES[mode])).sort()).toEqual(
      Object.keys(defaults).sort(),
    )
    // os valores deste teste são todos diferentes das omissões
    expect(keys.filter((k) => MODE_VALUES[mode][k] === defaults[k])).toEqual([])
    expect(Object.keys(MODE_VALUES[mode]).sort()).toEqual(Object.keys(defaults).sort())
  })

  test.each(MODES)('%s: noutro local dá os mesmos parâmetros, pelo ficheiro', (mode) => {
    const made = modeTpl(mode)
    const json = templatesToJson([made])
    const [read] = templatesFromJson(json).templates
    expect(read).toEqual(made)
    expect(templateMode(read)).toBe(mode)
    const { keys, site: local } = MODE_CONFIGS[mode]
    expect(read.config).toEqual(pick(MODE_VALUES[mode], keys))
    // nada do local, nem dos parâmetros, da divisão e do relevo da Área
    expect(Object.keys(read).sort()).toEqual(
      [
        'battery',
        'config',
        'custom',
        'drone',
        'mode',
        'name',
        'safety',
        'savedAt',
        'tuning',
      ].sort(),
    )
    expect(json).not.toMatch(/-9|39/)

    const now = modeSite(mode)
    const next = applyTemplate(read, now, equipment)
    expect(pick(next.config, keys)).toEqual(pick(MODE_VALUES[mode], keys))
    expect(pick(next.config, local)).toEqual(pick(now.config, local))
    expect(next.drone).toEqual(config().drone)
    expect(next.safety).toEqual({ ...now.safety, finishAction: 'autoLand' })
    expect(next.battery.batteryId).toBe('TB65')
    for (const k of ['params', 'split', 'terrainFollow']) expect(next).not.toHaveProperty(k)
    expect(now).toEqual(modeSite(mode))
    // o projecto com ela grava-se e relê-se tal e qual
    const { key } = MODE_CONFIGS[mode]
    const p = normalizeProject(
      JSON.parse(JSON.stringify(serializeProject({ missionMode: mode, [key]: next.config }))),
    )
    expect(p[key]).toEqual(next.config)
  })

  test('a altura e as sobreposições da Área passam a próprias, com os valores em uso', () => {
    const inherited = { ...MODE_VALUES.corridor, ownParams: false, altitude: 100, speedMS: 25 }
    const flight = { own: false, altitude: 62, frontOverlap: 77, sideOverlap: 66, interval: 9 }
    const co = modeTpl('corridor', 'C', { config: configInUse(inherited, 12, flight) })
    expect(co.config).toMatchObject({
      ownParams: true,
      altitude: 62,
      frontOverlap: 77,
      sideOverlap: 66,
      speedMS: 12,
    })
    expect(co.config).not.toHaveProperty('interval')
    const ci = modeTpl('circular', 'C', {
      config: configInUse({ ...MODE_VALUES.circular, ownParams: false }, 5, {
        altitude: 62,
        frontOverlap: 77,
      }),
    })
    expect(ci.config).toMatchObject({ ownParams: true, altitude: 62, frontOverlap: 77 })
    expect(ci.config).not.toHaveProperty('sideOverlap')
    // o plano é o mesmo que saía com os valores da Área
    const ring = [[-9, 39], [-8.995, 39], [-8.995, 39.004], [-9, 39.004]] // prettier-ignore
    const plan = (c, altitude, frontOverlap) =>
      generateCircularPlan(ring, {
        sensor: resolveSensor(PAYLOADS.P1, DEFAULT_CUSTOM_SENSOR),
        radiusM: c.radiusM,
        overlapPct: c.overlapPct,
        gimbalPitch: c.gimbalPitch,
        altitude,
        frontOverlapPct: frontOverlap,
        speed: c.speedMS,
        angleDeg: 0,
      })
    const next = applyTemplate(ci, modeSite('circular'), equipment).config
    const got = plan(next, next.altitude, next.frontOverlap)
    expect(got.waypoints?.length).toBeGreaterThan(12)
    expect(got).toEqual(plan(MODE_VALUES.circular, 62, 77))
  })

  test('a velocidade do Corredor e do Circular fica nos limites da aeronave', () => {
    const { max } = AIRCRAFT.M3E.speedRange
    const drone = { aircraftId: 'M3E', payloadId: AIRCRAFT.M3E.payloads[0] }
    const c = { ...MODE_VALUES.corridor, speedMS: 25 }
    expect(modeTpl('corridor', 'C', { drone, config: c }).config.speedMS).toBe(max)
  })

  test('o mesmo nome em cada modo são modelos diferentes', () => {
    const s = memory()
    const all = [tpl('Costa'), geoTpl('Costa'), ...MODES.map((m) => modeTpl(m, 'Costa'))]
    expect(saveTemplates(s, all).conflicts).toEqual([])
    expect(names(loadTemplates(s))).toEqual(Array(6).fill('Costa'))
    expect(new Set(all.map(templateKey)).size).toBe(6)
    expect(templateConflicts(all, [modeTpl('orbit', 'costa', { usefulMin: 20 })])).toHaveLength(1)
    expect(freeTemplateName(modeTpl('face', 'Costa'), all)).toBe('Costa (2)')
    expect(deleteTemplate(s, templateKey(all[2])).templates.map(templateMode)).toEqual([
      'area',
      'geo',
      'orbit',
      'corridor',
      'circular',
    ])
  })

  test('um ficheiro só com a Área e a Geofísica é o do #163; com outros modos, outra versão', () => {
    const version = (list) => JSON.parse(templatesToJson(list)).version
    expect(version([tpl(), geoTpl()])).toBe(TEMPLATES_VERSION)
    expect(version([tpl(), modeTpl('face')])).toBe(TEMPLATES_VERSION_MODES)
    expect(tpl()).not.toHaveProperty('mode')
    // os do #163 lêem-se, também num ficheiro da versão nova
    expect(templatesFromJson(file([tpl()])).templates).toEqual([tpl()])
    // quem só conhece `params` (a aplicação anterior) recusa-o, e no browser
    // fica na versão 1, onde ela guarda o que não lê
    expect(modeTpl('face')).not.toHaveProperty('params')
    const s = memory()
    saveTemplates(s, [modeTpl('face')])
    expect(JSON.parse(s.getItem(TEMPLATES_KEY)).version).toBe(TEMPLATES_VERSION)
    // um browser com a versão 2 também se lê
    const v2 = memory({ [TEMPLATES_KEY]: templatesToJson([modeTpl('face')]) })
    expect(loadTemplates(v2).templates).toEqual([modeTpl('face')])
  })

  test('um modo desconhecido, um sensor da Geofísica e uma configuração em falta recusam-se', () => {
    const with_ = (over) => codeOf(() => readTemplate({ ...modeTpl('face'), ...over }))
    for (const mode of ['espiral', '__proto__', 'constructor', 'area', '', 7, {}])
      expect(with_({ mode })).toBe('templates.unknown-mode')
    expect(with_({ drone: { aircraftId: 'M300RTK', payloadId: 'R3' } })).toBe(
      'templates.wrong-sensor',
    )
    for (const c of [undefined, null, [], 'x'])
      expect(with_({ config: c })).toBe('templates.invalid')
    // sem o modo, não passa por um modelo da Área com as omissões
    expect(with_({ mode: undefined })).toBe('templates.invalid')
    // um LiDAR escolhe-se à mão nestes modos: o modelo também o leva
    const lidar = modeTpl('face', 'L', { drone: { aircraftId: 'M400', payloadId: 'L3' } })
    expect(lidar.drone.payloadId).toBe('L3')
  })

  test('valores do local, tipos errados e fora dos limites', () => {
    const r = readTemplate({
      ...modeTpl('corridor'),
      config: {
        centreline: MODE_VALUES.corridor.centreline,
        altitude: null,
        bufferM: '80',
        frontOverlap: 1e6,
        sideOverlap: [70],
        split: 'xpto',
        ownParams: false,
        extra: 1,
      },
    })
    const d = MODE_CONFIGS.corridor.defaults
    expect(r.config).toEqual({
      ...pick(d, MODE_CONFIGS.corridor.keys),
      ownParams: true,
      frontOverlap: 95,
    })
    const o = readTemplate({
      ...modeTpl('orbit'),
      config: { multiPitches: [500, 'a'], poi: [0, 0] },
    })
    expect(o.config.multiPitches).toEqual([60])
    expect(o.config).not.toHaveProperty('poi')
    expect(readTemplate({ ...modeTpl('face'), config: { multiPitches: {} } }).config).toEqual(
      pick(MODE_CONFIGS.face.defaults, MODE_CONFIGS.face.keys),
    )
  })

  test('qualquer configuração: lê-se dentro do que o projecto aceita, e igual à segunda', () => {
    for (const mode of MODES) {
      const { defaults, keys } = MODE_CONFIGS[mode]
      fc.assert(
        fc.property(
          fc.dictionary(fc.constantFrom(...Object.keys(defaults)), fc.jsonValue()),
          (c) => {
            const r = readTemplate({ ...modeTpl(mode), config: c })
            expect(Object.keys(r.config)).toEqual(keys)
            expect(readTemplate(JSON.parse(JSON.stringify(r)))).toEqual(r)
            const full = { ...defaults, ...r.config }
            expect(pick(NORMALIZE[mode](full), keys)).toEqual(r.config)
          },
        ),
      )
    }
  })
})

/**
 * Limites dos campos na fronteira (#223, src/mission/limits/params.js e os
 * campos de src/mission/limits/modes.js): o valor do limite fica como está, e
 * o que passa dele volta a ele. Os números escrevem-se aqui à mão: mudar uma
 * constante sem querer tem de falhar.
 */
import { describe, expect, test } from 'vitest'
import { DEFAULT_CUSTOM_SENSOR } from '../../src/data/drones.js'
import { clampParam, DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import {
  defaultAircraftEquipment,
  legacyUsefulMin,
  normalizeEquipment,
  resolveMissionBattery,
} from '../../src/mission/equipment.js'
import {
  TEMPLATES_KIND,
  TEMPLATES_VERSION,
  checkTemplatesSize,
  cleanTemplateName,
  readTemplate,
  saveTemplates,
  templatesFromJson,
} from '../../src/mission/missionTemplates.js'
import { normalizeCircularConfig } from '../../src/utils/circular.js'
import { normalizeCorridorConfig } from '../../src/utils/corridor.js'
import { normalizeFaceConfig } from '../../src/utils/faceMode.js'
import { normalizeOrbitConfig } from '../../src/utils/orbit.js'
import { codigo, intervalo } from '../lib/limiares.mjs'

describe('PARAM_LIMITS: parâmetros de voo', () => {
  test.each([
    ['altitude', 5, 1500, 1],
    ['frontOverlap', 10, 95, 1],
    ['sideOverlap', 10, 95, 1],
    ['angle', 0, 359, 1],
    ['bufferPct', 0, 50, 1],
    ['manualSpacing', 1, 2000, 0.5],
    ['manualIntervalM', 0.5, 1000, 0.25],
    ['manualIntervalS', 0.1, 60, 0.05],
    ['overshoot', 0, 300, 1],
    ['gimbalPitch', -90, 45, 1],
    ['headingDeg', 0, 359, 1],
    ['magCutS', 0, 30, 0.5],
    ['magLineChangeS', 0, 300, 1],
    ['magOverheadMin', 0, 30, 0.5],
    ['magGroundMin', 0, 30, 0.5],
    ['magMinSourceM', 1, 2000, 0.5],
    ['magStrikeDeg', 0, 179, 1],
    ['magControlEvery', 0, 50, 1],
    ['magOverlapLines', 0, 5, 1],
    ['magMarginM', 0, 1000, 1],
    ['magCalSideM', 40, 1000, 1],
    ['magCalHeightM', 5, 1500, 1],
  ])('%s: de %d a %d', (chave, lo, hi, passo) => {
    intervalo((v) => clampParam(chave, v), [lo, hi], passo)
  })
})

describe('EQUIPMENT_LIMITS: Configuração', () => {
  const comum = (campo) => (v) => normalizeEquipment({ aircraft: {}, [campo]: v })[campo]
  const daAeronave = (extra) =>
    normalizeEquipment({ aircraft: { M3E: { batteries: [], ...extra } } }).aircraft.M3E
  const daBateria = (campo) => (v) =>
    daAeronave({ batteries: [{ id: 'padrao', label: 'x', usefulMin: 20, [campo]: v }] })
      .batteries[0][campo]

  test.each([
    ['zoneRadiusM', 0, 500, 1],
    ['zoneMaxReliefM', 1, 100, 0.5],
    ['maxFlightsPerBase', 0, 50, 1],
    ['eyeHeightM', 1, 5, 0.1],
    ['antennaHeightM', 1, 5, 0.1],
  ])('%s: de %d a %d', (campo, lo, hi, passo) => intervalo(comum(campo), [lo, hi], passo))

  test('vlosM: de 50 a 5000', () => intervalo((v) => daAeronave({ vlosM: v }).vlosM, [50, 5000], 1))
  test.each([
    ['usefulMin', 1, 120, 0.5],
    ['count', 0, 999, 1],
    ['recharged', 0, 999, 1],
  ])('%s de uma bateria: de %d a %d', (campo, lo, hi, passo) =>
    intervalo(daBateria(campo), [lo, hi], passo),
  )

  test('o tempo útil escrito na missão tem os mesmos limites', () => {
    const lido = (v) =>
      resolveMissionBattery(normalizeEquipment(null), 'M3E', { aircraftId: 'M3E', usefulMin: v })
        .usefulMin
    intervalo(lido, [1, 120], 0.5)
  })
})

describe('aeronave sem valores próprios', () => {
  const generica = (batteryMin) => defaultAircraftEquipment({ id: 'x', batteryMin })
  test('GENERIC_VLOS_M: 500 m', () => expect(generica(40).vlosM).toBe(500))
  test('GENERIC_USEFUL_FRACTION: 60 % da duração nominal', () => {
    expect(generica(40).batteries[0].usefulMin).toBe(24)
    expect(generica(50).batteries[0].usefulMin).toBe(30)
  })
  test('FALLBACK_USEFUL_MIN: 15 min quando não há duração nominal', () => {
    expect(generica(0).batteries[0].usefulMin).toBe(15)
    expect(generica(undefined).batteries[0].usefulMin).toBe(15)
    expect(generica(1).batteries[0].usefulMin).toBe(1)
  })
  test('RESERVE_MAX_PCT: a reserva antiga conta até 95 %', () => {
    expect(legacyUsefulMin(100, 94)).toBe(6)
    expect(legacyUsefulMin(100, 95)).toBe(5)
    expect(legacyUsefulMin(100, 96)).toBe(5)
  })
})

describe('modelos de missão', () => {
  const voa = (aircraftId, payloadId) => ({ aircraftId, payloadId })
  const modelo = (extra = {}, name = 'a') => ({
    name,
    drone: voa('M3E', 'M3E_WIDE'),
    params: {},
    ...extra,
  })
  const lido = (extra) => readTemplate(modelo(extra))
  const ficheiro = (n) =>
    JSON.stringify({
      kind: TEMPLATES_KIND,
      version: TEMPLATES_VERSION,
      templates: Array.from({ length: n }, (_, i) => modelo({}, `m${i}`)),
    })

  test('MAX_NAME_LENGTH: 60 caracteres', () => {
    expect(cleanTemplateName('x'.repeat(60))).toHaveLength(60)
    expect(cleanTemplateName('x'.repeat(59))).toHaveLength(59)
    expect(cleanTemplateName('x'.repeat(61))).toHaveLength(60)
  })

  test('MAX_TEMPLATES_BYTES: 1 MiB', () => {
    expect(codigo(() => checkTemplatesSize(1048576))).toBeNull()
    expect(codigo(() => checkTemplatesSize(1048577))).toBe('templates.too-big')
  })

  test('MAX_TEMPLATES: 200, no ficheiro e guardados', () => {
    const { templates } = templatesFromJson(ficheiro(200))
    expect(templates).toHaveLength(200)
    expect(codigo(() => templatesFromJson(ficheiro(201)))).toBe('templates.too-many')
    const dados = new Map()
    const storage = {
      getItem: (k) => dados.get(k) ?? null,
      setItem: (k, v) => dados.set(k, String(v)),
      removeItem: (k) => dados.delete(k),
    }
    expect(codigo(() => saveTemplates(storage, templates))).toBeNull()
    const outro = templatesFromJson(ficheiro(1)).templates.map((t) => ({ ...t, name: 'outro' }))
    expect(codigo(() => saveTemplates(storage, outro))).toBe('templates.too-many')
  })

  test.each([
    ['maxAreaHa', 0.5, 100000, 0.25],
    ['maxSide', 100, 5000, 1],
    ['tileSize', 50, 5000, 1],
  ])('SPLIT_LIMITS.%s: de %d a %d', (campo, lo, hi, passo) =>
    intervalo((v) => lido({ split: { [campo]: v } }).split[campo], [lo, hi], passo),
  )

  test('SPLIT_LIMITS.blockLengthM: de 200 a 10000, na Geofísica', () => {
    const geo = (v) =>
      lido({ drone: voa('M300RTK', 'R3'), split: { blockLengthM: v } }).split.blockLengthM
    intervalo(geo, [200, 10000], 1)
  })

  test('TOLERANCE_LIMITS: tolerância do relevo de 1 a 20 m', () => {
    intervalo(
      (v) => lido({ terrainFollow: { enabled: true, tolerance: v } }).terrainFollow.tolerance,
      [1, 20],
      0.5,
    )
  })

  test('FOV_LIMITS_DEG: corte do feixe a partir de 5°, sensor próprio até 179°', () => {
    const corte = (v) =>
      lido({ drone: voa('M400', 'L3'), tuning: { effectiveFov: v } }).tuning.effectiveFov
    expect(corte(5)).toBe(5)
    expect(corte(6)).toBe(6)
    expect(corte(4)).toBe(5)
    const proprio = (fov) =>
      lido({
        drone: voa('CUSTOM', 'CUSTOM'),
        custom: { ...DEFAULT_CUSTOM_SENSOR, mode: 'lidar', fov },
      }).custom.fov
    expect(proprio(178)).toBe(178)
    expect(proprio(179)).toBe(179)
    expect(proprio(180)).toBe(179)
  })
})

describe('campos dos modos', () => {
  test.each([
    ['heightM', 2, 500, 1],
    ['standoffM', 5, 200, 1],
    ['verticalOverlapPct', 0, 95, 1],
    ['horizontalOverlapPct', 0, 95, 1],
    ['gimbalPitch', -120, 45, 1],
    ['minClearanceM', 2, 100, 1],
    ['speedMS', 1, 10, 0.5],
    ['hoverS', 0, 60, 1],
  ])('FACE_LIMITS.%s: de %d a %d', (campo, lo, hi, passo) =>
    intervalo((v) => normalizeFaceConfig({ [campo]: v })[campo], [lo, hi], passo),
  )

  test.each([
    ['radiusM', 5, 500, 1],
    ['levelCount', 1, 12, 1],
    ['levelStartM', 2, 300, 1],
    ['levelStepM', 1, 100, 0.5],
    ['horizontalOverlapPct', 0, 95, 1],
    ['poiHeightM', -50, 300, 1],
    ['speedMS', 1, 10, 0.5],
    ['hoverS', 0, 60, 1],
  ])('ORBIT_LIMITS.%s: de %d a %d', (campo, lo, hi, passo) =>
    intervalo((v) => normalizeOrbitConfig({ [campo]: v })[campo], [lo, hi], passo),
  )

  test.each([
    ['radiusM', 5, 500, 1], // MIN_RADIUS_M e MAX_RADIUS_M
    ['overlapPct', 0, 90, 1],
    ['gimbalPitch', -90, -20, 1],
    ['speedMS', 1, 15, 0.5],
    ['altitude', 5, 1500, 1],
    ['frontOverlap', 10, 95, 1],
  ])('CIRCULAR_LIMITS.%s: de %d a %d', (campo, lo, hi, passo) =>
    intervalo((v) => normalizeCircularConfig({ [campo]: v })[campo], [lo, hi], passo),
  )

  test.each([
    ['bufferM', 1, 5000, 0.5],
    ['speedMS', 0.5, 25, 0.25],
    ['simplifyM', 0, 25, 1],
    ['altitude', 5, 1500, 1],
    ['frontOverlap', 10, 95, 1],
    ['sideOverlap', 10, 95, 1],
  ])('CORRIDOR_LIMITS.%s: de %d a %d', (campo, lo, hi, passo) =>
    intervalo((v) => normalizeCorridorConfig({ [campo]: v })[campo], [lo, hi], passo),
  )

  test('MAX_SHOTS: cinco inclinações guardadas, na fachada e na órbita', () => {
    const cinco = [-50, -40, -30, -20, -10]
    for (const ler of [normalizeFaceConfig, normalizeOrbitConfig]) {
      expect(ler({ multiPitches: cinco }).multiPitches).toEqual(cinco)
      expect(ler({ multiPitches: [...cinco, 0] }).multiPitches).toEqual(cinco)
      // WPML_PITCH_DEG: guardadas entre -120° e 60°
      expect(ler({ multiPitches: [-119, 59] }).multiPitches).toEqual([-119, 59])
      expect(ler({ multiPitches: [-121, 61] }).multiPitches).toEqual([-120, 60])
    }
  })
})

test('os parâmetros por omissão cabem nos limites', () => {
  for (const [k, v] of Object.entries(DEFAULT_PARAMS)) expect(clampParam(k, v), k).toBe(v)
})

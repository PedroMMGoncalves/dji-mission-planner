/**
 * Matrice 400, Zenmuse L3 e magnetometro SENSYS MagDrone R3 (#73 a #77).
 *
 * O que se verifica aqui e o que se pode verificar sem aeronave:
 *  - o catalogo e os enums de cada par aeronave + payload, e a recusa da
 *    exportacao quando o par nao tem enums conhecidos (P1 no M400; a
 *    exportacao da L3 tem o seu teste, exportacao-l3.test.mjs);
 *  - a forma do KMZ do magnetometro contra a do ficheiro que voou num M300
 *    (UgCS 5.11): nenhuma accao, curvas coordenadas em todos os waypoints do
 *    meio, amortecimento min(20, troco mais curto / 3), paragem so nos extremos;
 *  - o modelo de tempo medido e a divisao por linhas;
 *  - a tabela das linhas e os modos de aquisicao da L3;
 *  - os avisos e bloqueios do preflight.
 * O que NAO se verifica: que o Pilot 2 abre estes KMZ (so com o comando).
 */
import { describe, expect, test } from 'vitest'
import * as turf from '@turf/turf'
import {
  AIRCRAFT,
  PAYLOADS,
  lidarAcquisition,
  payloadPair,
  withAcquisition,
} from '../../src/data/drones.js'
import { observedPayloadEnums } from '../../src/data/validation.js'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { planBlocks } from '../../src/mission/blocks.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import {
  MAG_TURN_DAMPING_M,
  magCornerDampingM,
  lineTable,
  lineTableCsv,
  magOvershootM,
  sensorParams,
  timeModelFor,
} from '../../src/mission/magnetometer.js'
import { faceExportParams, orbitExportParams } from '../../src/mission/exportParams.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea, preflightPlan } from '../../src/mission/preflight.js'
import { buildTemplateKML, buildWaylinesWPML } from '../../src/utils/exporters.js'
import {
  computeFootprint,
  generateFlightPlan,
  measuredLinesTimeS,
  resolveSensor,
} from '../../src/utils/geo.js'

const lat0 = 38.7
const mLon = 111320 * Math.cos((lat0 * Math.PI) / 180)
const em = (x, y) => [-9.14 + x / mLon, lat0 + y / 110574]
/** Rectangulo de 1000 x 600 m: linhas E-O de 1 km, a 50 m. */
const ring = [em(0, 0), em(1000, 0), em(1000, 600), em(0, 600)]
const planOf = (extra = {}) =>
  generateFlightPlan(ring, {
    spacingM: 50,
    angleDeg: 90,
    bufferPct: 0,
    photoIntervalM: 0,
    speed: 10,
    photoMode: 'distance',
    overshootM: 20,
    waypointStops: 'corners',
    lineChangeS: 41,
    ...extra,
  })
const dist = (a, b) => turf.distance(a, b, { units: 'meters' })
const tags = (xml, tag) =>
  [...xml.matchAll(new RegExp(`<wpml:${tag}>([^<]*)</wpml:${tag}>`, 'g'))].map((m) => m[1])
const codes = (items) => items.map((i) => `${i.level}:${i.code}`)

describe('catalogo: Matrice 400, L3 e R3', () => {
  test('o Matrice 400 declara 103/0 e so tem a posicao principal', () => {
    expect(AIRCRAFT.M400.wpml).toEqual({ droneEnumValue: 103, droneSubEnumValue: 0 })
    expect(AIRCRAFT.M400.payloadPositions).toEqual([0])
    expect(AIRCRAFT.M400.payloads).toEqual(['P1', 'L3', 'R3', 'CUSTOM'])
    expect(AIRCRAFT.M300RTK.payloads).toContain('R3')
    for (const id of [...AIRCRAFT.M400.payloads, ...AIRCRAFT.M300RTK.payloads])
      expect(PAYLOADS[id], id).toBeTruthy()
  })

  test('R3: declara a camara que voou no M300 (H20) e a H30 no M400, por confirmar', () => {
    const m300 = payloadPair(AIRCRAFT.M300RTK, PAYLOADS.R3)
    expect(m300).toEqual({
      wpml: { payloadEnumValue: 42, payloadSubEnumValue: 0 },
      blocked: null,
      standIn: 'Zenmuse H20',
      flown: true,
    })
    const m400 = payloadPair(AIRCRAFT.M400, PAYLOADS.R3)
    expect(m400.wpml).toEqual({ payloadEnumValue: 82, payloadSubEnumValue: 0 })
    expect(m400.flown).toBe(false)
    expect(missionWpml(AIRCRAFT.M300RTK, PAYLOADS.R3)).toMatchObject({
      droneEnumValue: 60,
      droneSubEnumValue: 0,
      payloadEnumValue: 42,
      payloadSubEnumValue: 0,
      payloadPositionIndex: 0,
    })
    expect(missionWpml(AIRCRAFT.M400, PAYLOADS.R3)).toMatchObject({
      droneEnumValue: 103,
      payloadEnumValue: 82,
    })
  })

  test('P1 no M300 nao muda; no M400 os mesmos enums, com o payloadParam do Pilot 2 (#74)', () => {
    expect(missionWpml(AIRCRAFT.M300RTK, PAYLOADS.P1)).toMatchObject({
      droneEnumValue: 60,
      ...PAYLOADS.P1.wpml,
    })
    expect(payloadPair(AIRCRAFT.M400, PAYLOADS.P1).blocked).toBeNull()
    const kml = (aircraft) =>
      buildTemplateKML(
        buildAreaExport({
          missionName: 'm',
          plan: planOf(),
          spacingM: 50,
          sensorType: 'camera',
          altitude: 80,
          speed: 10,
          wpml: missionWpml(aircraft, PAYLOADS.P1),
        }).params,
      )
    const m400 = kml(AIRCRAFT.M400)
    expect(m400).toMatch(/<wpml:droneEnumValue>103</)
    expect(m400).toMatch(/<wpml:payloadEnumValue>50</)
    expect(m400).toMatch(/<wpml:payloadSubEnumValue>1</)
    expect(m400).toMatch(/<wpml:focusMode>firstPoint</)
    // a distorcao fica para o programa de fotogrametria
    expect(m400).toMatch(/<wpml:dewarpingEnable>0</)
    expect(kml(AIRCRAFT.M300RTK)).not.toMatch(/dewarpingEnable|focusMode/)
  })

  test('P1 no M400: foca no primeiro ponto so com a camara a olhar para o chao (#152)', () => {
    const waylines = (gimbalPitch, aircraft = AIRCRAFT.M400, perWaypoint = undefined) => {
      const params = {
        ...buildAreaExport({
          missionName: 'm',
          plan: planOf(),
          spacingM: 50,
          sensorType: 'camera',
          altitude: 80,
          speed: 10,
          gimbalPitch,
          wpml: missionWpml(aircraft, PAYLOADS.P1),
        }).params,
        ...(perWaypoint ? { perWaypoint } : {}),
      }
      const xml = buildWaylinesWPML(params)
      const start = xml.match(/<wpml:startActionGroup>[\s\S]*?<\/wpml:startActionGroup>/)?.[0]
      return { start, mode: buildTemplateKML(params).match(/<wpml:focusMode>([^<]*)/)?.[1] }
    }
    const nadir = waylines(-90)
    // a ordem do ficheiro do Pilot 2
    expect([...nadir.start.matchAll(/<wpml:actionActuatorFunc>([^<]*)/g)].map((m) => m[1])).toEqual(
      ['gimbalRotate', 'hover', 'setFocusType', 'hover', 'focus', 'hover', 'setFocusType', 'hover'],
    )
    expect(nadir.start).toMatch(/<wpml:isInfiniteFocus>0</)
    expect(waylines(-60).start).toMatch(/<wpml:gimbalPitchRotateAngle>-60</)
    expect(waylines(-30)).toEqual({ start: undefined, mode: 'custom' })
    // a fachada, a orbita e a inspeccao nao mandam focar, seja qual for a
    // inclinacao: a distancia ao alvo muda
    const wps = [em(0, 0), em(50, 0)].map((p) => [...p, 40])
    const w = missionWpml(AIRCRAFT.M400, PAYLOADS.P1)
    const others = [
      faceExportParams({
        missionName: 'f',
        plan: { waypoints: wps, perWaypoint: [{ gimbalPitch: -60 }, {}], stats: { heights: [40] } },
        speed: 3,
        wpml: w,
        gimbalPitch: -60,
        sensorType: 'camera',
      }),
      orbitExportParams({
        missionName: 'o',
        plan: {
          waypoints: wps,
          perWaypoint: [],
          perLevel: [{ gimbalPitch: -69 }],
          stats: { heights: [40] },
        },
        speed: 3,
        wpml: w,
        sensorType: 'camera',
      }),
    ]
    for (const p of others) expect(p.autoFocus).toBeUndefined()
    expect(waylines(-90, AIRCRAFT.M300RTK).start).toBeUndefined()
    const say = (focus) =>
      codes(preflightArea({ plan: planOf(), pair: { focus, blocked: null, standIn: null } }))
    expect(say('first')).toContain('info:p1-focus-first')
    expect(say('unset')).toContain('warn:p1-focus-unset')
  })

  test('um par sem enums conhecidos nao declara nenhum e a exportacao recusa', () => {
    const alien = { ...PAYLOADS.P1, byAircraft: { M400: { wpml: null, blocked: 'sem-ficheiro' } } }
    const wpml = missionWpml(AIRCRAFT.M400, alien)
    expect(wpml.payloadEnumValue).toBeUndefined()
    const { params } = buildAreaExport({
      missionName: 'm',
      plan: planOf(),
      spacingM: 50,
      sensorType: 'camera',
      altitude: 80,
      speed: 10,
      wpml,
    })
    expect(() => buildTemplateKML(params)).toThrow()
  })

  test('com o M400, outra versao do WPML avisa; a da aeronave nao diz nada (#74)', () => {
    const wpmlCodes = (wpmlVersion, extra = {}) =>
      preflightArea({ plan: planOf(), wpmlVersion, wpmlReference: '1.0.6', ...extra })
        .map((i) => i.code)
        .filter((c) => /^wpml-version/.test(c))
    expect(wpmlCodes('1.0.2')).toEqual(['wpml-version-aircraft'])
    expect(wpmlCodes('1.0.6')).toEqual([])
    expect(wpmlCodes('1.0.6', { wpmlReference: null })).toEqual(['wpml-version'])
  })

  test('os enums observados do Mapper+ nao se atribuem a um par com enums proprios', () => {
    expect(observedPayloadEnums(PAYLOADS.MAPPER_PLUS, AIRCRAFT.M300RTK)).toBeTruthy()
    expect(observedPayloadEnums(PAYLOADS.R3, AIRCRAFT.M300RTK)).toBeNull()
  })
})

describe('R3: o KMZ com a forma do que voou', () => {
  const wpml = missionWpml(AIRCRAFT.M300RTK, PAYLOADS.R3)
  const plan = planOf()
  const { params } = buildAreaExport({
    missionName: 'mag',
    plan,
    spacingM: 50,
    sensorType: 'magnetometer',
    altitude: 50,
    speed: 10,
    wpml,
    coordinatedTurnM: MAG_TURN_DAMPING_M,
    coordinatedCornerM: magCornerDampingM(20),
    lineChangeS: 41,
  })
  const waylines = buildWaylinesWPML(params)
  const template = buildTemplateKML(params)

  test('declara M300 + H20 na posicao 0 e nao escreve nenhuma accao', () => {
    for (const xml of [waylines, template]) {
      expect(tags(xml, 'droneEnumValue')).toEqual(['60'])
      expect(tags(xml, 'payloadEnumValue')).toEqual(['42'])
      expect(tags(xml, 'payloadPositionIndex')[0]).toBe('0')
      expect(xml).not.toMatch(/<wpml:actionGroup>/)
      expect(xml).not.toMatch(/takePhoto|gimbalRotate|startRecord|orientedShoot/)
    }
  })

  test('so o primeiro e o ultimo waypoint param; os do meio levam coordinateTurn', () => {
    const modes = tags(waylines, 'waypointTurnMode')
    const n = params.waypoints.length
    expect(modes).toHaveLength(n)
    // duas pontas por linha (a linha sai ja prolongada)
    expect(n).toBe(2 * plan.lines.length)
    expect(modes[0]).toBe('toPointAndStopWithDiscontinuityCurvature')
    expect(modes[n - 1]).toBe('toPointAndStopWithDiscontinuityCurvature')
    expect(new Set(modes.slice(1, -1))).toEqual(new Set(['coordinateTurn']))
    // useStraightLine a 1 em todos os pontos com curva coordenada
    const straight = tags(waylines, 'useStraightLine')
    expect(straight.filter((v) => v === '1').length).toBeGreaterThanOrEqual(n - 2)
  })

  test('amortecimento nos extremos das linhas: 6,67 m com 20 m de prolongamento', () => {
    const damp = tags(waylines, 'waypointTurnDampingDist').map(Number)
    const w = params.waypoints
    expect(damp).toHaveLength(w.length)
    // todos os pontos do meio sao extremos de linha (cantos): um terco do
    // prolongamento, o valor do ficheiro de referencia, e a curva comeca
    // dentro dos 20 m que o processamento corta
    for (let i = 1; i < w.length - 1; i++) {
      expect(damp[i], `wp ${i}`).toBeCloseTo(6.67, 2)
      expect(damp[i]).toBeLessThan(20)
      // cada troco e maior do que a soma das curvas das suas pontas
      expect(dist(w[i], w[i + 1])).toBeGreaterThan(damp[i] + (damp[i + 1] ?? 0))
    }
    // sem prolongamento, o mínimo: nem pára no extremo nem come o troço útil
    expect(magCornerDampingM(0)).toBe(1)
    expect(magCornerDampingM(90)).toBe(20)
  })

  test('pontos alinhados (vertices do terreno): min(20, troco mais curto / 3)', () => {
    // uma linha de 1040 m com vertices a 300 m e a 330 m do inicio
    const a = plan.waypoints[0]
    const b = plan.waypoints[1]
    const at = (f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 50]
    const L = dist(a, b)
    const w = [at(0), at(300 / L), at(330 / L), at(1)]
    const xml = buildWaylinesWPML({
      ...params,
      waypoints: w,
      perWaypoint: null,
      passThrough: null,
      triggerRanges: null,
    })
    const damp = tags(xml, 'waypointTurnDampingDist').map(Number)
    expect(tags(xml, 'waypointTurnMode').slice(1, -1)).toEqual(['coordinateTurn', 'coordinateTurn'])
    // 30 m entre os dois: 10 m em cada um; o prolongamento nao entra aqui
    expect(damp[1]).toBeCloseTo(10, 1)
    expect(damp[2]).toBeCloseTo(10, 1)
    const longe = buildWaylinesWPML({
      ...params,
      waypoints: [at(0), at(0.5), at(1)],
      perWaypoint: null,
      passThrough: null,
      triggerRanges: null,
    })
    expect(tags(longe, 'waypointTurnDampingDist').map(Number)[1]).toBe(20)
    // #108: o troco mede-se na horizontal. Com 70 m de desnivel sobre 30 m,
    // o comprimento a tres dimensoes (76 m) daria 20 m em cada ponto, 40 m
    // somados num troco de 30 m
    const up = (f, z) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, z]
    const degrau = buildWaylinesWPML({
      ...params,
      waypoints: [up(0, 120), up(300 / L, 120), up(330 / L, 50), up(1, 50)],
      perWaypoint: null,
      passThrough: null,
      triggerRanges: null,
    })
    const d = tags(degrau, 'waypointTurnDampingDist').map(Number)
    expect(d[1]).toBeCloseTo(10, 1)
    expect(d[2]).toBeCloseTo(10, 1)
  })

  test('sem coordinatedTurnM o exportador fica como estava (paragem nos cantos)', () => {
    const base = buildAreaExport({
      missionName: 'cam',
      plan,
      spacingM: 50,
      sensorType: 'magnetometer',
      altitude: 50,
      speed: 10,
      wpml,
    }).params
    expect(tags(buildWaylinesWPML(base), 'waypointTurnMode')).not.toContain('coordinateTurn')
  })
})

describe('R3: parametros, tempo e divisao por linhas', () => {
  test('o sensor fixa o espacamento manual e tira o que e da camara', () => {
    const p = sensorParams(
      { ...DEFAULT_PARAMS, crosshatch: true, includeNadir: true, triggerMode: 'waypoint' },
      'magnetometer',
      10,
    )
    expect(p).toMatchObject({
      spacingMode: 'manual',
      overshoot: 20,
      crosshatch: false,
      includeNadir: false,
      triggerMode: 'distance',
      waypointStops: 'corners',
    })
    expect(magOvershootM(2, 8)).toBe(16)
    expect(magOvershootM(0, 10)).toBe(0)
    // os outros sensores recebem o objecto tal como veio
    const cam = { ...DEFAULT_PARAMS }
    expect(sensorParams(cam, 'camera', 10)).toBe(cam)
    expect(timeModelFor(DEFAULT_PARAMS, 'camera')).toEqual({
      lineChangeS: null,
      overheadS: 0,
      groundS: 0,
    })
    expect(timeModelFor(DEFAULT_PARAMS, 'magnetometer')).toEqual({
      lineChangeS: 41,
      // descolagem e aterragem (3,5 min) e, a parte, o tempo no chao (2 min)
      overheadS: 210,
      groundS: 120,
    })
  })

  test('sem pegada: o magnetometro nao tem faixa nem GSD', () => {
    const sensor = resolveSensor(PAYLOADS.R3, {})
    expect(sensor.type).toBe('magnetometer')
    expect(computeFootprint(sensor, 50)).toEqual({ across: null, along: null })
  })

  test('tempo = linhas / v + mudancas de linha; reproduz o voo medido (41 min)', () => {
    const plan = planOf()
    const n = plan.lines.length
    expect(n).toBe(13)
    const len = plan.lines.reduce((s, l) => s + dist(l[0], l[1]), 0)
    // cada linha: 1000 m + 2 x 20 m de prolongamento
    expect(Math.abs(len / n - 1040)).toBeLessThan(3)
    const t = measuredLinesTimeS(plan.lines, { speed: 10, lineChangeS: 41 })
    expect(t).toBeCloseTo(len / 10 + (n - 1) * 41, 4)
    expect(plan.stats.flightTimeS).toBeCloseTo(t, 0)
    // o levantamento de referencia: 14 617 m de linhas a 10 m/s medidos em
    // 22,1 min, 18 mudancas de linha e 6,5 min fixos; total medido 41 min.
    // (Os 41 s e os 6,5 min sairam deste mesmo voo: e coerencia, nao validacao.)
    const medido = 22.1 * 60 + 18 * 41 + 6.5 * 60
    expect(medido / 60).toBeCloseTo(40.9, 1)
    expect(14617 / 10 / 60).toBeCloseTo(24.4, 1)
  })

  test("divisao 'lines': corta no fim de uma linha e cada voo cabe com o tempo fixo", () => {
    const plan = planOf()
    const batteryMin = 12
    const overheadS = 390
    const blocks = planBlocks(plan, {
      split: { ...DEFAULT_SPLIT, mode: 'lines', reservePct: 0 },
      batteryMin,
      speed: 10,
      spacingM: 50,
      waypointStops: 'corners',
      overshootM: 20,
      lineChangeS: 41,
      overheadS,
    })
    expect(blocks.length).toBeGreaterThan(1)
    expect(blocks.reduce((s, b) => s + b.lines.length, 0)).toBe(plan.lines.length)
    for (const b of blocks) {
      expect(b.lines.length).toBeGreaterThan(0)
      expect(b.timeS + overheadS, `voo ${b.id}`).toBeLessThanOrEqual(batteryMin * 60 + 1e-6)
      expect(b.timeS).toBeCloseTo(measuredLinesTimeS(b.lines, { speed: 10, lineChangeS: 41 }), 0)
    }
    // as linhas ficam inteiras e pela ordem do plano
    expect(blocks.flatMap((b) => b.lines)).toEqual(plan.lines)
    // sem tempo fixo cabem mais linhas por voo
    const semFixo = planBlocks(plan, {
      split: { ...DEFAULT_SPLIT, mode: 'lines', reservePct: 0 },
      batteryMin,
      speed: 10,
      spacingM: 50,
      waypointStops: 'corners',
      overshootM: 20,
      lineChangeS: 41,
      overheadS: 0,
    })
    expect(semFixo.length).toBeLessThan(blocks.length)
  })

  test('tabela das linhas: nucleo sem o prolongamento, rumo e voo, em CSV', () => {
    const plan = planOf()
    const rows = lineTable(plan, { overshootM: 20 })
    expect(rows).toHaveLength(plan.lines.length)
    for (const r of rows) {
      expect(Math.abs(r.flownM - 1040)).toBeLessThan(3)
      expect(r.usefulM).toBeCloseTo(r.flownM - 40, 6)
      expect(dist([r.startLon, r.startLat], [r.endLon, r.endLat])).toBeCloseTo(r.usefulM, 1)
      // linhas E-O: rumo perto de 90 ou de 270
      expect(Math.min(Math.abs(r.bearingDeg - 90), Math.abs(r.bearingDeg - 270))).toBeLessThan(1)
    }
    // serpentina: rumos alternados
    expect(Math.abs(rows[0].bearingDeg - rows[1].bearingDeg)).toBeCloseTo(180, 0)
    const csv = lineTableCsv(rows).trim().split('\n')
    expect(csv[0]).toBe(
      'line,plan_line,type,flight,start_lon,start_lat,end_lon,end_lat,bearing_deg,flown_m,useful_m,mission,kmz,height_agl_m,speed_ms,height_min_m,height_max_m,height_req_m',
    )
    expect(csv).toHaveLength(rows.length + 1)
    expect(csv[1].split(',')).toHaveLength(18)
    // com voos, cada linha diz o seu
    const voos = lineTable(plan, {
      blocks: [
        { id: 7, lines: plan.lines.slice(0, 5) },
        { id: 9, lines: plan.lines.slice(5) },
      ],
      flightLabels: { 7: 'A-1' },
      overshootM: 20,
    })
    expect(voos.map((r) => r.flight)).toEqual([...Array(5).fill('A-1'), ...Array(8).fill('9')])
    expect(voos.map((r) => r.line)).toEqual(rows.map((r) => r.line))
  })

  test('do projecto ao plano: R3 no M300 com os parametros do sensor', () => {
    const out = planMissionFromProject({
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      ring,
      params: { ...DEFAULT_PARAMS, altitude: 50, speed: 10, angle: 90, manualSpacing: 50 },
      split: { ...DEFAULT_SPLIT, mode: 'lines' },
    })
    expect(out.sensor.type).toBe('magnetometer')
    expect(out.params).toMatchObject({ spacingMode: 'manual', overshoot: 20, crosshatch: false })
    expect(out.plan?.error).toBeUndefined()
    expect(out.plan.lines.length).toBeGreaterThan(5)
  })
})

describe('Zenmuse L3: modos de aquisicao', () => {
  const L3 = PAYLOADS.L3
  test('omissao: a da rota de referencia do Pilot 2 (350 kHz, 16 retornos, nao repetitivo, 100 MP)', () => {
    expect(lidarAcquisition(L3, null)).toEqual({
      rateKhz: 350,
      returns: 16,
      scanMode: 'nonRepetitive',
      photoSize: '100mp',
      imuCalibration: true,
      maxAglM: 300,
      returnsAllowed: [4, 8, 16],
    })
    expect(lidarAcquisition(PAYLOADS.MAPPER_PLUS, null)).toBeNull()
    expect(lidarAcquisition(PAYLOADS.P1, { rateKhz: 100 })).toBeNull()
  })

  test('a taxa fixa a altura recomendada e os retornos possiveis (especificacao DJI)', () => {
    const tabela = [
      [100, 500, [1, 4, 8, 16]], // um retorno: visto a 100 e a 1000 kHz (#150)
      [350, 300, [4, 8, 16]],
      [1000, 100, [1, 4, 8]],
      [2000, 50, [4]],
    ]
    for (const [khz, agl, ret] of tabela) {
      const a = lidarAcquisition(L3, { rateKhz: khz, returns: 16 })
      expect(a.maxAglM, `${khz}`).toBe(agl)
      expect(a.returnsAllowed, `${khz}`).toEqual(ret)
      // 16 retornos pedidos onde nao existem: o maior que a taxa permite
      expect(a.returns, `${khz}`).toBe(Math.max(...ret))
      const p = withAcquisition(L3, { rateKhz: khz })
      expect(p.maxPrr).toBe(khz * 1000)
      expect(p.maxAglM).toBe(agl)
    }
    // valores fora do catalogo voltam a omissao
    expect(
      lidarAcquisition(L3, { rateKhz: 777, scanMode: 'x', photoSize: 'y', imuCalibration: 'z' }),
    ).toMatchObject({
      rateKhz: 350,
      scanMode: 'nonRepetitive',
      photoSize: '100mp',
      imuCalibration: true,
    })
  })

  test('o FOV de trabalho continua a valer, e as camaras passam intactas', () => {
    expect(withAcquisition(L3, { effectiveFov: 60, rateKhz: 100 })).toMatchObject({
      effectiveFov: 60,
      maxPrr: 100000,
    })
    expect(withAcquisition(PAYLOADS.MAPPER_PLUS, { effectiveFov: 40 }).effectiveFov).toBe(40)
    expect(withAcquisition(PAYLOADS.MAPPER_PLUS, null)).toBe(PAYLOADS.MAPPER_PLUS)
    expect(withAcquisition(PAYLOADS.P1, { rateKhz: 100 })).toBe(PAYLOADS.P1)
  })

  test('do projecto ao plano: a densidade segue a taxa escolhida', () => {
    const base = {
      drone: { aircraftId: 'M400', payloadId: 'L3' },
      ring,
      params: { ...DEFAULT_PARAMS, altitude: 100, speed: 10 },
    }
    const d350 = planMissionFromProject(base).densityPerM2
    const d100 = planMissionFromProject({
      ...base,
      payloadTuning: { L3: { rateKhz: 100 } },
    }).densityPerM2
    expect(d350).toBeGreaterThan(0)
    expect(d350 / d100).toBeCloseTo(3.5, 6)
  })
})

describe('preflight: pares, magnetometro e alcance do LiDAR', () => {
  const plan = planOf()
  const base = { plan, blocks: null, speed: 10, batteryMin: 200, reservePct: 0 }
  const mag = { overshootM: 20, cutS: 2, lineChangeS: 41, overheadMin: 6.5, shortLines: 0 }
  const tfOn = { terrainFollow: { enabled: true }, terrainCovers: true, terrainResult: {} }

  test('par bloqueado: bloqueio com o motivo; sem par, nada', () => {
    const items = preflightArea({
      ...base,
      pair: { aircraft: 'DJI Matrice 400', payload: 'x', blocked: 'sem-ficheiro', standIn: null },
    })
    expect(codes(items)).toContain('block:pair-blocked')
    const livre = codes(preflightArea(base))
    expect(livre.filter((c) => /pair-|standin-|mag-|lidar-too-low/.test(c))).toEqual([])
  })

  test('camara de substituicao: nota quando ja voou, aviso quando nao', () => {
    const par = { aircraft: 'a', payload: 'p', blocked: null, standIn: 'Zenmuse H20' }
    expect(codes(preflightArea({ ...base, pair: { ...par, flown: true } }))).toContain(
      'info:standin-flown',
    )
    expect(codes(preflightArea({ ...base, pair: { ...par, flown: false } }))).toContain(
      'warn:standin-unflown',
    )
  })

  test('magnetometro: sem seguimento de terreno bloqueia; com ele fica o modelo de tempo', () => {
    const sem = codes(preflightArea({ ...base, magnetometer: mag }))
    expect(sem).toContain('block:mag-needs-terrain-follow')
    const com = codes(preflightArea({ ...base, ...tfOn, magnetometer: { ...mag, shortLines: 2 } }))
    expect(com).not.toContain('block:mag-needs-terrain-follow')
    expect(com).toContain('info:mag-time-model')
    expect(com).toContain('warn:mag-short-lines')
    // #108: o limite e o dobro do prolongamento
    const curto = preflightArea({ ...base, ...tfOn, magnetometer: { ...mag, shortLines: 2 } }).find(
      (i) => i.code === 'mag-short-lines',
    )
    expect(curto.params.min).toBe(2 * curto.params.over)
  })

  test('magnetometro fora da area: bloqueio', () => {
    const items = preflightPlan({
      plan: { waypoints: plan.waypoints, stats: plan.stats },
      batteryMin: 200,
      reservePct: 0,
      magnetometer: { ...mag, unsupportedMode: true },
    })
    expect(codes(items)).toContain('block:mag-mode-unsupported')
  })

  test('o tempo fixo por voo entra na bateria (o maior entre ele e o transito)', () => {
    const usableMin = (plan.stats.flightTimeS + 60) / 60
    const cabe = codes(preflightArea({ ...base, batteryMin: usableMin }))
    expect(cabe).not.toContain('warn:battery')
    const naoCabe = codes(preflightArea({ ...base, batteryMin: usableMin, flightOverheadS: 390 }))
    expect(naoCabe).toContain('warn:battery')
  })

  test('LiDAR abaixo da distancia minima de deteccao: aviso', () => {
    expect(
      codes(preflightArea({ ...base, lidarRange: { minRangeM: 10, altitudeM: 8 } })),
    ).toContain('warn:lidar-too-low')
    expect(
      codes(preflightArea({ ...base, lidarRange: { minRangeM: 10, altitudeM: 60 } })),
    ).not.toContain('warn:lidar-too-low')
  })
})

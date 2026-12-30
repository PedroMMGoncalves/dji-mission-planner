/**
 * Exportacao do Matrice 400 com a Zenmuse L3 (#77, #74).
 *
 * A referencia e uma rota de area exportada pelo Pilot 2 no comando do
 * Matrice 400 com a L3 (WPML 1.0.6). O ficheiro nao entra no repositorio
 * (tem a localizacao de um levantamento): daqui so se guarda a sua
 * impressao digital, o que nao depende do sitio. Os enums, o payloadParam,
 * o grupo de arranque, a ordem das accoes por linha, o intervalo das fotos
 * e a calibracao do IMU.
 *
 * O que se verifica: que o KMZ do planeador escreve essa impressao digital
 * (a mesma ordem de accoes, os mesmos parametros), em cada voo de uma
 * missao dividida; que so os valores de aquisicao confirmados se exportam;
 * e o tempo da calibracao na duracao.
 * O que NAO se verifica: que o Pilot 2 abre estes KMZ, nem o voo.
 */
import { describe, expect, test } from 'vitest'
import { AIRCRAFT, PAYLOADS, lidarAcquisition, payloadPair } from '../../src/data/drones.js'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import {
  CALIBRATIONS_PER_FLIGHT,
  calibrationS,
  pointCloudParams,
  pointCloudPhotos,
  pointCloudTurnM,
} from '../../src/mission/pointCloud.js'
import { preflightArea, preflightPlan } from '../../src/mission/preflight.js'
import { planTerrainFollow } from '../../src/mission/terrainFollow.js'
import {
  blockExportParams,
  buildTemplateKML,
  buildWaylinesWPML,
} from '../../src/utils/exporters.js'
import { lineStops, passThroughFor, shortDistM, turnCostS } from '../../src/utils/geo.js'

const lat0 = 38.7
const mLon = 111320 * Math.cos((lat0 * Math.PI) / 180)
const em = (x, y) => [-9.14 + x / mLon, lat0 + y / 110574]
const ring = (w, h) => [em(0, 0), em(w, 0), em(w, h), em(0, h)]
const SPEED = 6.16300916671753

/** Impressao digital da rota de referencia do Pilot 2 (Matrice 400 + L3). */
const REF = {
  drone: [103, 0],
  payload: [117, 1],
  payloadParam: {
    payloadPositionIndex: '0',
    returnMode: 'sedecupleReturn',
    samplingRate: '350000',
    scanningMode: 'nonRepetitive',
    modelColoringEnable: '1',
    photoSize: 'large',
  },
  start: [
    'gimbalRotate',
    'hover',
    'setFocusType',
    'hover',
    'focus',
    'setFocusType',
    'focus',
    'hover',
  ],
  interval: '2.00099945068359',
  first: ['aircraftCalibration', 'recordPointCloud'],
  line: ['gimbalAngleLock', 'gimbalRotate', 'startTimeLapse'],
  timing: ['gimbalRotate'],
  pause: ['recordPointCloud', 'stopTimeLapse', 'gimbalAngleUnlock'],
  resume: ['recordPointCloud'],
  last: ['recordPointCloud', 'stopTimeLapse', 'aircraftCalibration', 'gimbalAngleUnlock'],
}

const tag = (xml, t) =>
  [...xml.matchAll(new RegExp(`<wpml:${t}>([^<]*)</wpml:${t}>`, 'g'))].map((m) => m[1])
const groups = (xml) =>
  [...xml.matchAll(/<wpml:actionGroup>([\s\S]*?)<\/wpml:actionGroup>/g)].map((m) => ({
    trigger: tag(m[1], 'actionTriggerType')[0],
    param: tag(m[1], 'actionTriggerParam')[0] ?? null,
    funcs: tag(m[1], 'actionActuatorFunc'),
    record: tag(m[1], 'recordPointCloudOperate')[0] ?? null,
    heading: tag(m[1], 'calibrationHeading')[0] ?? null,
    at: tag(m[1], 'actionGroupStartIndex')[0],
  }))
const startFuncs = (xml) =>
  tag(
    xml.match(/<wpml:startActionGroup>[\s\S]*?<\/wpml:startActionGroup>/)?.[0] ?? '',
    'actionActuatorFunc',
  )

/** Plano e parametros de exportacao do M400 + L3, como a aplicacao os monta. */
function exportL3({
  acquisition = null,
  w = 500,
  h = 300,
  battery = null,
  wpmlVersion = '1.0.6',
  // a da rota de referencia: da o intervalo dela
  frontOverlapPct = 70,
  params = {},
  area = null,
} = {}) {
  const r = planMissionFromProject({
    drone: { aircraftId: 'M400', payloadId: 'L3' },
    ring: area ?? ring(w, h),
    params: { ...DEFAULT_PARAMS, altitude: 50, speed: SPEED, ...params },
    ...(acquisition ? { payloadTuning: { L3: acquisition } } : {}),
    ...(battery ? { battery: { usefulMin: battery }, split: { mode: 'lines' } } : {}),
  })
  const acq = lidarAcquisition(PAYLOADS.L3, acquisition)
  const turnM = pointCloudTurnM(r.sensor)
  const wpml = missionWpml(AIRCRAFT.M400, PAYLOADS.L3, null, { wpmlVersion, acquisition: acq })
  const out = buildAreaExport({
    missionName: 'l3',
    plan: r.plan,
    blocks: r.blocks,
    spacingM: r.spacingM,
    sensorType: 'lidar',
    altitude: 50,
    speed: SPEED,
    wpml,
    waypointStops: r.params.waypointStops,
    coordinatedTurnM: turnM,
    frontOverlapPct,
    gimbalPitch: r.params.gimbalPitch,
  })
  return { r, wpml, ...out }
}

/** A sequencia de grupos de uma rota: o que se espera de cada voo. */
function expectFlight(xml, { terrain = false } = {}) {
  expect(startFuncs(xml)).toEqual(REF.start)
  const g = groups(xml)
  const lines = g.filter((x) => x.trigger === 'betweenAdjacentPoints')
  expect(lines.length).toBeGreaterThan(1)
  const timing = g.filter((x) => x.trigger === 'multipleTiming')
  expect(timing).toHaveLength(lines.length)
  for (const t of timing) {
    expect(Number(t.param)).toBeCloseTo(Number(REF.interval), 3)
    expect(t.funcs).toEqual(REF.timing)
  }
  for (const l of lines) expect(l.funcs).toEqual(REF.line)
  // as calibrações a meio de uma linha longa (#156) verificam-se à parte
  const reach = g.filter(
    (x) => x.trigger === 'reachPoint' && x.funcs.join() !== 'aircraftCalibration',
  )
  // um reachPoint no inicio e outro no fim de cada linha
  expect(reach).toHaveLength(2 * lines.length)
  expect(reach[0].funcs).toEqual(REF.first)
  expect(reach[0].record).toBe('startRecord')
  expect(reach[0].heading).toBe('0')
  const end = reach.at(-1)
  expect(end.funcs).toEqual(REF.last)
  expect(end.record).toBe('stopRecord')
  expect(end.heading).toBe('1')
  for (let k = 1; k < reach.length - 1; k++) {
    const pause = k % 2 === 1
    expect(reach[k].funcs, `${k}`).toEqual(pause ? REF.pause : REF.resume)
    expect(reach[k].record).toBe(pause ? 'pauseRecord' : 'resumeRecord')
  }
  for (const v of tag(xml, 'minShootInterval'))
    expect(Number(v)).toBeCloseTo(Number(REF.interval), 3)
  // param os extremos das linhas e os marcadores, como no Pilot 2; os
  // vertices do relevo passam-se sem parar
  const modes = tag(xml, 'waypointTurnMode')
  const stop = 'toPointAndStopWithDiscontinuityCurvature'
  for (const g of [...lines, ...reach]) expect(modes[Number(g.at)]).toBe(stop)
  if (!terrain) expect(new Set(modes)).toEqual(new Set([stop]))
  else expect(modes.filter((m) => m !== stop).length).toBeGreaterThan(0)
  return lines.length
}

describe('Matrice 400 + L3: a rota de referencia do Pilot 2', () => {
  test('o par declara 103/0 e 117/1, posicao 0, e deixa de estar bloqueado', () => {
    expect(payloadPair(AIRCRAFT.M400, PAYLOADS.L3)).toMatchObject({
      wpml: { payloadEnumValue: REF.payload[0], payloadSubEnumValue: REF.payload[1] },
      blocked: null,
    })
    const { params } = exportL3()
    const tpl = buildTemplateKML(params)
    expect(tag(tpl, 'droneEnumValue')).toEqual([String(REF.drone[0])])
    expect(tag(tpl, 'payloadEnumValue')).toEqual([String(REF.payload[0])])
    expect(tag(tpl, 'payloadSubEnumValue')).toEqual([String(REF.payload[1])])
    const pp = tpl.match(/<wpml:payloadParam>[\s\S]*?<\/wpml:payloadParam>/)[0]
    for (const [k, v] of Object.entries(REF.payloadParam)) expect(tag(pp, k), k).toEqual([v])
  })

  test('as accoes de cada linha seguem a ordem e os parametros do Pilot 2', () => {
    const { params, r } = exportL3()
    const xml = buildWaylinesWPML(params)
    expect(expectFlight(xml)).toBe(r.plan.lines.length)
    // a linha e prolongada 30 m para la do troco util, como no Pilot 2
    expect(r.params.overshoot).toBeGreaterThanOrEqual(30)
  })

  test('a duracao conta as duas calibracoes do IMU', () => {
    const on = exportL3()
    const d = Number(tag(buildWaylinesWPML(on.params), 'duration')[0])
    const cal = CALIBRATIONS_PER_FLIGHT * calibrationS({ times: 3, distanceM: 30 }, SPEED)
    expect(d - on.r.plan.stats.flightTimeS).toBeCloseTo(cal, 1)
  })

  // impressao digital da rota do Pilot 2 com a calibracao desligada (#150)
  test('sem calibracao do IMU: dois pontos por linha, curvas de 10 m e uma so gravacao', () => {
    for (const battery of [null, 12]) {
      const off = exportL3({
        acquisition: { imuCalibration: false },
        ...(battery ? { w: 1500, h: 900, battery } : {}),
      })
      expect(off.r.params.overshoot).toBe(0)
      const flights = off.blocks?.length
        ? off.blocks.map((b) => [blockExportParams(off.params, b), b.lines.length])
        : [[off.params, off.r.plan.lines.length]]
      for (const [p, lines] of flights) {
        const xml = buildWaylinesWPML(p)
        const last = 2 * lines - 1
        expect(xml).not.toMatch(/aircraftCalibration|pauseRecord|resumeRecord/)
        expect(startFuncs(xml)).toEqual(REF.start)
        expect(groups(xml).map((x) => [x.trigger, Number(x.at), x.funcs])).toEqual([
          ['reachPoint', 0, ['recordPointCloud']],
          ['betweenAdjacentPoints', 0, REF.line],
          ['multipleTiming', 0, REF.timing],
          ['reachPoint', last, REF.pause],
        ])
        expect(groups(xml).map((x) => x.record)).toEqual(['startRecord', null, null, 'stopRecord'])
        expect(tag(xml, 'actionGroupEndIndex').map(Number)).toEqual([0, last, last, last])
        const modes = tag(xml, 'waypointTurnMode')
        expect(modes).toHaveLength(2 * lines)
        const stop = 'toPointAndStopWithDiscontinuityCurvature'
        expect([modes[0], modes.at(-1)]).toEqual([stop, stop])
        expect(new Set(modes.slice(1, -1))).toEqual(new Set(['coordinateTurn']))
        // 10 m, ou um terco do espacamento quando as linhas estao mais juntas
        const want = Math.min(10, off.r.spacingM / 3)
        for (const d of tag(xml, 'waypointTurnDampingDist').map(Number).slice(1, -1))
          expect(Math.abs(d - want)).toBeLessThan(0.05)
      }
    }
  })

  test('o tempo de uma calibracao: 3 idas e voltas de 30 m, com as inversoes', () => {
    const one = 3 * ((2 * 30) / SPEED + 2 * turnCostS(SPEED))
    expect(calibrationS({ times: 3, distanceM: 30 }, SPEED)).toBeCloseTo(one, 9)
    expect(calibrationS(null, SPEED)).toBe(0)
    expect(pointCloudParams({ overshoot: 50 }, { lineExtensionM: 30 }, SPEED).overshoot).toBe(50)
    expect(pointCloudParams({}, { imuCalibration: false }, SPEED).pcCalibrationS).toBe(0)
  })

  test('com seguimento de terreno, os marcadores seguem os pontos do troco util', () => {
    const { r, wpml } = exportL3()
    // relevo ondulado: acrescenta vertices dentro de cada linha
    const slope = {
      verticalDatum: {},
      elevationAt: (lon) => 100 + 15 * Math.sin(((lon + 9.14) * mLon) / 40),
    }
    const terrainResult = planTerrainFollow(slope, r.plan, { refElev: 100, agl: 50 })
    expect(terrainResult.waypoints.length).toBeGreaterThan(r.plan.waypoints.length)
    const { params } = buildAreaExport({
      missionName: 'l3',
      plan: r.plan,
      terrainResult,
      spacingM: r.spacingM,
      sensorType: 'lidar',
      altitude: 50,
      speed: SPEED,
      wpml,
      waypointStops: r.params.waypointStops,
    })
    expect(expectFlight(buildWaylinesWPML(params), { terrain: true })).toBe(r.plan.lines.length)
    // o inicio e o fim util ficam nos pontos do plano em planta
    const marks = params.perWaypoint
      .map((m, i) => (m?.pointCloud ? [m.pointCloud, params.waypoints[i]] : null))
      .filter(Boolean)
    const planMarks = r.plan.perWaypoint
      .map((m, i) => (m?.pointCloud ? [m.pointCloud, r.plan.waypoints[i]] : null))
      .filter(Boolean)
    expect(marks.length).toBe(planMarks.length)
    marks.forEach(([k, p], i) => {
      expect(k).toBe(planMarks[i][0])
      expect(p[0]).toBeCloseTo(planMarks[i][1][0], 7)
      expect(p[1]).toBeCloseTo(planMarks[i][1][1], 7)
    })
  })

  test('numa missao dividida, cada voo grava a sua nuvem: start no primeiro, stop no ultimo', () => {
    const { blocks, params } = exportL3({ w: 1500, h: 900, battery: 12 })
    expect(blocks?.length).toBeGreaterThan(1)
    let lines = 0
    for (const b of blocks) lines += expectFlight(buildWaylinesWPML(blockExportParams(params, b)))
    expect(lines).toBeGreaterThanOrEqual(blocks.length * 2)
  })
})

describe('L3: onde se para', () => {
  test('marks: os extremos e os marcadores param; os vertices do relevo passam', () => {
    expect([2, 3, 4, 7].map((n) => lineStops(n, 'marks'))).toEqual([0, 1, 2, 2])
    expect(lineStops(7, 'all')).toBe(5)
    expect(lineStops(7, 'corners')).toBe(0)
    const pw = [null, { pointCloud: 'start' }, null, { pointCloud: 'end' }, null, null]
    expect(passThroughFor([6], null, 'marks', pw)).toEqual([false, false, true, false, true, false])
    // sem marcadores conhecidos, todos param (o lado seguro)
    expect(passThroughFor([6], null, 'marks', null)).toBeNull()
    expect(passThroughFor([6], null, 'all', pw)).toBeNull()
  })
})

describe('L3: so os valores confirmados se exportam', () => {
  test('cada definicao escreve o valor que o Pilot 2 escreveu (#150)', () => {
    for (const [acq, want] of [
      [
        { rateKhz: 100, returns: 1, scanMode: 'linear', photoSize: '25mp' },
        ['100000', 'singleReturnStrongest', 'repetitive', 'default_l'],
      ],
      [
        { rateKhz: 1000, returns: 8, scanMode: 'star' },
        ['1000000', 'octupleReturn', 'repetitivePro', 'large'],
      ],
      [
        { rateKhz: 2000, returns: 16, scanMode: 'linear' }, // desce ao maximo da taxa
        ['2000000', 'quadrupleReturn', 'repetitive', 'large'],
      ],
    ]) {
      const tpl = buildTemplateKML(exportL3({ acquisition: acq }).params)
      const got = ['samplingRate', 'returnMode', 'scanningMode', 'photoSize'].map(
        (k) => tag(tpl, k)[0],
      )
      expect(got).toEqual(want)
    }
    // um retorno so onde os ficheiros o mostram
    expect(lidarAcquisition(PAYLOADS.L3, { rateKhz: 350, returns: 1 }).returns).toBe(4)
  })

  test('uma definicao sem valor conhecido recusa a exportacao, e diz qual', () => {
    const { params } = exportL3()
    const pointCloud = { ...params.wpml.pointCloud, scanningMode: null, missing: ['scan'] }
    let erro = null
    try {
      buildTemplateKML({ ...params, wpml: { ...params.wpml, pointCloud } })
    } catch (e) {
      erro = e
    }
    expect(erro?.code).toBe('pointcloud-unconfirmed')
    expect(erro?.detail).toBe('scan')
  })

  test('preflight: bloqueio, calibracao desligada, versao do WPML e a nota da referencia', () => {
    const { r } = exportL3()
    const base = { plan: r.plan, speed: SPEED, batteryMin: 40, reservePct: 0 }
    const pc = {
      missing: [],
      imuCalibration: true,
      calibrationS: 100,
      wpmlVersion: '1.0.6',
      wpmlReference: '1.0.6',
    }
    const codes = (p) =>
      preflightArea({ ...base, pointCloud: p })
        .filter((i) => i.code.startsWith('pointcloud-'))
        .map((i) => `${i.level}:${i.code}`)
    expect(codes(pc)).toEqual(['info:pointcloud-reference'])
    expect(codes({ ...pc, missing: ['Taxa'] })).toEqual(['block:pointcloud-unconfirmed'])
    expect(codes({ ...pc, imuCalibration: false })).toEqual([
      'warn:pointcloud-imu-off',
      // sem minutos de calibracao, que nao ha
      'info:pointcloud-reference-continuous',
    ])
    expect(codes({ ...pc, wpmlVersion: '1.0.2' })).toEqual([
      'warn:pointcloud-wpml-version',
      'info:pointcloud-reference',
    ])
    expect(codes(null)).toEqual([])
    // o tempo das calibracoes entra na bateria de cada voo
    const flight = r.plan.stats.flightTimeS
    const battery = (flight + 50) / 60
    const warns = (p) =>
      preflightArea({ ...base, batteryMin: battery, pointCloud: p }).some(
        (i) => i.code === 'battery',
      )
    expect(warns({ ...pc, calibrationS: 0 })).toBe(false)
    expect(warns({ ...pc, calibrationS: 100 })).toBe(true)
  })

  test('sem os marcadores das linhas (corredor, inspeccao) a exportacao recusa (#152)', () => {
    const { params, r } = exportL3()
    const recusa = (f) => {
      try {
        f({ ...params, perWaypoint: null })
      } catch (e) {
        return e.code
      }
      return null
    }
    expect(recusa(buildWaylinesWPML)).toBe('pointcloud-no-lines')
    expect(recusa(buildTemplateKML)).toBe('pointcloud-no-lines')
    const codes = preflightPlan({ plan: r.plan, pointCloud: { unsupportedMode: true } }).map(
      (i) => `${i.level}:${i.code}`,
    )
    expect(codes).toContain('block:pointcloud-area-only')
  })

  test('dupla grelha e nadir: todas as linhas de todos os voos vao de inicio a fim (#152)', () => {
    const tri = [em(0, 0), em(600, 0), em(300, 400)]
    let reversed = 0
    for (const area of [ring(400, 300), tri])
      for (const angle of [0, 45, 90])
        for (const includeNadir of [false, true])
          for (const battery of [null, 10])
            for (const imuCalibration of [true, false]) {
              const e = exportL3({
                area,
                battery,
                acquisition: { imuCalibration },
                params: { angle, crosshatch: true, includeNadir, gimbalPitch: -60 },
              })
              for (const f of e.blocks?.length ? e.blocks : [{ ...e.params, lines: null }]) {
                // cada troço gravado é o troço útil da linha: a linha sem o
                // prolongamento, nas duas pontas (e não só marcas alternadas,
                // que também o estavam um waypoint ao lado)
                const marks = f.waypoints
                  .map((w, i) => [f.perWaypoint?.[i]?.pointCloud, w])
                  .filter(([k]) => k)
                const lines = f.lines ?? e.r.plan.lines
                const over = e.r.params.overshoot
                expect(marks).toHaveLength(2 * lines.length)
                lines.forEach(([a, b], n) => {
                  const [[k0, p], [k1, q]] = [marks[2 * n], marks[2 * n + 1]]
                  expect([k0, k1]).toEqual(['start', 'end'])
                  expect(shortDistM(a, p)).toBeCloseTo(over, 0)
                  expect(shortDistM(q, b)).toBeCloseTo(over, 0)
                  expect(shortDistM(p, q)).toBeCloseTo(shortDistM(a, b) - 2 * over, 0)
                })
                reversed += 1
              }
              // sempre a pique, mesmo com outra inclinacao no painel
              const p = e.blocks?.length ? blockExportParams(e.params, e.blocks[0]) : e.params
              expect(new Set(tag(buildWaylinesWPML(p), 'gimbalPitchRotateAngle'))).toEqual(
                new Set(['-90']),
              )
            }
    expect(reversed).toBeGreaterThan(40)
  })

  test('foto por waypoint em dupla grelha: as fotos ficam no troco util (#152)', () => {
    const plan = planMissionFromProject({
      drone: { aircraftId: 'M400', payloadId: 'P1' },
      ring: [em(0, 0), em(600, 0), em(300, 400)],
      params: {
        ...DEFAULT_PARAMS,
        altitude: 80,
        angle: 45,
        crosshatch: true,
        overshoot: 30,
        triggerMode: 'waypoint',
      },
      battery: { usefulMin: 120 },
      split: { mode: 'none' },
    }).planOk
    let at = 0
    plan.perLine.forEach((n) => {
      // so os extremos do prolongamento nao fotografam
      const shots = Array.from({ length: n }, (_, k) =>
        Boolean(plan.perWaypoint[at + k]?.actions?.includes('takePhoto')),
      )
      expect(shots).toEqual(shots.map((_, k) => k > 0 && k < n - 1))
      at += n
    })
  })

  test('o intervalo das fotos e o do Pilot 2, e a velocidade a mais avisa (#152)', () => {
    // [altura, velocidade, sobreposicao, intervalo do ficheiro]
    for (const [altitudeM, speed, frontOverlapPct, want] of [
      [50, 6.16300916671753, 70, 2.00099945068359],
      [50, 6.09999990463257, 70, 2.0144259929657],
      [120, 14.6999998092651, 70, 2.01341700553894],
      [100, 12.2027578353882, 70, 2.02121186256409],
      [120, 14.7912216186523, 70, 2.00099992752075],
      [50, 8.19999980926514, 60, 2.00523233413696],
    ]) {
      const p = pointCloudPhotos({ altitudeM, speed, frontOverlapPct })
      // (o segundo ficheiro foi escrito a 49,8 m)
      expect(Math.abs(p.intervalS - want)).toBeLessThan(0.01)
      expect(p.short).toBe(false)
    }
    const fast = pointCloudPhotos({ altitudeM: 50, speed: 10, frontOverlapPct: 70 })
    expect(fast).toMatchObject({ short: true })
    expect(fast.overlapPct).toBeCloseTo(51.3, 0)
    // a que ainda se lê como 70 %: com a folga do aviso, 69,5 %
    expect(fast.maxSpeed).toBeCloseTo((0.305 * 0.8221 * 50) / 2.001, 2)
    const slow = exportL3({ frontOverlapPct: 40 })
    expect(Number(tag(buildWaylinesWPML(slow.params), 'minShootInterval')[0])).toBeCloseTo(4.002, 2)
    for (const bad of [null, undefined, NaN, 100, -1])
      expect(pointCloudPhotos({ altitudeM: 50, speed: 6, frontOverlapPct: bad })).toBeNull()
    const it0 = preflightArea({
      plan: slow.r.plan,
      pointCloud: {
        missing: [],
        imuCalibration: true,
        photos: { ...fast, askedPct: 70, speed: 10 },
      },
    }).find((i) => i.code === 'pointcloud-photo-overlap')
    expect(it0.params).toEqual({ v: 10, pct: 51, asked: 70, vmax: '6.2' })
  })

  test('o preflight nunca propõe uma velocidade abaixo da mínima da aeronave', () => {
    const minSpeed = AIRCRAFT.M400.speedRange.min
    let impossiveis = 0
    for (const altitudeM of [12, 20, 50, 80, 120])
      for (const frontOverlapPct of [60, 70, 80, 90, 95])
        for (const speed of [minSpeed, 5, 15]) {
          const o = { altitudeM, speed, frontOverlapPct }
          const photos = { ...pointCloudPhotos(o), askedPct: frontOverlapPct, speed, minSpeed }
          const plan = {
            waypoints: [
              [-8, 39],
              [-8, 39.001],
            ],
            stats: {},
          }
          const [aviso, ...mais] = preflightArea({
            plan,
            pointCloud: { missing: [], photos },
          }).filter((i) => i.code.startsWith('pointcloud-photo-overlap'))
          expect(mais).toEqual([])
          expect(Boolean(aviso)).toBe(photos.short)
          if (!aviso) continue
          if (aviso.code === 'pointcloud-photo-overlap-min') {
            impossiveis += 1
            expect(aviso.params).toMatchObject({ min: minSpeed, asked: frontOverlapPct })
            expect(aviso.params).not.toHaveProperty('vmax')
            continue
          }
          const vmax = Number(aviso.params.vmax)
          expect(vmax).toBeGreaterThanOrEqual(minSpeed)
          // e a velocidade proposta resolve
          expect(pointCloudPhotos({ ...o, speed: vmax }).short).toBe(false)
        }
    expect(impossiveis).toBeGreaterThan(0)
  })

  test('a calibracao do IMU conta no tempo de cada voo, em todas as divisoes (#152)', () => {
    for (const mode of ['lines', 'area', 'battery', 'tiles']) {
      const m = planMissionFromProject({
        drone: { aircraftId: 'M400', payloadId: 'L3' },
        ring: ring(1500, 1500),
        params: { ...DEFAULT_PARAMS, altitude: 80, speed: 10 },
        battery: { usefulMin: 20 },
        split: { mode, maxAreaHa: 60, tileSize: 750 },
      })
      expect(m.blocks.length).toBeGreaterThan(1)
      for (const b of m.blocks) expect(b.overheadS, mode).toBeCloseTo(m.params.pcCalibrationS, 6)
    }
  })
})

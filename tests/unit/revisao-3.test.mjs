/**
 * O que a terceira ronda de revisão adversarial encontrou (#153 a #158), na
 * lógica pura. O Ctrl+Z e as zonas na circular e no corredor vivem nos hooks:
 * esses verificam-se no E2E (`desfazer-importacao`, `zona-na-circular`).
 */
import { describe, expect, it } from 'vitest'
import * as turf from '@turf/turf'
import { AIRCRAFT, PAYLOADS, lidarAcquisition } from '../../src/data/drones.js'
import { buildAreaExport, buildCalibrationExport } from '../../src/mission/areaExport.js'
import { longestStripFor } from '../../src/mission/magBlocks.js'
import { crossingLimitM, lineHeights, magToleranceM } from '../../src/mission/magHeights.js'
import {
  calibrationFor,
  controlCrossings,
  flightGroups,
  lineTable,
} from '../../src/mission/magnetometer.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { switchKind } from '../../src/mission/modeMemory.js'
import { curvedRoute, noFlyCheck, noFlyZones, planningArea } from '../../src/mission/noFly.js'
import { flightOwnS } from '../../src/mission/opsSummary.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { PC_MAX_LINE_S, pointCloudTurnM } from '../../src/mission/pointCloud.js'
import { preflightArea, preflightPlan } from '../../src/mission/preflight.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { planTerrainFollow } from '../../src/mission/terrainFollow.js'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { buildWaylinesWPML } from '../../src/utils/exporters.js'
import { lineCalibrationsS, shortDistM } from '../../src/utils/geo.js'
import { polyDifference, polyIntersect, polyUnion } from '../../src/utils/polyOps.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const kx = metersPerDegLon(38)
const P = ([x, y]) => [-8 + x / kx, 38 + y / M_PER_DEG_LAT]
const xy = (p) => [(p[0] + 8) * kx, (p[1] - 38) * M_PER_DEG_LAT]
const turn = (pts, deg) => {
  const a = (deg * Math.PI) / 180
  return pts.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)])
}
const rect = (w, h, x = 0, y = 0) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
]
const survey = (pts, { params = {}, split = {}, battery = 30, holes = [], vlosM = 1000 } = {}) =>
  planMissionFromProject(
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      ring: pts.map(P),
      holes: holes.map((h) => h.map(P)),
      // com os troços de controlo dos cantos, que é o que aqui se revê
      params: {
        altitude: 50,
        manualSpacing: 50,
        speed: 10,
        angle: 90,
        magCornerControl: true,
        ...params,
      },
      battery: { usefulMin: battery },
      split: { mode: 'blocks', ...split },
    },
    { vlosM },
  )
const table = (m) => lineTable(m.planOk, { blocks: m.blocks, overshootM: m.params.overshoot })
const ground = (f = () => 100) => ({
  elevationAt: (lon, lat) => f(...xy([lon, lat])),
  resolutionM: 10,
})
const codes = (items) => items.map((i) => i.code)

describe('#155: controlo, ligação e bateria do levantamento magnético', () => {
  it('um troço de controlo com o mínimo à justa voa-se como no plano inteiro', () => {
    for (const angle of [30, 45, 115, 150]) {
      const o = { params: { altitude: 40, manualSpacing: 25, angle } }
      const whole = survey(rect(1200, 300), { ...o, split: { mode: 'none' } })
      const lines = survey(rect(1200, 300), { ...o, split: { mode: 'lines' } })
      expect(lines.blocks.length).toBeGreaterThan(1)
      expect(controlCrossings(table(lines)).under).toBeLessThanOrEqual(
        controlCrossings(table(whole)).under,
      )
    }
  })
  it('numa área estreita com linhas em diagonal, nenhum voo repete linhas de outra faixa', () => {
    for (const [w, len, angle, sp, altitude] of [
      [150, 1500, 30, 100, 80],
      [150, 2500, 0, 25, 30],
      [180, 2500, 122, 100, 80],
    ]) {
      const area = turn(rect(len, w), 15)
      const o = { battery: 28, params: { altitude, manualSpacing: sp, angle } }
      const m = survey(area, o)
      // nada liga as faixas (o preflight avisa), e cada voo fica na sua
      expect(flightGroups(table(m)).length).toBeGreaterThan(1)
      const { lines, strips } = m.planOk
      for (const b of m.blocks) {
        const own = new Set(strips[b.strip - 1].lines.map((i) => lines[i]))
        expect(b.lines.slice(0, b.controlFrom).every((s) => own.has(s))).toBe(true)
      }
      // a linha repetida não conta duas vezes na área
      const alone = survey(area, { ...o, params: { ...o.params, magOverlapLines: 0 } })
      const ha = (q) => q.blocks.reduce((s, b) => s + b.areaHa, 0)
      expect(ha(m)).toBeCloseTo(ha(alone), 1)
      for (const b of m.blocks)
        expect(flightOwnS(b) + b.selfTransitS).toBeLessThanOrEqual(28 * 60 + 1)
    }
    // sem sobreposição pedida não se repete nada
    const m = survey(turn(rect(1500, 150), 15), {
      battery: 28,
      params: { altitude: 80, manualSpacing: 100, angle: 30, magOverlapLines: 0 },
    })
    expect(flightGroups(table(m)).length).toBeGreaterThan(1)
  })
  it('um voo único com o controlo cortado cabe na bateria', () => {
    let clipped = 0
    for (const [pts, sp, speed, angle] of [
      [rect(600, 400), 50, 8, 70],
      [rect(800, 400), 40, 10, 110],
      [rect(1000, 400), 40, 8, 70],
    ]) {
      const params = {
        altitude: 40,
        manualSpacing: sp,
        speed,
        angle,
        magControlEvery: 8,
      }
      const time = (m) => flightOwnS(m.blocks[0]) + m.blocks[0].selfTransitS
      const whole = time(survey(pts, { battery: 300, split: { mode: 'lines' }, params }))
      for (const f of [0.995, 0.99, 0.985, 0.98, 0.975, 0.97, 0.965, 0.96, 0.95, 0.94]) {
        const m = survey(pts, { battery: (whole * f) / 60, split: { mode: 'lines' }, params })
        if (!m.blocks[0].clipped) continue
        clipped += 1
        expect(time(m)).toBeLessThanOrEqual(whole * f + 1)
      }
    }
    expect(clipped).toBeGreaterThan(3)
  })
  it('nenhuma faixa passa do alcance visual por juntar um pedaço curto', () => {
    const max = longestStripFor(500, { overshootM: 20 })
    for (let deg = 0; deg < 90; deg += 7)
      for (const angle of [90, 60, 20]) {
        const m = survey(turn(rect(2600, 1900), deg), {
          vlosM: 500,
          params: { angle },
          battery: 40,
        })
        for (const s of m.planOk.strips ?? []) expect(s.lengthM).toBeLessThanOrEqual(max + 41)
      }
  })
  it('a dupla grelha não voa duas vezes a fiada de amarração', () => {
    const mid = (l) => xy([(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2])
    // as linhas voadas ao alto (as da segunda grelha e a fiada), pela posição
    for (const w of [600, 640, 680, 720]) {
      const { planOk } = planMissionFromProject({
        drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
        ring: rect(w, 12).map(P),
        params: { altitude: 60, angle: 90, crosshatch: true, tieLine: true },
        split: { mode: 'none' },
      })
      const x = planOk.lines
        .filter((l) => Math.abs(xy(l[1])[1] - xy(l[0])[1]) > Math.abs(xy(l[1])[0] - xy(l[0])[0]))
        .map((l) => mid(l)[0])
        .sort((a, b) => a - b)
      expect(x.length).toBeGreaterThan(5)
      x.slice(1).forEach((v, i) => expect(v - x[i]).toBeGreaterThan(1))
    }
  })
})

describe('#155: figura de calibração', () => {
  const at = (x, y, o = {}) => ({
    magCalibration: true,
    magCalPlaced: true,
    magCalLon: P([x, y])[0],
    magCalLat: P([x, y])[1],
    ...o,
  })
  const follow = (m, terrain, o = {}) =>
    planTerrainFollow(terrain, m.planOk, {
      blocks: m.blocks,
      refElev: 100,
      agl: m.params.altitude,
      toleranceM: 2,
      disc: true,
      descentPerM: 0.36,
      ...o,
    })
  it('perto da área, a descida para a primeira linha cabe na aeronave', () => {
    const m = survey(rect(1200, 900), { params: { altitude: 30, ...at(0, 0) } })
    const wps = follow(m, ground()).blocks3[0].waypoints
    for (let i = 1; i < wps.length; i++)
      expect(wps[i - 1][2] - wps[i][2]).toBeLessThanOrEqual(
        0.36 * shortDistM(wps[i - 1], wps[i]) + 0.2,
      )
    // sem limite, a mesma ligação pedia mais
    const free = follow(m, ground(), { descentPerM: Infinity }).blocks3[0].waypoints
    expect(
      Math.max(...free.slice(1).map((w, i) => (free[i][2] - w[2]) / shortDistM(free[i], w))),
    ).toBeGreaterThan(1)
    expect(Math.max(...wps.map((w) => w[2]))).toBe(120)
  })
  it('no relevo não passa da altura pedida', () => {
    const hills = ground((x, y) => 100 + 60 * Math.sin(x / 160) * Math.cos(y / 210))
    const m = survey(rect(1200, 900), { params: { altitude: 50, ...at(600, 450) } })
    const b = follow(m, hills).blocks3[0]
    const h = lineHeights(b, { ...hills, refElev: b.refElev, overshootM: 20, calLines: 8 })
    for (const line of h.slice(0, 8)) expect(line.max).toBeLessThanOrEqual(120.5)
  })
  it('a tabela mede a figura de ponta a ponta', () => {
    // a figura desce no último lado, encostada à área
    const m = survey(rect(1200, 900), { params: { altitude: 30, ...at(0, 0) } })
    const b = follow(m, ground()).blocks3[0]
    const o = { ...ground(), refElev: b.refElev, overshootM: 20 }
    const [full, cut] = [lineHeights(b, { ...o, calLines: 8 }), lineHeights(b, o)]
    expect(full.some((l, i) => i < 8 && l.max - l.min > cut[i].max - cut[i].min + 0.1)).toBe(true)
    expect(full.slice(8)).toEqual(cut.slice(8))
  })
  it('exporta-se sozinha, sem mudar os voos da missão', () => {
    const m = survey(rect(2500, 2000), { params: at(900, 600) })
    const calibration = calibrationFor(m.params, 'magnetometer')
    const args = {
      missionName: 'x',
      spacingM: 50,
      sensorType: 'magnetometer',
      altitude: 50,
      speed: 10,
      wpml: missionWpml(AIRCRAFT.M300RTK, PAYLOADS.R3, null, {}),
      lineChangeS: 41,
      coordinatedTurnM: 20,
      coordinatedCornerM: 6.67,
    }
    const tf = { agl: 50, toleranceM: 2, disc: true }
    const o = { calibration, terrain: ground(), name: 'x_calibracao', tf }
    const kmz = buildCalibrationExport(args, o)
    expect(kmz.name).toBe('x_calibracao')
    expect(kmz.waypoints).toHaveLength(16)
    expect(new Set(kmz.waypoints.map((w) => w[2]))).toEqual(new Set([120]))
    // é a figura que vai à cabeça do primeiro voo
    kmz.waypoints.forEach((w, i) => expect(shortDistM(w, m.planOk.waypoints[i])).toBeLessThan(0.01))
    const xml = buildWaylinesWPML(kmz)
    expect(xml.match(/coordinateTurn/g)).toHaveLength(14)
    expect(kmz.durationS).toBeGreaterThan(90)
    expect(buildCalibrationExport(args, { ...o, calibration: null })).toBeNull()
    // sem relevo no ponto recusa-se, com o motivo (#261)
    expect(() =>
      buildCalibrationExport(args, { ...o, terrain: { ...ground(), elevationAt: () => null } }),
    ).toThrow('calibration-no-terrain')
  })
  it('uma tolerância para cada linha: a soma das duas cabe no limite dos cruzamentos', () => {
    for (let h = 10; h <= 200; h += 5) {
      const t = magToleranceM(20, { altitudeM: h, spacingM: 1000 })
      expect(2 * t).toBeLessThanOrEqual(crossingLimitM(h) + 0.11)
    }
  })
})

describe('#154: zonas a não sobrevoar', () => {
  const zone = rect(100, 100, 300, 200)
  const z = { zones: noFlyZones([zone.map(P)], [0], 10), marginM: 10 }
  it('a ponta de uma linha de controlo não entra na margem', () => {
    for (const speed of [3, 5])
      for (let x = 300; x < 350; x += 7) {
        const hole = rect(80, 80, x, 320)
        const m = survey(rect(900, 700), {
          battery: 25,
          holes: [hole],
          split: { mode: 'none', noFlyZones: [0], noFlyMarginM: 10 },
          params: { altitude: 40, speed, magCutS: 1, angle: 0 },
        })
        const ties = m.planOk.lines.slice(m.planOk.tieStartLine)
        const own = { zones: noFlyZones([hole.map(P)], [0], 10), marginM: 10 }
        for (const t of ties) {
          const r = noFlyCheck(own, t)
          expect([r.crossings, r.near]).toEqual([0, null])
        }
      }
  })
  it('uma curva que corta o canto por cima da zona conta', () => {
    // a rota dobra a 1 m do canto da zona; a curva de 10 m passa por dentro
    const w = [
      [250, 199],
      [401, 199],
      [401, 400],
    ].map(P)
    const straight = noFlyCheck(z, w)
    expect([straight.crossings, straight.curves]).toEqual([0, 0])
    expect(straight.near.distM).toBeCloseTo(1, 1)
    const cut = noFlyCheck(z, w, { dampingAt: () => 10 })
    expect([cut.crossings, cut.curves, cut.index]).toEqual([0, 1, 1])
    // sem amortecimento é a rota
    expect(curvedRoute(w, () => 0).points).toEqual(w)
    // com a distância pedida, a mesma curva passa
    const far = [
      [250, 185],
      [415, 185],
      [415, 400],
    ].map(P)
    expect(noFlyCheck(z, far, { dampingAt: () => 6 })).toMatchObject({ curves: 0, near: null })
  })
  it('conta voo a voo, com o trânsito de cada base', () => {
    const w = [
      [0, 0],
      [0, 250],
      [600, 250],
      [600, 0],
    ].map(P)
    expect(noFlyCheck(z, w).crossings).toBe(1)
    expect(noFlyCheck(z, w, { breaks: [2] }).crossings).toBe(0)
    const r = noFlyCheck(z, w, { breaks: [2], baseOf: (k) => (k ? P([0, 250]) : null) })
    expect(r.transit).toBe(1)
    expect(noFlyCheck(z, null)).toMatchObject({ crossings: 0, transit: 0 })
  })
  it('na circular e no corredor, cruzar uma zona bloqueia', () => {
    const plan = { waypoints: [P([0, 0]), P([1, 1])], stats: {} }
    const noFly = { ...noFlyCheck(z, [P([0, 250]), P([600, 250])]), zones: 1, marginM: 10 }
    const s = { zones: {}, circularPlan: plan, corridorPlan: plan }
    for (const mode of ['circular', 'corridor']) {
      const items = preflightFor(mode, { ...s, noFly: { ...noFly, checkOnly: true } })
      expect(items.find((i) => i.code === 'nofly-crossed-mode')?.level).toBe('block')
      expect(codes(items)).toContain('nofly-zones-checked')
    }
    const curve = { ...noFly, crossings: 0, curves: 1, near: { distM: 3, at: P([0, 0]) } }
    const area = codes(preflightArea({ plan, noFly: curve }))
    expect(area).toEqual(expect.arrayContaining(['nofly-curve', 'nofly-near']))
    const other = codes(preflightPlan({ plan, noFly: { ...curve, curves: 0, checkOnly: true } }))
    expect(other).toContain('nofly-near-mode')
  })
  it('os buracos das outras partes de um ficheiro não se perdem (#153)', () => {
    const far = rect(50, 50, 2000, 0).map(P)
    const a = planningArea(rect(600, 500).map(P), [zone.map(P), far], [0], 20)
    expect(a.holes).toContainEqual(far)
    expect(a.strips).toHaveLength(1)
  })
})

describe('#156: a L3 com linhas longas', () => {
  const SPEED = 6.163
  const flown = (w, { tuning = null, params = {}, terrain = null } = {}) => {
    const r = planMissionFromProject({
      drone: { aircraftId: 'M400', payloadId: 'L3' },
      ring: rect(w, 200).map(P),
      params: { ...DEFAULT_PARAMS, altitude: 50, speed: SPEED, angle: 90, ...params },
      ...(tuning ? { payloadTuning: { L3: tuning } } : {}),
      split: { mode: 'none' },
    })
    const acquisition = lidarAcquisition(PAYLOADS.L3, tuning)
    const terrainResult = terrain
      ? planTerrainFollow(terrain, r.planOk, { refElev: 100, agl: 50, toleranceM: 3 })
      : null
    const { params: p } = buildAreaExport({
      missionName: 'l3',
      plan: r.planOk,
      terrainResult,
      spacingM: r.spacingM,
      sensorType: 'lidar',
      altitude: 50,
      speed: SPEED,
      wpml: missionWpml(AIRCRAFT.M400, PAYLOADS.L3, null, { wpmlVersion: '1.0.6', acquisition }),
      waypointStops: r.params.waypointStops,
      coordinatedTurnM: pointCloudTurnM(r.sensor),
      frontOverlapPct: 70,
      gimbalPitch: -90,
    })
    return { r, p, xml: buildWaylinesWPML(p) }
  }
  const count = (xml, s) => xml.split(s).length - 1
  it('calibra a meio como o Pilot 2: nenhuma até 222 s, uma aos 256, duas de 549 a 665', () => {
    for (const [sec, n] of [
      [120, 0],
      [221, 0],
      [256, 1],
      [549, 2],
      [665, 2],
    ]) {
      const { r, p, xml } = flown(sec * SPEED)
      const lines = r.planOk.lines.length
      expect(count(xml, '<wpml:calibrationTimes>1<')).toBe(n * lines)
      expect(count(xml, '<wpml:calibrationTimes>3<')).toBe(2)
      // a passos iguais, com paragem, e o tempo contado
      const marks = r.planOk.perWaypoint
      const pts = r.planOk.waypoints
      let last = null
      pts.forEach((w, i) => {
        const k = marks[i]?.pointCloud
        if (!k) return
        if (k !== 'start')
          expect(shortDistM(last, w) / SPEED).toBeLessThanOrEqual(PC_MAX_LINE_S + 1)
        if (k === 'calibrate') expect(p.passThrough?.[i] ?? false).toBe(false)
        last = w
      })
      const each = lineCalibrationsS([{ pointCloud: 'calibrate' }], SPEED)
      expect(each).toBeGreaterThan(10)
      expect(lineCalibrationsS(marks, SPEED)).toBeCloseTo(n * lines * each, 6)
      expect(p.durationS).toBe(r.planOk.stats.flightTimeS)
    }
  })
  it('com o relevo a partir as linhas não as interrompe', () => {
    const hills = ground((x) => 100 + 30 * Math.sin(x / 90))
    const { xml } = flown(600 * SPEED, { terrain: hills })
    expect(count(xml, 'aircraftCalibration')).toBe(2)
    // no plano a linha é um troço só, e calibra
    expect(
      count(flown(600 * SPEED, { terrain: ground() }).xml, 'aircraftCalibration'),
    ).toBeGreaterThan(2)
  })
  it('sem IMU grava do primeiro ao último waypoint, onde a aeronave pára', () => {
    for (const overshoot of [0, 40]) {
      const { p, xml } = flown(700, { tuning: { imuCalibration: false }, params: { overshoot } })
      const marks = [...xml.matchAll(/<Placemark>[\s\S]*?<\/Placemark>/g)].map((m) => m[0])
      const on = marks.findIndex((m) => m.includes('startRecord'))
      const off = marks.findIndex((m) => m.includes('stopRecord'))
      expect([on, off]).toEqual([0, p.waypoints.length - 1])
      expect(xml).not.toContain('aircraftCalibration')
    }
  })
  it('a bateria de cada voo conta as calibrações a meio', () => {
    const cut = (h) =>
      planMissionFromProject({
        drone: { aircraftId: 'M400', payloadId: 'L3' },
        ring: rect(3500, h).map(P),
        params: { ...DEFAULT_PARAMS, altitude: 50, speed: SPEED, angle: 90 },
        battery: { usefulMin: 40 },
        split: { mode: 'lines' },
      })
    for (const b of cut(900).blocks)
      if (b.lines.length > 1) expect(flightOwnS(b)).toBeLessThanOrEqual(40 * 60 + 60)
  })
})

describe('#157: preflight', () => {
  const plan = { lines: [], waypoints: [P([0, 0]), P([500, 0])], stats: {} }
  const mag = (altitudeM, terrainRoute) =>
    codes(
      preflightArea({
        plan,
        terrainRoute: { covered: true, ...terrainRoute },
        magnetometer: { altitudeM, spacingM: altitudeM },
      }),
    )
  it('abaixo de 50 m pede um MDS, também com um MDT importado', () => {
    expect(mag(30, { source: 'global' })).toContain('mag-coarse-terrain')
    expect(mag(30, { source: 'file', surface: 'dtm' })).toContain('mag-bare-terrain')
    for (const list of [
      mag(30, { source: 'file', surface: 'dsm' }),
      mag(60, { source: 'file', surface: 'dtm' }),
      mag(60, { source: 'global' }),
    ])
      expect(list.filter((c) => /mag-(coarse|bare)-terrain/.test(c))).toEqual([])
  })
  it('uma descida diz-se descida', () => {
    const at = (dh) => ({ at: 1, rateMS: 9, dh, lengthM: 20 })
    const list = (climb) =>
      codes(preflightArea({ plan, route: { duplicates: [], longSegments: [], climb } })).filter(
        (c) => /^route-/.test(c),
      )
    expect(list([at(-30)])).toEqual(['route-descent-rate'])
    expect(list([at(30), at(-30)])).toEqual(['route-climb-rate', 'route-descent-rate'])
  })
})

describe('#153: a memória dos modos', () => {
  it('o tempo de bateria posto à mão volta com o modo', () => {
    const photo = {
      drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
      params: { ...DEFAULT_PARAMS },
      splitMode: 'lines',
      terrainFollow: { enabled: false, tolerance: 5 },
      battery: { aircraftId: 'M3E', batteryId: 'x', usefulMin: 15 },
    }
    const there = switchKind(photo, true, null)
    const geo = { ...there.next, battery: { aircraftId: 'M300RTK', batteryId: 'y', usefulMin: 20 } }
    const back = switchKind(geo, false, there.memory)
    expect(back.next.battery).toEqual(photo.battery)
    expect(switchKind(photo, true, back.memory).next.battery.usefulMin).toBe(20)
  })
})

describe('#158: operações de polígonos', () => {
  it('a margem com quadrados de bateria que bloqueava o separador planeia-se', () => {
    const m = planMissionFromProject(
      {
        drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
        ring: [
          [-7.994394138209867, 38.00057650288136],
          [-7.994829632009546, 38.002486021624264],
          [-8.000175035669884, 38.00586667167254],
          [-8.006869501768357, 38.003012609859695],
          [-8.009138433867053, 37.99962362159575],
          [-8.004995792656361, 37.99717715840024],
          [-7.998796867622239, 37.99345101474781],
          [-7.994655872156515, 37.99763746211811],
        ],
        params: {
          altitude: 118,
          speed: 17,
          angle: 94,
          manualSpacing: 119,
          magCutS: 4,
          magOverlapLines: 2,
          magMargin: true,
          magMarginM: 100,
        },
        battery: { usefulMin: 20 },
        split: {
          mode: 'battery',
          // os quadrados de um projecto com voos feitos: os outros vão em «Blocos»
          keptCells: true,
          maxSide: 700,
          maxSideAuto: false,
          tileOrientation: 80.55563165573403,
          tileOrientationAuto: false,
        },
        bases: [{ id: 'b1', label: 'A', point: [-7.996554671539936, 37.99376044951625] }],
      },
      { zoneRadiusM: 100 },
    )
    expect(m.planError).toBeNull()
    expect(m.activeCells.length).toBeGreaterThan(1)
  }, 20000)
  it('dão o mesmo que as do turf, e aceitam restos sem área', () => {
    const poly = (pts) => turf.polygon([[...pts, pts[0]].map(P)])
    const [a, b] = [poly(rect(100, 100)), poly(rect(100, 100, 50, 0))]
    const speck = turf.polygon([
      [
        [0, 0],
        [1e-12, 0],
        [0, 1e-12],
        [0, 0],
      ],
    ])
    const area = (f) => (f ? turf.area(f) : 0)
    expect(area(polyUnion([a, b])) / area(a)).toBeCloseTo(1.5, 3)
    expect(area(polyDifference(a, b)) / area(a)).toBeCloseTo(0.5, 3)
    expect(area(polyIntersect(a, b)) / area(a)).toBeCloseTo(0.5, 3)
    expect(area(polyDifference(a, speck)) / area(a)).toBeCloseTo(1, 6)
    expect(polyDifference(speck, a)).toBeNull()
    expect(polyIntersect(a, speck)).toBeNull()
    expect(polyUnion([speck])).toBeNull()
    expect(area(polyUnion([a, speck])) / area(a)).toBeCloseTo(1, 6)
    const two = turf.multiPolygon([
      a.geometry.coordinates,
      poly(rect(9, 9, 900, 0)).geometry.coordinates,
    ])
    expect(polyDifference(two, b).geometry.type).toBe('MultiPolygon')
  })
})

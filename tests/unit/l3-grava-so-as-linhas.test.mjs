/**
 * A L3 grava a nuvem nas linhas, e em mais lado nenhum: o que o KMZ de cada voo manda
 * gravar, lido do ficheiro, contra as linhas do plano. Sem a calibracao do IMU a gravacao
 * e uma so, e ia do primeiro ao ultimo ponto do ficheiro: com o contorno de uma zona a nao
 * sobrevoar no caminho da base, gravava tambem a ida e a volta (1 km em 6,85).
 *
 * O que NAO se verifica: o voo, nem que o Pilot 2 aceita estes ficheiros.
 */
import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { AIRCRAFT, PAYLOADS, lidarAcquisition } from '../../src/data/drones.js'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { areaExportInput } from '../../src/mission/areaPipeline/exportInput.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject } from '../../src/mission/project.js'
import {
  blockExportParams,
  buildTemplateKML,
  buildWaylinesWPML,
} from '../../src/utils/exporters.js'
import { terrainFollowLines } from '../../src/utils/terrain.js'

const [LON0, LAT0] = [-8, 38]
const KY = 111195
const KX = KY * Math.cos((LAT0 * Math.PI) / 180)
const P = ([x, y]) => [LON0 + x / KX, LAT0 + y / KY]
const XY = (p) => [(p[0] - LON0) * KX, (p[1] - LAT0) * KY]
const rect = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
]
const RELIEF = {
  elevationAt: (lon, lat) =>
    100 + 8 * Math.sin((lon - LON0) * 300) + 6 * Math.cos((lat - LAT0) * 400),
  resolutionM: 10,
  bbox: [-9, 37, -7, 39],
}
const AREA = rect(0, 0, 700, 600)

function flightsOf({ imu, zones, mode = 'none', battery = 60, angle = 90, payload = 'L3' }) {
  const lidar = payload === 'L3'
  const tuning = lidar ? { L3: { imuCalibration: imu } } : null
  const project = normalizeProject({
    version: 2,
    missionName: 'm',
    drone: { aircraftId: 'M400', payloadId: payload },
    ...(tuning ? { payloadTuning: tuning } : {}),
    ring: AREA.map(P),
    holes: zones.map((z) => z.map(P)),
    bases: [{ id: 'a', label: 'A', point: P([350, -200]), radiusM: null }],
    params: { altitude: 60, speed: 8, angle, manualSpacing: 60 },
    split: { mode, tileSize: 350, noFlyZones: zones.map((_, i) => i), noFlyMarginM: 10 },
    battery: { batteryId: 'x', usefulMin: battery },
    terrainFollow: { enabled: true, tolerance: 5 },
  })
  const m = planMissionFromProject(project, { vlosM: 2000, zoneRadiusM: 20, terrain: RELIEF })
  if (!m.planOk) return []
  const acquisition = lidar ? lidarAcquisition(PAYLOADS.L3, tuning.L3) : null
  const out = buildAreaExport(
    areaExportInput({
      missionName: 'm',
      plan: m.planOk,
      terrainResult: m.terrainResult,
      blocks: m.blocks,
      layout: null,
      options: m.options.export,
      wpml: missionWpml(AIRCRAFT.M400, PAYLOADS[payload], null, {
        wpmlVersion: '1.0.6',
        ...(lidar ? { acquisition } : {}),
      }),
      intervalS: null,
      safety: null,
    }),
  )
  const overshoot = m.params.overshoot ?? 0
  return out.blocks
    ? out.blocks.map((b) => ({ p: blockExportParams(out.params, b), lines: b.lines, overshoot }))
    : [{ p: out.params, lines: m.blocks?.[0]?.lines ?? m.planOk.lines, overshoot }]
}

const tag = (xml, t) =>
  [...xml.matchAll(new RegExp(`<wpml:${t}>([^<]*)</wpml:${t}>`, 'g'))].map((x) => x[1])
const groupsOf = (xml) =>
  [...xml.matchAll(/<wpml:actionGroup>([\s\S]*?)<\/wpml:actionGroup>/g)].map((g) => ({
    from: Number(tag(g[1], 'actionGroupStartIndex')[0]),
    to: Number(tag(g[1], 'actionGroupEndIndex')[0]),
    funcs: tag(g[1], 'actionActuatorFunc'),
    op: tag(g[1], 'recordPointCloudOperate')[0] ?? null,
  }))

/** Os trocos [i, j] de waypoints em que o ficheiro manda gravar (ou fotografar). */
function recorded(xml, funcs) {
  if (funcs) return groupsOf(xml).flatMap((g) => (g.funcs.includes(funcs) ? [[g.from, g.to]] : []))
  const out = []
  let on = null
  for (const g of groupsOf(xml)
    .filter((x) => x.op)
    .sort((a, b) => a.from - b.from)) {
    if (/start|resume/.test(g.op)) on = g.from
    else {
      out.push([on, g.from])
      on = null
    }
  }
  expect(on).toBeNull()
  return out
}
const toSegment = ([x, y], [a, b]) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)
}

/** Cada linha gravada de ponta a ponta (a menos de `shortM`), e nenhum ponto fora delas antes da 1.a ou depois da ultima. */
function expectOnlyLines({ p, lines, overshoot }, funcs = null, shortM = 1) {
  const pts = p.waypoints.map(XY)
  const segs = lines.map((l) => [XY(l[0]), XY(l.at(-1))])
  const off = (i) => Math.min(...segs.map((s) => toSegment(pts[i], s))) - overshoot
  for (const build of [buildWaylinesWPML, buildTemplateKML]) {
    const spans = recorded(build(p), funcs)
    expect(spans.length).toBeGreaterThan(0)
    // as pontas da gravacao estao nas linhas, e nao no transito da base
    expect(off(spans[0][0])).toBeLessThan(1)
    expect(off(spans.at(-1)[1])).toBeLessThan(1)
    const path = spans.flatMap(([i, j]) => pts.slice(i, j).map((a, k) => [a, pts[i + k + 1]]))
    for (const [a, b] of segs) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const inset = Math.min(overshoot + shortM, len / 2)
      for (const d of [inset, len / 2, len - inset]) {
        const at = [a[0] + ((b[0] - a[0]) * d) / len, a[1] + ((b[1] - a[1]) * d) / len]
        expect(Math.min(...path.map((s) => toSegment(at, s)))).toBeLessThan(1)
      }
    }
  }
  return pts
}

// a frente da base, entre ela e a area
const WALL = rect(150, -120, 550, -60)

describe('uma linha que comeca onde a anterior acaba', () => {
  // dois quadrados do mosaico partilham o ponto: o voo seguinte perdia a primeira linha
  test('com o relevo, cada linha fica com as suas duas pontas', () => {
    const [a, b, c] = [
      [0, 0],
      [300, 0],
      [300, 200],
    ].map(P)
    const r = terrainFollowLines(
      RELIEF,
      [
        [a, b],
        [b, c],
      ],
      { agl: 60, refElev: 100, toleranceM: 50 },
    )
    expect(r.perLink).toEqual([0, 0])
    expect(r.perLine).toEqual([2, 2])
    expect(r.waypoints.map((p) => p.slice(0, 2))).toEqual([a, b, b, c])
  })
  test('e cada voo do mosaico leva todas as suas linhas', () => {
    const voos = flightsOf({ imu: false, zones: [], angle: 85, mode: 'tiles', battery: 14 })
    expect(voos).toHaveLength(4)
    for (const f of voos) {
      expect(XY(f.p.waypoints[0]).map(Math.round)).toEqual(XY(f.lines[0][0]).map(Math.round))
      expectOnlyLines(f)
    }
  })
})

describe('o que a L3 grava', () => {
  test('sem calibracao do IMU e com o contorno de uma zona: da primeira linha a ultima', () => {
    const [f] = flightsOf({ imu: false, zones: [WALL] })
    const last = f.p.waypoints.length - 1
    const [from, to] = f.p.surveyRange
    // o contorno existe, a ida ou a volta
    expect(from + (last - to)).toBeGreaterThan(0)
    expectOnlyLines(f)
    const xml = buildWaylinesWPML(f.p)
    expect(
      groupsOf(xml)
        .filter((g) => g.op)
        .map((g) => [g.op, g.from]),
    ).toEqual([
      ['startRecord', from],
      ['stopRecord', to],
    ])
    // e a aeronave para onde a gravacao comeca e acaba, como sem contorno
    const modes = tag(xml, 'waypointTurnMode')
    for (const i of [from, to]) expect(modes[i]).toBe('toPointAndStopWithDiscontinuityCurvature')
  })

  test('sem zonas nada muda: do primeiro ao ultimo ponto', () => {
    const [f] = flightsOf({ imu: false, zones: [] })
    expect(f.p.surveyRange).toBeNull()
    expect(recorded(buildWaylinesWPML(f.p))).toEqual([[0, f.p.waypoints.length - 1]])
  })

  test('missoes ao acaso: zonas, calibracao, divisao, angulo', async () => {
    let detours = 0
    await fc.assert(
      fc.property(
        fc.record({
          imu: fc.boolean(),
          angle: fc.integer({ min: 0, max: 179 }),
          mode: fc.constantFrom('none', 'lines', 'tiles'),
          battery: fc.integer({ min: 14, max: 45 }),
          wall: fc.option(
            fc.tuple(fc.integer({ min: 0, max: 300 }), fc.integer({ min: 30, max: 400 })),
          ),
          inner: fc.option(
            fc.tuple(fc.integer({ min: 100, max: 500 }), fc.integer({ min: 100, max: 400 })),
          ),
        }),
        ({ wall, inner, ...o }) => {
          const zones = [
            ...(wall ? [rect(wall[0], -120, wall[0] + wall[1], -60)] : []),
            ...(inner ? [rect(inner[0], inner[1], inner[0] + 90, inner[1] + 80)] : []),
          ]
          for (const f of flightsOf({ ...o, zones })) {
            if (!f.lines?.length) continue
            if (f.p.surveyRange) detours += 1
            expectOnlyLines(f)
          }
        },
      ),
      { numRuns: 60 },
    )
    expect(detours).toBeGreaterThan(5)
  })

  test('as fotos por distancia de uma camara tambem ficam de fora do contorno', () => {
    for (const mode of ['none', 'tiles'])
      for (const f of flightsOf({ payload: 'P1', zones: [WALL], mode }))
        // (nos voos por celulas a primeira foto fica ate meio passo dentro da linha: seamShots)
        expectOnlyLines(f, 'takePhoto', mode === 'tiles' ? 1 + f.p.photoIntervalM / 2 : 1)
  })
})

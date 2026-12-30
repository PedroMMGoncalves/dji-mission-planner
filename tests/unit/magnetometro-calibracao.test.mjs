/**
 * O voo só com a figura de calibração (#229): por «Linhas», a figura que leva o
 * primeiro voo para fora do alcance visual passa para um voo seu, e os outros são
 * os do plano sem ela; esse voo vê-se do ponto de calibração, em «Linhas» e em
 * «Blocos», e o preflight diz onde ficar. E um voo que só se vê inteiro porque o
 * relevo reduziu a zona da base tem aviso.
 *
 * O que NÃO se verifica: o relevo entre o ponto de calibração e a figura (as
 * bacias de visão são só dos voos que descolam de uma base).
 */
import { describe, expect, test } from 'vitest'
import DICT from '../../src/i18n.jsx'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { activeRoute } from '../../src/mission/activeRoute.js'
import { flightBasePoint } from '../../src/mission/areaPipeline/preflightInput.js'
import {
  basesOverLimit,
  blockReferences,
  computeZones,
  layoutBlocks,
  proposalTargets,
  summarizeBases,
} from '../../src/mission/baseLayout.js'
import { buildBasesKML } from '../../src/mission/basesKml.js'
import { blocksKmlByBase } from '../../src/mission/blocksKml.js'
import {
  calibrationReachM,
  figureTooFar,
  figurePlan,
  withoutFigure,
} from '../../src/mission/calibrationFlight.js'
import { flightsOutOfSight } from '../../src/mission/cellSight.js'
import { dayFlights } from '../../src/mission/dayPlan.js'
import { baseFieldSheets } from '../../src/mission/fieldSheet.js'
import { flightFiles, flightFolder, selectFlights } from '../../src/mission/flightFiles.js'
import { lineTable, reciprocalState } from '../../src/mission/magnetometer.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { areaReference } from '../../src/mission/reference.js'
import { distanceM, enclosingCenter, enclosingRadius } from '../../src/mission/takeoffZones.js'
import { transitLegs } from '../../src/mission/transitLegs.js'
import { viewshedJobs } from '../../src/mission/viewshedPlan.js'

const kx = 111320 * Math.cos((38.04 * Math.PI) / 180)
const ky = 110950
const P = ([x, y]) => [-8.42 + x / kx, 38.04 + y / ky]
const rect = (w, h) => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
]
const elevationAt = (lon, lat) => {
  const [x, y] = [(lon + 8.42) * kx, (lat - 38.04) * ky]
  return 200 + 0.04 * x + 25 * Math.sin(x / 180) * Math.cos(y / 220)
}
const TERRAIN = { elevationAt, resolutionM: 10, bbox: [-9, 37.5, -8, 38.5] }

/** O relevo sem dados a menos de 20 m de um ponto. */
const hole = (elev, at) => (lon, lat) =>
  at && Math.hypot((lon + 8.42) * kx - at[0], (lat - 38.04) * ky - at[1]) < 20
    ? null
    : elev(lon, lat)

/** A missão, a disposição das bases e o preflight. `cal`: o ponto, ou null sem figura. */
function fly({
  cal = null,
  mode = 'lines',
  ring = rect(600, 2000),
  params = {},
  bases = [],
  vlosM = 500,
  usefulMin = 35,
  relief = false,
  // um ponto sem dados do relevo
  noTerrainAt = null,
}) {
  const marked = bases.map((p, i) => ({ id: `b${i}`, label: 'ABC'[i], point: P(p), radiusM: null }))
  const zones = computeZones(marked, { elevationAt: relief ? elevationAt : null, maxReliefM: 5 })
  const [lon, lat] = cal ? P(cal) : []
  const m = planMissionFromProject(
    {
      drone: { aircraftId: 'M400', payloadId: 'R3' },
      ring: ring.map(P),
      holes: [],
      params: {
        altitude: 50,
        manualSpacing: 50,
        speed: 10,
        angle: 90,
        magOverlapLines: 1,
        ...(cal
          ? { magCalibration: true, magCalPlaced: true, magCalLon: lon, magCalLat: lat }
          : { magCalibration: false }),
        ...params,
      },
      battery: { usefulMin },
      split: { mode, maxAreaHa: 20 },
      bases: marked,
      terrainFollow: { enabled: relief, tolerance: 5 },
    },
    { vlosM, terrain: relief ? TERRAIN : null, zones },
  )
  const layout = layoutBlocks({
    blocks: m.blocks,
    bases: marked,
    zones,
    vlosM,
    speed: m.speed,
    elevationAt: relief ? hole(elevationAt, noTerrainAt) : null,
  })
  const items = preflightArea({
    plan: m.planOk,
    blocks: m.blocks,
    baseLayout: marked.length ? layout : null,
    layout,
    vlosM,
    zoneRadiusM: 100,
    batteryMin: usefulMin,
    speed: m.speed,
  })
  return { m, layout, items, bases: marked, zones }
}
const FAR = [-500, -300]
/** Com bases, a escolha de descolar do ponto de calibração (#268). */
const POINT = { magCalFromPoint: true }
const radii = (m) => m.blocks.map((b) => enclosingRadius(b.waypoints))
const find = (items, code) => items.find((i) => i.code === code)
/** O que se voa e mostra de um voo, sem o número; o tempo ao segundo (sem bases, a
 * cota de referência conta o relevo debaixo da figura e arredonda as alturas). */
const flown = (m, shift = 0) =>
  m.blocks.map((b) => ({
    lines: b.lines,
    waypoints: b.waypoints,
    timeS: Math.round(b.timeS),
    transitS: b.selfTransitS,
    areaHa: b.areaHa,
    controlFrom: b.controlFrom,
    controls: b.controlPlanLines?.map((i) => i - shift),
  }))

describe('«Linhas»: a figura longe das linhas', () => {
  test('faz um voo só seu, e os outros são os do plano sem ela', () => {
    const cases = [
      {},
      { params: { magReciprocal: true } },
      { params: { magControlEvery: 0, magOverlapLines: 0 } },
      { bases: [[-50, -50]] },
      { ring: rect(600, 300) },
      { relief: true, bases: [[-50, -50]] },
      { relief: true, params: { magReciprocal: true, magCornerControl: true } },
    ]
    for (const c of cases) {
      const { m, layout } = fly({ ...c, cal: FAR })
      const plain = fly(c).m
      const who = JSON.stringify(c)
      expect(m.blocks.length, who).toBe(plain.blocks.length + 1)
      const [cal, ...rest] = m.blocks
      expect(cal, who).toMatchObject({ id: 1, calibration: true, calibrationOnly: true })
      expect(cal.lines, who).toEqual(m.planOk.lines.slice(0, 8))
      expect(rest.map((b) => b.id)).toEqual(plain.blocks.map((b) => b.id + 1))
      expect(rest.some((b) => b.calibration || b.calibrationOnly)).toBe(false)
      expect(flown({ blocks: rest }, 8), who).toEqual(flown(plain))
      // o seu tempo leva a deslocação e o tempo fixo
      expect(cal.timeS).toBeGreaterThan(200)
      expect(cal.selfTransitS).toBeGreaterThan(0)
      expect(cal.overheadS).toBe(rest[0].overheadS)
      expect(layout.byBlock[1]).toMatchObject({ flight: 1, calibrationOnly: true })
    }
  })
  test('com o relevo só a figura sobe, e as alturas dos outros não mudam', () => {
    const c = { relief: true, bases: [[-50, -50]] }
    const { m } = fly({ ...c, cal: FAR })
    const plain = fly(c).m
    const [cal, ...rest] = m.terrainResult.blocks3
    expect(rest.map((b) => b.waypoints)).toEqual(
      plain.terrainResult.blocks3.map((b) => b.waypoints),
    )
    const agl = ([lon, lat, h]) => h + cal.refElev - elevationAt(lon, lat)
    expect(Math.max(...cal.waypoints.map(agl))).toBeGreaterThan(90)
  })
  test('o ficheiro é o primeiro e acaba em -cal, e a tabela conta a figura no seu voo', () => {
    const { m, layout } = fly({ cal: FAR, params: { magReciprocal: true } })
    const files = buildAreaExport({
      missionName: 'm',
      plan: m.planOk,
      terrainResult: null,
      blocks: m.blocks,
      spacingM: 50,
      photoMode: 'distance',
      sensorType: 'magnetometer',
      altitude: 50,
      speed: 10,
      layout,
    }).blocks
    expect(files.map((b) => b.name.endsWith('-cal'))).toEqual(files.map((_, i) => i === 0))
    // o ficheiro começa no primeiro canto da figura
    expect(files[0].waypoints[0]).toEqual(m.planOk.lines[0][0])
    const rows = lineTable(m.planOk, { blocks: m.blocks, overshootM: m.params.overshoot })
    expect(rows.filter((r) => r.type === 'calibration').map((r) => r.flight)).toEqual(
      Array(8).fill(rows[0].flight),
    )
    // as de sentido contrário ficam com as normais
    expect(reciprocalState(m.planOk, rows)).toBeNull()
  })
  test('ao pé das linhas nada muda: o primeiro voo leva as duas', () => {
    for (const vlosM of [500, 1000]) {
      const { m, items } = fly({ cal: [300, 100], vlosM })
      expect(m.blocks[0].calibration).toBe(true)
      expect(m.blocks[0].lines.length).toBeGreaterThan(15)
      expect(m.blocks.some((b) => b.calibrationOnly)).toBe(false)
      expect(find(items, 'mag-cal-stand')).toBeUndefined()
    }
    // longe, mas a caber com as primeiras linhas
    expect(fly({ cal: FAR, vlosM: 1500 }).m.blocks[0].calibrationOnly).toBeUndefined()
  })
  test('em «Área» e sem divisão a figura fica no primeiro voo, e só se avisa', () => {
    const area = fly({ cal: FAR, mode: 'area' })
    expect(area.m.blocks[0].calibration).toBe(true)
    expect(area.m.blocks.some((b) => b.calibrationOnly)).toBe(false)
    expect(find(area.items, 'vlos-no-base')).toBeDefined()
  })
  test('a fronteira: 1 m acima do raio, e só se tirar a figura encurtar o voo', () => {
    // a figura a 100 m, a leste, de uma linha de 100 m
    const figure = [[P([0, 0]), P([100, 0])]]
    const line = [P([200, 0]), P([300, 0])]
    const plan = { calLines: 1 }
    const first = (lines) => [{ calibration: true, lines }]
    const r = enclosingRadius([...figure, line].flat())
    expect(figureTooFar(plan, first([...figure, line]), r - 1.01)).toBe(true)
    expect(figureTooFar(plan, first([...figure, line]), r - 0.99)).toBe(false)
    // por dentro da linha, o voo é o mesmo sem ela
    const long = [P([-200, 0]), P([300, 0])]
    expect(figureTooFar(plan, first([...figure, long]), 50)).toBe(false)
    // sem alcance, sem figura ou já sozinha
    expect(figureTooFar(plan, first([...figure, line]), null)).toBe(false)
    expect(figureTooFar({}, first([...figure, line]), 50)).toBe(false)
    expect(
      figureTooFar(plan, [{ calibration: true, calibrationOnly: true, lines: figure }], 5),
    ).toBe(false)
    expect(figureTooFar(plan, null, 50)).toBe(false)
  })
  test('um voo só com as linhas de sentido contrário não é o da figura', () => {
    // 4,5 min não chegam para as duas coisas, e a figura voa sozinha mesmo ao pé das
    // linhas (#264): juntas davam 11,3 min; separadas, 7,6 e 7,4
    for (const cal of [null, [300, 100], FAR]) {
      const { m, items } = fly({ cal, usefulMin: 4.5, params: { magReciprocal: true } })
      const alone = m.blocks.filter((b) => b.calibrationOnly)
      expect(alone.map((b) => b.lines.length)).toEqual(cal ? [8] : [])
      const header = m.blocks.find((b) => b.lines.includes(m.planOk.lines[cal ? 8 : 0]))
      expect(header.lines).toHaveLength(2)
      expect(items.some((i) => i.code === 'mag-cal-stand')).toBe(cal !== null)
    }
  })
  test('o plano parte-se na figura e no resto', () => {
    const { planOk } = fly({ cal: FAR, params: { magReciprocal: true } }).m
    const plain = fly({ params: { magReciprocal: true } }).m.planOk
    const rest = withoutFigure(planOk)
    expect(figurePlan(planOk).lines).toHaveLength(8)
    expect(rest.lines).toEqual(plain.lines)
    expect(rest.waypoints).toEqual(plain.waypoints)
    expect(rest).toMatchObject({ calLines: 2, calFigure: 0, tieStartLine: plain.tieStartLine })
  })
})

describe('o alcance do voo de calibração mede-se do centro da figura', () => {
  const both = (o) =>
    ['lines', 'blocks'].map((mode) => fly({ ring: rect(600, 1000), cal: [-900, -900], mode, ...o }))
  test('o centro é o ponto marcado, e o raio 160 m', () => {
    for (const { m } of both()) {
      const { waypoints } = m.blocks[0]
      expect(distanceM(enclosingCenter(waypoints), P([-900, -900]))).toBeLessThan(0.1)
      expect(calibrationReachM(m.blocks[0])).toBeCloseTo(Math.hypot(150, 55), 0)
    }
    expect(calibrationReachM({})).toBe(0)
  })
  test('com 200 m de alcance e 100 de zona vê-se, e a nota diz onde ficar', () => {
    for (const { m, items } of both({ vlosM: 200 })) {
      expect(m.blocks[0].calibrationOnly).toBe(true)
      expect(find(items, 'mag-cal-stand')).toEqual({
        level: 'info',
        code: 'mag-cal-stand',
        params: { r: 160 },
      })
      expect(find(items, 'mag-cal-vlos')).toBeUndefined()
      // os outros voos continuam na regra de sempre
      const out = flightsOutOfSight(m.blocks, { vlosM: 200, zoneRadiusM: 100 })
      const rest = radii(m).slice(1)
      expect(out?.n ?? 0).toBe(rest.filter((r) => r > 101).length)
      expect(out?.index).not.toBe(0)
    }
  })
  test('com o alcance mais curto do que a figura é um aviso, e não uma nota', () => {
    for (const { items, layout } of both({
      vlosM: 150,
      bases: [[-50, -50]],
      params: POINT,
    })) {
      expect(find(items, 'mag-cal-vlos')).toMatchObject({
        level: 'warn',
        params: { r: 160, vlos: 150 },
      })
      expect(items.some((i) => i.code.startsWith('mag-cal-stand'))).toBe(false)
      expect(layout.byBlock[1].withinVlos).toBe(false)
      expect(items.some((i) => i.code === 'block-vlos' && i.params.id === 1)).toBe(false)
    }
  })
  test('com bases e a descolar do ponto, não conta a distância à base, e a nota é a mesma', () => {
    for (const { m, items, layout } of both({ bases: [[-50, -50]], params: POINT })) {
      expect(layout.byBlock[1]).toMatchObject({ baseId: null, withinVlos: true })
      expect(layout.byBlock[1].worstVlosM).toBeCloseTo(calibrationReachM(m.blocks[0]), 6)
      expect(items.some((i) => i.code === 'block-vlos' && i.params.id === 1)).toBe(false)
      expect(items.filter((i) => i.code.startsWith('mag-cal-stand'))).toEqual([
        { level: 'info', code: 'mag-cal-stand', params: { r: 160 } },
      ])
    }
  })
  test('os textos, em português e em inglês', () => {
    expect(DICT['preflight.mag-cal-stand']).toEqual({
      pt: 'Voo de calibração: descole do ponto de calibração e permaneça aí durante o voo. A figura tem {r} m de raio.',
      en: 'Calibration flight: take off from the calibration point and stay there during the flight. The figure has a radius of {r} m.',
    })
    expect(DICT['preflight.mag-cal-stand-base']).toBeUndefined()
  })
})

describe('o voo de calibração descola do ponto de calibração', () => {
  const AT = [-900, -900]
  const NEAR = [[-50, -50]]
  const both = (o) =>
    ['lines', 'blocks'].map((mode) =>
      fly({ ring: rect(600, 1000), cal: AT, mode, params: POINT, ...o }),
    )
  const ground = elevationAt(...P(AT))
  const [closest, farther] = [NEAR, [[-3000, 2500]]]

  test('as alturas contam do chão do ponto, e não da zona da base nem da mínima da área', () => {
    for (const bases of [[], NEAR]) {
      for (const { m, layout } of both({ relief: true, bases })) {
        const [cal, ...rest] = m.terrainResult.blocks3
        // a base (e a mínima da área) está a outra cota, dezenas de metros acima
        const other = bases.length ? layout.bases[0].zone.refElev : rest[0].refElev
        expect(Math.abs(other - ground)).toBeGreaterThan(bases.length ? 20 : 0.5)
        expect(cal.refElev).toBeCloseTo(ground, 1)
        expect(layout.byBlock[1].refElev).toBeCloseTo(ground, 1)
        // a altura no ficheiro, somada à cota do ponto, dá a altura pedida sobre o chão
        const agl = cal.waypoints.map(([lon, lat, h]) => h + ground - elevationAt(lon, lat))
        expect(Math.min(...agl)).toBeGreaterThan(90)
        const file = buildAreaExport({
          missionName: 'm',
          plan: m.planOk,
          terrainResult: m.terrainResult,
          blocks: m.blocks,
          spacingM: 50,
          photoMode: 'distance',
          sensorType: 'magnetometer',
          altitude: 50,
          speed: 10,
          layout,
        }).blocks[0]
        expect(file.waypoints).toEqual(cal.waypoints)
      }
    }
  })
  test('as alturas dos voos do levantamento são as de sem figura, com e sem bases', () => {
    for (const bases of [[], NEAR]) {
      const c = { relief: true, ring: rect(600, 1000), bases }
      const plain = fly(c).m.terrainResult.blocks3
      const [, ...rest] = fly({ ...c, cal: AT }).m.terrainResult.blocks3
      const flat = (list) =>
        list.flatMap((b) =>
          b.waypoints.map(([lon, lat, h]) => ({ at: [lon, lat], z: h + b.refElev })),
        )
      const [got, want] = [flat(rest), flat(plain)]
      expect(got.map((w) => w.at)).toEqual(want.map((w) => w.at))
      // (sem bases, a cota de referência muda com o chão da figura: só o arredondamento)
      const off = got.map((w, i) => Math.abs(w.z - want[i].z))
      expect(Math.max(...off)).toBeLessThanOrEqual(bases.length ? 0 : 1)
      if (bases.length) expect(rest.map((b) => b.refElev)).toEqual(plain.map((b) => b.refElev))
    }
  })
  test('sem bases, a cota de referência dos outros é a mínima da área, como antes', () => {
    const { m, layout } = fly({ relief: true, ring: rect(600, 1000), cal: AT })
    const refs = blockReferences(m.blocks, layout)
    expect(refs).toEqual({
      refs: [layout.byBlock[1].refElev, ...m.blocks.slice(1).map(() => null)],
      common: null,
    })
    const reference = areaReference({ elevationAt, waypoints: m.planOk.waypoints, blockRefs: refs })
    expect(reference.source).toBe('area-min')
    for (const b of m.terrainResult.blocks3.slice(1)) expect(b.refElev).toBe(reference.elev)
    // e a rota de verificação fica toda à mesma cota
    const view = activeRoute({
      missionMode: 'area',
      planOk: m.planOk,
      terrainResult: m.terrainResult,
      reference,
      blockRefs: refs,
      blocks: m.blocks,
      altitude: 50,
    })
    expect(view.refElev).toBe(reference.elev)
    expect(view.refSource).toBe('area-min')
    const cal = m.terrainResult.blocks3[0]
    expect(view.waypoints[0][2] + view.refElev).toBeCloseTo(cal.waypoints[0][2] + cal.refElev, 6)
  })
  test('a deslocação e o tempo não dependem de onde está a base', () => {
    const seen = [[], closest, farther].flatMap((bases) => both({ bases }))
    for (const { m, layout } of seen) {
      const [cal] = m.blocks
      const [first, last] = [cal.waypoints[0], cal.waypoints.at(-1)]
      const legs = distanceM(P(AT), first) + distanceM(last, P(AT))
      expect(legs).toBeLessThan(320)
      expect(layout.byBlock[1].transitS).toBeCloseTo(legs / 10, 1)
      expect(cal.selfTransitS).toBeCloseTo(legs / 10, 1)
      expect(cal.timeS).toBeCloseTo(seen[0].m.blocks[0].timeS, 6)
    }
  })
  test('não é de nenhuma base: nem nos voos dela, nem no máximo, nem na proposta', () => {
    for (const { m, layout, bases, zones } of both({ bases: NEAR, relief: true })) {
      expect(layout.byBlock[1]).toMatchObject({
        baseId: null,
        baseLabel: null,
        flight: 1,
        flightLabel: 'CAL-1',
      })
      const [base] = layout.bases
      expect(base.blockIds).toEqual(m.blocks.slice(1).map((b) => b.id))
      expect(base.flights[0]).toBe('A-2')
      expect(layout.order[0]).toBe(1)
      const n = m.blocks.length
      expect(basesOverLimit(layout, n - 1)).toBeNull()
      expect(basesOverLimit(layout, n - 2)).not.toBeNull()
      const o = { blocks: m.blocks, bases, zones, vlosM: 500 }
      // nem uma atribuição antiga o leva para a base
      expect(layoutBlocks({ ...o, manual: { 1: 'b0' } }).byBlock[1].baseId).toBeNull()
      expect(proposalTargets(o).some((b) => b.id === 1)).toBe(false)
      expect(proposalTargets({ ...o, bases: [], zones: {} }).some((b) => b.id === 1)).toBe(false)
    }
  })
  test('o preflight não o dá por voo sem base, e conta-lhe a bateria', () => {
    for (const bases of [[], NEAR]) {
      for (const { items } of both({ bases }))
        expect(items.some((i) => i.code === 'block-no-base')).toBe(false)
      // a figura leva mais de 4 minutos
      for (const { items } of both({ bases, usefulMin: 4 }))
        expect(items.some((i) => i.code === 'mag-cal-battery' && i.params.id === 1)).toBe(true)
    }
  })
  test('sem relevo no ponto é um bloqueio, como o de uma base sem relevo', () => {
    for (const bases of [[], NEAR]) {
      for (const { items, layout } of both({ relief: true, bases, noTerrainAt: AT })) {
        expect(layout.byBlock[1].baseNoTerrain).toBe(true)
        expect(find(items, 'mag-cal-no-terrain')).toMatchObject({ level: 'block' })
      }
      for (const { items } of both({ relief: true, bases }))
        expect(find(items, 'mag-cal-no-terrain')).toBeUndefined()
    }
  })
  test('os trânsitos e as zonas a não sobrevoar partem do ponto; as bacias não o vêem', () => {
    for (const bases of [[], NEAR]) {
      for (const { m, layout, bases: marked } of both({ relief: true, bases })) {
        const blockRefs = blockReferences(m.blocks, layout)
        const reference = { elev: blockRefs.common ?? m.terrainResult.refElev, source: 'x' }
        const blocks = m.terrainResult.blocks3
        const view3d = activeRoute({
          missionMode: 'area',
          planOk: m.planOk,
          terrainResult: m.terrainResult,
          reference,
          blockRefs,
          blocks: m.blocks,
          altitude: 50,
        })
        const legs = transitLegs({
          view3d,
          perBlock: true,
          blocks,
          baseLayout: layout,
          bases: marked,
          blockRefs,
        })
        expect(legs).toHaveLength(bases.length ? blocks.length : 1)
        expect(distanceM(legs[0].basePoint, P(AT))).toBeLessThan(0.1)
        expect(legs[0].refElev).toBeCloseTo(ground, 1)
        expect(legs[0].waypoints[0][2]).toBeCloseTo(blocks[0].waypoints[0][2], 6)
        const at = flightBasePoint({ blocks, layout, basePoint: marked[0]?.point ?? null })
        expect(distanceM(at(0), P(AT))).toBeLessThan(0.1)
        expect(at(1)).toEqual(marked[0]?.point ?? null)
        const jobs = viewshedJobs({
          blocks: m.blocks,
          layout,
          bases: marked,
          altitudeM: 50,
          terrainFollow: true,
        })
        expect(jobs.map((j) => j.blockId)).toEqual(
          bases.length ? m.blocks.slice(1).map((b) => b.id) : [],
        )
      }
    }
  })
  test('tem a sua ficha, a sua pasta e o primeiro lugar do dia', () => {
    const { m, layout, bases, zones } = fly({ cal: FAR, bases: NEAR, relief: true, params: POINT })
    const files = flightFiles({
      baseName: 'm',
      blockIds: m.blocks.map((b) => b.id),
      layout,
    })
    expect(files[0].file).toBe('m_CAL-1-cal.kmz')
    expect(selectFlights(files, { kind: 'base', baseId: 'b0' })).toHaveLength(m.blocks.length - 1)
    expect(flightFolder(files[0])).toBe('calibracao')
    expect(flightFolder(files[1])).toBe('base-A')
    const sheets = baseFieldSheets({
      rows: summarizeBases({ bases, zones, layout }),
      layout,
      blocks: m.blocks,
      files,
      vlosM: 500,
    })
    expect(sheets.map((s) => s.label)).toEqual(['CAL', 'A'])
    expect(sheets[0]).toMatchObject({ calibration: true, radiusM: null, reduced: false })
    expect(distanceM(sheets[0].point, P(FAR))).toBeLessThan(0.1)
    expect(sheets[0].flights.map((f) => f.flightLabel)).toEqual(['CAL-1'])
    expect(sheets[1].flights).toHaveLength(m.blocks.length - 1)
    const day = dayFlights(sheets, layout, m.blocks)
    expect(day.map((f) => f.order)).toEqual(m.blocks.map((_, i) => i + 1))
    expect(day[0].base.calibration).toBe(true)
    // os KML por base: o voo na sua pasta, com o ponto de onde descola
    const { entries } = blocksKmlByBase({
      missionName: 'm',
      blocks: m.blocks,
      layout,
      sheets,
      files,
    })
    const paths = entries.map((e) => e.path)
    expect(paths.some((p) => p.startsWith('sem-base/'))).toBe(false)
    expect(paths.filter((p) => p.startsWith('calibracao/'))).toHaveLength(2)
    const kml = buildBasesKML({ name: 'm', sheets, blocks: m.blocks, layout, files })
    expect(kml).toContain('Ponto de calibração')
    expect(kml).not.toContain('Base CAL')
  })
  test('sem a escolha, vale a regra da base, também junto das linhas (#268)', () => {
    const { m, layout } = fly({ cal: [300, 100], bases: NEAR, relief: true })
    expect(m.blocks[0].calibrationOnly).toBe(true)
    expect(layout.byBlock[1]).toMatchObject({ baseId: 'b0', flightLabel: 'A-1' })
    expect(layout.byBlock[1].refElev).toBe(layout.bases[0].zone.refElev)
    expect(layout.byBlock[1].takeoff).toBeUndefined()
  })
})

describe('um voo que só se vê inteiro com a zona da base reduzida', () => {
  // um voo de 850 m de comprimento, com a base ao centro: 425 m de raio
  const lines = [
    [P([-425, 0]), P([425, 0])],
    [P([425, 50]), P([-425, 50])],
  ]
  const block = { id: 1, lines, waypoints: lines.flat(), timeS: 600 }
  const bump = (h) => (lon, lat) => {
    const d = Math.hypot((lon + 8.42) * kx, (lat - 38.04) * ky)
    return d > 25 ? 100 - h : 100
  }
  const items = ({ h = 20, radiusM = null, vlosM = 500 } = {}) => {
    const bases = [{ id: 'a', label: 'A', point: P([0, 0]), radiusM }]
    const zones = computeZones(bases, { elevationAt: bump(h), radiusM: 100, maxReliefM: 10 })
    const layout = layoutBlocks({ blocks: [block], bases, zones, vlosM, speed: 10 })
    return preflightArea({
      plan: { lines, waypoints: lines.flat(), stats: {} },
      blocks: [block],
      baseLayout: layout,
      vlosM,
      speed: 10,
    })
  }
  test('avisa, com a zona a que se cabe e a pedida', () => {
    const i = find(items(), 'block-vlos-zone')
    expect(i).toMatchObject({
      level: 'warn',
      params: { flight: 'A-1', id: 1, base: 'A', vlos: 500, req: 100 },
    })
    expect(i.params.r).toBeLessThan(30)
    expect(find(items(), 'block-vlos')).toBeUndefined()
  })
  test('calado com a zona inteira, com a zona pedida pelo operador, ou com alcance de sobra', () => {
    const sight = (o) =>
      items(o)
        .filter((i) => i.code.startsWith('block-vlos'))
        .map((i) => i.code)
    // nem do centro do voo se vê inteiro com a zona pedida: é a divisão que se muda
    expect(sight({ h: 0 })).toEqual(['block-vlos-split'])
    expect(sight({ radiusM: 20 })).toEqual([])
    expect(sight({ vlosM: 540 })).toEqual([])
    expect(sight({ vlosM: 440 })).toEqual(['block-vlos-split'])
  })
})

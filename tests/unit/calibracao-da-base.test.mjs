/**
 * O voo de calibração com bases marcadas (#268): é um voo à parte que descola da base
 * mais próxima da figura e volta a ela, com as alturas a contar da zona dela; os outros
 * são os da missão sem a figura. O operador pode escolher descolar do ponto de
 * calibração. O ficheiro avulso é esse mesmo voo.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import DICT from '../../src/i18n.jsx'
import { exportSafely } from '../../src/app/runExport.js'
import { useAreaMission } from '../../src/hooks/useAreaMission.js'
import { computeZones, layoutBlocks, summarizeBases } from '../../src/mission/baseLayout.js'
import { calibrationBase, calibrationReachM } from '../../src/mission/calibrationFlight.js'
import { baseFieldSheets } from '../../src/mission/fieldSheet.js'
import { flightFiles, flightFolder } from '../../src/mission/flightFiles.js'
import { magnetometerInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { PREFLIGHT_ACTIONS } from '../../src/mission/preflightActions.js'
import { normalizeProject } from '../../src/mission/project.js'
import { blockWorstTransitM } from '../../src/mission/takeoffZones.js'
import { exportWPMLKmz } from '../../src/utils/exporters.js'
import { abrirSessao } from '../lib/sessao.mjs'

vi.mock('../../src/utils/exporters.js', async (original) => ({
  ...(await original()),
  exportWPMLKmz: vi.fn(async () => {}),
}))

const kx = 111320 * Math.cos((38.04 * Math.PI) / 180)
const ky = 110950
const P = ([x, y]) => [-8.42 + x / kx, 38.04 + y / ky]
const M = ([lon, lat]) => [(lon + 8.42) * kx, (lat - 38.04) * ky]
const RING = [
  [0, 0],
  [600, 0],
  [600, 900],
  [0, 900],
].map(P)
/** Sobe 0,1 m por metro para leste: cada sítio tem a sua cota. */
const slope = (x) => 200 + 0.1 * x
const relief = (ground = slope) => ({
  bbox: [-9, 37.5, -8, 38.5],
  resolutionM: 10,
  verticalDatum: {},
  elevationAt: (lon, lat) => ground(...M([lon, lat])),
})
const AT = [300, 200]
const [WEST, EAST] = [
  [-150, 200],
  [900, 700],
]

const project = ({ mode = 'blocks', bases = [WEST], cal = AT, follow = true, params, ...o }) => ({
  app: 'dji-mission-planner',
  version: 2,
  drone: { aircraftId: 'M400', payloadId: 'R3' },
  ring: RING,
  params: {
    altitude: 30,
    manualSpacing: 50,
    speed: 10,
    angle: 0,
    magCalibration: Boolean(cal),
    ...(cal
      ? {
          magCalPlaced: true,
          magCalLon: P(cal)[0],
          magCalLat: P(cal)[1],
          magCalSideM: 100,
          magCalHeightM: 60,
        }
      : {}),
    ...params,
  },
  split: { mode, maxAreaHa: 20, tileSize: 300 },
  bases: bases.map((p, i) => ({ id: `b${i}`, label: 'ABC'[i], point: P(p) })),
  terrainFollow: { enabled: follow, tolerance: 2 },
  ...o,
})

function fly({ vlosM = 1000, terrain = relief(), manual = {}, ...o }) {
  const p = normalizeProject(project(o))
  const zones = computeZones(p.bases, { elevationAt: terrain.elevationAt, maxReliefM: 5 })
  const m = planMissionFromProject(p, { vlosM, zoneRadiusM: 100, terrain, zones })
  const layout = layoutBlocks({
    blocks: m.blocks,
    bases: p.bases,
    zones,
    zoneRadiusM: 100,
    vlosM,
    speed: m.speed,
    manual,
    elevationAt: terrain.elevationAt,
  })
  const items = preflightArea({
    plan: m.planOk,
    blocks: m.blocks,
    baseLayout: p.bases.length ? layout : null,
    layout,
    vlosM,
    zoneRadiusM: 100,
    batteryMin: m.usefulMin ?? 35,
    speed: m.speed,
    terrainResult: m.terrainResult,
    magnetometer: magnetometerInput({
      sensorType: 'magnetometer',
      params: m.params,
      speed: m.speed,
      spacingM: 50,
      plan: m.planOk,
      blocks: m.blocks,
      terrainResult: m.terrainResult,
      toleranceM: 2,
      ring: RING,
    }),
  })
  return { m, layout, items, bases: p.bases, zones }
}
const find = (items, code) => items.find((i) => i.code === code)
const survey = (m) =>
  m.blocks.filter((b) => !b.calibrationOnly).map(({ id: _id, ...b }) => ({ ...b }))
const SPLITS = ['none', 'blocks', 'lines', 'area']

describe('com uma base marcada, a calibração é um voo à parte', () => {
  test.each(SPLITS)('«%s»: o primeiro voo leva a figura e mais nada', (mode) => {
    const { m, layout } = fly({ mode })
    expect(m.blocks.map((b) => Boolean(b.calibrationOnly))).toEqual(m.blocks.map((_, i) => i === 0))
    expect(m.blocks.length).toBeGreaterThan(1)
    expect(layout.byBlock[m.blocks[0].id]).toMatchObject({ baseId: 'b0', flightLabel: 'A-1' })
    expect(layout.byBlock[m.blocks[0].id].takeoff).toBeUndefined()
  })
  test.each(
    SPLITS.slice(1).flatMap((mode) => [
      [mode, false],
      [mode, true],
    ]),
  )(
    '«%s», sentido contrário %s: os outros são os da missão sem a figura',
    (mode, magReciprocal) => {
      const params = { magReciprocal, magOverlapLines: 1 }
      const [withFigure, plain] = [fly({ mode, params }), fly({ mode, params, cal: null })]
      expect(withFigure.m.blocks).toHaveLength(plain.m.blocks.length + 1)
      const shape = (m) =>
        survey(m).map((b) => ({ lines: b.lines, waypoints: b.waypoints, timeS: b.timeS }))
      expect(shape(withFigure.m)).toEqual(shape(plain.m))
      // e com o relevo: os mesmos pontos, com as mesmas alturas
      expect(withFigure.m.terrainResult.blocks3.slice(1).map((b) => b.waypoints)).toEqual(
        plain.m.terrainResult.blocks3.map((b) => b.waypoints),
      )
    },
  )
  test('sem bases fica como era: a figura vai com as linhas', () => {
    for (const mode of ['blocks', 'lines', 'area']) {
      const { m } = fly({ mode, bases: [] })
      expect(m.blocks[0].calibration).toBe(true)
      expect(m.blocks[0].calibrationOnly).toBeUndefined()
    }
    expect(fly({ mode: 'none', bases: [] }).m.blocks).toBeNull()
  })
})

describe('de que chão contam as alturas', () => {
  /** A altura sobre o chão verdadeiro de cada ponto do ficheiro, se se descolar a `ground`. */
  const agl = (waypoints, ground) =>
    waypoints.map(([lon, lat, h]) => h + ground - slope(...M([lon, lat])))
  test.each(SPLITS)('«%s»: da zona da base; ou do ponto, por escolha', (mode) => {
    const base = fly({ mode })
    const [cal] = base.m.terrainResult.blocks3
    const { refElev } = base.zones.b0
    expect(cal.refElev).toBe(refElev)
    expect(base.layout.byBlock[cal.id].refElev).toBe(refElev)
    expect(Math.max(...agl(cal.waypoints, refElev))).toBeLessThanOrEqual(60.2)
    expect(Math.min(...agl(cal.waypoints, refElev))).toBeGreaterThan(50)

    const point = fly({ mode, params: { magCalFromPoint: true } })
    const [own] = point.m.terrainResult.blocks3
    const ground = slope(AT[0])
    expect(Math.abs(refElev - ground)).toBeGreaterThan(20)
    expect(own.refElev).toBeCloseTo(ground, 1)
    expect(Math.max(...agl(own.waypoints, ground))).toBeLessThanOrEqual(60.2)
    expect(Math.min(...agl(own.waypoints, ground))).toBeGreaterThan(50)
    // os outros voos não mudam com a escolha
    expect(survey(point.m)).toEqual(survey(base.m))
    expect(point.m.terrainResult.blocks3.slice(1)).toEqual(base.m.terrainResult.blocks3.slice(1))
    expect(point.layout.byBlock[own.id]).toMatchObject({ baseId: null, flightLabel: 'CAL-1' })
  })
})

describe('a base do voo de calibração', () => {
  test('é a mais próxima da figura, e a atribuição à mão não a muda', () => {
    for (const [cal, id, label] of [
      [AT, 'b0', 'A-1'],
      [[700, 700], 'b1', 'B-1'],
    ]) {
      for (const manual of [{}, { 1: 'b0' }, { 1: 'b1' }]) {
        const { m, layout } = fly({ cal, bases: [WEST, EAST], manual })
        expect(m.blocks[0].calibrationOnly).toBe(true)
        expect(layout.byBlock[1]).toMatchObject({ baseId: id, flightLabel: label })
      }
    }
    expect(calibrationBase([], [], 500)).toBeNull()
  })
  test('a ida e a volta contam no tempo, do pior ponto da zona', () => {
    const { m, layout, zones } = fly({})
    const [cal] = m.blocks
    const want =
      blockWorstTransitM(
        { point: P(WEST), radiusM: zones.b0.radiusM },
        cal.waypoints[0],
        cal.waypoints.at(-1),
      ) / 10
    expect(want).toBeGreaterThan(60)
    expect(layout.byBlock[1].transitS).toBeCloseTo(want, 6)
  })
  test('está na ficha e na pasta da base; o de descolar do ponto tem as suas', () => {
    const files = ({ m, layout }) =>
      flightFiles({ baseName: 'm', blockIds: m.blocks.map((b) => b.id), layout })
    const sheets = (f) =>
      baseFieldSheets({
        rows: summarizeBases({ bases: f.bases, zones: f.zones, layout: f.layout }),
        layout: f.layout,
        blocks: f.m.blocks,
        files: files(f),
        vlosM: 1000,
      })
    const base = fly({})
    expect(files(base)[0].file).toBe('m_A-1-cal.kmz')
    expect(flightFolder(files(base)[0])).toBe('base-A')
    expect(sheets(base).map((s) => s.label)).toEqual(['A'])
    expect(sheets(base)[0].flights[0]).toMatchObject({ flightLabel: 'A-1', calibrationOnly: true })
    const point = fly({ params: { magCalFromPoint: true } })
    expect(files(point)[0].file).toBe('m_CAL-1-cal.kmz')
    expect(flightFolder(files(point)[0])).toBe('calibracao')
    expect(sheets(point).map((s) => s.label)).toEqual(['CAL', 'A'])
  })
})

describe('o alcance visual, da base', () => {
  const FAR = [-1400, 200]
  test('com a figura à vista, uma nota com a base e a distância', () => {
    const { items, layout } = fly({})
    expect(find(items, 'mag-cal-from-base')).toEqual({
      level: 'info',
      code: 'mag-cal-from-base',
      params: { base: 'A', m: Math.round(layout.byBlock[1].worstVlosM) },
    })
    expect(find(items, 'mag-cal-apart')).toMatchObject({ level: 'info' })
    expect(find(items, 'mag-cal-base-vlos')).toBeUndefined()
  })
  test.each(['none', 'blocks', 'lines'])(
    '«%s»: fora do alcance, um aviso com a acção de descolar do ponto',
    (mode) => {
      const out = fly({ mode, cal: FAR, vlosM: 800 })
      const warn = find(out.items, 'mag-cal-base-vlos')
      expect(warn).toEqual({
        level: 'warn',
        code: 'mag-cal-base-vlos',
        params: { base: 'A', m: Math.round(out.layout.byBlock[1].worstVlosM), vlos: 800 },
      })
      expect(warn.params.m).toBeGreaterThan(800)
      // um só aviso para o mesmo problema
      expect(out.items.some((i) => i.code === 'block-vlos' && i.params.id === 1)).toBe(false)
      const actions = JSON.stringify(PREFLIGHT_ACTIONS[warn.code])
      expect(actions).toContain('calibration-from-point')
      // com a escolha, vê-se do ponto e o aviso sai
      const point = fly({ mode, cal: FAR, vlosM: 800, params: { magCalFromPoint: true } })
      expect(find(point.items, 'mag-cal-base-vlos')).toBeUndefined()
      expect(find(point.items, 'mag-cal-stand')).toMatchObject({ level: 'info' })
    },
  )
  test('se nem do ponto se vê inteira, o remédio não é descolar de lá', () => {
    const { m, items } = fly({ cal: FAR, vlosM: 90 })
    expect(calibrationReachM(m.blocks[0])).toBeGreaterThan(90)
    expect(find(items, 'mag-cal-vlos')).toMatchObject({ level: 'warn' })
    expect(find(items, 'mag-cal-base-vlos')).toBeUndefined()
  })
})

describe('a escolha no projecto', () => {
  test('um projecto antigo abre a descolar da base; a escolha grava-se e reabre', () => {
    const old = project({})
    expect('magCalFromPoint' in old.params).toBe(false)
    const planned = (p) =>
      planMissionFromProject(normalizeProject(p), { vlosM: 1000, zoneRadiusM: 100, terrain: null })
    expect(planned(old).blocks[0].fromPoint).toBeUndefined()
    const chosen = project({ params: { magCalFromPoint: true } })
    expect(normalizeProject(chosen).params.magCalFromPoint).toBe(true)
    expect(planned(chosen).blocks[0].fromPoint).toBe(true)
  })
})

describe('o ficheiro avulso é o voo do plano', () => {
  let error = null
  const useExport = ({ hw, areaParams, geom, basesState, terrainState }) =>
    useAreaMission({
      geom,
      basesState,
      hw,
      areaParams,
      terrainState,
      missionName: 'serra',
      runExport: (fn) => exportSafely({ fn, setExportError: (e) => (error = e) }),
    })
  let s
  beforeEach(async () => {
    error = null
    s = await abrirSessao({ useExtra: useExport })
  })
  afterEach(() => s.fechar())

  async function open({ terrain = relief(), ...o }) {
    await s.abrir(project(o))
    await s.setTerrain(terrain)
    return s.extra
  }
  async function exported() {
    exportWPMLKmz.mockClear()
    await s.act(() => s.extra.exportCalibration())
    return exportWPMLKmz.mock.calls[0]?.[0] ?? null
  }
  /** O preflight do painel, só com o que diz respeito ao ficheiro avulso. */
  const fileItems = (
    area,
    { vlosM = 1000, batteryMin = 35, applied = area.calibrationIn !== 'out' } = {},
  ) =>
    preflightArea({
      plan: area.planOk,
      blocks: area.blocks,
      terrainFollow: { enabled: true },
      terrainCovers: true,
      terrainResult: area.terrainResult,
      layout: area.baseLayout,
      baseLayout: area.baseLayout,
      vlosM,
      batteryMin,
      speed: 10,
      calibrationFile: area.calibrationFile,
      magnetometer: { calibration: { on: true, applied } },
    }).filter((i) => i.code.startsWith('mag-cal-'))

  test.each([false, true])('os mesmos pontos e alturas; do ponto: %s', async (magCalFromPoint) => {
    const params = { magCalFromPoint }
    const area = await open({ params, bases: [WEST, EAST] })
    const plan = area.terrainResult.blocks3[0]
    expect(area.blocks[0].calibrationOnly).toBe(true)
    const own = await exported()
    expect(own.waypoints).toEqual(plan.waypoints)
    expect(area.calibrationFrom?.label ?? null).toBe(magCalFromPoint ? null : 'A')
    // nas células a figura também é um voo do plano, e o ficheiro é o mesmo
    for (const mode of ['battery', 'tiles']) {
      const other = await open({ mode, params, bases: [WEST, EAST] })
      expect(other.blocks.filter((b) => b.calibrationOnly)).toHaveLength(1)
      expect(other.calibrationIn).toBe('apart')
      expect(other.terrainResult.blocks3[0].waypoints).toEqual(own.waypoints)
      expect((await exported()).waypoints).toEqual(own.waypoints)
      expect(other.calibrationFile.transitS > 0).toBe(true)
    }
    expect(error).toBeNull()
  })

  test.each(['battery', 'tiles'])('«%s»: a mesma regra do alcance e da bateria', async (mode) => {
    const near = await open({ mode })
    expect(fileItems(near).map((i) => i.code)).toEqual(['mag-cal-from-base'])
    expect(fileItems(near, { batteryMin: 2 }).map((i) => i.code)).toContain('mag-cal-battery')
    const far = await open({ mode, cal: [-1400, 200] })
    expect(find(fileItems(far, { vlosM: 800 }), 'mag-cal-base-vlos')).toMatchObject({
      level: 'warn',
      params: { base: 'A', vlos: 800 },
    })
    const point = await open({ mode, cal: [-1400, 200], params: { magCalFromPoint: true } })
    expect(fileItems(point, { vlosM: 800 }).map((i) => i.code)).toEqual(['mag-cal-stand'])
  })

  test.each([
    [
      'a base sem relevo',
      (x) => (x < -40 ? null : 200),
      'calibration-base-no-terrain',
      'mag-cal-file-base',
    ],
    [
      'um buraco no caminho',
      (x, y) => (x > 60 && x < 130 && y > 0 && y < 400 ? null : 200),
      'calibration-transit-no-terrain',
      'mag-cal-file-transit-holes',
    ],
    [
      'um monte no caminho',
      (x) => (x > 60 && x < 130 ? 400 : 200),
      'calibration-transit-collision',
      'mag-cal-file-transit',
    ],
  ])('com %s não se exporta, e diz-se porquê; do ponto sim', async (_, ground, code, item) => {
    const terrain = relief(ground)
    const area = await open({ mode: 'battery', terrain })
    expect(await exported()).toBeNull()
    expect(error?.code).toBe(code)
    expect(DICT[`export.err.${code}`].pt).toContain('Descole do ponto de calibração')
    // (o que o ficheiro avulso diz de si, onde a figura não vai na missão)
    const found = find(fileItems(area, { applied: false }), item)
    expect(found).toMatchObject({ level: 'warn', params: { base: 'A' } })
    expect(JSON.stringify(PREFLIGHT_ACTIONS[found.code])).toContain('calibration-from-point')
    error = null
    await open({ mode: 'battery', terrain, params: { magCalFromPoint: true } })
    expect(await exported()).not.toBeNull()
    expect(error).toBeNull()
  })

  test('o painel grava a escolha', async () => {
    await open({ params: { magCalFromPoint: true } })
    expect(s.gravado().params.magCalFromPoint).toBe(true)
    // abrir um projecto sem o campo não a deixa ficar
    await open({})
    expect(s.gravado().params.magCalFromPoint).toBe(false)
  })
})

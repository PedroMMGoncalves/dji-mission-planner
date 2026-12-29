/**
 * O ficheiro avulso de calibração verificado (#261) e a figura no corte dos voos
 * (#264): sem relevo debaixo de parte da figura, ou com ela dentro de uma zona a não
 * sobrevoar, o ficheiro não sai; em «Bateria» e «Quadrícula», onde a figura não
 * entra no plano, o preflight di-lo; o alcance visual mede-se na rota que se
 * exporta, com o contorno das zonas; e a figura que não cabe na bateria com as
 * linhas voa sozinha. Os hooks verdadeiros, sem browser.
 *
 * O que NÃO se verifica: a descarga do relevo global (só a caixa que se pede).
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import DICT from '../../src/i18n.jsx'
import { exportSafely } from '../../src/app/runExport.js'
import { useActiveRoute } from '../../src/hooks/useActiveRoute.js'
import { useAreaMission } from '../../src/hooks/useAreaMission.js'
import { layoutBlocks, withFlownSight } from '../../src/mission/baseLayout.js'
import { splitOutOfSight } from '../../src/mission/cellSight.js'
import { magnetometerInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { lineTable, reciprocalState } from '../../src/mission/magnetometer.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { flownRoutes } from '../../src/mission/reliefTimes.js'
import { enclosingRadius } from '../../src/mission/takeoffZones.js'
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
const rect = (w, h, x = 0, y = 0) =>
  [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ].map(P)
/** Um relevo em metros; `ground` devolve null onde não há dados. */
const relief = (ground) => ({
  bbox: [-9, 37.5, -8, 38.5],
  resolutionM: 10,
  verticalDatum: {},
  elevationAt: (lon, lat) => ground(...M([lon, lat])),
})
/** O caso do #261: encosta de 30 % e um MDT que acaba 70 m para lá da área. */
const slope = (x) => 100 + 0.3 * Math.max(0, x - 400)
const CROPPED = relief((x) => (x > 670 ? null : slope(x)))
const FLAT = relief(() => 100)
const calAt = (p, sideM, heightM = 30) => ({
  magCalibration: true,
  magCalPlaced: true,
  magCalLon: P(p)[0],
  magCalLat: P(p)[1],
  magCalSideM: sideM,
  magCalHeightM: heightM,
})
const MAG = { aircraftId: 'M400', payloadId: 'R3' }

let error = null
let boxes = []
const useApp = (app) => {
  const { hw, areaParams, geom, basesState, terrainState } = app
  const area = useAreaMission({
    geom,
    basesState,
    hw,
    areaParams,
    terrainState,
    missionName: 'serra',
    runExport: (fn) => exportSafely({ fn, setExportError: (e) => (error = e) }),
  })
  useActiveRoute({
    hw,
    basesState,
    areaParams,
    corridor: { corridorFlight: { altitude: 60 }, corridorConfig: {} },
    orbit: { orbitConfig: {} },
    face: { faceConfig: {} },
    terrainState,
    corridorOnTerrain: {},
    area,
    circular: {},
    missionMode: 'area',
    setRouteBox: (f) => boxes.push(f({ mode: null, box: null })),
  })
  return area
}

let s
beforeEach(async () => {
  error = null
  boxes = []
  exportWPMLKmz.mockClear()
  s = await abrirSessao({ useExtra: useApp })
})
afterEach(() => s.fechar())

async function open({
  terrain = FLAT,
  mode,
  side = 150,
  cal = [300, 300],
  holes = [],
  noFly = [],
}) {
  await s.abrir({
    app: 'dji-mission-planner',
    version: 2,
    drone: MAG,
    ring: rect(600, 600),
    holes,
    params: { altitude: 30, manualSpacing: 50, angle: 0, ...calAt(cal, side) },
    // (em «Bateria», os quadrados com que fica um projecto com voos feitos: sem eles
    // a figura vai nas linhas, como em «Blocos»)
    split: { mode, tileSize: 300, noFlyZones: noFly, mosaic: 4, keptCells: true },
    terrainFollow: { enabled: true, tolerance: 2 },
  })
  await s.setTerrain(terrain)
  await s.act(() => s.extra.exportCalibration())
  return s.extra
}
/** O preflight do painel, só com o que diz respeito à figura. */
function figureItems(area, vlosM = 500) {
  return preflightArea({
    plan: area.planOk,
    blocks: area.blocks,
    terrainFollow: { enabled: true },
    terrainCovers: true,
    terrainResult: area.terrainResult,
    layout: area.baseLayout,
    vlosM,
    calibrationFile: area.calibrationFile,
    magnetometer: magnetometerInput({
      sensorType: 'magnetometer',
      params: s.params,
      speed: 10,
      spacingM: 50,
      plan: area.planOk,
      blocks: area.blocks,
      terrainResult: area.terrainResult,
      toleranceM: 2,
      ring: rect(600, 600),
    }),
  }).filter((i) => /^mag-cal-(file|vlos)/.test(i.code))
}
const codes = (items) => items.map((i) => `${i.level}:${i.code}`)

describe('sem relevo debaixo de parte da figura (#261)', () => {
  test.each(['battery', 'tiles', 'lines', 'blocks'])(
    'divisão %s: o ficheiro avulso não sai',
    async (mode) => {
      const area = await open({ terrain: CROPPED, mode, cal: [550, 300] })
      expect(exportWPMLKmz).not.toHaveBeenCalled()
      expect(error.code).toBe('calibration-figure-no-terrain')
      const said = DICT[`export.err.${error.code}`]
      expect(said.pt).toContain('relevo')
      expect(said.en).toContain('elevation data')
      // onde a figura não está no plano, só este aviso o diz; onde está, terrain-holes
      const cells = mode === 'battery' || mode === 'tiles'
      expect(codes(figureItems(area))).toEqual(cells ? ['warn:mag-cal-file-terrain'] : [])
      if (cells) {
        const { params } = figureItems(area)[0]
        expect(params.n).toBeGreaterThan(0)
        expect(params.total).toBeGreaterThan(params.n)
        expect(M([Number(params.lon), Number(params.lat)])[0]).toBeGreaterThan(665)
      }
    },
  )

  test('sem cota no próprio ponto, o erro é o do ponto, e o preflight di-lo', async () => {
    const hole = relief((x, y) => (Math.hypot(x - 300, y - 300) < 5 ? null : 100))
    const area = await open({ terrain: hole, mode: 'battery' })
    expect(error.code).toBe('calibration-no-terrain')
    expect(codes(figureItems(area))).toEqual(['warn:mag-cal-file-point'])
  })

  test('com relevo em toda a figura sai, e não há avisos', async () => {
    const area = await open({ mode: 'battery' })
    expect(error).toBeNull()
    expect(exportWPMLKmz).toHaveBeenCalledTimes(1)
    expect(figureItems(area)).toEqual([])
  })

  test.each(['battery', 'lines'])(
    'a caixa do relevo a carregar inclui a figura (%s)',
    async (mode) => {
      await open({ mode, cal: [900, 300] })
      const { box } = boxes.at(-1)
      // dois quadrados de 150 m para cada lado do ponto
      expect(M([box[2], box[3]])[0]).toBeGreaterThan(1040)
    },
  )
})

describe('as zonas, a folga e o alcance da figura fora do plano (#261)', () => {
  const ZONE = [rect(140, 150, 380, 250)]

  test.each(['battery', 'tiles', 'lines'])(
    'divisão %s: uma figura que atravessa uma zona a não sobrevoar não sai',
    async (mode) => {
      const area = await open({ mode, holes: ZONE, noFly: [0] })
      expect(exportWPMLKmz).not.toHaveBeenCalled()
      expect(error.code).toBe('calibration-nofly')
      expect(DICT['export.err.calibration-nofly'].en).toContain('no-overflight')
      expect(codes(figureItems(area))).toEqual(mode === 'lines' ? [] : ['warn:mag-cal-file-nofly'])
    },
  )

  test('perto da zona, sem a atravessar: sai, com aviso', async () => {
    const area = await open({ mode: 'battery', holes: [rect(60, 60, 455, 270)], noFly: [0] })
    expect(error).toBeNull()
    expect(exportWPMLKmz).toHaveBeenCalledTimes(1)
    const items = figureItems(area)
    expect(codes(items)).toEqual(['warn:mag-cal-file-near'])
    expect(items[0].params.m).toBeLessThan(items[0].params.margin)
  })

  test('uma figura maior do que o alcance tem o aviso de sempre', async () => {
    const area = await open({ mode: 'battery', side: 600 })
    expect(codes(figureItems(area))).toEqual(['warn:mag-cal-vlos'])
    expect(codes(figureItems(area, 1000))).toEqual([])
  })

  test('a folga ao solo: aviso abaixo de 15 m, e um ficheiro que entra no chão não sai', () => {
    const with_ = (clearance, err = null) =>
      preflightArea({
        plan: { lines: [], waypoints: [P([0, 0]), P([1, 1])], stats: {} },
        calibrationFile: { error: err, clearance, reachM: 100 },
        magnetometer: {
          altitudeM: 50,
          spacingM: 50,
          overshootM: 20,
          calibration: { on: true, placed: true, applied: false },
        },
      })
        .filter((i) => i.code.startsWith('mag-cal-file'))
        .map((i) => [i.code, i.params.m])
    expect(with_({ minM: 14.9 })).toEqual([['mag-cal-file-low', 14.9]])
    expect(with_({ minM: 15 })).toEqual([])
    expect(with_({ minM: -3 }, 'calibration-collision')).toEqual([['mag-cal-file-collision', 3]])
    expect(DICT['export.err.calibration-collision'].pt).toBeTruthy()
  })
})

/** Uma missão pelo motor, com o tempo de cada voo como o preflight o conta (min). */
function fly({ ring, holes = [], noFly = [], bases = [], params, mode, vlosM, usefulMin, ground }) {
  const terrain = relief(ground)
  const marked = bases.map((p, i) => ({ id: `b${i}`, label: 'ABC'[i], point: P(p), radiusM: null }))
  const m = planMissionFromProject(
    {
      drone: MAG,
      ring,
      holes,
      params: { altitude: 30, manualSpacing: 50, speed: 10, ...params },
      battery: { usefulMin },
      split: { mode, noFlyZones: noFly },
      bases: marked,
      terrainFollow: { enabled: true, tolerance: 5 },
    },
    { vlosM, terrain },
  )
  const layout = layoutBlocks({
    blocks: m.blocks,
    bases: marked,
    vlosM,
    speed: m.speed,
    elevationAt: terrain.elevationAt,
  })
  const minutes = m.blocks.map(
    (b) => (b.timeS + layout.byBlock[b.id].transitS + (b.overheadS ?? 0)) / 60,
  )
  return { m, layout, minutes }
}

describe('o alcance visual mede-se na rota que se exporta (#264)', () => {
  const thin = (bases) =>
    fly({
      ring: rect(400, 60),
      holes: [rect(118.33, 38.36, 177, 16.96)],
      noFly: [0],
      bases,
      params: { angle: 20, magControlEvery: 10, ...calAt([200, 30], 40, 120) },
      mode: 'lines',
      vlosM: 250,
      usefulMin: 12,
      ground: (x, y) => 200 + 0.08 * x + 0.03 * y,
    })
  const sight = ({ m, layout }, bases) =>
    preflightArea({
      plan: m.planOk,
      blocks: m.blocks,
      terrainFollow: { enabled: true },
      terrainCovers: true,
      terrainResult: m.terrainResult,
      baseLayout: bases ? layout : null,
      layout,
      vlosM: 250,
      zoneRadiusM: 100,
    }).filter((i) => /vlos/.test(i.code))

  test('sem bases: o contorno de uma zona conta, no preflight e no cartão', () => {
    const run = thin([])
    const { m } = run
    expect(enclosingRadius(m.blocks[0].waypoints)).toBeLessThan(150)
    const flown = flownRoutes(m.blocks, m.terrainResult)
    const r = enclosingRadius(flown[0].waypoints)
    expect(r).toBeGreaterThan(155)
    const items = sight(run)
    expect(codes(items)).toEqual(['warn:vlos-no-base'])
    expect(items[0].params.m).toBe(Math.round(r))
    const o = { vlosM: 250, zoneRadiusM: 100, mode: 'lines' }
    expect(splitOutOfSight(m.blocks, o)).toBeNull()
    expect(splitOutOfSight(flown, o).worstM).toBeCloseTo(r, 6)
  })

  test('sem divisão: a rota única com o relevo', () => {
    const { m, layout } = thin([])
    const items = sight({ m: { ...m, blocks: null }, layout })
    expect(codes(items)).toEqual(['warn:vlos-no-base'])
    expect(items[0].params.m).toBe(Math.round(enclosingRadius(m.terrainResult.waypoints)))
  })

  test('com bases: a distância à base conta o contorno, e a base não muda', () => {
    const { m, layout } = thin([[0, 100]])
    const flown = flownRoutes(m.blocks, m.terrainResult)
    const seen = withFlownSight(layout, flown, 250)
    const [a, b] = [layout.byBlock[1], seen.byBlock[1]]
    expect(b.worstVlosM).toBeGreaterThan(a.worstVlosM + 50)
    // a ida e a volta contornam a zona dentro da rota (#279): fora dela voa-se menos
    const { transitM, transitS } = flown[0].transit
    expect(transitM).toBeLessThan(a.transitM)
    const sight = {
      worstVlosM: b.worstVlosM,
      withinVlos: b.worstVlosM <= 250,
      detourOnly: b.detourOnly,
    }
    expect(b).toEqual({ ...a, ...sight, transitM, transitS })
    // sem nada a corrigir, a mesma disposição
    expect(withFlownSight(layout, m.blocks, 250)).toBe(layout)
    expect(withFlownSight(null, m.blocks, 250)).toBeNull()
  })

  test('sem seguimento de terreno, os voos são os do plano', () => {
    const { m } = thin([])
    expect(flownRoutes(m.blocks, null)).toBe(m.blocks)
    expect(flownRoutes(m.blocks, { error: 'x' })).toBe(m.blocks)
    expect(flownRoutes(null, m.terrainResult)).toBeNull()
  })
})

describe('a figura que não cabe na bateria com as linhas (#264)', () => {
  const hills = (x, y) => 300 + 30 * Math.sin(x / 150) * Math.cos(y / 200)
  const surveyed = (m) => {
    const flown = new Set(m.blocks.flatMap((b) => b.lines))
    const { lines, tieStartLine } = m.planOk
    return lines.slice(0, tieStartLine ?? lines.length).every((l) => flown.has(l))
  }

  test('com uma só linha sua, a linha passa ao voo seguinte', () => {
    const { m, minutes } = fly({
      ring: rect(1500, 1600),
      holes: [rect(447.6, 893.2, 684.8, 110)],
      noFly: [0],
      params: { angle: 45, magControlEvery: 10, magOverlapLines: 1, ...calAt([750, 800], 100, 20) },
      mode: 'lines',
      vlosM: 1000,
      usefulMin: 11.8,
      ground: hills,
    })
    expect(m.blocks[0].calibrationOnly).toBe(true)
    expect(m.blocks.filter((b) => b.calibration)).toHaveLength(1)
    expect(minutes[0]).toBeLessThan(11.8)
    expect(surveyed(m)).toBe(true)
  })

  test.each(['lines', 'blocks'])(
    'com linhas nos dois sentidos e pouca bateria, elas vão com as normais (%s)',
    (mode) => {
      const at = (usefulMin) =>
        fly({
          ring: rect(800, 900),
          params: {
            altitude: 50,
            manualSpacing: 100,
            angle: 137,
            magControlEvery: 10,
            magOverlapLines: 1,
            magReciprocal: true,
            ...calAt([0, 0], 150, 120),
          },
          mode,
          vlosM: 1000,
          usefulMin,
          ground: hills,
        })
      const state = ({ m }) =>
        reciprocalState(
          m.planOk,
          lineTable(m.planOk, { blocks: m.blocks, overshootM: m.params.overshoot }),
        )
      const low = at(12)
      expect(low.m.blocks[0].calibrationOnly).toBe(true)
      expect(Math.max(...low.minutes)).toBeLessThanOrEqual(12)
      expect(state(low)).toBeNull()
      expect(surveyed(low.m)).toBe(true)
      // com bateria que chegue, vão com a figura, como sempre
      const high = at(25)
      expect(high.m.blocks[0].calibrationOnly).toBeUndefined()
      expect(state(high)).toBeNull()
    },
  )
})

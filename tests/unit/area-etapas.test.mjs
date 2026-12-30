/**
 * As etapas da missão de área (src/mission/areaPipeline), que o painel e
 * planFromProject.js partilham (#219, #240): o que dá um relevo estragado, quando
 * o corte conta o relevo, e o que o preflight lê do plano, dos voos e do sensor.
 */
import { describe, expect, it } from 'vitest'
import {
  areaReliefRoute,
  areaReliefTimes,
  areaTerrainHeights,
} from '../../src/mission/areaPipeline/flights.js'
import {
  flightAtIndex,
  flightBasePoint,
  flightLabelsOf,
  lidarRangeInput,
  magnetometerInput,
  noFlyInput,
  pointCloudInput,
} from '../../src/mission/areaPipeline/preflightInput.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { terrainFollowOptions } from '../../src/mission/terrainFollow.js'
import { withSafeElevation } from '../../src/utils/terrain.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const P = (x, y) => [-8 + x / metersPerDegLon(38), 38 + y / M_PER_DEG_LAT]
const rect = (x, y, w, h) => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)]
const hills = { elevationAt: (lon, lat) => 100 + 20 * Math.sin(lon * 2000) + (lat - 38) * 1000 }
const broken = {
  elevationAt: () => {
    throw new Error('relevo estragado')
  },
}
const plan = (over = {}, opts = {}) =>
  planMissionFromProject(
    {
      ring: rect(0, 0, 500, 400),
      ...over,
      params: { altitude: 60, speed: 8, angle: 90, ...over.params },
    },
    opts,
  )
const mag = (params = {}, { terrain = null, ...over } = {}) =>
  plan(
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      ring: rect(0, 0, 900, 700),
      battery: { usefulMin: 25 },
      split: { mode: 'lines', by: 'battery' },
      terrainFollow: { enabled: Boolean(terrain), tolerance: 5 },
      ...over,
      params: { altitude: 50, manualSpacing: 50, speed: 10, ...params },
    },
    { terrain },
  )
const magInput = (m, over = {}) =>
  magnetometerInput({
    sensorType: m.sensor.type,
    params: m.params,
    speed: m.speed,
    spacingM: m.spacingM,
    plan: m.planOk,
    blocks: m.blocks,
    terrainResult: m.terrainResult,
    toleranceM: 5,
    ring: m.ring,
    ...over,
  })

describe('um relevo estragado', () => {
  const { planOk, sensor, params, spacingM, speed } = plan()
  const follow = terrainFollowOptions({
    sensorType: sensor.type,
    altitudeM: params.altitude,
    toleranceM: 5,
    spacingM,
    speed,
    maxDescentMS: null,
    linkVia: null,
  })
  const route = {
    on: true,
    splitMode: 'lines',
    active: null,
    terrain: broken,
    plan: planOk,
    follow,
    zones: {},
  }
  const heights = {
    on: true,
    terrain: broken,
    plan: planOk,
    blocks: null,
    follow,
    reference: { elev: 100 },
    blockRefs: null,
    reliefRoute: null,
  }

  it('dá sempre um código de erro, também com a leitura protegida do painel', () => {
    const failed = { error: 'terrain-failed', detail: 'relevo estragado' }
    for (const terrain of [broken, withSafeElevation(broken)]) {
      expect(areaReliefRoute({ ...route, terrain })).toBeNull()
      expect(areaTerrainHeights({ ...heights, terrain })).toEqual(failed)
      // sem cota de referência, é a leitura que falha e não a falta de dados
      expect(areaTerrainHeights({ ...heights, terrain, reference: null })).toEqual(failed)
    }
    const empty = { elevationAt: () => null }
    expect(areaTerrainHeights({ ...heights, terrain: empty, reference: null })).toEqual({
      error: 'ref-outside-terrain',
    })
  })

  it('a rota antes do corte é só das linhas e dos «Blocos»', () => {
    for (const splitMode of ['none', 'area', 'tiles', 'battery'])
      expect(areaReliefRoute({ ...route, terrain: hills, splitMode })).toBeNull()
    expect(areaReliefRoute({ ...route, terrain: hills })).not.toBeNull()
    expect(areaReliefRoute({ ...route, terrain: hills, on: false })).toBeNull()
    expect(areaTerrainHeights({ ...heights, on: false })).toBeNull()
  })

  it('o tempo de cada voo com o relevo mede-se, em qualquer sensor (#228, #240)', () => {
    const reliefRoute = areaReliefRoute({ ...route, terrain: hills, splitMode: 'blocks' })
    expect(reliefRoute).not.toBeNull()
    const times = { terrain: hills, plan: planOk, follow, reliefRoute, speed, lineChangeS: 41 }
    const flown = { lines: planOk.lines, waypoints: planOk.waypoints, timeS: 0 }
    for (const lineChangeS of [41, null])
      expect(areaReliefTimes({ ...times, lineChangeS })([flown])[0].timeS).toBeGreaterThan(0)
    // sem a rota do relevo não há o que medir
    expect(areaReliefTimes({ ...times, reliefRoute: null })).toBeNull()
  })
})

describe('o que o preflight lê', () => {
  const blocks = [
    { id: 1, waypoints: [P(0, 0), P(1, 0)] },
    { id: 2, waypoints: [] },
    { id: 3, waypoints: [P(2, 0), P(3, 0)] },
  ]
  const layout = {
    byBlock: { 1: { flightLabel: 'A-1', baseId: 'a' }, 3: { baseId: 'z' } },
    bases: [{ id: 'a', point: P(-10, 0) }],
  }

  it('o voo de cada ponto da rota, com o rótulo ou o número do bloco', () => {
    const labels = flightLabelsOf(layout)
    expect(labels).toEqual({ 1: 'A-1' })
    expect(flightLabelsOf(null)).toEqual({})
    const at = flightAtIndex({ breaks: [2] }, blocks, labels)
    expect([0, 1, 2, 3].map(at)).toEqual(['A-1', 'A-1', '3', '3'])
    expect(flightAtIndex({ breaks: [2, 4] }, blocks, labels)(5)).toBeNull()
    expect(flightAtIndex({ breaks: [] }, blocks, labels)).toBeNull()
    expect(flightAtIndex({ breaks: [2] }, null, labels)).toBeNull()
  })

  it('a base de cada voo, senão a de referência', () => {
    const at = flightBasePoint({ blocks, layout, basePoint: P(5, 5) })
    expect(at(0)).toEqual(P(-10, 0))
    expect(at(1)).toEqual(P(5, 5))
    expect(flightBasePoint({ blocks: null, layout: null, basePoint: null })(0)).toBeNull()
  })

  it('a nuvem de pontos: o que falta e o tempo da calibração', () => {
    const o = {
      ...{ altitudeM: 80, speed: 8, minSpeed: 1, frontOverlapPct: 70 },
      ...{ wpmlVersion: '1.0.6', t: (k) => k },
    }
    expect(pointCloudInput(null, o)).toBeNull()
    const pc = { missing: ['rate', 'photo'], imuCalibration: false, calibration: null }
    expect(pointCloudInput(pc, o)).toMatchObject({
      missing: ['cp.acq.rate', 'cp.acq.photo'],
      calibrationS: 0,
      wpmlVersion: '1.0.6',
      wpmlReference: null,
    })
  })

  it('a distância mínima é só do LiDAR', () => {
    expect(lidarRangeInput('lidar', { minRangeM: 30 }, 50)).toEqual({
      minRangeM: 30,
      altitudeM: 50,
    })
    expect(lidarRangeInput('lidar', {}, 50)).toBeNull()
    expect(lidarRangeInput('camera', { minRangeM: 30 }, 50)).toBeNull()
  })

  it('o levantamento do magnetómetro: linhas, corte, calibração e voos', () => {
    expect(magInput(plan())).toBeNull()
    const m = mag({ magCalibration: true, magCalPlaced: true, magCalLon: -8.01, magCalLat: 38 })
    const got = magInput(m)
    expect(got.surveyRows).toBeGreaterThan(5)
    expect(got.cutS).toBeCloseTo(got.overshootM / m.speed, 9)
    expect(got.flights).toBe(m.blocks?.length ?? 1)
    expect(got.shortLines).toBe(0)
    expect(got.crossingHeights).toBeNull()
    expect(got.calibration).toMatchObject({ on: true, placed: true, applied: true })
    // o ponto está a 0,01° a poente da área
    expect(got.calibration.distanceM).toBeCloseTo(0.01 * metersPerDegLon(38), -1)
    // sem plano não há linhas, mas o desenho lê-se na mesma
    expect(magInput(m, { plan: null, blocks: null, ring: null })).toMatchObject({
      surveyRows: null,
      surveyLines: 0,
      flights: 1,
      flightGroups: 1,
      calibration: { applied: false, distanceM: null },
    })
  })

  it('com o relevo, a altura das linhas e do controlo onde se cruzam', () => {
    const m = mag({ tieLine: true, magControlEvery: 5 }, { terrain: hills })
    expect(m.terrainResult.error).toBeUndefined()
    expect(magInput(m).crossingHeights).not.toBeNull()
    const single = mag({ tieLine: true }, { terrain: hills, split: { mode: 'none' } })
    expect(single.blocks).toBeNull()
    expect(magInput(single).crossingHeights).not.toBeNull()
  })

  it('as linhas curtas contam-se', () => {
    const m = mag({}, { ring: rect(0, 0, 900, 700) })
    const short = { ...m.planOk, lines: [[P(0, 0), P(3 * m.params.overshoot, 0)]], calLines: 0 }
    expect(magInput(m, { plan: short, blocks: null }).shortLines).toBe(1)
  })

  it('as zonas a não sobrevoar: o que a rota cruza, e em que voo', () => {
    const m = plan({
      holes: [rect(200, 150, 60, 60)],
      split: { noFlyZones: [0], noFlyMarginM: 10 },
    })
    const o = {
      isArea: false,
      waypoints: [P(0, 180), P(500, 180)],
      breaks: null,
      baseOf: () => null,
      sensor: m.sensor,
      overshootM: 0,
      flightOfIndex: () => 'A-1',
    }
    expect(noFlyInput(null, o)).toBeNull()
    expect(m.noFly.zones).toHaveLength(1)
    const crossed = noFlyInput(m.noFly, o)
    expect(crossed).toMatchObject({ checkOnly: true, zones: 1, flight: 'A-1' })
    expect(crossed.crossings).toBeGreaterThan(0)
    // a rota planeada contorna-a
    const flown = noFlyInput(m.noFly, { ...o, isArea: true, waypoints: m.planOk.waypoints })
    expect(flown).toMatchObject({ checkOnly: false, zones: 1 })
  })
})

/**
 * O painel (os hooks verdadeiros, sem browser) e o motor a partir de um projecto
 * (planFromProject) dão os mesmos voos, em cada divisão, com e sem relevo.
 */
import { describe, expect, test } from 'vitest'
import { abrirSessao } from '../lib/sessao.mjs'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject } from '../../src/mission/project.js'

const kx = 111320 * Math.cos((38.04 * Math.PI) / 180)
const ky = 110950
const P = ([x, y]) => [-8.42 + x / kx, 38.04 + y / ky]
const RING = [
  [0, 0],
  [1300, 0],
  [1500, 700],
  [600, 1100],
  [0, 800],
].map(P)
const HOLE = [
  [500, 300],
  [700, 300],
  [700, 450],
  [500, 450],
].map(P)
const CAMERA = { aircraftId: 'M3E', payloadId: 'M3E_WIDE' }
const MAG = { aircraftId: 'M400', payloadId: 'R3' }
const hills = {
  resolutionM: 30,
  verticalDatum: {},
  elevationAt: (lon, lat) =>
    200 + 30 * Math.sin((lon + 8.42) * 900) * Math.cos((lat - 38.04) * 900),
}
const CASES = [
  ['câmara', CAMERA, { altitude: 80, angle: 20 }, ['none', 'area', 'lines', 'tiles', 'battery']],
  [
    'câmara, foto por waypoint sem paragem',
    CAMERA,
    { altitude: 80, angle: 20, triggerMode: 'waypoint', tieLine: true, bufferPct: 10 },
    ['lines', 'tiles', 'battery'],
  ],
  [
    'câmara, paragem em cada foto',
    CAMERA,
    { altitude: 80, angle: 20, triggerMode: 'waypoint', waypointStops: 'all' },
    ['tiles', 'battery'],
  ],
  [
    'magnetómetro',
    MAG,
    { altitude: 50, manualSpacing: 50, angle: 20 },
    ['area', 'lines', 'blocks', 'battery'],
  ],
]
/** As coordenadas ao milímetro e os tempos à centésima. */
const flights = (blocks) =>
  (blocks ?? []).map((b) => ({
    id: b.id,
    lines: b.lines.length,
    time: Number(b.timeS.toFixed(2)),
    route: b.waypoints.map(([x, y]) => [x.toFixed(8), y.toFixed(8)].join()),
  }))

describe.each(CASES)('%s', (_, drone, params, modes) => {
  test.each(modes)(
    'divisão %s',
    async (mode) => {
      const s = await abrirSessao()
      try {
        for (const relief of [false, true]) {
          await s.abrir({
            app: 'dji-mission-planner',
            version: 2,
            drone,
            ring: RING,
            holes: [HOLE],
            params,
            split: { mode, tileSize: 400, maxAreaHa: 15, noFlyZones: [0] },
            bases: [{ id: 'a', label: 'A', point: P([-50, -50]) }],
            terrainFollow: { enabled: relief, tolerance: 5 },
          })
          await s.setTerrain(relief ? hills : null)
          const m = planMissionFromProject(normalizeProject(s.gravado()), {
            vlosM: s.hw.vlosM,
            zoneRadiusM: s.hw.equipment.zoneRadiusM,
            zoneMaxReliefM: s.hw.equipment.zoneMaxReliefM,
            terrain: relief ? hills : null,
          })
          expect(m.planOk.waypoints).toEqual(s.area.planOk.waypoints)
          expect(flights(m.blocks)).toEqual(flights(s.area.blocks))
          expect(m.tileSide).toBe(s.geom.tileSide)
          if (relief) expect(m.terrainResult.blocks3).toEqual(s.area.terrainResult.blocks3)
        }
      } finally {
        await s.fechar()
      }
    },
    60000,
  )
})

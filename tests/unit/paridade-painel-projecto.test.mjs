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

describe('a reserva de aterragem (split.reservePct)', () => {
  // um U numa só célula: as ligações por dentro fazem o voo mais comprido, e
  // só se escolhem se ele couber no tempo útil (planArea: usefulS)
  const U = [
    [0, 0],
    [480, 0],
    [480, 360],
    [340, 360],
    [340, 120],
    [140, 120],
    [140, 360],
    [0, 360],
  ].map(P)
  const projecto = {
    app: 'dji-mission-planner',
    version: 2,
    drone: CAMERA,
    ring: U,
    params: { altitude: 80, angle: 85, spacingMode: 'manual', manualSpacing: 45, tieLine: true },
    split: { mode: 'tiles', tileSize: 520 },
  }
  /** O motor com o projecto da sessão e a reserva dada. */
  const motor = (s, reservePct) => {
    const n = normalizeProject(s.gravado())
    return planMissionFromProject(
      { ...n, split: { ...n.split, reservePct } },
      { vlosM: s.hw.vlosM, zoneRadiusM: s.hw.equipment.zoneRadiusM },
    ).planOk.waypoints
  }

  test('é sempre 0 depois de abrir: já está no tempo útil', async () => {
    const s = await abrirSessao()
    try {
      expect(s.geom.split.reservePct).toBe(0)
      for (const reservePct of [0, 30, 60, 'x', null]) {
        const split = { ...projecto.split, reservePct }
        await s.abrir({ ...projecto, split, battery: { usefulMin: 20 } })
        expect(s.geom.split.reservePct).toBe(0)
        expect(s.gravado().split.reservePct).toBe(0)
        expect(s.hw.batteryMin).toBe({ 30: 14, 60: 8 }[reservePct] ?? 20)
        // reaberto o que se gravou, não se desconta outra vez
        const useful = s.hw.batteryMin
        await s.abrir(s.gravado())
        expect(s.hw.batteryMin).toBe(useful)
      }
    } finally {
      await s.fechar()
    }
  })

  test('se houvesse uma, o painel descontava-a do tempo útil como o motor', async () => {
    const s = await abrirSessao()
    try {
      await s.abrir({ ...projecto, battery: { usefulMin: 10 } })
      const inteira = s.area.planOk.waypoints
      expect(inteira).toEqual(motor(s, 0))
      // nenhum ecrã a escreve: só assim se vê a conta do painel
      await s.act(() => s.geom.setSplitParam('reservePct', 30))
      expect(s.area.blocks).toHaveLength(1)
      expect(s.area.planOk.waypoints).not.toEqual(inteira)
      expect(s.area.planOk.waypoints).toEqual(motor(s, 30))
    } finally {
      await s.fechar()
    }
  })
})

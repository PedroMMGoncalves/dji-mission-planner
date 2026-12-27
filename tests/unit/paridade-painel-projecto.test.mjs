/**
 * O painel (os hooks verdadeiros, sem browser) e o motor a partir de um projecto
 * (planFromProject) dão os mesmos voos, em cada divisão, com e sem relevo.
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { abrirSessao } from '../lib/sessao.mjs'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject } from '../../src/mission/project.js'
import { distanceM } from '../../src/mission/takeoffZones.js'
import { withSafeElevation } from '../../src/utils/terrain.js'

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
    calibrationOnly: Boolean(b.calibrationOnly),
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

describe('a figura de calibração longe das linhas (#229)', () => {
  test.each(['lines', 'blocks'])(
    'divisão %s: um voo só seu, e o mesmo aviso',
    async (mode) => {
      const s = await abrirSessao()
      try {
        const [magCalLon, magCalLat] = P([-1500, -1200])
        const cal = { magCalibration: true, magCalPlaced: true, magCalLon, magCalLat }
        const marked = [{ id: 'a', label: 'A', point: P([-50, -50]) }]
        for (const [relief, bases, magCalFromPoint] of [
          [false, marked, true],
          [true, marked, true],
          [true, [], false],
          [false, marked, false],
          [true, marked, false],
        ]) {
          await s.abrir({
            app: 'dji-mission-planner',
            version: 2,
            drone: MAG,
            ring: RING,
            params: {
              altitude: 50,
              manualSpacing: 50,
              angle: 20,
              magReciprocal: true,
              ...cal,
              magCalFromPoint,
            },
            split: { mode },
            bases,
            terrainFollow: { enabled: relief, tolerance: 5 },
          })
          await s.setTerrain(relief ? hills : null)
          const m = planMissionFromProject(normalizeProject(s.gravado()), {
            vlosM: s.hw.vlosM,
            zoneRadiusM: s.hw.equipment.zoneRadiusM,
            zoneMaxReliefM: s.hw.equipment.zoneMaxReliefM,
            terrain: relief ? hills : null,
          })
          expect(m.blocks.map((b) => Boolean(b.calibrationOnly))).toEqual(
            m.blocks.map((_, i) => i === 0),
          )
          expect(flights(m.blocks)).toEqual(flights(s.area.blocks))
          const at = s.area.baseLayout.byBlock[1]
          expect(at.flight).toBe(1)
          if (relief) expect(m.terrainResult.blocks3).toEqual(s.area.terrainResult.blocks3)
          // com bases, descola da base (#268)
          if (bases.length && !magCalFromPoint) {
            expect(at).toMatchObject({ baseId: 'a', flightLabel: 'A-1', withinVlos: false })
            if (relief)
              expect(m.terrainResult.blocks3[0].refElev).toBe(
                s.area.baseLayout.bases[0].zone.refElev,
              )
            continue
          }
          // descola do ponto de calibração: sem bases, ou por escolha
          expect(at.withinVlos).toBe(true)
          expect(at.transitS).toBeCloseTo(m.blocks[0].selfTransitS, 6)
          expect(at.baseId).toBeNull()
          expect(distanceM(at.takeoff, [magCalLon, magCalLat])).toBeLessThan(0.1)
          if (relief) {
            const ground = hills.elevationAt(magCalLon, magCalLat)
            expect(m.terrainResult.blocks3[0].refElev).toBeCloseTo(ground, 1)
          }
        }
      } finally {
        await s.fechar()
      }
    },
    60000,
  )
})

describe('o que era diferente nos dois caminhos (#240)', () => {
  const LIDAR = { aircraftId: 'M300RTK', payloadId: 'MAPPER_PLUS' }
  const project = (over = {}) => ({
    app: 'dji-mission-planner',
    version: 2,
    drone: CAMERA,
    ring: RING,
    params: { altitude: 80, angle: 20 },
    bases: [{ id: 'a', label: 'A', point: P([-50, -50]) }],
    ...over,
  })
  /** O projecto aberto no painel, e o motor com o que o painel grava. */
  const both = async (s, file, terrain = null) => {
    await s.setTerrain(terrain && withSafeElevation(terrain))
    await s.abrir(file)
    return planMissionFromProject(normalizeProject(s.gravado()), {
      vlosM: s.hw.vlosM,
      zoneRadiusM: s.hw.equipment.zoneRadiusM,
      zoneMaxReliefM: s.hw.equipment.zoneMaxReliefM,
      terrain,
    })
  }
  let s
  beforeEach(async () => {
    s = await abrirSessao({ useExtra: ({ areaParams }) => areaParams.options })
  })
  afterEach(() => s.fechar())

  test.each(['tiles', 'battery'])('a divisão «%s» lê o disparo escolhido', async (mode) => {
    for (const triggerMode of ['waypoint', 'distance']) {
      const m = await both(
        s,
        project({
          params: { altitude: 80, angle: 20, triggerMode, waypointStops: 'corners' },
          split: { mode, tileSize: 400 },
        }),
      )
      expect(s.extra.division.planOpts.photoMode).toBe(triggerMode)
      expect(m.options.division).toEqual(s.extra.division)
      expect(m.mosaic.cells.map((c) => c.ring)).toEqual(s.geom.tiles)
    }
  })

  test.each([
    ['câmara', CAMERA, 'distance'],
    ['câmara com foto por waypoint', CAMERA, 'waypoint'],
    ['LiDAR', LIDAR, 'distance'],
  ])('%s em «Blocos» (só por ficheiro): o corte conta o relevo', async (_, drone, triggerMode) => {
    const steep = {
      resolutionM: 30,
      elevationAt: (lon) => 300 + 90 * Math.sin((lon + 8.42) * 1500),
    }
    const file = project({
      drone,
      params: { altitude: 80, angle: 90, triggerMode },
      battery: { usefulMin: 10 },
      split: { mode: 'blocks' },
      terrainFollow: { enabled: true, tolerance: 5 },
    })
    const m = await both(s, file, steep)
    expect(m.terrainError).toBeNull()
    expect(flights(m.blocks)).toEqual(flights(s.area.blocks))
    expect(m.worstRatio).toBeLessThanOrEqual(1)
    // sem o relevo, os voos levam outras linhas
    const flat = await both(s, { ...file, terrainFollow: { enabled: false } }, steep)
    expect(m.blocks.map((b) => b.lines.length)).not.toEqual(flat.blocks.map((b) => b.lines.length))
    // e o comprimento automático dos blocos, que não corta as linhas
    expect(m.blockLengthM).toBeGreaterThan(0)
    expect(m.blockLengthM).toBe(s.geom.blockLengthM)
  })

  // a base longe da área: a divisão aplica a folga sozinha (#228), a mesma nos dois,
  // com bases à mão, células desligadas, relevo e folga pedida
  test.each([
    ['câmara', { drone: { aircraftId: 'M300RTK', payloadId: 'P1' } }],
    ['LiDAR', { drone: { aircraftId: 'M400', payloadId: 'L3' } }],
    ['câmara com folga pedida', { split: { mode: 'battery', slackPct: 3 } }],
  ])(
    '%s em «Bateria» com a base longe: a mesma folga automática',
    async (_, over) => {
      const file = project({
        drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
        battery: { usefulMin: 14 },
        split: { mode: 'battery' },
        bases: [
          { id: 'a', label: 'A', point: P([-700, 400]) },
          { id: 'b', label: 'B', point: P([1900, 400]) },
        ],
        ...over,
      })
      let applied = 0
      const check = async (m) => {
        expect(m.autoSlack).toEqual(s.geom.autoSlack)
        expect(m.mosaic.cells.map((c) => c.ring)).toEqual(s.geom.tiles)
        expect(flights(m.blocks)).toEqual(flights(s.area.blocks))
        if (m.autoSlack) applied += 1
      }
      for (const terrain of [null, hills]) {
        const relief = { ...file, terrainFollow: { enabled: Boolean(terrain), tolerance: 5 } }
        await check(await both(s, relief, terrain))
        await s.act(() => s.geom.toggleTile(0))
        // e um voo passa para a outra base, que é a mais longe dele
        const { id } = s.area.blocks.at(-1)
        const other = s.bases()[id] === 'a' ? 'b' : 'a'
        await s.act(() => s.basesState.setSelectedBaseId(other))
        await s.act(() => s.actions.handleBlockClick(id))
        await s.act(() => s.basesState.setSelectedBaseId(null))
        expect(Object.values(s.basesState.blockBaseState.map)).toContain(other)
        await check(await both(s, s.gravado(), terrain))
      }
      expect(applied).toBeGreaterThan(0)
    },
    60000,
  )

  const fails = () => {
    throw new Error('relevo estragado')
  }
  test.each([
    ['sem dados', () => null, 'ref-outside-terrain'],
    ['que lança', fails, 'terrain-failed'],
    ['que lança numa parte', ([lon]) => (lon > -8.412 ? fails() : 200), 'terrain-failed'],
  ])(
    'um relevo %s: o mesmo erro, em todas as divisões',
    async (_, at, error) => {
      const terrain = { resolutionM: 30, elevationAt: (lon, lat) => at([lon, lat]) }
      for (const [drone, mode] of [
        [CAMERA, 'none'],
        [CAMERA, 'lines'],
        [CAMERA, 'blocks'],
        [CAMERA, 'tiles'],
        [MAG, 'lines'],
        [MAG, 'blocks'],
      ])
        for (const bases of [[], project().bases]) {
          const file = project({
            drone,
            bases,
            params: { altitude: 80, angle: 20, manualSpacing: 50 },
            split: { mode, tileSize: 400 },
            terrainFollow: { enabled: true, tolerance: 5 },
          })
          const m = await both(s, file, terrain)
          const which = `${drone.payloadId} ${mode} ${bases.length}`
          expect(m.terrainResult, which).toMatchObject({ error })
          expect(m.terrainResult, which).toEqual(s.area.terrainResult)
          expect(m.terrainError, which).toBe(error)
          expect(flights(m.blocks), which).toEqual(flights(s.area.blocks))
        }
    },
    60000,
  )

  test('uma área inválida é o erro invalid-ring, e a desenhar não há erro', async () => {
    const bowtie = [RING[0], RING[2], RING[1], RING[4]]
    for (const ring of [bowtie, RING.slice(0, 2)])
      for (const mode of ['none', 'tiles', 'lines']) {
        const m = await both(s, project({ ring, split: { mode, tileSize: 400 } }))
        expect(m.planError).toBe('invalid-ring')
        expect(s.area.plan).toEqual(m.plan)
        expect(s.area.planOk).toBeNull()
        expect(s.area.canExportKMZ).toBe(false)
      }
    // o desenho novo larga a área: enquanto não se conclui, só não há plano
    await s.act(() => s.geom.startDraw())
    expect(s.area.plan).toBeNull()
    await both(s, project())
    expect(s.area.planOk).not.toBeNull()
  })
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

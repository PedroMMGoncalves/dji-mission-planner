/**
 * A folga automática da «Bateria» (#228): com uma base longe ou com relevo, a
 * divisão deixa sozinha mais folga em cada voo até caberem todos no tempo útil, e
 * di-lo. A folga escrita pelo operador é o mínimo, e a automática não se grava.
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { abrirSessao } from '../lib/sessao.mjs'
import { useBlockSlack } from '../../src/hooks/useBlockSlack.js'
import { usePreflightActions } from '../../src/hooks/usePreflightActions.js'
import { translate } from '../../src/i18n.jsx'
import { blockSlack, planSplit } from '../../src/mission/batteryPlan.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { normalizeProject } from '../../src/mission/project.js'
import { slackSearch } from '../../src/mission/slackSearch.js'
import { enclosingRadius, flightRadiusFor } from '../../src/mission/takeoffZones.js'
import {
  AUTO_SLACK_FLIGHTS_MAX,
  AUTO_SLACK_TRIES,
  AUTO_SLACK_TRIES_MAX,
  MAX_SLACK_PCT,
} from '../../src/mission/limits/battery.js'

const LAT = 39
const LON = -8
const MX = 111320 * Math.cos((LAT * Math.PI) / 180)
const MY = 110950
const ll = ([x, y]) => [LON + x / MX, LAT + y / MY]
const P1 = { drone: { aircraftId: 'M300RTK', payloadId: 'P1' } }
const L3 = { drone: { aircraftId: 'M400', payloadId: 'L3' } }
const MAG = { drone: { aircraftId: 'M400', payloadId: 'R3' } }
const VLOS_M = 1000
const ZONE_M = 100
const ctx = { vlosM: VLOS_M, zoneRadiusM: ZONE_M }
const hills = {
  resolutionM: 30,
  bbox: [-9, 38, -7, 40],
  elevationAt: (lon, lat) =>
    200 +
    70 *
      Math.sin((2 * Math.PI * (lon - LON) * MX) / 500) *
      Math.cos((2 * Math.PI * (lat - LAT) * MY) / 500),
}
const base = (id, p) => ({ id, label: id.toUpperCase(), point: ll(p), radiusM: ZONE_M })

/** Um projecto de área w × h, com as bases dadas. */
const project = (hw, usefulMin, [w, h], bases, over = {}) => ({
  ...hw,
  battery: { usefulMin },
  ring: [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ].map(ll),
  holes: [],
  bases,
  params: { ...DEFAULT_PARAMS, altitude: 100, speed: 8, angle: 90, ...over.params },
  split: { ...DEFAULT_SPLIT, mode: 'battery', ...over.split },
  ...(over.terrainFollow ? { terrainFollow: over.terrainFollow } : {}),
})
const FAR = project(P1, 28, [2000, 1500], [base('a', [-600, 750])])
const FAR_L3 = project(L3, 20, [1500, 1000], [base('a', [-600, 500])], { params: { speed: 12 } })
const NEAR = project(
  P1,
  28,
  [2000, 1500],
  [500, 1500].map((x, i) => base('ab'[i], [x, 750])),
)

// em planta cabem todos: é só o relevo que os faz passar
const HILLS = project(
  P1,
  32,
  [3000, 2000],
  [
    [750, 500],
    [2250, 500],
    [750, 1500],
    [2250, 1500],
  ].map((p, i) => base('abcd'[i], p)),
  { params: { altitude: 80 }, terrainFollow: { enabled: true, tolerance: 2 } },
)

/** O uso das baterias da divisão tal como sai do motor. */
const useOf = (n, c = ctx) => planSplit(n, 'battery', c).use

describe('a divisão por bateria com a base longe ou com relevo', () => {
  test.each([
    ['câmara, base longe', FAR, {}],
    ['LiDAR, base longe', FAR_L3, {}],
    ['câmara, relevo', HILLS, { terrain: hills }],
  ])('%s: todos os voos cabem, e a folga diz-se', (_, n, more) => {
    const c = { ...ctx, ...more }
    const asked = useOf(n, { ...c, autoSlack: false })
    expect(asked.over).toBeGreaterThan(0)
    const m = planMissionFromProject(n, c)
    expect(m.autoSlack.pct).toBeGreaterThan(0)
    expect(m.autoSlack.pct).toBeLessThanOrEqual(MAX_SLACK_PCT)
    expect(m.autoSlack).toMatchObject({
      askedPct: 0,
      flights: m.blocks.length,
      flightsBefore: asked.flights,
    })
    const use = useOf(n, c)
    expect(use.over).toBe(0)
    expect(use.worstFrac).toBeLessThanOrEqual(1)
    // é a divisão que essa folga dá, escrita à mão, e continua a ser só um resultado
    const { pct } = m.autoSlack
    const written = planMissionFromProject({ ...n, split: { ...n.split, slackPct: pct } }, c)
    expect(written.autoSlack).toBeNull()
    expect(written.mosaic).toEqual(m.mosaic)
    expect(m.split.slackPct).toBe(0)
    // nenhum voo passa do que se vê
    for (const b of m.blocks)
      expect(enclosingRadius(b.waypoints)).toBeLessThanOrEqual(flightRadiusFor(VLOS_M, ZONE_M) + 1)
    // e o botão do preflight não tem nada a propor
    expect(blockSlack({ ...n, split: { ...n.split, slackPct: pct } }, c)).toBeNull()
  })

  test('em planta, os mesmos voos cabem sem folga', () => {
    const flat = { ...HILLS, terrainFollow: { enabled: false } }
    expect(planMissionFromProject(flat, { ...ctx, terrain: hills }).autoSlack).toBeNull()
  })

  test('com todos os voos a caber, fica a divisão de sempre', () => {
    const m = planMissionFromProject(NEAR, ctx)
    expect(m.autoSlack).toBeNull()
    expect(m.mosaic).toEqual(planMissionFromProject(NEAR, { ...ctx, autoSlack: false }).mosaic)
  })

  test('a folga do operador é o mínimo', () => {
    const auto = planMissionFromProject(FAR, ctx).autoSlack.pct
    const asking = (slackPct) =>
      planMissionFromProject({ ...FAR, split: { ...FAR.split, slackPct } }, ctx)
    const less = asking(1).autoSlack
    expect(less.askedPct).toBe(1)
    expect(less.pct).toBeGreaterThan(1)
    // mais do que chega: aplica-se a dele, tal e qual
    const more = { ...NEAR, split: { ...NEAR.split, slackPct: 25 } }
    expect(planMissionFromProject(more, ctx).autoSlack).toBeNull()
    expect(planMissionFromProject(more, ctx).mosaic).toEqual(
      planMissionFromProject(more, { ...ctx, autoSlack: false }).mosaic,
    )
    expect(auto).toBeLessThanOrEqual(MAX_SLACK_PCT)
  })

  test('uma base longe de mais: fica a divisão pedida e o aviso', () => {
    const n = { ...FAR, bases: [base('a', [-9000, 0])] }
    const m = planMissionFromProject(n, ctx)
    expect(m.autoSlack).toBeNull()
    expect(m.mosaic).toEqual(planMissionFromProject(n, { ...ctx, autoSlack: false }).mosaic)
    expect(useOf(n).over).toBeGreaterThan(0)
  })

  test('nem noutra divisão, nem com a orientação à mão, nem no magnetómetro', () => {
    for (const n of [
      { ...FAR, split: { ...FAR.split, mode: 'tiles' } },
      { ...FAR, split: { ...FAR.split, mode: 'lines' } },
      { ...FAR, split: { ...FAR.split, tileOrientationAuto: false } },
      project(MAG, 35, [2000, 1500], [base('a', [-900, 750])], { params: { manualSpacing: 50 } }),
    ])
      expect(planMissionFromProject(n, ctx).autoSlack).toBeNull()
  })

  test('uma célula desligada não refaz os blocos', () => {
    const all = planMissionFromProject(FAR, ctx)
    const some = planMissionFromProject({ ...FAR, disabledTiles: [0, 1] }, ctx)
    expect(some.autoSlack).toEqual(all.autoSlack)
    expect(some.mosaic).toEqual(all.mosaic)
    expect(some.blocks).toHaveLength(all.blocks.length - 2)
  })

  test('uma base à mão mais longe não refaz os blocos, e fica o botão da folga', () => {
    const bases = [...NEAR.bases, base('c', [-900, 750])]
    const plain = planMissionFromProject({ ...NEAR, bases }, ctx)
    expect(plain.autoSlack).toBeNull()
    const last = plain.blocks.at(-1).id
    const n = { ...NEAR, bases, blockBase: { [last]: 'c' } }
    const m = planMissionFromProject(n, ctx)
    expect(m.autoSlack).toBeNull()
    expect(m.mosaic).toEqual(plain.mosaic)
    expect(blockSlack(n, ctx).pct).toBeGreaterThan(0)
  })
})

/** Uma área w × h com 500 m de alcance, e a base do operador `d` metros a poente. */
const SIGHT = { vlosM: 500, zoneRadiusM: ZONE_M }
const M3E = { drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE' } }
const sight = ([w, h], d, crosshatch = false) =>
  project(M3E, 28, [w, h], [base('a', [-d, h / 2])], {
    params: { altitude: 80, angle: 0, frontOverlap: 80, sideOverlap: 70, crosshatch },
  })
const BY_SIDE = sight([1000, 1000], 2500)

describe('blocos limitados pelo alcance visual (#262)', () => {
  test('a folga não os muda: baixa-se o lado até caberem todos', () => {
    // com qualquer folga saem os mesmos voos, acima do tempo útil
    const asked = useOf(BY_SIDE, { ...SIGHT, autoSlack: false })
    const most = { ...BY_SIDE, split: { ...BY_SIDE.split, slackPct: MAX_SLACK_PCT } }
    expect(useOf(most, { ...SIGHT, autoSlack: false })).toEqual(asked)
    expect(asked.over).toBeGreaterThan(0)
    const m = planMissionFromProject(BY_SIDE, SIGHT)
    expect(m.autoSlack).toMatchObject({ pct: 0, askedPct: 0, flightsBefore: asked.flights })
    expect(m.autoSlack.sideM).toBeLessThan(500)
    expect(m.autoSlack.flights).toBe(m.blocks.length)
    const use = useOf(BY_SIDE, SIGHT)
    expect(use.over).toBe(0)
    for (const b of m.blocks)
      expect(enclosingRadius(b.waypoints)).toBeLessThanOrEqual(flightRadiusFor(500, ZONE_M) + 1)
    // é a divisão desse lado escrito à mão, e o projecto fica como estava
    const { sideM } = m.autoSlack
    const split = { ...BY_SIDE.split, maxSide: sideM, maxSideAuto: false }
    const written = planMissionFromProject({ ...BY_SIDE, split }, SIGHT)
    expect(written.autoSlack).toBeNull()
    expect(written.mosaic).toEqual(m.mosaic)
    expect(m.split).toEqual(planMissionFromProject(BY_SIDE, { ...SIGHT, autoSlack: false }).split)
  })

  test('o botão procura mais longe, e o que propõe cabe', () => {
    const n = sight([3000, 3000], 200)
    n.bases = [base('a', [-50, -50])]
    const auto = planMissionFromProject(n, SIGHT)
    expect(auto.autoSlack).toBeNull()
    const s = blockSlack(n, SIGHT)
    expect(s.sideM).toBeGreaterThan(0)
    const split = { ...n.split, slackPct: s.pct, maxSide: s.sideM, maxSideAuto: false }
    const use = useOf({ ...n, split }, { ...SIGHT, autoSlack: false })
    expect(use).toMatchObject({ over: 0, flights: s.flights })
    expect(s.flightsNow).toBe(auto.blocks.length)
  })

  test('sem voos acima do tempo útil não se procura nada', () => {
    const m = planMissionFromProject(sight([1000, 1000], 100), SIGHT)
    expect(m.autoSlack).toBeNull()
    expect(blockSlack(sight([1000, 1000], 100), SIGHT)).toBeNull()
  })
})

describe('a procura é curta', () => {
  test('nunca passa das divisões nem dos voos combinados', () => {
    for (const flights of [5, 90, 5000])
      for (const good of [[], [1], [17], [30], [9, 21]]) {
        const tried = []
        const best = slackSearch({
          from: 0,
          now: { flights, worstFrac: 1.04 },
          at: (pct) => {
            tried.push(pct)
            return { flights: flights + pct, worstFrac: good.includes(pct) ? 0.99 : 1.02 }
          },
          fits: (d) => d.worstFrac <= 1,
          triesMax: AUTO_SLACK_TRIES_MAX,
          tries: AUTO_SLACK_TRIES,
          flightsMax: AUTO_SLACK_FLIGHTS_MAX,
        })
        expect(tried.length).toBeLessThan(AUTO_SLACK_TRIES)
        expect(new Set(tried).size).toBe(tried.length)
        if (best) expect(good).toContain(best.pct)
      }
  })
})

describe('no painel', () => {
  let s
  beforeEach(async () => {
    s = await abrirSessao()
  })
  afterEach(() => s.fechar())
  const file = (n) => ({ app: 'dji-mission-planner', version: 2, ...n })
  const engine = (terrain = null) =>
    planMissionFromProject(normalizeProject(s.gravado()), {
      vlosM: s.hw.vlosM,
      zoneRadiusM: s.hw.equipment.zoneRadiusM,
      zoneMaxReliefM: s.hw.equipment.zoneMaxReliefM,
      terrain,
    })
  const same = (m) => {
    expect(s.geom.autoSlack).toEqual(m.autoSlack)
    expect(s.geom.tiles).toEqual(m.mosaic.cells.map((c) => c.ring))
    expect(s.area.blocks.map((b) => [b.id, b.timeS])).toEqual(m.blocks.map((b) => [b.id, b.timeS]))
  }

  test('a mesma folga do que no motor, e não se grava', async () => {
    await s.abrir(file(FAR))
    expect(s.geom.autoSlack.pct).toBeGreaterThan(0)
    same(engine())
    expect(s.geom.split.slackPct).toBe(0)
    expect(s.gravado().split.slackPct).toBe(0)
    expect(JSON.stringify(s.gravado())).not.toContain('autoSlack')
    // a base ao pé: volta à divisão de sempre
    await s.act(() => s.basesState.setBases([base('a', [500, 750]), base('b', [1500, 750])]))
    expect(s.geom.autoSlack).toBeNull()
    same(engine())
  })

  test('as escolhas mantêm-se enquanto o relevo não chega', async () => {
    await s.setTerrain(hills)
    await s.abrir(file(HILLS))
    expect(s.geom.autoSlack.pct).toBeGreaterThan(0)
    same(engine(hills))
    await s.act(() => s.geom.toggleTile(2))
    const saved = s.gravado()
    const tiles = s.geom.tiles
    // reaberto sem o relevo, a divisão é outra; chegado ele, é a que se gravou
    await s.setTerrain(null)
    await s.abrir(saved)
    await s.setTerrain(hills)
    expect(s.geom.tiles).toEqual(tiles)
    expect([...s.geom.disabledTiles]).toEqual([2])
    same(engine(hills))
  })
})

describe('a nota do preflight', () => {
  const m = planMissionFromProject(FAR, ctx)
  const items = (autoSlack) => preflightArea({ plan: m.planOk, blocks: m.blocks, autoSlack })
  test('é uma nota, não um aviso, e só com folga automática', () => {
    const found = items(m.autoSlack).filter((x) => x.code === 'battery-slack-auto')
    expect(found).toHaveLength(1)
    expect(found[0].level).toBe('info')
    expect(items(null).some((x) => x.code === 'battery-slack-auto')).toBe(false)
  })
  test('diz a folga e os voos, nas duas línguas', () => {
    const { params } = items(m.autoSlack).find((x) => x.code === 'battery-slack-auto')
    for (const lang of ['pt', 'en']) {
      const text = translate(lang, 'preflight.battery-slack-auto', params)
      expect(text).toContain(`${m.autoSlack.pct} %`)
      expect(text).toContain(String(m.autoSlack.flights))
      expect(text).not.toMatch(/[{}]/)
    }
  })
  test('com o lado, diz o lado e os voos', () => {
    const side = planMissionFromProject(BY_SIDE, SIGHT)
    const found = preflightArea({
      plan: side.planOk,
      blocks: side.blocks,
      autoSlack: side.autoSlack,
    }).filter((x) => /^battery-(slack|side)-auto$/.test(x.code))
    expect(found.map((x) => [x.level, x.code])).toEqual([['info', 'battery-side-auto']])
    for (const lang of ['pt', 'en'])
      for (const key of ['preflight.battery-side-auto', 'cp.split.autoSide']) {
        const { sideM: m, flights: n, flightsBefore: before } = side.autoSlack
        const text = translate(lang, key, { ...found[0].params, m, n, before })
        expect(text).toContain(`${m} m`)
        expect(text).toContain(String(n))
        expect(text).not.toMatch(/[{}]/)
      }
  })
})

describe('o botão do preflight', () => {
  let s
  afterEach(() => s.fechar())
  test('aplica o lado proposto, e depois não há aviso', async () => {
    s = await abrirSessao({
      useExtra: ({ hw, areaParams, geom, basesState, terrainState, area, t }) => {
        const slack = useBlockSlack({ hw, areaParams, geom, terrainState, area, basesState })
        const action = usePreflightActions({
          t: (k, p) => translate('pt', k, p) ?? t(k),
          missionMode: 'area',
          terrainState,
          geom,
          slack,
          lidar: {},
          spacing: { wanted: null },
          proposal: { ready: false },
        })
        return { slack, action }
      },
    })
    const n = sight([3000, 3000], 0)
    n.bases = [base('a', [-50, -50])]
    await s.abrir({ app: 'dji-mission-planner', version: 2, ...n })
    const p = s.extra.slack()
    expect(p.sideM).toBeGreaterThan(0)
    const [button] = s.extra.action({ code: 'battery-block-base', params: {} })
    expect(button.label).toContain(`${p.sideM} m`)
    await s.act(() => button.onClick())
    expect(s.gravado().split).toMatchObject({ maxSide: p.sideM, maxSideAuto: false, slackPct: 0 })
    expect(s.area.blocks).toHaveLength(p.flights)
    expect(s.extra.slack()).toBeNull()
  })
})

/**
 * Planear por baterias (#177): o mínimo é um limite inferior a sério (nenhuma
 * divisão do motor da aplicação fica abaixo dele), o uso das baterias, a
 * capacidade do dia, os voos pelos dias e a comparação das divisões
 * (src/mission/batteryPlan.js, src/mission/equipment.js, src/i18n/sets.js).
 */
import { describe, expect, it } from 'vitest'
import {
  batteryUse,
  comparableModes,
  flightBatteryS,
  flightsInOrder,
  minimumBatteries,
  minimumTransitS,
  planSplit,
  projectMinimum,
  splitIntoDays,
  surveyWork,
} from '../../src/mission/batteryPlan.js'
import { distanceToArea } from '../../src/utils/geo.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import {
  addBattery,
  batteryFor,
  dayCapacity,
  defaultEquipment,
  equipmentFromJson,
  equipmentToJson,
  flightsVsSets,
  loadEquipment,
  normalizeEquipment,
  updateBattery,
} from '../../src/mission/equipment.js'
import { daySummary } from '../../src/mission/fieldSheet.js'
import { opsSummary } from '../../src/mission/opsSummary.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import {
  dayFlightsText,
  rechargedText,
  sheetsDayText,
  shortHint,
  shortText,
} from '../../src/i18n/sets.js'

const LAT = 39
const LON = -8
const MY = 111195
const MX = MY * Math.cos((LAT * Math.PI) / 180)
const ll = ([x, y]) => [LON + x / MX, LAT + y / MY]
const rect = (w, h, x = 0, y = 0) =>
  [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ].map(ll)

/** Gerador com semente (mulberry32): os mesmos casos em todas as corridas. */
function seeded(seed) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const HARDWARE = [
  ['M400', 'L3'],
  ['M300RTK', 'MAPPER_PLUS'],
  ['M300RTK', 'P1'],
  ['M3E', 'M3E_WIDE'],
]

/** Uma missão ao acaso: áreas convexas, em L e irregulares, bases, margens, dupla grelha. */
function randomMission(rnd) {
  const U = (a, b) => a + (b - a) * rnd()
  const pick = (a) => a[Math.floor(rnd() * a.length)]
  const [w, h] = [U(300, 2500), U(300, 2500)]
  const kind = pick(['rect', 'L', 'poly'])
  let ring
  if (kind === 'rect') ring = rect(w, h)
  else if (kind === 'L') {
    const [x, y] = [U(0.25, 0.8) * w, U(0.25, 0.8) * h]
    const p = [
      [0, 0],
      [w, 0],
      [w, y],
      [x, y],
      [x, h],
      [0, h],
    ]
    ring = p.map(ll)
  } else {
    const k = 3 + Math.floor(rnd() * 7)
    ring = Array.from({ length: k }, (_, i) => {
      const a = (2 * Math.PI * (i + U(-0.35, 0.35))) / k
      const r = U(0.45, 1)
      return ll([(w / 2) * (1 + r * Math.cos(a)), (h / 2) * (1 + r * Math.sin(a))])
    })
  }
  const [aircraftId, payloadId] = pick(HARDWARE)
  const photo = payloadId === 'P1' || payloadId === 'M3E_WIDE'
  const base = (id) => ({ id, label: id, point: ll([U(-0.6, 1.6) * w, U(-0.6, 1.6) * h]) })
  const n = {
    drone: { aircraftId, payloadId },
    battery: { usefulMin: Math.round(U(10, 40)) },
    ring,
    holes: kind === 'rect' && rnd() < 0.4 ? [rect(w * 0.2, h * 0.2, w * 0.4, h * 0.3)] : [],
    bases: rnd() < 0.5 ? [base('A'), ...(rnd() < 0.4 ? [base('B')] : [])] : [],
    split: { ...DEFAULT_SPLIT, tileSize: pick([250, 500, 750]), maxAreaHa: U(5, 60) },
    params: {
      ...DEFAULT_PARAMS,
      altitude: U(50, 120),
      speed: U(4, 15),
      sideOverlap: U(20, 70),
      frontOverlap: 70,
      angle: pick([0, 90, Math.round(U(0, 180))]),
      bufferPct: pick([0, 0, 10, 30]),
      overshoot: pick([0, 0, 20, 50]),
      tieLine: rnd() < 0.3,
      crosshatch: rnd() < 0.3,
      includeNadir: rnd() < 0.3,
      ...(photo && rnd() < 0.4 ? { triggerMode: 'waypoint', waypointStops: 'all' } : {}),
    },
  }
  return { n, ctx: { zoneRadiusM: pick([0, 50, 100]), vlosM: pick([500, 1000]) } }
}

/** O que o mínimo diz que N voos gastam, pelo menos (s). */
const atLeastS = (m, flights, usableS) =>
  m.exact * m.perFlightS + flights * (usableS - m.perFlightS)

describe('mínimo de baterias', () => {
  it('nenhuma divisão do motor gasta menos tempo, nem tem menos voos cabendo todos', () => {
    const rnd = seeded(177)
    let splits = 0
    let fitting = 0
    let reached = 0
    for (let k = 0; k < 40; k++) {
      const { n, ctx } = randomMission(rnd)
      const m = projectMinimum(n, ctx)
      if (!m) continue
      const usableS = n.battery.usefulMin * 60
      for (const mode of ['lines', 'battery', 'area', 'tiles']) {
        const { use } = planSplit(n, mode, ctx)
        if (!use) continue
        splits += 1
        const why = `${k} ${mode} ${JSON.stringify(n.drone)} ${JSON.stringify(n.params)}`
        expect(use.totalS, why).toBeGreaterThanOrEqual(atLeastS(m, use.flights, usableS))
        if (use.over) continue
        fitting += 1
        expect(use.flights, why).toBeGreaterThanOrEqual(m.batteries)
        if (use.flights === m.batteries) reached += 1
      }
    }
    // o teste vê casos a sério, e o limite não é frouxo: há divisões que lhe chegam
    expect(splits).toBeGreaterThan(120)
    expect(fitting).toBeGreaterThan(60)
    expect(reached).toBeGreaterThan(10)
  }, 300000)

  it('é o mesmo em todas as divisões, e fica perto da conta à mão num rectângulo', () => {
    const n = {
      drone: { aircraftId: 'M400', payloadId: 'L3' },
      battery: { usefulMin: 35 },
      ring: rect(2000, 1000),
      holes: [],
      bases: [],
      split: { ...DEFAULT_SPLIT },
      params: { ...DEFAULT_PARAMS, altitude: 100, speed: 10, sideOverlap: 50, angle: 90 },
    }
    const ms = ['none', 'lines', 'battery', 'tiles'].map((mode) =>
      projectMinimum({ ...n, split: { ...n.split, mode } }),
    )
    for (const m of ms) expect(m).toEqual(ms[0])
    const p = planMissionFromProject(n)
    // o plano inteiro sobre uma bateria que não perde nada fica ligeiramente acima
    const ideal = p.planOk.stats.flightTimeS / p.usableS
    expect(ms[0].exact).toBeGreaterThan(0.85 * ideal)
    expect(ms[0].exact).toBeLessThan(1.1 * ideal)
  })

  it('a margem em % e a fiada de amarração, que mudam com a divisão, não o sobem', () => {
    const rnd = seeded(5)
    for (let k = 0; k < 15; k++) {
      const { n, ctx } = randomMission(rnd)
      const of = (patch) =>
        projectMinimum({ ...n, bases: [], params: { ...n.params, ...patch } }, ctx)?.exact
      const bare = of({ bufferPct: 0, tieLine: false })
      expect(of({ bufferPct: 30, tieLine: false })).toBeLessThanOrEqual(bare)
      expect(of({ bufferPct: 0, tieLine: true })).toBe(bare)
    }
  })

  it('células desligadas ou partes importadas: o mínimo é o do que se voa', () => {
    const rnd = seeded(9)
    let seen = 0
    for (let k = 0; k < 12; k++) {
      const { n, ctx } = randomMission(rnd)
      const tiles = { ...n, split: { ...n.split, mode: 'tiles' } }
      const all = planMissionFromProject(tiles, ctx)
      if (!(all.activeCells?.length > 3)) continue
      const disabledTiles = new Set(all.mosaic.cells.map((_, i) => i).filter((i) => i % 2))
      const some = planMissionFromProject({ ...tiles, disabledTiles }, ctx)
      const m = projectMinimum(tiles, { ...ctx, activeCells: some.activeCells })
      if (!m || !some.blocks) continue
      seen += 1
      const own = planSplit(tiles, 'tiles', {
        ...ctx,
        tileSel: { cells: null, ring: null, disabled: disabledTiles },
      })
      expect(own.use.flights).toBe(some.blocks.length)
      expect(own.use.totalS).toBeGreaterThanOrEqual(atLeastS(m, own.use.flights, some.usableS))
      expect(m.exact).toBeLessThan(projectMinimum(tiles, ctx).exact)
      // as mesmas células, como partes de uma importação
      const parts = projectMinimum({ ...n, cells: some.activeCells }, ctx)
      expect(parts.exact).toBeCloseTo(m.exact, 6)
    }
    expect(seen).toBeGreaterThan(4)
  }, 60000)

  it('magnetómetro, sem plano ou sem tempo útil: não se diz nenhum', () => {
    const n = {
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      battery: { usefulMin: 25 },
      ring: rect(1000, 800),
      split: { ...DEFAULT_SPLIT },
      params: { ...DEFAULT_PARAMS },
    }
    expect(planMissionFromProject(n).planOk).toBeTruthy()
    expect(projectMinimum(n)).toBeNull()
    expect(projectMinimum({ ...n, ring: null })).toBeNull()
    const lines = [[ll([0, 0]), ll([500, 0])]]
    const o = { lines, speed: 10, spacingM: 50, usableS: 600 }
    expect(minimumBatteries(o).batteries).toBe(1)
    expect(minimumBatteries({ ...o, fixedS: 600 })).toBeNull()
    expect(minimumBatteries({ ...o, speed: 0 })).toBeNull()
    expect(minimumBatteries({ ...o, lines: [] })).toBeNull()
  })

  it('as filas contam-se uma vez, também partidas por um recorte, e as passagens à parte', () => {
    const row = (y, a, b) => [ll([a, y]), ll([b, y])]
    const col = (x) => [ll([x, 0]), ll([x, 400])]
    const lines = [
      row(0, 0, 400),
      row(50, 400, 250),
      row(50, 150, 0),
      row(100, 0, 3), // mais curta do que se conta
      col(0),
      col(50),
    ]
    const w = surveyWork(lines, 50)
    expect(w).toMatchObject({ segments: 5, passes: 2, rows: 4 })
    expect(w.lengthM).toBeCloseTo(400 + 150 + 150 + 800, 0)
    // células soltas: a mesma direcção junta-se
    expect(surveyWork([...lines, row(0, 500, 900)], 50).passes).toBe(3)
    expect(surveyWork([...lines, row(0, 500, 900)], 50, true)).toMatchObject({ passes: 2, rows: 4 })
    expect(surveyWork(null, 50).segments).toBe(0)
  })

  it('o trânsito mínimo é o da base mais próxima, do pior ponto da zona', () => {
    const ring = rect(1000, 1000)
    const at = (x, extra = {}) => ({ id: String(x), point: ll([x, 500]), ...extra })
    const o = { ring, speed: 10, zoneRadiusM: 100 }
    expect(minimumTransitS(o)).toBe(0)
    expect(minimumTransitS({ ...o, bases: [at(500)] })).toBeCloseTo(20, 6)
    expect(minimumTransitS({ ...o, bases: [at(-1000), at(-400)] })).toBeCloseTo(100, 0)
    expect(minimumTransitS({ ...o, bases: [at(-400)], reachM: 50 })).toBeCloseTo(90, 0)
    expect(minimumTransitS({ ...o, bases: [at(500, { radiusM: 30 })] })).toBeCloseTo(6, 6)
    const zones = { 500: { radiusM: 10 } }
    expect(minimumTransitS({ ...o, bases: [at(500)], zones })).toBeCloseTo(2, 6)
    expect(minimumTransitS({ ...o, bases: [at(500)], zones: { 500: { error: 'x' } } })).toBeCloseTo(
      20,
      6,
    )
  })

  it('com muitas células, o trânsito mínimo é o da célula mais próxima, sem as medir todas', () => {
    const at = (x, y, w, h) =>
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ].map(ll)
    // células de tamanhos diferentes, com falhas
    const cells = Array.from({ length: 100 }, (_, i) => i)
      .filter((i) => i % 7)
      .map((i) =>
        at(600 * (i % 10), 600 * Math.floor(i / 10), 100 + 97 * (i % 5), 80 + 61 * (i % 8)),
      )
    for (let k = 0; k < 40; k++) {
      const point = ll([((k * 1373) % 9000) - 1500, ((k * 2221) % 9000) - 1500])
      const all = Math.min(...cells.map((c) => distanceToArea(point, c)))
      const o = { ring: cells[0], cells, speed: 2, bases: [{ id: 'b', point, radiusM: 0 }] }
      expect(minimumTransitS(o)).toBe(all)
    }
  })
})

describe('uso das baterias', () => {
  it('conta a rota, o tempo fixo e o trânsito da base, como o resumo da operação', () => {
    const blocks = [
      { id: 1, timeS: 500, overheadS: 60, areaHa: 6 },
      { id: 2, timeS: 900, selfTransitS: 40, areaHa: 4 },
      { id: 3, timeS: 300, transitS: 20 },
    ]
    const byBlock = { 1: { transitS: 40 } }
    expect(blocks.map((b) => flightBatteryS(b, byBlock[b.id]))).toEqual([600, 940, 320])
    const u = batteryUse(blocks, byBlock, 800)
    expect(u).toMatchObject({ flights: 3, over: 1, totalS: 1860, areaHa: 10 })
    expect(u.unusedS).toBe(200 + 0 + 480)
    expect(u.usedFrac).toBeCloseTo((600 + 800 + 320) / 2400, 9)
    expect(u.haPerBattery).toBeCloseTo(10 / 3, 9)
    expect(batteryUse(blocks, byBlock, 800, 12).haPerBattery).toBe(4)
    expect(opsSummary({ blocks, byBlock, usefulMin: 800 / 60 }).totalS).toBe(u.totalS)
    expect(batteryUse([], null, 800)).toBeNull()
    expect(batteryUse(blocks, null, 0)).toBeNull()
  })
})

describe('comparar as divisões', () => {
  it('só as que se dimensionam pela bateria, e a escolhida', () => {
    expect(comparableModes('lidar', 'none')).toEqual(['lines', 'battery'])
    expect(comparableModes('camera', 'battery')).toEqual(['lines', 'battery'])
    expect(comparableModes('camera', 'tiles')).toEqual(['lines', 'battery', 'tiles'])
    expect(comparableModes('magnetometer', 'none')).toEqual(['lines', 'blocks', 'battery'])
  })

  it('sem «Blocos» quando dá o mesmo que «Bateria», salvo se for a escolhida', () => {
    const same = { sameBlocks: true }
    expect(comparableModes('magnetometer', 'battery', same)).toEqual(['lines', 'battery'])
    expect(comparableModes('magnetometer', 'none', same)).toEqual(['lines', 'battery'])
    expect(comparableModes('magnetometer', 'area', same)).toEqual(['lines', 'battery', 'area'])
    expect(comparableModes('magnetometer', 'blocks', same)).toEqual(['lines', 'blocks', 'battery'])
    expect(comparableModes('camera', 'battery', same)).toEqual(['lines', 'battery'])
  })

  const n = {
    drone: { aircraftId: 'M400', payloadId: 'L3' },
    battery: { usefulMin: 20 },
    ring: rect(2000, 1200),
    holes: [],
    bases: [{ id: 'a', label: 'A', point: ll([1000, 600]) }],
    split: { ...DEFAULT_SPLIT },
    params: { ...DEFAULT_PARAMS, altitude: 80, speed: 10, sideOverlap: 50 },
  }

  it('os voos são os do motor, com qualquer divisão escolhida no projecto', () => {
    for (const mode of ['lines', 'battery']) {
      const r = planMissionFromProject({ ...n, split: { ...n.split, mode } })
      for (const chosen of ['none', 'tiles']) {
        const s = planSplit({ ...n, split: { ...n.split, mode: chosen } }, mode)
        expect(s).toMatchObject({ mode, error: null })
        expect(s.use.flights).toBe(r.blocks.length)
        expect(s.use.areaHa).toBeCloseTo(240, -1)
      }
    }
  })

  it('as células desligadas passam para o mosaico novo por sobreposição', () => {
    const tiles = planMissionFromProject({
      ...n,
      split: { ...n.split, mode: 'tiles', tileSize: 1000 },
    })
    const cells = tiles.mosaic.cells.map((c, i) => ({ id: i, ring: c.ring }))
    // metade da área desligada na quadrícula
    const half = cells.filter((c) => c.ring.every((p) => p[0] < ll([1010, 0])[0])).map((c) => c.id)
    const tileSel = { cells, ring: n.ring, disabled: new Set(half) }
    const some = planSplit(n, 'battery', { tileSel })
    const all = planSplit(n, 'battery', { tileSel: { ...tileSel, disabled: new Set() } })
    expect(some.use.flights).toBeLessThan(all.use.flights)
    expect(some.use.areaHa).toBeLessThan(0.75 * all.use.areaHa)
    // sem células, a divisão volta a voar a área toda
    expect(planSplit(n, 'lines', { tileSel }).use.areaHa).toBeCloseTo(240, -1)
  })

  it('uma divisão que não dá plano diz porquê, em vez de um número', () => {
    const s = planSplit({ ...n, split: { ...n.split, tileSize: 20 } }, 'tiles')
    expect(s.use).toBeNull()
    expect(s.error).toBe('too-many-cells')
    expect(planSplit({ ...n, ring: null }, 'lines')).toEqual({
      mode: 'lines',
      error: 'no-plan',
      use: null,
    })
  })

  it('o magnetómetro compara-se nas suas divisões', () => {
    const mag = {
      ...n,
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      battery: { usefulMin: 25 },
      params: { ...DEFAULT_PARAMS, speed: 10 },
    }
    for (const mode of comparableModes('magnetometer', 'none')) {
      const r = planMissionFromProject({ ...mag, split: { ...mag.split, mode } })
      expect(planSplit(mag, mode).use.flights).toBe(r.blocks.length)
    }
  }, 60000)
})

describe('capacidade do dia', () => {
  const eqWith = (patch) => updateBattery(defaultEquipment(), 'M300RTK', 'TB60', patch)

  it('os conjuntos mais os recarregados, e só com os dois números', () => {
    expect(dayCapacity({ count: 8, recharged: 8 })).toBe(16)
    expect(dayCapacity({ count: 4, recharged: 0 })).toBe(4)
    expect(dayCapacity({ count: 0, recharged: 3 })).toBe(0)
    expect(dayCapacity({ count: 8, recharged: null })).toBeNull()
    expect(dayCapacity({ count: null, recharged: 8 })).toBeNull()
    expect(dayCapacity(undefined)).toBeNull()
    for (const a of Object.values(defaultEquipment().aircraft))
      for (const b of a.batteries) expect(b.recharged).toBeNull()
  })

  it('o aviso dos conjuntos usa a capacidade do dia; sem ela fica como estava', () => {
    const vs = (patch, f) => flightsVsSets(eqWith(patch), 'M300RTK', 'TB60', f)
    expect(vs({ count: 8 }, 9)).toEqual({ flights: 9, sets: 8, short: true })
    const full = { count: 8, recharged: 8 }
    expect(vs(full, 16)).toEqual({
      flights: 16,
      sets: 8,
      short: false,
      recharged: 8,
      capacity: 16,
      days: 1,
    })
    expect(vs(full, 17)).toMatchObject({ short: true, days: 2 })
    expect(vs({ count: 0, recharged: 0 }, 1)).toMatchObject({ short: true, days: null })
    // a linha do dia das fichas e o resumo dizem o mesmo
    const equipment = eqWith(full)
    const sheets = [{ flights: new Array(20).fill({}) }]
    const day = daySummary(sheets, { equipment, aircraftId: 'M300RTK', batteryId: 'TB60' })
    expect(day).toEqual(vs(full, 20))
    const ops = opsSummary({ singleTimeS: 5000, usefulMin: 25, sets: vs(full, 4) })
    expect(ops).toMatchObject({ flights: 1, needed: 4, short: false })
    expect(ops.setsCheck.capacity).toBe(16)
  })

  it('guarda-se, exporta-se e lê-se um equipamento antigo sem o campo', () => {
    const eq = eqWith({ count: 8, recharged: 8 })
    expect(batteryFor(equipmentFromJson(equipmentToJson(eq)), 'M300RTK', 'TB60').recharged).toBe(8)
    const old = JSON.parse(JSON.stringify(eq))
    for (const a of Object.values(old.aircraft)) for (const b of a.batteries) delete b.recharged
    const read = loadEquipment({ getItem: () => JSON.stringify(old), setItem() {} })
    expect(batteryFor(read, 'M300RTK', 'TB60')).toMatchObject({ count: 8, recharged: null })
    const odd = (recharged) =>
      batteryFor(normalizeEquipment(eqWith({ recharged })), 'M300RTK', 'TB60').recharged
    expect([odd('5'), odd(-3), odd(2.6), odd(5000), odd('x')]).toEqual([5, 0, 3, 999, null])
    const { equipment, batteryId } = addBattery(eq, 'M300RTK', 'nova')
    expect(batteryFor(equipment, 'M300RTK', batteryId).recharged).toBeNull()
  })
})

describe('os voos pelos dias', () => {
  const flights = (counts) => {
    const out = []
    counts.forEach((k, b) => {
      for (let i = 0; i < k; i++)
        out.push({ blockId: out.length + 1, label: `${b}-${out.length + 1}`, baseId: `b${b}` })
    })
    return out
  }
  const sizes = (days) => days.map((d) => d.blockIds.length)
  /** Quantas bases ficam em mais do que um dia, contadas por fronteira. */
  const broken = (list, lens) => {
    let i = 0
    let k = 0
    for (const n of lens.slice(0, -1)) {
      i += n
      if (list[i].baseId === list[i - 1].baseId) k += 1
    }
    return k
  }

  it('enche os dias pela ordem de voo e não parte uma base se não for preciso', () => {
    expect(sizes(splitIntoDays(flights([20]), 16))).toEqual([16, 4])
    // 6 + 6 + 6 em dias de 10: a segunda base não se parte sem um dia a mais
    expect(sizes(splitIntoDays(flights([6, 6, 6]), 10))).toEqual([10, 8])
    // 6 + 5 + 6 em dias de 12: o primeiro dia acaba no fim da segunda base
    expect(sizes(splitIntoDays(flights([6, 5, 6]), 12))).toEqual([11, 6])
    const one = splitIntoDays(flights([2, 1]), 5)
    expect(one).toEqual([{ day: 1, blockIds: [1, 2, 3], labels: ['0-1', '0-2', '1-3'] }])
    for (const c of [null, undefined, 0, NaN]) expect(splitIntoDays(flights([3]), c)).toBeNull()
    expect(splitIntoDays([], 5)).toBeNull()
    expect(splitIntoDays(null, 5)).toBeNull()
  })

  it('em todos os casos pequenos: a ordem, o menor número de dias e as bases inteiras', () => {
    const rnd = seeded(3)
    /** Todas as maneiras de repartir n voos por d dias de até cap. */
    const ways = (n, d, cap) =>
      d === 0
        ? n === 0
          ? [[]]
          : []
        : Array.from({ length: Math.min(n, cap) }, (_, i) => i + 1).flatMap((k) =>
            ways(n - k, d - 1, cap).map((r) => [k, ...r]),
          )
    for (let k = 0; k < 150; k++) {
      const list = flights(
        Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => 1 + Math.floor(rnd() * 5)),
      )
      const cap = 1 + Math.floor(rnd() * 8)
      const days = splitIntoDays(list, cap)
      expect(days.flatMap((d) => d.blockIds)).toEqual(list.map((f) => f.blockId))
      expect(days.length).toBe(Math.ceil(list.length / cap))
      expect(Math.max(...sizes(days))).toBeLessThanOrEqual(cap)
      const best = Math.min(...ways(list.length, days.length, cap).map((w) => broken(list, w)))
      expect(broken(list, sizes(days))).toBe(best)
    }
  })

  it('a ordem de voo é a das bases; sem bases, a dos blocos', () => {
    const blocks = [{ id: 1 }, { id: 2 }]
    const byBlock = {
      1: { flight: 2, flightLabel: 'B-2', baseId: 'b' },
      2: { flight: 1, flightLabel: 'A-1', baseId: 'a' },
    }
    expect(flightsInOrder(blocks, byBlock).map((f) => f.label)).toEqual(['A-1', 'B-2'])
    expect(flightsInOrder([...blocks].reverse(), null).map((f) => f.label)).toEqual(['1', '2'])
    expect(flightsInOrder(null, null)).toEqual([])
  })
})

describe('os textos dos conjuntos', () => {
  const t = (key, v = {}) => `${key}(${Object.values(v).join(',')})`
  const old = { flights: 9, sets: 8, short: true }
  const day = { flights: 20, sets: 8, short: true, recharged: 8, capacity: 16, days: 2 }

  it('sem a capacidade do dia, os de antes; com ela, os dias', () => {
    expect(shortText(t, old, 'TB60')).toMatch(/^sets\.short\(/)
    expect(shortHint(t, old)).toBe('bases.sheet.setsShort()')
    expect(rechargedText(t, old)).toBe('')
    expect(sheetsDayText(t, old)).toMatch(/^bases\.sheet\.day\(/)
    expect(shortText(t, day, 'TB60')).toMatch(/^sets\.shortDays\(/)
    expect(shortHint(t, day)).toMatch(/^sets\.shortDaysHint\(/)
    expect(rechargedText(t, day)).toBe('sets.recharged(8)')
    expect(sheetsDayText(t, day)).toMatch(/^bases\.sheet\.days\(.*sets\.recharged\(8\)$/)
    expect(sheetsDayText(t, { flights: 3, sets: null, short: false })).toMatch(/dayUnknown/)
    const fits = { ...day, flights: 5, short: false, days: 1 }
    expect(shortText(t, fits, 'TB60') + shortHint(t, fits)).toBe('')
    expect(sheetsDayText(t, fits)).toMatch(/^bases\.sheet\.day\(/)
    // nenhum conjunto: não há dias a dizer
    const none = { flights: 2, sets: 0, short: true, recharged: 0, capacity: 0, days: null }
    expect(shortText(t, none, 'TB60')).toMatch(/^sets\.short\(/)
    expect(dayFlightsText(t, { day: 1, blockIds: [1, 2], labels: ['A-1', 'A-2'] })).toBe(
      'days.flights(2,A-1,A-2)',
    )
  })
})

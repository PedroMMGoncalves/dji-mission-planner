/**
 * Blocos rectangulares por bateria (src/mission/batteryBlocks.js, #174):
 * nunca mais voos do que os quadrados que cabem no tempo útil, nenhum voo
 * acima dele com a base no pior canto, a área toda coberta sem sobreposição
 * nem linhas repetidas, e a divisão dos projectos gravados tal como estava.
 */
import * as turf from '@turf/turf'
import { describe, expect, test } from 'vitest'
import { expectFast } from '../lib/perf.mjs'
import {
  BATTERY_BLOCKS_VERSION,
  batteryMosaic,
  buildBatteryBlocks,
  cellFlightTimes,
  chooseBatteryMosaic,
  usesBatteryBlocks,
} from '../../src/mission/batteryBlocks.js'
import { planSplit, blockSlack } from '../../src/mission/batteryPlan.js'
import { carryOverCells } from '../../src/mission/cellCarryOver.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { MOSAIC_VERSION, normalizeProject, serializeProject } from '../../src/mission/project.js'
import { longestEdgeBearing, validateRing } from '../../src/utils/geo.js'

const LAT = 39
const LON = -8
const MX = 111320 * Math.cos((LAT * Math.PI) / 180)
const MY = 110950
const ll = ([x, y]) => [LON + x / MX, LAT + y / MY]

const RECT_3X2 = [
  [0, 0],
  [3000, 0],
  [3000, 2000],
  [0, 2000],
]
const L_AREA = [
  [0, 0],
  [2500, 0],
  [2500, 900],
  [1100, 900],
  [1100, 2200],
  [0, 2200],
]
const U_AREA = [
  [0, 0],
  [1800, 0],
  [1800, 1600],
  [1300, 1600],
  [1300, 500],
  [500, 500],
  [500, 1600],
  [0, 1600],
]
/** Os parâmetros por omissão da câmara e do LiDAR, sem as sobreposições de plan(). */
const DENTES = {
  sideOverlap: DEFAULT_PARAMS.sideOverlap,
  frontOverlap: DEFAULT_PARAMS.frontOverlap,
  bufferPct: DEFAULT_PARAMS.bufferPct,
}
const P1 = { drone: { aircraftId: 'M300RTK', payloadId: 'P1' }, battery: { usefulMin: 28 } }
const L3 = { drone: { aircraftId: 'M400', payloadId: 'L3' }, battery: { usefulMin: 35 } }

function plan(area, { hw = P1, params = {}, split = {}, holes = [], ...rest } = {}) {
  const ring = area.map(ll)
  return planMissionFromProject({
    ...hw,
    ...rest,
    ring,
    holes: holes.map((h) => h.map(ll)),
    bases: rest.bases ?? [],
    params: {
      ...DEFAULT_PARAMS,
      altitude: 100,
      speed: 12,
      sideOverlap: 70,
      frontOverlap: 80,
      bufferPct: 0,
      angle: Math.round(longestEdgeBearing(ring)),
      ...params,
    },
    split: { ...DEFAULT_SPLIT, mode: 'battery', ...split },
  })
}
const squares = (area, opts = {}) => plan(area, { ...opts, split: { ...opts.split, mosaic: 2 } })

/** As opções do módulo a partir de um plano: as mesmas de planFromProject. */
const optsOf = (p, maxSideM = 1000) => ({
  holes: p.noFly ? p.noFly.holes : p.holes,
  usableS: p.usableS,
  maxSideM,
  zoneRadiusM: 100,
  fixedS: p.blocks[0].overheadS ?? 0,
  marginSideM: p.tileSide,
  planOpts: {
    spacingM: p.spacingM,
    angleDeg: p.params.angle,
    bufferPct: p.params.bufferPct,
    photoIntervalM: p.intervalM ?? 0,
    speed: p.speed,
    crosshatch: p.params.crosshatch,
    includeNadir: Boolean(p.params.crosshatch && p.params.includeNadir),
    overshootM: p.params.overshoot,
    tieLine: p.params.tieLine,
    photoMode: p.photoMode,
    waypointStops: p.params.waypointStops,
    ...(p.params.pcCoreMarks ? { coreMarks: true, coreBreakM: p.params.pcBreakM } : {}),
  },
})
const polyOf = (c) =>
  turf.polygon([[...c.ring, c.ring[0]], ...(c.holes ?? []).map((h) => [...h, h[0]])])

/** As células particionam a área: somam-na e não se sobrepõem. */
function expectPartition(p) {
  const { ring, holes } = p.noFly ?? p
  const area = turf.area(polyOf({ ring, holes }))
  const polys = p.mosaic.cells.map(polyOf)
  const sum = polys.reduce((t, x) => t + turf.area(x), 0)
  expect(Math.abs(sum / area - 1)).toBeLessThan(1e-4)
  for (let i = 0; i < polys.length; i++) {
    const a = turf.bbox(polys[i])
    for (let j = i + 1; j < polys.length; j++) {
      const b = turf.bbox(polys[j])
      if (a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3]) continue
      const x = turf.intersect(turf.featureCollection([polys[i], polys[j]]))
      expect(x ? turf.area(x) : 0).toBeLessThan(1)
    }
  }
}

describe('blocos rectangulares por bateria', () => {
  test('menos voos do que os quadrados, todos dentro do tempo útil e parecidos', () => {
    // o caso medido do #174: 303 voos com quadrados nas 30 combinações
    const antes = squares(L_AREA)
    const p = plan(L_AREA)
    // (12 desde que nenhuma célula passa do alcance visual: um dos 11 tinha
    // 1005 m de raio)
    expect(antes.blocks).toHaveLength(12)
    expect(p.mosaic.shape).toBe('rect')
    expect(p.blocks.length).toBeLessThanOrEqual(9)
    expect(p.blocks).toHaveLength(p.mosaic.cells.length)
    expect(p.mosaic.cells.map((c) => c.id)).toEqual(p.blocks.map((b) => b.id))
    expect(Math.max(...p.mosaic.timesS)).toBeLessThanOrEqual(p.usableS)
    // sem voos de poucos minutos (com quadrados o menor enchia 21 %)
    expect(Math.min(...p.mosaic.timesS)).toBeGreaterThan(0.6 * p.usableS)
    expectPartition(p)
  })

  test('o tempo confirmado é o do plano: rota, tempo fixo e uma base no pior canto', () => {
    const p = plan(RECT_3X2, { hw: L3, params: { altitude: 50, speed: 8, sideOverlap: 50 } })
    expect(p.mosaic.shape).toBe('rect')
    const fixo = p.blocks[0].overheadS
    expect(fixo).toBeGreaterThan(0) // as duas calibrações do IMU
    p.blocks.forEach((b, i) => {
      const t = p.mosaic.timesS[i]
      // zona de 100 m, ida e volta, e pelo menos a diagonal ou os dois lados
      const c = p.mosaic.cells[i]
      const perto = b.timeS + fixo + (200 + Math.hypot(c.alongM, c.acrossM) - 60) / p.speed
      const longe = b.timeS + fixo + (200 + 2.6 * Math.max(c.alongM, c.acrossM)) / p.speed
      expect(t).toBeGreaterThan(perto)
      expect(t).toBeLessThan(longe)
      expect(t).toBeLessThanOrEqual(p.usableS)
    })
  })

  test('nenhum lado passa do tecto, e o tecto escrito à mão conta', () => {
    for (const maxSide of [1000, 600]) {
      const p = plan(L_AREA, { split: { maxSide, maxSideAuto: false } })
      for (const c of p.mosaic.cells) {
        const lados = c.alongM ? [c.alongM, c.acrossM] : [p.tileSide]
        expect(Math.max(...lados)).toBeLessThanOrEqual(maxSide + p.spacingM)
      }
    }
  })

  test('os cortes através das linhas caem a meio de duas: nenhuma se repete nem falta', () => {
    const p = plan(RECT_3X2)
    const s = p.spacingM
    // ordenada (m, através das linhas, que correm a Este) de cada linha voada
    const porFaixa = new Map()
    p.blocks.forEach((b, i) => {
      const row = p.mosaic.cells[i].row
      const ys = b.lines.map((l) => (l[0][1] - LAT) * MY)
      porFaixa.set(row, [...(porFaixa.get(row) ?? []), ...ys])
    })
    expect(porFaixa.size).toBeGreaterThan(1)
    for (const ys of porFaixa.values()) {
      ys.sort((a, b) => a - b)
      for (let i = 1; i < ys.length; i++) {
        expect(ys[i] - ys[i - 1]).toBeGreaterThan(s - 1.5)
        expect(ys[i] - ys[i - 1]).toBeLessThan(s + 1.5)
      }
      // e as de fora ficam a meio espaçamento do contorno, no máximo
      expect(ys[0]).toBeLessThan(s / 2 + 1)
      expect(2000 - ys[ys.length - 1]).toBeLessThan(s / 2 + 1.5)
    }
    // o limite entre dois blocos da mesma faixa fica a meio das duas linhas
    let cortes = 0
    p.mosaic.cells.forEach((c, i) => {
      const base = Math.min(...c.ring.map((q) => (q[1] - LAT) * MY))
      if (base < 1) return
      const primeira = Math.min(...p.blocks[i].lines.map((l) => (l[0][1] - LAT) * MY))
      expect(Math.abs(primeira - base - s / 2)).toBeLessThan(1.5)
      cortes++
    })
    expect(cortes).toBeGreaterThan(5)
  })

  test('área em U com um buraco: cada bloco é uma peça só e nada fica de fora', () => {
    const buraco = [
      [700, 150],
      [900, 150],
      [900, 350],
      [700, 350],
    ]
    const p = plan(U_AREA, { holes: [buraco] })
    expectPartition(p)
    expect(p.blocks.length).toBeLessThanOrEqual(squares(U_AREA, { holes: [buraco] }).blocks.length)
    const media = p.mosaic.cells.reduce((t, c) => t + c.areaM2, 0) / p.mosaic.cells.length
    for (const c of p.mosaic.cells) expect(c.areaM2).toBeGreaterThan(0.1 * media)
  })

  test('mover ou acrescentar bases não muda os blocos, e a conta é determinista', () => {
    const a = plan(L_AREA)
    const b = plan(L_AREA, { bases: [{ id: 'x', label: 'A', point: ll([5000, 5000]) }] })
    expect(b.mosaic.cells).toEqual(a.mosaic.cells)
  })

  test('ficam os quadrados quando servem melhor, com a orientação à mão e no magnetómetro', () => {
    // dois quadrados de 1 km enchem um rectângulo de 2 × 1
    const p = plan(RECT_3X2, { hw: L3, params: { altitude: 100, speed: 12, sideOverlap: 50 } })
    expect(p.mosaic.shape).toBe('square')
    expect(p.mosaic.cells).toEqual(
      squares(RECT_3X2, { hw: L3, params: { altitude: 100, speed: 12, sideOverlap: 50 } }).mosaic
        .cells,
    )
    const base = { mode: 'battery', mosaic: BATTERY_BLOCKS_VERSION }
    expect(usesBatteryBlocks(base)).toBe(true)
    expect(usesBatteryBlocks(base, true)).toBe(false)
    expect(usesBatteryBlocks({ ...base, tileOrientationAuto: false })).toBe(false)
    expect(usesBatteryBlocks({ ...base, mode: 'tiles' })).toBe(false)
    expect(usesBatteryBlocks({ ...base, mosaic: 2 })).toBe(false)
    expect(usesBatteryBlocks(null)).toBe(false)
    const mag = { drone: { aircraftId: 'M300RTK', payloadId: 'R3' }, battery: P1.battery }
    const m = plan(L_AREA, { hw: mag })
    expect(m.sensor.type).toBe('magnetometer')
    expect(m.mosaic).toEqual(squares(L_AREA, { hw: mag }).mosaic)
  })

  test('quadrados que passam do tempo útil não contam: partem-se ou dão lugar aos blocos', () => {
    const p = plan(L_AREA)
    const o = optsOf(p)
    const grande = { cells: [{ ring: L_AREA.map(ll), holes: [] }] }
    // um só «quadrado» com a área toda não cabe numa bateria
    expect(cellFlightTimes(p.ring, grande.cells, o)[0]).toBeGreaterThan(p.usableS)
    const r = chooseBatteryMosaic(p.ring, grande, o)
    expect(r.shape).toBe('rect')
    expect(Math.max(...r.timesS)).toBeLessThanOrEqual(p.usableS)
    // sem quadrados (demasiadas células), ficam os blocos
    expect(chooseBatteryMosaic(p.ring, { error: 'too-many-cells' }, o).shape).toBe('rect')
    // sem bateria não há o que medir
    const q = squares(L_AREA).mosaic
    expect(
      batteryMosaic(p.ring, q, { ...o, usableS: 0, split: { ...DEFAULT_SPLIT, mode: 'battery' } }),
    ).toBe(q)
  })

  test('entradas impossíveis dão um código, e ficam os quadrados', () => {
    const p = plan(L_AREA)
    const o = optsOf(p)
    expect(buildBatteryBlocks(p.ring, { ...o, usableS: 0 }).error).toBe('invalid')
    expect(buildBatteryBlocks(p.ring.slice(0, 2), o).error).toBe('invalid')
    expect(buildBatteryBlocks([p.ring[0], p.ring[1], p.ring[1]], o).error).toBe('invalid')
    expect(buildBatteryBlocks(p.ring, { ...o, maxCells: 3 }).error).toBe('too-many-cells')
    expect(buildBatteryBlocks(p.ring, { ...o, usableS: 30 }).error).toBe('no-fit')
    const muitas = { ...o, planOpts: { ...o.planOpts, spacingM: 0.5 } }
    expect(buildBatteryBlocks(p.ring, muitas).error).toBe('invalid')
    const q = squares(L_AREA).mosaic
    expect(chooseBatteryMosaic(p.ring, q, { ...o, usableS: 30 })).toEqual({ ...q, shape: 'square' })
  })

  test('arestas quase paralelas às faixas: nem pontas de 1 m como voos, nem blocos para lá do tecto', () => {
    // um Z com o rumo das linhas a menos de meio grau da aresta: havia um
    // «voo» de 1 × 1472 m
    const z = [
      [0, 0],
      [1213, -1802],
      [2434, -981],
      [2070, -440],
      [3434, 478],
      [3010, 1109],
      [1646, 191],
      [1221, 822],
    ]
    for (const [angle, spacing] of [
      [146, 75.7],
      [145, 40],
      [56, 60],
    ]) {
      const p = plan(z, {
        hw: L3,
        params: { angle, speed: 5, spacingMode: 'manual', manualSpacing: spacing },
      })
      expectPartition(p)
      expect(p.mosaic.shape).toBe('rect')
      for (const c of p.mosaic.cells) {
        expect(Math.min(c.alongM, c.acrossM)).toBeGreaterThan(50)
        expect(Math.max(c.alongM, c.acrossM)).toBeLessThanOrEqual(1000 + spacing)
      }
    }
  })

  test('bocados pequenos juntam-se ao vizinho quando cabem', () => {
    // um dente de 60 m a sair de um rectângulo: não é um voo só dele
    const dente = [
      [0, 0],
      [1500, 0],
      [1500, 500],
      [800, 500],
      [800, 700],
      [740, 700],
      [740, 500],
      [0, 500],
    ]
    for (const angle of [90, 0, 45]) {
      const p = plan(dente, { params: { angle } })
      expectPartition(p)
      const cells = p.mosaic.cells
      const media = cells.reduce((t, c) => t + c.areaM2, 0) / cells.length
      for (const c of cells) expect(c.areaM2).toBeGreaterThan(0.2 * media)
    }
  })

  test('casos apanhados ao acaso: fusões entre faixas e bordos que passavam do tecto', () => {
    const casos = [
      // dois restos de faixas vizinhas fazem um voo
      [
        16,
        133,
        1000,
        [
          [-46, -1014],
          [688, -753],
          [1068, -48],
          [492, 449],
          [37, 816],
          [-666, 729],
          [-994, 45],
          [-646, -590],
        ],
      ],
      [
        19,
        42,
        400,
        [
          [-4, 293],
          [-249, 289],
          [-517, 85],
          [-284, -169],
          [-104, -296],
          [169, -446],
          [390, -219],
          [454, 86],
          [312, 381],
        ],
      ],
      // um bordo oblíquo a sair das linhas passava do tecto de 400 m
      [
        10,
        23,
        400,
        [
          [-473, -182],
          [36, -689],
          [438, -117],
          [237, 365],
          [-509, 628],
        ],
      ],
    ]
    for (const [usefulMin, angle, maxSide, area] of casos) {
      const p = plan(area, {
        hw: { ...P1, battery: { usefulMin } },
        params: { angle },
        split: { maxSide, maxSideAuto: false },
      })
      expectPartition(p)
      const r = buildBatteryBlocks(p.ring, optsOf(p, maxSide))
      expect(Math.max(...r.timesS)).toBeLessThanOrEqual(p.usableS)
      for (const c of r.cells)
        expect(Math.max(c.alongM, c.acrossM)).toBeLessThanOrEqual(maxSide + p.spacingM)
      expect(r.cells.length).toBeGreaterThanOrEqual(p.blocks.length)
    }
  })

  // braços separados por reentrâncias (#201)
  const dentes = (w, h) => [
    [0, 0],
    [w, 0],
    [w, h],
    [0.8 * w, h],
    [0.8 * w, 0.3 * h],
    [0.6 * w, 0.3 * h],
    [0.6 * w, h],
    [0.4 * w, h],
    [0.4 * w, 0.3 * h],
    [0.2 * w, 0.3 * h],
    [0.2 * w, h],
    [0, h],
  ]
  test.each([
    ['P1', P1, 28, 10, 2],
    ['L3', L3, 28, 8, 2],
    ['L3 com menos bateria', L3, 20, 12, 3],
  ])('área em E de 800 × 600 m, %s: sem voos a mais', (_, hw, usefulMin, speed, flights) => {
    const o = { hw: { ...hw, battery: { usefulMin } } }
    const params = { angle: 90, speed, ...DENTES }
    const p = plan(dentes(800, 600), { ...o, params })
    expect(p.blocks.length).toBe(flights)
    expectPartition(p)
    const times = cellFlightTimes(p.ring, p.mosaic.cells, optsOf(p))
    expect(Math.max(...times)).toBeLessThanOrEqual(p.usableS)
    // a divisão dos projectos gravados com os quadrados não muda
    const q = squares(dentes(800, 600), { ...o, params })
    expect(q.mosaic).not.toHaveProperty('timesS')
  })

  test('áreas ao acaso, côncavas e com buracos: menos voos, dentro do tempo e sem vazios', () => {
    let seed = 174
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    const estrela = (r, n, j) => {
      const fase = rnd() * 6.28
      return Array.from({ length: n }, (_, i) => {
        const a = fase + (2 * Math.PI * (i + 0.35 * (rnd() - 0.5))) / n
        const q = r * (1 - j * rnd())
        return [q * Math.cos(a), q * Math.sin(a)]
      })
    }
    let voos = 0
    let antes = 0
    let feitas = 0
    for (let i = 0; i < 16; i++) {
      const area = estrela(500 + rnd() * 800, 5 + Math.floor(rnd() * 9), rnd() * 0.65)
      const buraco = estrela(40 + rnd() * 100, 5, 0.3)
      const dentro = turf.booleanContains(
        polyOf({ ring: area.map(ll) }),
        polyOf({ ring: buraco.map(ll) }),
      )
      const holes = i % 3 === 0 && dentro ? [buraco] : []
      if (
        !validateRing(
          area.map(ll),
          holes.map((h) => h.map(ll)),
        ).valid
      )
        continue
      const crosshatch = i % 5 === 0
      const opts = {
        hw: i % 2 ? P1 : L3,
        holes,
        params: {
          angle: Math.round(rnd() * 180),
          altitude: 70 + Math.round(rnd() * 40),
          sideOverlap: 50,
          crosshatch,
          includeNadir: crosshatch && i % 2 === 0,
          bufferPct: i % 4 === 0 ? 10 : 0,
          tieLine: i % 4 === 1,
          overshoot: i % 4 === 2 ? 20 : 0,
          ...(i % 8 === 7 ? { triggerMode: 'waypoint', waypointStops: 'all' } : {}),
        },
      }
      const q = squares(area, opts)
      const p = plan(area, opts)
      expect(p.planError).toBeNull()
      expectPartition(p)
      const tempos = cellFlightTimes(p.ring, p.mosaic.cells, optsOf(p))
      expect(Math.max(...tempos), `área ${i}`).toBeLessThanOrEqual(p.usableS)
      const dosQuadrados = cellFlightTimes(q.ring, q.mosaic.cells, optsOf(q))
      if (Math.max(...dosQuadrados) <= q.usableS)
        expect(p.blocks.length, `área ${i}`).toBeLessThanOrEqual(q.blocks.length)
      voos += p.blocks.length
      antes += q.blocks.length
      feitas++
    }
    expect(feitas).toBeGreaterThan(10)
    expect(voos).toBeLessThan(antes)
  }, 60000)

  test('é rápido numa área vulgar (< 100 ms) e limitado numa enorme', () => {
    const p = plan(L_AREA)
    const o = optsOf(p)
    buildBatteryBlocks(p.ring, o) // aquecimento do JIT
    let t = performance.now()
    buildBatteryBlocks(p.ring, o)
    expectFast(performance.now() - t, 100, 'blocos por bateria, 3,7 km2')
    const grande = L_AREA.map(([x, y]) => ll([2 * x, 2 * y]))
    t = performance.now()
    const r = buildBatteryBlocks(grande, o)
    expect(r.cells.length).toBeGreaterThan(20)
    expectFast(performance.now() - t, 1000, 'blocos por bateria, 15 km2')
  })
})

describe('projectos gravados', () => {
  const gravado = (split, extra = {}) => ({
    version: 2,
    drone: P1.drone,
    battery: { batteryId: null, usefulMin: 28 },
    params: { ...DEFAULT_PARAMS, altitude: 100, speed: 12, angle: 90 },
    ring: L_AREA.map(ll),
    bases: [{ id: 'b1', label: 'A', point: ll([0, 0]), radiusM: null }],
    blockBase: { 3: 'b1' },
    disabledTiles: [1, 4],
    ...extra,
    split,
  })

  test('na «Bateria», um projecto anterior mantém os quadrados, as células e as bases', () => {
    const n = normalizeProject(gravado({ mode: 'battery', mosaic: 2 }))
    expect(n.split.mosaic).toBe(2)
    expect(n.legacyMosaic).toBeUndefined()
    expect([...n.disabledTiles]).toEqual([1, 4])
    expect(n.blockBase).toEqual({ 3: 'b1' })
    const p = planMissionFromProject(n)
    expect(p.mosaic.shape).toBeUndefined()
    expect(p.mosaic.cells[0].square).toBeDefined()
    // gravado outra vez, continua com eles
    const outra = normalizeProject(JSON.parse(JSON.stringify(serializeProject(n))))
    expect(outra.split.mosaic).toBe(2)
    expect([...outra.disabledTiles]).toEqual([1, 4])
    // ao refazer, as células desactivadas e as atribuições passam por sobreposição
    const novo = planMissionFromProject({
      ...n,
      split: { ...n.split, mosaic: MOSAIC_VERSION },
      disabledTiles: new Set(),
    })
    expect(novo.mosaic.shape).toBe('rect')
    const refs = (cells) => cells.map((c, i) => ({ id: i, ring: c.ring }))
    const passou = carryOverCells({
      oldRing: n.ring,
      newRing: n.ring,
      oldCells: refs(p.mosaic.cells),
      newCells: refs(novo.mosaic.cells),
      disabled: new Set(p.mosaic.cells.map((_, i) => i)),
    })
    expect(passou.sameArea).toBe(true)
    expect(passou.disabled.size).toBeGreaterThan(0)
  })

  test('nos outros modos vale a geração de agora; a bateria lembrada conta como gravada', () => {
    expect(normalizeProject(gravado({ mode: 'tiles', mosaic: 2 })).split.mosaic).toBe(
      MOSAIC_VERSION,
    )
    const tiles = normalizeProject(gravado({ mode: 'tiles', mosaic: 2 }))
    expect([...tiles.disabledTiles]).toEqual([1, 4])
    // com células desligadas noutra divisão, fica a geração em que se desligaram
    // (a 1: a grelha anterior à marca), até se voltar a uma divisão em células
    expect(normalizeProject(gravado({ mode: 'none' })).split.mosaic).toBe(1)
    expect(normalizeProject(gravado({ mode: 'none', mosaic: 2 })).split.mosaic).toBe(2)
    for (const mosaic of [undefined, 2]) {
      const sem = gravado({ mode: 'none', mosaic }, { disabledTiles: [], blockBase: {} })
      expect(normalizeProject(sem).split.mosaic).toBe(MOSAIC_VERSION)
    }
    expect(normalizeProject(gravado({ mode: 'battery', mosaic: 3 })).split.mosaic).toBe(3)
    const lembrada = gravado(
      { mode: 'none', mosaic: 2 },
      { modeMemory: { drone: P1.drone, params: {}, splitMode: 'battery' } },
    )
    expect(normalizeProject(lembrada).split.mosaic).toBe(2)
    // anterior aos quadrados recortados: traduz-se para eles, como até aqui
    const antigo = normalizeProject(gravado({ mode: 'battery' }))
    expect(antigo.split.mosaic).toBe(2)
    expect([...antigo.legacyMosaic.disabled]).toEqual([1, 4])
  })
})

describe('folga por voo (split.slackPct, #174 e #178)', () => {
  const terrain = {
    resolutionM: 30,
    verticalDatum: {},
    elevationAt: (lon, lat) =>
      200 +
      70 *
        Math.sin((2 * Math.PI * (lon - LON) * MX) / 500) *
        Math.cos((2 * Math.PI * (lat - LAT) * MY) / 500),
  }
  const base = (p, i) => ({ id: `b${i}`, label: 'ABCD'[i], point: ll(p), radiusM: null })
  const n = {
    ...P1,
    battery: { usefulMin: 32 },
    ring: RECT_3X2.map(ll),
    bases: [
      [750, 500],
      [2250, 500],
      [750, 1500],
      [2250, 1500],
    ].map(base),
    params: { ...DEFAULT_PARAMS, altitude: 80, speed: 8, angle: 90 },
    split: { ...DEFAULT_SPLIT, mode: 'battery' },
    terrainFollow: { enabled: true, tolerance: 2 },
  }
  const flat = { vlosM: 1000 }
  const ctx = { ...flat, terrain }
  const withSlack = (p, slackPct) => ({ ...p, split: { ...p.split, slackPct } })
  const oneBase = { ...n, bases: [base([1500, 1000], 0)] }

  test('a folga proposta faz caber todos os voos, com o relevo e com uma base longe', () => {
    // em planta e com as quatro bases, cabem todos
    expect(planSplit(n, 'battery', flat).use.over).toBe(0)
    expect(blockSlack(n, flat)).toBeNull()
    for (const [p, c] of [
      [n, ctx],
      [oneBase, flat],
      [oneBase, ctx],
    ]) {
      const now = planSplit(p, 'battery', c).use
      expect(now.over).toBeGreaterThan(0)
      const s = blockSlack(p, c)
      expect(s.pct).toBeGreaterThan(0)
      expect(s.flightsNow).toBe(now.flights)
      const after = planSplit(withSlack(p, s.pct), 'battery', c).use
      expect(after.over).toBe(0)
      expect(after.flights).toBe(s.flights)
      expect(blockSlack(withSlack(p, s.pct), c)).toBeNull()
    }
  }, 120000)

  test('propõe-se uma folga sempre que haja uma que sirva, com os menos voos (#201)', () => {
    const far = (hw, usefulMin, [w, h], d, speed) => ({
      ...hw,
      battery: { usefulMin },
      ring: [
        [0, 0],
        [w, 0],
        [w, h],
        [0, h],
      ].map(ll),
      bases: [base([-d, h / 2], 0)],
      params: { ...DEFAULT_PARAMS, altitude: 100, speed, angle: 90 },
      split: { ...DEFAULT_SPLIT, mode: 'battery' },
    })
    // a subida pelo que falta ao pior voo passa por cima das que servem
    for (const p of [
      far(P1, 35, [1500, 1000], 300, 8),
      far(L3, 20, [1500, 1000], 600, 12),
      far(P1, 28, [2000, 1500], 900, 8),
    ]) {
      const s = blockSlack(p, flat)
      expect(s).not.toBeNull()
      const use = planSplit(withSlack(p, s.pct), 'battery', flat).use
      expect(use.over).toBe(0)
      expect(use.flights).toBe(s.flights)
    }
    // e das que servem fica a de menos voos (dava 28 %, com 13 voos)
    const s = blockSlack(far(P1, 28, [2000, 1500], 600, 8), flat)
    expect(s.flights).toBeLessThan(13)
    expect(s.pct).toBeLessThan(28)
  }, 120000)

  test('não se propõe nos quadrados gravados, noutra divisão, nem quando não resolve', () => {
    expect(blockSlack({ ...n, split: { ...n.split, mosaic: 2 } }, ctx)).toBeNull()
    expect(blockSlack({ ...n, split: { ...n.split, mode: 'lines' } }, ctx)).toBeNull()
    expect(blockSlack({ ...n, bases: [base([-9000, 0], 0)] }, ctx)).toBeNull()
  }, 120000)

  test('grava-se dentro dos limites, e a zero os blocos são os de sempre', () => {
    const read = (split) =>
      normalizeProject({ ...serializeProject({ ring: n.ring, split }), split }).split
    expect(read({ mode: 'battery', slackPct: 90 }).slackPct).toBe(30)
    expect(read({ mode: 'battery', slackPct: 'x' }).slackPct).toBe(0)
    expect(read({ mode: 'battery' })).not.toHaveProperty('slackPct')
    const { slackPct: _, ...without } = n.split
    expect(planMissionFromProject({ ...n, split: without }).mosaic).toEqual(
      planMissionFromProject(n).mosaic,
    )
  })
})

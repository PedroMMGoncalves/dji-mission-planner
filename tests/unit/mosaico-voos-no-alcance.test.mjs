/**
 * Cada voo do mosaico e da divisão por bateria cabe no alcance visual: o menor
 * círculo que contém a rota tem raio até ao alcance menos a zona de descolagem
 * (flightRadiusFor), a mesma medida dos «Blocos» do magnetómetro. Numa área
 * estreita, as células fundiam-se pela área, sem olhar ao comprimento.
 *
 * O que NÃO se verifica: o desvio à volta de uma zona a não sobrevoar.
 */
import { describe, expect, test } from 'vitest'
import { buildBatteryBlocks } from '../../src/mission/batteryBlocks.js'
import { cellSight, onContour } from '../../src/mission/cellSight.js'
import { timeModelFor } from '../../src/mission/magnetometer.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { buildSquareMosaic } from '../../src/mission/squareMosaic.js'
import { enclosingRadius, flightRadiusFor } from '../../src/mission/takeoffZones.js'

const kx = 111320 * Math.cos((38.04 * Math.PI) / 180)
const ky = 110950
const P = ([x, y]) => [-8.42 + x / kx, 38.04 + y / ky]
const rect = (w, h, x = 0, y = 0) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
]
const SHAPES = {
  'rectângulo 200 × 150': rect(200, 150),
  'estreita 1200 × 25': rect(1200, 25),
  'estreita 2500 × 25': rect(2500, 25),
  U: [
    [0, 0],
    [1200, 0],
    [1200, 900],
    [850, 900],
    [850, 300],
    [350, 300],
    [350, 900],
    [0, 900],
  ],
  'com buraco': rect(700, 600),
  'octógono 2 × 1,9 km': [
    [600, 0],
    [1400, 0],
    [2000, 550],
    [2000, 1350],
    [1400, 1900],
    [600, 1900],
    [0, 1350],
    [0, 550],
  ],
}
const HOLES = { 'com buraco': [rect(150, 150, 280, 230)] }
const CAMERA = { aircraftId: 'M3E', payloadId: 'M3E_WIDE' }
const LIDAR = { aircraftId: 'M400', payloadId: 'L3' }
const MAG = { aircraftId: 'M400', payloadId: 'R3' }
const PARAMS = {
  M3E_WIDE: { altitude: 80, speed: 8, frontOverlap: 80, sideOverlap: 70 },
  L3: { altitude: 80, speed: 8, sideOverlap: 50 },
  R3: { altitude: 50, manualSpacing: 50, speed: 10 },
}
const plan = (
  pts,
  {
    drone = CAMERA,
    holes = [],
    params = {},
    split = {},
    vlosM = 500,
    zoneRadiusM = 100,
    battery = 32,
    ...rest
  } = {},
) =>
  planMissionFromProject(
    {
      drone,
      ring: pts.map(P),
      holes: holes.map((h) => h.map(P)),
      params: { ...PARAMS[drone.payloadId], angle: 0, ...params },
      battery: { usefulMin: battery },
      // (o magnetómetro em «Bateria» com os quadrados dos projectos com voos feitos;
      // os outros dividem-se em «Blocos», abaixo)
      split: { mode: 'tiles', tileSize: 250, keptCells: true, ...split },
      ...rest,
    },
    { vlosM, zoneRadiusM },
  )
const radii = (m) => m.blocks.map((b) => enclosingRadius(b.waypoints))
const widest = (m) => Math.max(...radii(m))
/** O tempo de cada voo com o fixo e o trânsito que o preflight conta sem base (min). */
const minutes = (m) => {
  const { overheadS } = timeModelFor(m.params, m.sensor.type)
  return m.blocks.map((b) => (b.timeS + overheadS + (b.selfTransitS ?? 0)) / 60)
}
const areaOf = (m) => m.mosaic.cells.reduce((t, c) => t + c.areaM2, 0)

describe('uma área estreita não dá um voo maior do que o alcance', () => {
  test('1200 × 25 m, mosaico de 250 m e «bateria», alcance de 500 m', () => {
    for (const mode of ['tiles', 'battery']) {
      const m = plan(rect(1200, 25), { split: { mode } })
      expect(widest(m), mode).toBeLessThanOrEqual(400)
      // e sem cortar mais do que o preciso
      expect(m.blocks, mode).toHaveLength(2)
      expect(areaOf(m) / 30000).toBeCloseTo(1, 2)
    }
  })
  test('2500 × 25 m, mosaico de 250 m', () => {
    const m = plan(rect(2500, 25))
    expect(widest(m)).toBeLessThanOrEqual(400)
    expect(m.blocks.length).toBeLessThanOrEqual(5)
    expect(areaOf(m) / 62500).toBeCloseTo(1, 2)
  })
  test('magnetómetro, com linhas de controlo e margem de 100 m', () => {
    for (const mode of ['tiles', 'battery'])
      for (const angle of [0, 85, 137]) {
        const params = { angle, magMargin: true, magMarginM: 100 }
        const m = plan(rect(1200, 25), { drone: MAG, params, split: { mode }, battery: 35 })
        expect(widest(m), `${mode} ${angle}°`).toBeLessThanOrEqual(400)
      }
  })
})

describe('o lado do quadrado também cabe', () => {
  test('um lado escrito à mão maior do que o alcance baixa; um que cabe não muda', () => {
    const m = plan(rect(1500, 1500), { split: { tileSize: 750 } })
    expect(m.tileSide).toBeLessThan(750)
    expect(m.tileSide).toBeGreaterThanOrEqual(500)
    expect(widest(m)).toBeLessThanOrEqual(400)
    expect(plan(rect(1500, 1500), { split: { tileSize: 500 } }).tileSide).toBe(500)
    // uma área que cabe inteira não precisa de um lado menor
    const one = plan(rect(200, 150), { split: { tileSize: 1000 } })
    expect(one.tileSide).toBe(1000)
    expect(one.blocks).toHaveLength(1)
  })
  test('o tecto escrito à mão na «bateria» também', () => {
    const split = { mode: 'battery', maxSide: 900, maxSideAuto: false }
    for (const mosaic of [2, 3]) {
      const m = plan(rect(2000, 1500), { drone: LIDAR, split: { ...split, mosaic }, battery: 60 })
      expect(widest(m), `geração ${mosaic}`).toBeLessThanOrEqual(400)
    }
  })
  test('uma zona de descolagem maior conta', () => {
    const m = plan(rect(1500, 1500), { split: { tileSize: 500 }, zoneRadiusM: 200 })
    expect(widest(m)).toBeLessThanOrEqual(300)
  })
  test('com células a mais fica o último mosaico que se podia fazer, e o preflight avisa', () => {
    const m = plan(rect(9000, 9000), { split: { tileSize: 1000 }, vlosM: 200 })
    expect(m.planError).toBeNull()
    expect(m.mosaic.cells.length).toBeLessThanOrEqual(800)
    expect(widest(m)).toBeGreaterThan(flightRadiusFor(200))
  })
})

describe('propriedade: nenhum voo de mosaico ou «bateria» passa do alcance', () => {
  const combos = [
    ['câmara', CAMERA, {}],
    ['câmara, margem e dupla grelha', CAMERA, { bufferPct: 10, crosshatch: true }],
    ['LiDAR', LIDAR, {}],
    ['LiDAR, fiada', LIDAR, { tieLine: true, overshoot: 20 }],
    ['magnetómetro', MAG, {}],
    ['magnetómetro, margem', MAG, { magMargin: true, magMarginM: 100 }],
  ]
  for (const [nome, drone, params] of combos)
    test(
      nome,
      () => {
        for (const [shape, pts] of Object.entries(SHAPES))
          for (const angle of shape.startsWith('octógono') ? [0, 137] : [0, 45, 85, 137])
            for (const vlosM of [500, 1000])
              for (const mode of ['tiles', 'battery']) {
                const m = plan(pts, {
                  drone,
                  holes: HOLES[shape],
                  params: { ...params, angle },
                  split: { mode },
                  vlosM,
                  battery: 35,
                })
                const k = `${shape}, ${angle}°, ${mode}, alcance ${vlosM}`
                expect(m.planError, k).toBeNull()
                expect(widest(m), k).toBeLessThanOrEqual(flightRadiusFor(vlosM) + 0.01)
                const holesM2 = shape === 'com buraco' ? 22500 : 0
                const ringM2 = Math.abs(
                  pts.reduce((t, [x, y], i) => {
                    const [x2, y2] = pts[(i + 1) % pts.length]
                    return t + x * y2 - x2 * y
                  }, 0) / 2,
                )
                expect(areaOf(m) / (ringM2 - holesM2), k).toBeCloseTo(1, 2)
              }
      },
      // com a cobertura, no CI, o do magnetómetro leva 90 a 130 s
      300000,
    )
})

test('o magnetómetro em «Bateria», em blocos ligados, também não passa do alcance', () => {
  for (const [shape, pts] of Object.entries(SHAPES))
    for (const angle of [0, 45, 137])
      for (const vlosM of [500, 1000])
        for (const params of [{}, { magMargin: true, magMarginM: 100 }]) {
          const m = plan(pts, {
            ...{ drone: MAG, holes: HOLES[shape], vlosM, battery: 35 },
            params: { ...params, angle, magControlEvery: 5 },
            split: { mode: 'battery', keptCells: undefined },
          })
          const k = `${shape}, ${angle}°, alcance ${vlosM}`
          expect(m.splitUsed.mode, k).toBe('blocks')
          expect(m.planError, k).toBeNull()
          expect(widest(m), k).toBeLessThanOrEqual(flightRadiusFor(vlosM) + 0.01)
          expect(Math.max(...minutes(m)), k).toBeLessThanOrEqual(35.01)
        }
}, 120000)

describe('a margem do magnetómetro conta dos lados todos que dão para fora', () => {
  const margin = { magMargin: true, magMarginM: 100 }
  const bySplit = (pts, angle, vlosM, extra = {}) =>
    plan(pts, {
      drone: MAG,
      params: { ...margin, angle },
      split: { mode: 'battery' },
      vlosM,
      battery: 35,
      ...extra,
    })

  // um teste por caso: juntos passavam do limite de tempo numa máquina lenta
  test.each([25, 35].flatMap((battery) => [0, 45, 85, 137].map((angle) => [battery, angle])))(
    'uma tira de 25 m voa 225: não se junta mais do que cabe em %i min, a %i°',
    (battery, angle) => {
      for (const pts of [rect(1200, 25), rect(2500, 25)]) {
        const m = bySplit(pts, angle, 1000, { battery })
        expect(Math.max(...minutes(m)), `${pts[1][0]} m`).toBeLessThanOrEqual(battery)
      }
    },
  )

  test('o caso da matriz, um voo de 38,4 min para 35, divide-se em dois', () => {
    expect(bySplit(rect(1200, 25), 45, 1000).blocks).toHaveLength(2)
  })

  test('uma área do tamanho de um bloco cresce dos dois lados: o lado baixa', () => {
    const m = bySplit(rect(480, 480), 0, 1000)
    expect(Math.max(...minutes(m))).toBeLessThanOrEqual(35)
    expect(m.blocks).toHaveLength(2)
  })

  test('sem margem nada muda, e uma área grande com margem mantém o lado', () => {
    expect(bySplit(rect(480, 480), 0, 1000, { params: { angle: 0 } }).blocks).toHaveLength(1)
    const big = bySplit(rect(2000, 1500), 0, 1000)
    expect(big.tileSide).toBe(490)
    expect(Math.max(...minutes(big))).toBeLessThanOrEqual(35)
  })
})

describe('a conta de uma célula (cellSight)', () => {
  const base = { flightRadiusM: 400, spacingM: 50 }
  test('é por excesso do voo verdadeiro, com cada coisa que passa do contorno', () => {
    const ring = rect(400, 300).map(P)
    const plain = cellSight(base).radiusM(ring)
    expect(plain).toBeCloseTo(250, 0)
    expect(cellSight({ ...base, overshootM: 20 }).radiusM(ring)).toBeGreaterThan(plain)
    expect(cellSight({ ...base, marginM: 50 }).radiusM(ring)).toBeGreaterThan(plain + 49)
    const ties = { tieLine: true, tieEveryM: 250 }
    expect(cellSight({ ...base, ...ties }).radiusM(ring)).toBeGreaterThan(plain)
    // só os vértices no contorno da área levam a margem
    const contour = onContour(rect(4000, 3000).map(P))
    const corner = cellSight({ ...base, marginM: 100, contour })
    const inner = rect(400, 300, 1000, 1000).map(P)
    expect(corner.radiusM(inner)).toBeCloseTo(plain, 0)
    expect(corner.radiusM(ring)).toBeGreaterThan(plain + 50)
    // (a margem conta-se por um octógono circunscrito: até 8,3 % por excesso)
    expect(corner.radiusM(ring)).toBeLessThan(plain + 109)
  })
})

describe('buildSquareMosaic e buildBatteryBlocks com um alcance', () => {
  test('sem `inSight` as tiras juntam-se como antes', () => {
    const ring = rect(1200, 25).map(P)
    const all = buildSquareMosaic(ring, { sideM: 250 })
    expect(all.cells).toHaveLength(1)
    const { fits } = cellSight({ flightRadiusM: 400, spacingM: 50 })
    expect(buildSquareMosaic(ring, { sideM: 250, inSight: fits }).cells).toHaveLength(2)
  })
  test('nenhum bloco à vista: devolve um erro, e ficam os quadrados', () => {
    const opts = {
      usableS: 1800,
      maxSideM: 500,
      planOpts: { spacingM: 40, angleDeg: 0, speed: 8, photoIntervalM: 0 },
      inSight: () => false,
    }
    expect(buildBatteryBlocks(rect(200, 150).map(P), opts)).toEqual({ error: 'no-fit' })
  })
})

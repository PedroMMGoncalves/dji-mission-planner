/**
 * O que o LiDAR varre sobre o relevo (#175, src/mission/lidarCoverage.js), o
 * que o preflight diz disso, e as propostas que o resolvem ou dão a densidade
 * pretendida (#176, src/mission/lidarProposal.js). As propostas são sempre
 * verificadas com o motor da aplicação: aplicá-las tem de dar o que dizem.
 */
import { describe, expect, test } from 'vitest'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import {
  MIN_LIDAR_SIDE_OVERLAP_PCT,
  areaLidarCoverage,
  flownTracks,
  groundGrid,
  lidarCoverage,
  swathReachM,
} from '../../src/mission/lidarCoverage.js'
import {
  MAX_PROPOSED_OVERLAP_PCT,
  coverEdge,
  coverageAdvice,
  densityProposal,
  densityProposalAsync,
  followResolves,
  planLidar,
  proposalCost,
  tightenLines,
} from '../../src/mission/lidarProposal.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { lidarPasses, lidarPointDensity } from '../../src/utils/geo.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const [LON, LAT] = [-8, 39]
const KX = metersPerDegLon(LAT)
const ll = ([x, y]) => [LON + x / KX, LAT + y / M_PER_DEG_LAT]
const xy = ([lon, lat]) => [(lon - LON) * KX, (lat - LAT) * M_PER_DEG_LAT]
const rect = (w, h) =>
  [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ].map(ll)
const ground = (f, resolutionM = 20) => ({
  elevationAt: (lon, lat) => f(...xy([lon, lat])),
  resolutionM,
})
const hill =
  (h, x0 = 700, y0 = 400, s = 150) =>
  (x, y) =>
    100 + h * Math.exp(-((x - x0) ** 2 + (y - y0) ** 2) / (2 * s * s))
const FLAT = () => 100
const T45 = Math.tan((45 * Math.PI) / 180)

/** Linhas a leste, a cotas fixas, de x0 a x1. */
const lines = (ys, z = 200, x0 = 0, x1 = 1000) =>
  ys.map((y, i) => [
    [...ll([x0, y]), Array.isArray(z) ? z[i] : z],
    [...ll([x1, y]), Array.isArray(z) ? z[i] : z],
  ])
/** Área de 1000 × 400 m, linhas a leste, faixa de 90° (meia largura = altura). */
const measure = (o = {}) => {
  const { f = FLAT, ring = rect(1000, 400), holes = null, ...rest } = o
  return lidarCoverage({
    tracks: lines([50, 150, 250, 350]),
    areas: [{ ring, holes }],
    angleDeg: 90,
    spacingM: 100,
    tanHalf: T45,
    ...ground(f, 10),
    ...rest,
  })
}

const project = (o = {}) => ({
  drone: { aircraftId: 'M400', payloadId: 'L3' },
  battery: { usefulMin: 30 },
  ring: rect(1500, 800),
  bases: [],
  ...o,
  params: {
    ...DEFAULT_PARAMS,
    altitude: 50,
    speed: 8,
    sideOverlap: 50,
    frontOverlap: 60,
    angle: 90,
    ...o.params,
  },
  split: { ...DEFAULT_SPLIT, mode: 'lines', ...o.split },
})
const context = (o = {}) => ({
  project: project(o.project),
  terrain: 'terrain' in o ? o.terrain : ground(o.f ?? FLAT),
  terrainFollow: { enabled: Boolean(o.follow), tolerance: 5 },
  refElev: 100,
  posError: { verticalM: 0.03, horizontalM: 0.02 },
  ...o.ctx,
})
const MAPPER = { aircraftId: 'M300RTK', payloadId: 'MAPPER_PLUS' }

describe('swathReachM: o raio da borda até ao terreno', () => {
  test('plano: altura × tangente; encosta: mais curto a subir, mais comprido a descer', () => {
    expect(swathReachM(100, () => 0, T45, 5, 500)).toBeCloseTo(100, 6)
    // chão a subir 1 em 2: 100 − d = d / 2
    expect(swathReachM(100, (d) => d / 2, T45, 5, 500)).toBeCloseTo(200 / 3, 6)
    expect(swathReachM(100, (d) => -d / 2, T45, 5, 500)).toBeCloseTo(200, 6)
  })

  test('uma crista tapa o que está atrás dela; no tecto pára; dentro do chão é zero', () => {
    const ridge = (d) => (d > 38 && d < 42 ? 70 : 0)
    expect(swathReachM(100, ridge, T45, 1, 500)).toBeLessThan(39)
    expect(swathReachM(100, () => 0, T45, 5, 60)).toBe(60)
    expect(swathReachM(100, () => 120, T45, 5, 500)).toBe(0)
  })
})

describe('lidarCoverage: a cobertura medida', () => {
  test('terreno plano: a sobreposição nominal, em todo o lado, e sem falhas', () => {
    const c = measure()
    expect(c.worst.pct).toBeCloseTo(50, 6)
    expect(c.worst.aglM).toBeCloseTo(100, 6)
    expect(c.swathM[0]).toBeCloseTo(200, 6)
    expect(c.swathM[1]).toBeCloseTo(200, 6)
    expect(c.areaM2).toBeCloseTo(400000, -1)
    expect([c.innerM2, c.edgeM2, c.gap, c.low]).toEqual([0, 0, false, false])
    // 200 m de faixa a 20 %: linhas a 160 m
    expect(c.needM).toBeCloseTo(160, 6)
  })

  test('o erro de posicionamento entra como na incerteza: linha mais baixa, vizinhas mais afastadas', () => {
    const c = measure({ posError: { verticalM: 1, horizontalM: 2 } })
    expect(c.worst.pct).toBeCloseTo(100 * (1 - 102 / 198), 6)
    // a altura que se mostra é a planeada
    expect(c.worst.aglM).toBeCloseTo(100, 6)
  })

  test('a encosta uniforme seguida não tira cobertura, e com altura constante só falha onde sobe', () => {
    const slope = (_x, y) => 100 + y * 0.3
    const seguida = measure({ f: slope, tracks: lines([50, 150, 250, 350], [215, 245, 275, 305]) })
    expect(seguida.worst.pct).toBeGreaterThan(50)
    const fixa = measure({ f: slope })
    expect(fixa.gap || fixa.low).toBe(true)
    expect(xy(fixa.worst.at)[1]).toBeGreaterThan(200)
  })

  test('o relevo entre as linhas conta, e o que está longe delas não', () => {
    // um cabeço de 60 m só entre y = 150 e 250: a faixa das duas não se encontra
    const c = measure({ f: hill(70, 500, 200, 40) })
    expect(c.gap).toBe(true)
    expect(c.inner).toBe(true)
    const [x, y] = xy(c.gapAt.at)
    expect(Math.abs(x - 500)).toBeLessThan(60)
    expect(y).toBeGreaterThan(150)
    expect(y).toBeLessThan(250)
    // o mesmo cabeço fora da área, com os extremos do relevo iguais: nada
    const longe = measure({ f: hill(70, 500, 900, 40) })
    expect([longe.gap, longe.low]).toEqual([false, false])
  })

  test('uma zona de exclusão não é uma falha, nem o par de linhas dos dois lados dela', () => {
    const hole = [
      [300, 60],
      [700, 60],
      [700, 340],
      [300, 340],
    ].map(ll)
    const tracks = [
      ...lines([50, 350]),
      ...lines([150, 250], 200, 0, 300),
      ...lines([150, 250], 200, 700, 1000),
    ]
    const sem = measure({ tracks })
    expect(sem.inner).toBe(true)
    const com = measure({ tracks, holes: [hole] })
    expect([com.gap, com.low]).toEqual([false, false])
    expect(com.areaM2).toBeCloseTo(400000 - 400 * 280, -3)
  })

  test('células vizinhas: as linhas que se tocam na junta são uma só, e uma célula desligada não conta', () => {
    const left = rect(500, 400)
    const right = [
      [500, 0],
      [1000, 0],
      [1000, 400],
      [500, 400],
    ].map(ll)
    const ys = [50, 150, 250, 350]
    const tracks = [...lines(ys, 200, 0, 500), ...lines(ys, 200, 500, 1000)]
    const both = measure({ tracks, areas: [{ ring: left }, { ring: right }] })
    expect([both.gap, both.low]).toEqual([false, false])
    const one = measure({ tracks: lines(ys, 200, 0, 500), areas: [{ ring: left }] })
    expect(one.gap).toBe(false)
    expect(one.areaM2).toBeCloseTo(200000, -1)
  })

  test('dupla grelha: o que uma falha a outra varre; onde as duas falham, continua a faltar', () => {
    // meias faixas de 40 m com linhas a 100: ficam tiras de 20 m por varrer
    const along = lines([50, 150, 250, 350], 140)
    const uma = measure({ tracks: along })
    expect(uma.inner).toBe(true)
    expect(uma.innerM2).toBeCloseTo(3 * 20 * 1000, -3)
    const across = (z, step) =>
      Array.from({ length: Math.round(1000 / step) }, (_, i) => [
        [...ll([step / 2 + i * step, 0]), z],
        [...ll([step / 2 + i * step, 400]), z],
      ])
    const duas = measure({ tracks: [...along, ...across(200, 100)], doubleGrid: true })
    expect([duas.gap, duas.low]).toEqual([false, false])
    // a segunda também curta: fica 20 % de cada lado, isto é 4 % da área
    const curtas = measure({ tracks: [...along, ...across(140, 100)], doubleGrid: true })
    expect(curtas.inner).toBe(true)
    expect(curtas.innerM2).toBeLessThan(uma.innerM2 / 3)
    expect(curtas.innerM2).toBeGreaterThan(5000)
  })

  test('a passagem nadir, igual à primeira grelha, não parte os pares nem dá falhas', () => {
    const c = measure({ tracks: [...lines([50, 150, 250, 350]), ...lines([350, 250, 150, 50])] })
    expect(c.worst.pct).toBeCloseTo(50, 6)
    // a mesma passagem a duas alturas (blocos de bases diferentes que se
    // sobrepõem na margem): conta a faixa mais larga das duas
    const dois = measure({ tracks: [...lines([50, 150, 250, 350]), ...lines([150], 130)] })
    expect(dois.worst.pct).toBeCloseTo(50, 6)
  })

  test('orla de viés com pouca sobreposição: falta o canto, e só acima da tolerância', () => {
    // o contorno corta as linhas a 45°, de 2000 a 4000 m
    const at = (half, h = 2000) =>
      measure({
        ring: [
          [0, 0],
          [2000, 0],
          [2000 + h, h],
          [0, h],
        ].map(ll),
        tracks: Array.from({ length: h / 100 }, (_, i) => 50 + i * 100).map(
          (y) => lines([y], 100 + half, 0, 2000 + y)[0],
        ),
      })
    const pouca = at(62)
    expect([pouca.gap, pouca.inner]).toEqual([true, false])
    // 19 cantos de 38 × 38 m e o bico para lá da última linha
    expect(pouca.edgeM2 / ((19 * 38 ** 2 + 50 ** 2) / 2)).toBeCloseTo(1, 1)
    // com 50 % só fica o bico, que existe sempre: não conta, nem numa área pequena
    const meia = at(100, 200)
    expect(meia.edgeM2).toBeGreaterThan(1000)
    expect(meia.gap).toBe(false)
  })

  test('ruído: uma falha de menos de 1 m não conta, e relevo em falta não inventa falhas', () => {
    expect(measure({ tracks: lines([50, 150, 250, 350], 149.8) }).gap).toBe(false)
    expect(measure({ tracks: lines([50, 150, 250, 350], 149) }).gap).toBe(true)
    const c = measure({ f: (x) => (x > 500 ? NaN : 100) })
    expect(c.gap).toBe(false)
    expect(c.areaM2).toBeLessThan(210000)
  })

  test('o custo tem um tecto, com uma área grande e um relevo fino', () => {
    const ys = Array.from({ length: 100 }, (_, i) => 50 + i * 100)
    const c = measure({
      ring: rect(10000, 10000),
      tracks: lines(ys, 200, 0, 10000),
      resolutionM: 1,
    })
    expect(c.samples).toBeLessThan(60000)
    expect(c.worst.pct).toBeCloseTo(50, 1)
  })

  test('sem linhas, sem área com largura ou sem relevo nenhum: null', () => {
    expect(measure({ tracks: [] })).toBeNull()
    expect(
      measure({
        tracks: [
          [
            [...ll([0, 0]), 200],
            [...ll([0, 400]), 200],
          ],
        ],
      }),
    ).toBeNull()
    expect(measure({ f: () => NaN })).toBeNull()
    expect(measure({ ring: [ll([0, 0]), ll([500, 0]), ll([1000, 0])] })).toBeNull()
  })
})

describe('groundGrid: o relevo em malha', () => {
  const area = rect(1500, 800)

  test('as mesmas cotas, com cada nó lido uma só vez', () => {
    let reads = 0
    const f = hill(30)
    const slow = ground((x, y) => {
      reads += 1
      return f(x, y)
    })
    const grid = groundGrid(slow, area)
    let worst = 0
    for (let x = -100; x <= 1600; x += 13)
      for (let y = -100; y <= 900; y += 11)
        worst = Math.max(worst, Math.abs(grid.elevationAt(...ll([x, y])) - f(x, y)))
    expect(worst).toBeLessThan(0.1)
    expect(reads).toBeLessThan(41000)
    reads = 0
    grid.elevationAt(...ll([700, 400]))
    expect(reads).toBe(0)
    // fora da malha lê-se o original
    expect(grid.elevationAt(...ll([5000, 400]))).toBeCloseTo(100, 6)
    expect(reads).toBe(1)
    expect(grid.resolutionM).toBe(20)
  })

  test('um buraco continua a ser um buraco, e o relevo sem resolução conta como o global', () => {
    const grid = groundGrid({ elevationAt: (lon) => (lon > LON + 700 / KX ? null : 50) }, area)
    expect(grid.elevationAt(...ll([1000, 400]))).toBeNull()
    expect(grid.elevationAt(...ll([300, 400]))).toBeCloseTo(50, 9)
  })

  test('a cobertura e as propostas são as mesmas, e cumprem-se', () => {
    for (const follow of [false, true]) {
      const ctx = context({ f: hill(30), follow, project: { params: { sideOverlap: 24 } } })
      const withGrid = { ...ctx, ground: groundGrid(ctx.terrain, area) }
      const [a, b] = [planLidar(ctx).coverage, planLidar(withGrid).coverage]
      expect(b.worst.pct).toBeCloseTo(a.worst.pct, 0)
      expect(Math.abs(b.innerM2 - a.innerM2)).toBeLessThan(0.03 * a.innerM2 + 1)
      const p = densityProposal(withGrid, 900)
      expect(p.error).toBeUndefined()
      expect(planLidar(withGrid, p.patch).ok).toBe(true)
    }
    const gap = context({ f: hill(30) })
    const grid = { ...gap, ground: groundGrid(gap.terrain, area) }
    const p = tightenLines(grid)
    expect(planLidar(grid, p.patch).ok).toBe(true)
    // no original, o mesmo a menos do que a malha interpola
    const { gap: falta, worst } = planLidar(gap, p.patch).coverage
    expect(falta).toBe(false)
    expect(worst.pct).toBeGreaterThan(MIN_LIDAR_SIDE_OVERLAP_PCT - 1)
  })
})

describe('a orla com o espaçamento maior do que a faixa', () => {
  const de = (ring, params, f = FLAT) =>
    planLidar(context({ f, project: { ring, params: { altitude: 80, bufferPct: 0, ...params } } }))
  const manual = (m) => ({ spacingMode: 'manual', manualSpacing: m })

  test('uma linha a meio de 500 × 250 m, com 400 m de espaçamento, bloqueia', () => {
    const { coverage } = de(rect(500, 250), manual(400))
    // a faixa tem 134 m: ficam duas tiras de 58 m, quase metade da área
    expect(coverage.edgeM2 / coverage.areaM2).toBeGreaterThan(0.45)
    expect([coverage.gap, coverage.inner]).toEqual([true, false])
    // também numa área pequena, onde faltam menos de espaçamento²/2 de qualquer faixa
    expect(de(rect(50, 250), { ...manual(400), angle: 90 }).coverage.gap).toBe(true)
  })
  test('apertar as linhas resolve, a partir do espaçamento que as junta', () => {
    const ctx = context({
      project: { ring: rect(500, 250), params: { altitude: 80, ...manual(400) } },
    })
    const p = tightenLines(ctx)
    expect(p.spacingM).toBeLessThanOrEqual(134)
    expect(planLidar(ctx, p.patch).ok).toBe(true)
  })
  test('com linhas que se juntam, só a orla grande bloqueia: áreas irregulares e pequenas, a 20, 30, 50 e 70 %', () => {
    const formas = {
      triangulo: [
        [0, 0],
        [600, 80],
        [250, 500],
      ],
      losango: [
        [0, 200],
        [200, 0],
        [400, 200],
        [200, 400],
      ],
      ele: [
        [0, 0],
        [500, 0],
        [500, 200],
        [180, 200],
        [180, 450],
        [0, 450],
      ],
      irregular: [
        [0, 60],
        [240, 0],
        [520, 130],
        [470, 380],
        [260, 330],
        [90, 420],
      ],
      pequena: [
        [0, 0],
        [90, 20],
        [70, 110],
        [10, 80],
      ],
      tira: [
        [0, 0],
        [700, 60],
        [690, 130],
        [-10, 70],
      ],
    }
    for (const [nome, pts] of Object.entries(formas))
      for (const sideOverlap of [20, 30, 50, 70])
        for (const angle of [90, 33])
          for (const f of [FLAT, hill(8, 250, 200)]) {
            const { coverage: c, plan } = de(pts.map(ll), { sideOverlap, angle }, f)
            const canto = Math.max(plan.spacingM ** 2 / 2, 0.001 * c.areaM2)
            const caso = `${nome}, ${sideOverlap} %, ${angle}°`
            expect(c.gap, caso).toBe(c.inner || c.edgeM2 > canto || c.edgeM2 >= 0.2 * c.areaM2)
            expect(c.edgeLow, caso).toBe(!c.gap && c.edgeM2 >= 0.05 * c.areaM2)
            // (0.6 ha com uma ou duas linhas pode perder um quinto da área)
            if (sideOverlap >= 50 && f === FLAT && nome !== 'pequena')
              expect([c.gap, c.edgeLow], caso).toEqual([false, false])
          }
  })
  test('uma linha só, com espaçamento a mais, que cobre a área toda não bloqueia', () => {
    expect(de(rect(500, 110), manual(400)).coverage.gap).toBe(false)
  })
})

describe('flownTracks e areaLidarCoverage: as linhas como se voam', () => {
  const plan = {
    lines: [
      [ll([0, 0]), ll([100, 0])],
      [ll([100, 50]), ll([0, 50])],
    ],
  }

  test('altura sobre a cota da descolagem, voo a voo quando cada um tem a sua', () => {
    const z = (tracks) => tracks.map((l) => l[0][2])
    expect(z(flownTracks({ plan, refElev: 100, altitudeM: 50 }))).toEqual([150, 150])
    const blocks = plan.lines.map((l) => ({ lines: [l] }))
    expect(
      z(flownTracks({ plan, blocks, blockRefs: [120, null], refElev: 100, altitudeM: 50 })),
    ).toEqual([170, 150])
    expect(flownTracks({ plan, refElev: null, altitudeM: 50 })).toHaveLength(2)
    expect(flownTracks({ plan, refElev: NaN, altitudeM: 50 })).toEqual([])
  })

  test('com seguimento de terreno, os pontos dele; sem as pontas que a nuvem não grava', () => {
    const terrainResult = {
      refElev: 100,
      vertexIndex: [[0, 2], []],
      waypoints: [
        [...ll([0, 0]), 50],
        [...ll([50, 0]), 70],
        [...ll([100, 0]), 50],
      ],
    }
    const [t] = flownTracks({ plan, refElev: 0, altitudeM: 50, terrainResult })
    expect(t.map((p) => p[2])).toEqual([150, 170, 150])
    const [cut] = flownTracks({ plan, refElev: 0, altitudeM: 50, terrainResult, trimM: 10 })
    expect(xy(cut[0])[0]).toBeCloseTo(10, 6)
    expect(cut[0][2]).toBeCloseTo(154, 6)
    expect(xy(cut.at(-1))[0]).toBeCloseTo(90, 6)
    // uma linha mais curta do que as pontas desaparece
    expect(flownTracks({ plan, refElev: 0, altitudeM: 50, terrainResult, trimM: 60 })).toEqual([])
  })

  test('só com LiDAR e com relevo; as câmaras e o magnetómetro não entram', () => {
    const base = { plan, refElev: 100, terrain: ground(FLAT), params: project().params }
    const lidar = { type: 'lidar', fov: 80 }
    const ring = rect(100, 60)
    const run = (o) => areaLidarCoverage({ ...base, sensor: lidar, spacingM: 50, ring, ...o })
    expect(run({})).not.toBeNull()
    expect(run({ sensor: { type: 'camera' } })).toBeNull()
    expect(run({ sensor: { type: 'magnetometer' } })).toBeNull()
    expect(run({ terrain: null })).toBeNull()
    expect(run({ plan: null })).toBeNull()
  })
})

describe('os números da issue #175, no plano da aplicação', () => {
  test('L3 a 50 m, 50 %: 20 m de subida dão 17 %, 30 m deixam chão por varrer', () => {
    const exact = { posError: { verticalM: 0, horizontalM: 0 } }
    const at = (h) => planLidar(context({ f: hill(h), ctx: exact })).coverage
    expect(at(0).worst.pct).toBeCloseTo(50, 0)
    const vinte = at(20)
    expect([vinte.gap, vinte.low]).toEqual([false, true])
    expect(vinte.worst.pct).toBeGreaterThan(16)
    expect(vinte.worst.pct).toBeLessThan(21)
    const trinta = at(30)
    expect(trinta.inner).toBe(true)
    // a faixa mais estreita anda pelos 34 m, com linhas a 42
    expect(trinta.swathM[0]).toBeGreaterThan(33)
    expect(trinta.swathM[0]).toBeLessThan(36)
    // e a seguir o terreno, nada falta
    const segue = planLidar(context({ f: hill(30), follow: true })).coverage
    expect([segue.gap, segue.low]).toEqual([false, false])
  })
})

describe('preflight da cobertura', () => {
  const plan = { waypoints: [ll([0, 0]), ll([1, 1])], stats: {} }
  const items = (lidarCoverage) =>
    preflightArea({ plan, lidarCoverage }).filter((i) => i.code.startsWith('lidar-'))
  const base = {
    gap: false,
    inner: false,
    low: false,
    innerM2: 0,
    edgeM2: 0,
    areaM2: 100_000,
  }

  test('falha entre linhas e na orla bloqueiam; sobreposição baixa avisa; o resto cala-se', () => {
    const gapAt = { widthM: 8.2, aglM: 20.4, at: [-8, 39] }
    expect(items({ ...base, gap: true, inner: true, innerM2: 7300, gapAt })).toEqual([
      {
        level: 'block',
        code: 'lidar-gap',
        params: { agl: 20, lat: '39.00000', lon: '-8.00000', area: '0.7 ha', pct: '7.3', w: 8 },
      },
    ])
    const orla = items({ ...base, gap: true, edgeM2: 640, gapAt: { ...gapAt, aglM: null } })
    expect(orla[0]).toMatchObject({ level: 'block', code: 'lidar-gap-edge-no-line' })
    expect(orla[0].params).toMatchObject({ area: '640 m²' })
    expect(orla[0].params).not.toHaveProperty('agl')
    const baixa = items({ ...base, low: true, worst: { pct: 12.7, aglM: 30, at: [-8, 39] } })
    expect(baixa).toMatchObject([{ level: 'warn', code: 'lidar-overlap-low' }])
    expect(baixa[0].params).toMatchObject({ pct: 12, min: MIN_LIDAR_SIDE_OVERLAP_PCT })
    // com o espaçamento à mão não se pediu sobreposição nenhuma
    const worst = { pct: 12.7, aglM: 30, at: [-8, 39] }
    const manual = items({ ...base, low: true, worst, asked: { spacingM: 31.5 }, errM: 1.5 })
    expect(manual).toMatchObject([
      { code: 'lidar-overlap-low-spacing', params: { s: 31.5, err: 1.5, pct: 12 } },
    ])
    expect(items(base)).toEqual([])
    expect(items(null)).toEqual([])
  })
  test('em terreno plano, o aviso diz o pedido e o erro de posição que o baixa', () => {
    // 25 % a 20 m: a faixa chega, o erro de posição do GNSS é que a põe abaixo de 20 %
    const at = (horizontalM, params = {}) =>
      planLidar(
        context({
          project: { params: { altitude: 20, speed: 5, sideOverlap: 25, ...params } },
          follow: true,
          ctx: { posError: { verticalM: 0.5, horizontalM } },
        }),
      ).coverage
    expect(at(0).low).toBe(false)
    const [aviso] = items(at(1.5))
    expect(aviso.code).toBe('lidar-overlap-low')
    expect(aviso.params).toMatchObject({ asked: 25, err: 1.5, agl: 20 })
    expect(aviso.params.pct).toBeLessThan(20)
    const [manual] = items(at(1.5, { spacingMode: 'manual', manualSpacing: 26 }))
    expect(manual).toMatchObject({ code: 'lidar-overlap-low-spacing', params: { s: 26 } })
  })
  test('a orla tolerada que passa de 1 % da área diz-se, com os hectares', () => {
    const doze = { ...base, areaM2: 120_000 }
    const nota = {
      level: 'info',
      code: 'lidar-edge-left',
      params: { ha: '0.46', pct: '3.8' },
    }
    expect(items({ ...doze, edgeM2: 4560 })).toEqual([nota])
    expect(items({ ...doze, edgeM2: 1199 })).toEqual([])
    // com pouca sobreposição, a seguir ao aviso
    const worst = { pct: 12.7, aglM: 30, at: [-8, 39] }
    const codigos = (v) => items(v).map((i) => i.code)
    expect(codigos({ ...doze, edgeM2: 4560, low: true, worst })).toEqual([
      'lidar-overlap-low',
      'lidar-edge-left',
    ])
    // a que bloqueia já diz a área
    const gapAt = { widthM: 8.2, aglM: 20.4, at: [-8, 39] }
    expect(codigos({ ...doze, edgeM2: 4560, gap: true, gapAt })).toEqual(['lidar-gap-edge'])
  })
})

describe('tightenLines: apertar resolve de facto', () => {
  const check = (ctx) => {
    const p = tightenLines(ctx)
    const after = planLidar(ctx, p.patch)
    expect(after.ok).toBe(true)
    expect(after.flights).toBe(p.flights)
    expect(after.plan.spacingM).toBeCloseTo(p.spacingM, 6)
    expect(p.flightsNow).toBe(planLidar(ctx).flights)
    expect(p.spacingM).toBeLessThan(planLidar(ctx).plan.spacingM)
    return p
  }

  test('nas várias divisões, relevos e sensores, o item desaparece', () => {
    for (const mode of ['none', 'lines', 'battery'])
      for (const h of [20, 30]) check(context({ f: hill(h), project: { split: { mode } } }))
    const p = check(context({ f: hill(30) }))
    expect(Object.keys(p.patch)).toEqual(['sideOverlap'])
    expect(Number.isInteger(p.patch.sideOverlap)).toBe(true)
    // e não aperta mais do que precisa: dois pontos menos já não chegam
    const less = planLidar(context({ f: hill(30) }), { sideOverlap: p.patch.sideOverlap - 2 })
    expect(less.ok).toBe(false)
    check(context({ f: hill(20), project: { drone: MAPPER, params: { altitude: 40 } } }))
  })

  test('com espaçamento manual muda o espaçamento, a meio metro', () => {
    const p = check(
      context({ f: hill(30), project: { params: { spacingMode: 'manual', manualSpacing: 42 } } }),
    )
    expect(Object.keys(p.patch)).toEqual(['manualSpacing'])
    expect((p.patch.manualSpacing * 2) % 1).toBe(0)
  })

  test('só a orla: aperta até a faixa vizinha chegar ao canto', () => {
    const ring = [
      [0, 0],
      [900, 0],
      [1700, 800],
      [0, 800],
    ].map(ll)
    const ctx = context({ project: { ring, params: { sideOverlap: 25 } } })
    expect(planLidar(ctx).coverage).toMatchObject({ gap: true, inner: false })
    expect(check(ctx).patch.sideOverlap).toBeGreaterThan(30)
  })

  test('não se oferece com tudo coberto, sem relevo, ou quando a altura é que está mal', () => {
    expect(tightenLines(context())).toBeNull()
    expect(tightenLines(context({ terrain: null, f: hill(30) }))).toBeNull()
    expect(tightenLines(context({ f: hill(49) }))).toBeNull()
    expect(tightenLines(context({ f: hill(60) }))).toBeNull()
    expect(MAX_PROPOSED_OVERLAP_PCT).toBeLessThanOrEqual(95)
    // sem plano (uma área inválida)
    expect(tightenLines(context({ project: { ring: null } }))).toBeNull()
  })

  test('com células desligadas, elas continuam desligadas no mosaico novo', () => {
    const split = { mode: 'battery' }
    const ctx = context({ f: hill(30), project: { split } })
    const cells = planLidar(ctx).plan.mosaic.cells
    const off = {
      ...ctx,
      project: { ...ctx.project, disabledTiles: new Set([0]) },
      tiles: cells.map((c) => c.ring),
    }
    expect(planLidar(off).flights).toBe(cells.length - 1)
    const p = check(off)
    const all = tightenLines(ctx)
    expect(p.flights).toBeLessThan(all.flights)
  })
})

describe('coverEdge: o que tira a falha da orla com menos custo', () => {
  /** Uma tira de `w` × `h` m a 45° das linhas, que vão a leste. */
  const tira = (w, h) =>
    [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ].map(([x, y]) => ll([(x - y) * Math.SQRT1_2, (x + y) * Math.SQRT1_2]))
  const de = (ring, params, o = {}) =>
    context({
      ...o,
      project: { ring, params: { altitude: 100, ...params }, split: { mode: 'none' } },
    })

  test('400 × 30 m com 20 %: bloqueia, com a área e a percentagem, e o botão resolve', () => {
    const ctx = de(tira(400, 30), { sideOverlap: 20 })
    const { coverage } = planLidar(ctx)
    expect(coverage).toMatchObject({ gap: true, inner: false })
    const [item] = preflightArea({
      plan: { waypoints: [ll([0, 0]), ll([1, 1])], stats: {} },
      lidarCoverage: coverage,
    }).filter((i) => i.code.startsWith('lidar-'))
    expect(item).toMatchObject({ level: 'block' })
    expect(Number(item.params.pct)).toBeGreaterThan(40)
    const p = coverEdge(ctx, coverage)
    // ao comprido, uma linha cobre a tira toda
    expect(p.patch).toEqual({ angle: 45 })
    const depois = planLidar(ctx, p.patch)
    expect(depois.coverage).toMatchObject({ gap: false, edgeLow: false, low: false })
    expect([depois.flights, depois.timeS]).toEqual([p.flights, p.timeS])
    expect(p.timeS).toBeLessThan(planLidar(ctx).timeS)
  })

  test('entre 5 e 20 % avisa; o que se propõe é o mais barato do que resolve', () => {
    // já ao longo do lado maior: só a margem ou o espaçamento
    const ctx = de(rect(600, 187), {
      sideOverlap: 0,
      altitude: 100,
      spacingMode: 'manual',
      manualSpacing: 170,
    })
    const { coverage } = planLidar(ctx)
    expect(coverage.gap || coverage.edgeLow).toBe(true)
    const p = coverEdge(ctx, coverage)
    expect(planLidar(ctx, p.patch).ok).toBe(true)
    const apertar = tightenLines(ctx, coverage)
    expect(p.timeS).toBeLessThanOrEqual(apertar.timeS)
    const [aviso] = preflightArea({
      plan: { waypoints: [ll([0, 0]), ll([1, 1])], stats: {} },
      lidarCoverage: { ...coverage, gap: false, edgeLow: true, edgeM2: 700, areaM2: 10_000 },
    }).filter((i) => i.code.startsWith('lidar-'))
    expect(aviso).toEqual({
      level: 'warn',
      code: 'lidar-edge-low',
      params: { ha: '0.07', pct: '7.0' },
    })
  })

  test('resolve em tiras de vários tamanhos, com linhas a 45°', () => {
    for (const [w, h] of [
      [200, 50],
      [300, 80],
      [600, 50],
    ])
      for (const sideOverlap of [20, 30, 50]) {
        const ctx = de(tira(w, h), { sideOverlap })
        const c = planLidar(ctx).coverage
        if (!c.gap && !c.edgeLow) continue
        const p = coverEdge(ctx, c)
        expect(planLidar(ctx, p.patch).ok, `${w} × ${h}, ${sideOverlap} %`).toBe(true)
      }
  })

  test('uma área grande com 50 % não avisa em nenhuma direcção', () => {
    for (const angle of [0, 20, 45, 70, 90]) {
      const c = planLidar(de(rect(600, 400), { sideOverlap: 50, angle })).coverage
      expect([c.gap, c.edgeLow], `${angle}°`).toEqual([false, false])
    }
  })
})

describe('followResolves e coverageAdvice', () => {
  const now = (ctx) => planLidar(ctx).coverage
  test('oferece-se quando tira o item, e não numa orla em terreno plano', () => {
    const gap = context({ f: hill(30) })
    expect(followResolves(gap, now(gap))).toBe(true)
    const low = context({ f: hill(20) })
    expect(followResolves(low, now(low))).toBe(true)
    const flat = context({ project: { params: { sideOverlap: 12 } } })
    expect(now(flat).low).toBe(true)
    expect(followResolves(flat, now(flat))).toBe(false)
    // linhas mais afastadas do que a faixa: falta chão com ou sem relevo
    const wide = context({
      f: hill(30),
      project: { params: { spacingMode: 'manual', manualSpacing: 100 } },
    })
    expect(now(wide).inner).toBe(true)
    expect(followResolves(wide, now(wide))).toBe(false)
    expect(followResolves(context({ terrain: null }), { gap: true, inner: true })).toBe(false)
  })

  test('calcula-se só a pedido e uma vez; já a seguir o terreno, não se oferece', () => {
    let reads = 0
    const f = (x, y) => {
      reads += 1
      return hill(30)(x, y)
    }
    const ctx = context({ f })
    const advice = coverageAdvice(ctx, now(ctx))
    reads = 0
    expect(reads).toBe(0)
    const first = advice.tighten()
    expect(reads).toBeGreaterThan(0)
    reads = 0
    expect(advice.tighten()).toBe(first)
    expect(reads).toBe(0)
    expect(advice.follows()).toBe(true)
    const on = context({ f: hill(30), follow: true })
    expect(coverageAdvice(on, now(ctx)).follows()).toBe(false)
  })

  test('o custo diz voos, ou minutos numa missão de um só voo', () => {
    const p = { flights: 5, flightsNow: 3, timeS: 100, timeNowS: 50 }
    expect(proposalCost(p)).toEqual({ key: 'lidar.costFlights', params: { n: 5, now: 3 } })
    expect(proposalCost({ ...p, flights: 1, flightsNow: 1 })).toEqual({
      key: 'lidar.costTime',
      params: { n: 2, now: 1 },
    })
  })
})

describe('densidade: grelhas somadas e intervalo do relevo (#176)', () => {
  test('o exemplo da issue: Mapper+ a 80 m e 10 m/s, 425 numa grelha e 850 em duas, menos a orla', () => {
    const d = (params) =>
      planLidar(
        context({
          project: { drone: MAPPER, params: { altitude: 80, speed: 10, ...params } },
        }),
      ).plan.densityMeanPerM2
    // 1500 × 800 m: junto da orla passa uma faixa em vez de duas
    expect(Math.round(d({}))).toBe(423)
    expect(Math.round(d({ crosshatch: true }))).toBe(843)
    // a passagem nadir do LiDAR é outra igual à primeira: mais pontos
    expect(d({ crosshatch: true, includeNadir: true })).toBeCloseTo(
      d({ crosshatch: true }) + d({}),
      6,
    )
    // sem dupla grelha não há passagem nadir
    expect(d({ includeNadir: true })).toBeCloseTo(d({}), 6)
    expect(lidarPasses(null)).toBe(1)
  })

  // o intervalo sobre o relevo está em densidade-minima.test.mjs
  test('o mínimo soma as grelhas e as faixas que passam sempre', () => {
    const o = { prr: 240000, speed: 10, swathM: 100, spacingM: 50, passes: 2, minimumShare: 0.5 }
    expect(lidarPointDensity(o)).toMatchObject({ single: 240, mean: 960, minimum: 480 })
  })
})

describe('densityProposal: a densidade pretendida com menos voos (#176)', () => {
  const mapper = (o = {}) =>
    context({
      ...o,
      project: { drone: MAPPER, ...o.project, params: { altitude: 60, ...o.project?.params } },
    })

  test('dá a densidade pedida, cobre o relevo e diz os voos que ficam', () => {
    for (const [ctx, wanted] of [
      [mapper(), 600],
      [mapper({ f: hill(25) }), 600],
      [mapper({ f: hill(25), follow: true }), 300],
      [mapper({ project: { params: { crosshatch: true } } }), 900],
      [mapper({ project: { params: { spacingMode: 'manual' } } }), 500],
      [mapper({ terrain: null }), 500],
      [context({ f: hill(20) }), 1500],
    ]) {
      const p = densityProposal(ctx, wanted)
      expect(p.error).toBeUndefined()
      const after = planLidar(ctx, p.patch)
      expect(after.ok).toBe(true)
      expect(after.flights).toBe(p.flights)
      expect(after.plan.densityMeanPerM2).toBeCloseTo(p.density, 6)
      expect(p.density).toBeGreaterThanOrEqual(wanted - 1e-6)
      expect(p.speed).toBeLessThanOrEqual(after.plan.aircraft.speedRange.max)
      // aplicada, a proposta é a mesma e di-lo
      const again = {
        ...ctx,
        project: { ...ctx.project, params: { ...ctx.project.params, ...p.patch } },
      }
      expect(densityProposal(again, wanted).same).toBe(true)
    }
  })

  test('nenhuma outra combinação que dê a densidade e cubra se voa em menos voos', () => {
    // o melhor nem sempre está nos extremos: à mesma densidade os voos vão de
    // 8 a 15 no mosaico, e de 16 a 29 cortando por linhas
    for (const [mode, w, h, altitude, stride] of [
      ['lines', 3000, 1200, 60, 2],
      ['battery', 1500, 800, 80, 6],
    ]) {
      const ctx = mapper({
        f: hill(10),
        follow: true,
        project: {
          ring: rect(w, h),
          battery: { usefulMin: 20 },
          split: { mode },
          params: { altitude },
        },
      })
      const p = densityProposal(ctx, 1200)
      const swath = planLidar(ctx).plan.footprint.across
      const seen = []
      for (let sideOverlap = 22; sideOverlap <= 86; sideOverlap += stride) {
        const v = Math.min(15, 240000 / (1200 * swath * (1 - sideOverlap / 100)))
        const other = planLidar(ctx, { sideOverlap, speed: Math.floor(v * 10) / 10 })
        if (other.ok) seen.push(other.flights)
      }
      expect(p.flights).toBeLessThanOrEqual(Math.min(...seen))
      expect(Math.max(...seen)).toBeGreaterThan(p.flights * 1.3)
    }
  })

  test('com poucas linhas a densidade é a que se obtém, e diz-se a mínima', () => {
    const ctx = context({
      project: { ring: rect(900, 60), params: { altitude: 80, frontOverlap: 70 } },
    })
    for (const wanted of [400, 900, 2500]) {
      const p = densityProposal(ctx, wanted)
      const { plan } = planLidar(ctx, p.patch)
      expect(p.density).toBeGreaterThanOrEqual(wanted * (1 - 1e-6))
      expect(plan.densityMeanPerM2).toBeCloseTo(p.density, 6)
      expect(p.density).toBeLessThanOrEqual(
        plan.planOk.lines.length * plan.densityPerM2 * (1 + 1e-9),
      )
      expect(p.minimum[0]).toBeLessThanOrEqual(p.minimum[1])
      expect(p.minimum[1]).toBeCloseTo(plan.densityMinPerM2, 0)
    }
    const longe = densityProposal(ctx, 30000)
    expect(longe.error).toBe('unreachable')
    expect(longe.maxDensity).toBeLessThan(30000)
    // o fabricante do Mapper+ não publica a mínima
    expect(densityProposal(mapper(), 600).minimum).toBeNull()
  })

  test('sem prender o ecrã dá o mesmo, e pára quando já não interessa', async () => {
    const ctx = mapper({ f: hill(20) })
    expect(await densityProposalAsync(ctx, 700)).toEqual(densityProposal(ctx, 700))
    let turns = 0
    expect(await densityProposalAsync(ctx, 700, () => ++turns > 3)).toBeNull()
    expect(turns).toBe(4)
  })

  test('a L3 não passa a velocidade das fotos, e diz que taxa voaria mais depressa', () => {
    const p = densityProposal(context(), 1500)
    // 0,82214 × 50 m × (1 − 59,5 %) a cada 2 s
    expect(p.speed).toBeLessThanOrEqual(8.3)
    expect(p.faster).toMatchObject({ khz: 1000, capM: 100 })
    expect(p.faster.speed * p.faster.spacingM).toBeGreaterThan(p.speed * p.spacingM)
    expect(1e6 / (p.faster.speed * p.faster.spacingM)).toBeGreaterThanOrEqual(1500)
    // a 200 m a de 1000 kHz já não serve (100 m), e a uma densidade baixa não é precisa
    const alto = densityProposal(context({ project: { params: { altitude: 200 } } }), 1500)
    expect(alto.faster).toBeNull()
    expect(densityProposal(context(), 300).faster).toBeNull()
  })

  test('sem proposta: a razão', () => {
    expect(densityProposal(mapper({ project: { params: { altitude: 120 } } }), 500)).toEqual({
      error: 'above-cap',
      capM: 100,
    })
    expect(densityProposal(mapper({ f: hill(58) }), 500)).toEqual({ error: 'uncovered' })
    const longe = densityProposal(context(), 90000)
    expect(longe).toMatchObject({ error: 'unreachable', faster: { khz: 2000, speed: 1 } })
    expect(longe.maxDensity).toBeGreaterThan(30000)
    expect(densityProposal(mapper(), 90000)).toMatchObject({ faster: null })
    expect(densityProposal(mapper(), 0)).toBeNull()
    // um LiDAR próprio não tem taxa de impulsos
    const custom = {
      drone: { aircraftId: 'CUSTOM', payloadId: 'CUSTOM' },
      custom: { mode: 'lidar', fov: 70 },
    }
    expect(densityProposal(context({ project: custom }), 500)).toBeNull()
    expect(planLidar(context({ f: hill(30), project: custom })).coverage.gap).toBe(true)
  })
})

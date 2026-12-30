/**
 * A densidade do LiDAR (docs/METODOS.md, secção 2) contra o que os fabricantes publicam. L3: as
 * curvas da média e da mínima do manual, página 7, com 20 % de sobreposição e 15 m/s; os pontos
 * foram lidos do desenho vectorial do PDF, com a escala dos eixos. Mapper+: a tabela da ficha.
 */
import { describe, expect, test } from 'vitest'
import { PAYLOADS, withAcquisition } from '../../src/data/drones.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { areaDensity, corridorDensity, sweptByPlan } from '../../src/mission/lidarDensity.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { lidarDensityOverTerrain, lidarPointDensity, workingPrr } from '../../src/utils/geo.js'
import { qualityStatsFor } from '../../src/mission/qualityStats.js'
import { passOffsets } from '../../src/utils/corridor.js'
import { em, paraM, rect } from '../lib/limiares.mjs'

/** Por taxa de impulsos (kHz): altura (m), média, e mínimas linear, estrela e não repetitiva. */
const DJI = {
  100: [
    [60, 82.3, 49.5, 45.3, 28.5],
    [75, 66.3, 39.6, 36, 22.9],
    [100, 49.7, 29.9, 26.2, 16.9],
    [150, 33.1, 20.1, 16.9, 11.2],
    [200, 24.6, 15, 12.3, 8.5],
    [300, 16.5, 10.2, 8.1, 5.6],
    [400, 12.4, 7.6, 5.7, 4.4],
    [500, 9.9, 6, 4.7, 3.3],
  ],
  350: [
    [50, 344.8, 223.8, 189.3, 118.5],
    [60, 289.6, 187, 157.8, 98.3],
    [80, 218.1, 141.4, 117, 73.8],
    [100, 173.6, 112.5, 91.8, 58.3],
    [150, 116, 75.8, 61.4, 39],
    [200, 86.7, 56.7, 45.7, 29.5],
    [250, 69.8, 44.8, 36.4, 23.4],
    [300, 58.5, 37.9, 29.8, 19.5],
  ],
  1000: [
    [20, 2488, 1657.3, 1506.1, 877.1],
    [30, 1667.5, 1105.7, 977.1, 575.4],
    [40, 1240.8, 819.1, 706.8, 427.1],
    [50, 996.4, 659, 553.6, 339.1],
    [60, 828.6, 548.9, 461.1, 287.8],
    [80, 623.1, 412.4, 332.2, 214.1],
    [100, 493, 329.7, 262.5, 176.1],
  ],
  2000: [
    [20, 4977.2, 3312.8, 2980.7, 1736.2],
    [25, 3981.5, 2663.2, 2361.2, 1389.9],
    [30, 3310.7, 2202.5, 1930.4, 1154.4],
    [35, 2838.4, 1881.9, 1637.7, 985.5],
    [40, 2485.8, 1640.3, 1419.4, 872.1],
    [45, 2207.2, 1449.1, 1244.1, 770.4],
    [50, 2001.4, 1312.7, 1122.5, 690.4],
  ],
}
const tan = (deg) => Math.tan((deg * Math.PI) / 360)
const MODOS = ['linear', 'star', 'nonRepetitive']
const l3 = (rateKhz, scanMode, o = {}) => withAcquisition(PAYLOADS.L3, { rateKhz, scanMode, ...o })
const mapper = withAcquisition(PAYLOADS.MAPPER_PLUS, {})
const densidade = (payload, { altura, v, lateral, passes = 1 }) => {
  const fov = payload.effectiveFov ?? payload.fov
  const swathM = 2 * altura * Math.tan((fov * Math.PI) / 360)
  return lidarPointDensity({
    prr: workingPrr(payload),
    speed: v,
    swathM,
    spacingM: swathM * (1 - lateral / 100),
    passes,
    minimumShare: payload.minimumShare,
  })
}

describe('densidade contra as curvas do manual da L3', () => {
  for (const [khz, pontos] of Object.entries(DJI))
    test(`${khz} kHz: a média a 1 %, e a mínima nunca acima da DJI nem 18 % abaixo`, () => {
      for (const [altura, media, ...minimas] of pontos) {
        const o = { altura, v: 15, lateral: 20 }
        const d = densidade(l3(Number(khz), 'linear'), o)
        // 0,2: a leitura do gráfico, que pesa nos valores mais baixos
        expect(Math.abs(d.mean - media)).toBeLessThan(0.01 * media + 0.2)
        MODOS.forEach((modo, i) => {
          const { minimum } = densidade(l3(Number(khz), modo), o)
          expect(minimum, `${modo} a ${altura} m`).toBeLessThanOrEqual(minimas[i] * 1.002)
          expect(minimum, `${modo} a ${altura} m`).toBeGreaterThan(minimas[i] * 0.82)
        })
      }
    })
})

describe('densidade contra a ficha do Mapper+ (09/2025, página 3)', () => {
  test('a tabela é a média de uma só passagem', () => {
    const ficha = { 5: [680, 425, 340], 10: [340, 213, 170], 20: [170, 106, 85] }
    for (const [v, valores] of Object.entries(ficha))
      [50, 80, 100].forEach((altura, i) => {
        const { single } = densidade(mapper, { altura, v: Number(v), lateral: 50 })
        expect(Math.abs(single - valores[i])).toBeLessThan(1)
      })
  })
  test('sem mínima publicada, não se dá nenhuma', () => {
    const d = densidade(mapper, { altura: 80, v: 10, lateral: 50 })
    expect(d).toMatchObject({ minimum: null, minimumWhy: 'profile' })
    expect(Math.round(d.mean)).toBe(425)
  })
})

describe('a mínima fora dos 20 %', () => {
  const min = (lateral, o = {}) =>
    densidade(l3(350, 'linear'), { altura: 80, v: 10, lateral, ...o }).minimum
  test('350 kHz, 80 m, 10 m/s e 50 % lateral', () => {
    const d = MODOS.map((modo) => densidade(l3(350, modo), { altura: 80, v: 10, lateral: 50 }))
    expect(d.map((x) => Math.round(x.mean))).toEqual([521, 521, 521])
    expect(d.map((x) => Math.round(x.minimum))).toEqual([417, 334, 214])
  })
  test('conta as faixas que passam em todo o lado: uma até 50 %, duas a partir daí', () => {
    expect(min(45)).toBeCloseTo(min(20), 9)
    expect(min(50)).toBeCloseTo(2 * min(20), 9)
    expect(min(67)).toBeCloseTo(3 * min(20), 9)
    expect(min(50, { passes: 2 })).toBeCloseTo(2 * min(50), 9)
  })
  test('nunca passa a média', () => {
    for (let lateral = 20; lateral <= 90; lateral++) {
      const d = densidade(l3(1000, 'linear'), { altura: 80, v: 5, lateral })
      expect(d.minimum).toBeLessThan(d.mean)
    }
  })
  test('o ângulo de trabalho não muda a mínima à mesma sobreposição', () => {
    const o = { altura: 80, v: 10, lateral: 50 }
    expect(densidade(l3(350, 'star', { effectiveFov: 60 }), o).minimum).toBeCloseTo(
      densidade(l3(350, 'star'), o).minimum,
      6,
    )
  })
  test('sem valor abaixo de 20 %, e a média fica', () => {
    const d = densidade(l3(350, 'star'), { altura: 80, v: 10, lateral: 10 })
    expect(d).toMatchObject({ minimum: null, minimumWhy: 'overlap' })
    expect(d.mean).toBeGreaterThan(0)
  })
  // perfis de densidade na faixa, do centro denso à borda densa: a soma das faixas no pior sítio
  // fica acima do que se calcula a partir dos 20 %
  test('é prudente com a distribuição dos pontos por saber', () => {
    const perfis = {
      'centro denso': (x) => (1 - 2 * Math.abs(x)) ** 1.6,
      'centro muito denso': (x) => (1 - 2 * Math.abs(x)) ** 3,
      triangular: (x) => 1 - 2 * Math.abs(x),
      'borda fraca': (x) => (Math.abs(x) < 0.4 ? 1 : 0.2),
      'borda densa': (x) => 1 + 3 * Math.abs(x),
      uniforme: () => 1,
    }
    for (const [nome, g] of Object.entries(perfis)) {
      const pior = (lateral) => {
        const s = 1 - lateral / 100
        let m = Infinity
        for (let i = 0; i <= 400; i++) {
          const u = s * (i / 400 - 0.5)
          let soma = 0
          for (let j = -12; j <= 12; j++)
            if (Math.abs(u + j * s) <= 0.5 + 1e-9) soma += g(u + j * s) || 0
          m = Math.min(m, soma)
        }
        return m
      }
      for (const lateral of [20, 30, 40, 50, 60, 70, 80, 90]) {
        const n = Math.floor(100 / (100 - lateral) + 1e-9)
        expect(pior(lateral), `${nome}, ${lateral} %`).toBeGreaterThanOrEqual(
          n * pior(20) * (1 - 1e-6),
        )
      }
    }
  })
})

describe('a mínima sobre o relevo', () => {
  const o = { prr: 240000, speed: 10, spacingM: 50, passes: 1, minimumShare: 0.5 }
  const nominal = lidarPointDensity({ ...o, swathM: 100 })
  const range = (swathM, p = {}) => lidarDensityOverTerrain(nominal, { ...o, ...p, swathM }).range
  test('de onde passa uma só faixa a onde passam duas', () => {
    // abaixo de 99.26 m falta mais do que a tolerância (0.75 % da faixa) para a segunda passagem
    const [lo, hi] = range([80, 120])
    expect(lo).toBeCloseTo((0.5 * 24000 * 1.0075) / 100, 3)
    expect(hi).toBeCloseTo((2 * 0.5 * 24000 * 1.0075) / 100, 3)
    // sem mudar o número de passagens, a faixa mais larga dá menos
    expect(range([100, 120])).toEqual([200, 240])
    expect(range([100, 120], { passes: 2 })).toEqual([400, 480])
  })
  test('diz quando no pior sítio passam menos faixas', () => {
    const fewer = (swathM) => lidarDensityOverTerrain(nominal, { ...o, swathM }).fewer
    expect(fewer([80, 120])).toEqual({ n: 1, of: 2 })
    // todas mais estreitas do que à altura pedida: também
    expect(fewer([80, 90])).toEqual({ n: 1, of: 2 })
    expect(fewer([100, 120])).toBeNull()
  })
  test('centímetros de altura não tiram uma passagem a uma missão a 50 %', () => {
    expect(range([99.9, 100])[0]).toBeCloseTo(nominal.minimum, 6)
  })
  test('com menos de 20 % em algum sítio não há valor; sem faixas medidas, o nominal', () => {
    const d = lidarDensityOverTerrain(nominal, { ...o, swathM: [55, 120] })
    expect(d).toMatchObject({ mean: 480, minimum: null, minimumWhy: 'terrain' })
    expect(d.range).toBeUndefined()
    // já abaixo de 20 % à altura pedida, a razão é a sobreposição, e não o relevo
    const largo = { ...o, spacingM: 90 }
    const pouco = lidarPointDensity({ ...largo, swathM: 100 })
    expect(lidarDensityOverTerrain(pouco, { ...largo, swathM: [80, 120] }).minimumWhy).toBe(
      'overlap',
    )
    expect(lidarDensityOverTerrain(nominal, { ...o, swathM: null })).toBe(nominal)
    const semDados = lidarPointDensity({ ...o, swathM: 100, minimumShare: null })
    expect(lidarDensityOverTerrain(semDados, { ...o, swathM: [55, 120] })).toBe(semDados)
  })
})

test('o plano leva a mínima do modo escolhido, e nenhuma com o Mapper+', () => {
  const plano = (aircraftId, payloadId, tuning) =>
    planMissionFromProject({
      drone: { aircraftId, payloadId },
      payloadTuning: { [payloadId]: tuning },
      battery: { usefulMin: 30 },
      ring: rect(0, 0, 900, 600),
      bases: [],
      params: { ...DEFAULT_PARAMS, altitude: 80, speed: 10, sideOverlap: 50, frontOverlap: 60 },
      split: { ...DEFAULT_SPLIT, mode: 'none' },
    })
  const linear = plano('M400', 'L3', { scanMode: 'linear' })
  const naoRep = plano('M400', 'L3', { scanMode: 'nonRepetitive' })
  expect(linear.densityMinPerM2 / linear.densityPerM2).toBeCloseTo(2 * 0.8, 6)
  expect(naoRep.densityMinPerM2 / naoRep.densityPerM2).toBeCloseTo(2 * 0.41, 6)
  expect(linear.densityMeanPerM2).toBeCloseTo(naoRep.densityMeanPerM2, 9)
  expect(plano('M300RTK', 'MAPPER_PLUS', {}).densityMinPerM2).toBeNull()
})

describe('as faixas são no máximo as linhas que o plano tem', () => {
  const missao = (ring, params = {}, extra = {}) =>
    planMissionFromProject({
      drone: { aircraftId: 'M400', payloadId: 'L3' },
      payloadTuning: { L3: { scanMode: 'linear' } },
      battery: { usefulMin: 30 },
      ring,
      bases: [],
      params: {
        ...DEFAULT_PARAMS,
        altitude: 80,
        speed: 10,
        sideOverlap: 50,
        frontOverlap: 70,
        angle: 90,
        ...params,
      },
      split: { ...DEFAULT_SPLIT, mode: 'none' },
      ...extra,
    })
  const SINGLE = 350000 / (10 * 160 * Math.tan((40 * Math.PI) / 180))
  const contas = (p) => [p.densityMeanPerM2 / SINGLE, p.densityMinPerM2 / (0.8 * SINGLE)]
  const perto = (obtido, certo) => certo.forEach((v, i) => expect(obtido[i]).toBeCloseTo(v, 6))

  test('uma só linha: uma passagem, na média e na mínima, a qualquer sobreposição', () => {
    const p = missao(rect(0, 0, 900, 60))
    expect(p.planOk.lines).toHaveLength(1)
    perto(contas(p), [1, 1])
    expect(p.densityMinPerM2).toBeLessThan(p.densityMeanPerM2)
  })
  test('duas linhas a 70 %: duas faixas, e não três', () => {
    const p = missao(rect(0, 0, 900, 60), { sideOverlap: 70 })
    expect(p.planOk.lines).toHaveLength(2)
    perto(contas(p), [2, 2])
  })
  test('com linhas de sobra só a orla tira à média, também cortadas em voos e em células', () => {
    const [media, minima] = contas(missao(rect(0, 0, 900, 600)))
    expect(media).toBeCloseTo(1.895, 2)
    expect(minima).toBeCloseTo(2, 6)
    expect(contas(missao(rect(0, 0, 900, 600), { sideOverlap: 70 }))[1]).toBeCloseTo(3, 6)
    for (const mode of ['battery', 'lines', 'blocks']) {
      const p = missao(
        rect(0, 0, 2400, 1200),
        {},
        { split: { ...DEFAULT_SPLIT, mode }, battery: { usefulMin: 14 } },
      )
      expect(p.blocks.length, mode).toBeGreaterThan(1)
      const [m, min] = contas(p)
      expect(m, mode).toBeGreaterThan(1.94)
      expect(m, mode).toBeLessThan(2)
      expect(min, mode).toBeCloseTo(2, 6)
    }
  })
  test('dupla grelha: cada uma com as suas linhas, e a nadir repete a primeira', () => {
    // 1 linha ao comprido (1) e muitas atravessadas (2, menos nas duas pontas)
    const [duas, minDuas] = contas(missao(rect(0, 0, 900, 60), { crosshatch: true }))
    const [tres, minTres] = contas(
      missao(rect(0, 0, 900, 60), { crosshatch: true, includeNadir: true }),
    )
    expect(duas).toBeCloseTo(2.97, 1)
    expect(tres).toBeCloseTo(duas + 1, 6)
    expect([minDuas, minTres].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([3, 4])
  })
  test('duas faixas de terreno afastadas não somam as linhas uma da outra', () => {
    const linha = (y, x0 = 0, x1 = 900) => [em(x0, y), em(x1, y)]
    const passa = (lines, areas, spacingM = 67) =>
      sweptByPlan(
        { lines },
        { params: { angle: 90 }, spacingM, acrossM: 134, areas: areas.map((ring) => ({ ring })) },
      )
    const duas = passa([linha(0), linha(1000)], [rect(0, -30, 900, 60), rect(0, 970, 900, 60)])
    expect(duas.mean).toBeCloseTo(1, 6)
    expect(duas.lines).toEqual([1])
    // a mesma linha partida em dois voos é uma, e uma célula ao lado, desfasada, não é outra
    const tira = [rect(0, -30, 900, 60)]
    for (const y of [0, 25]) {
      const p = passa([linha(0, 0, 400), linha(y, 400, 900)], tira)
      expect(p.mean).toBeCloseTo(1, 6)
      expect(p.lines).toEqual([1])
    }
    expect(passa([linha(-20), linha(20)], tira, 40).lines).toEqual([2])
    expect(sweptByPlan(null, { params: {}, spacingM: 67, acrossM: 134, areas: [] })).toBeNull()
  })

  /** Quantas faixas passam em cada célula de 5 m da área, contadas uma a uma. */
  const contadas = (p, anel, extremoM) => {
    const fora = (r) => r.map(paraM)
    const poly = fora(anel)
    const dentro = ([x, y]) =>
      poly.reduce((c, [x1, y1], i) => {
        const [x2, y2] = poly[(i + 1) % poly.length]
        return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !c : c
      }, false)
    const linhas = p.planOk.lines.map((l) => {
      const [a, b] = [paraM(l[0]), paraM(l[l.length - 1])]
      const m = Math.hypot(b[0] - a[0], b[1] - a[1])
      return { a, m, u: [(b[0] - a[0]) / m, (b[1] - a[1]) / m] }
    })
    const [xs, ys] = [0, 1].map((k) => poly.map((q) => q[k]))
    let [soma, n] = [0, 0]
    for (let x = Math.min(...xs) + 2.5; x < Math.max(...xs); x += 5)
      for (let y = Math.min(...ys) + 2.5; y < Math.max(...ys); y += 5) {
        if (!dentro([x, y])) continue
        n += 1
        for (const { a, m, u } of linhas) {
          const [dx, dy] = [x - a[0], y - a[1]]
          const s = dx * u[0] + dy * u[1]
          const d = Math.abs(dy * u[0] - dx * u[1])
          if (s >= extremoM && s <= m - extremoM && d <= p.footprint.across / 2) soma += 1
        }
      }
    return soma / n
  }
  test('a média é a das faixas que passam dentro da área: corredores, viés e braços', () => {
    const forma = (pts) => pts.map(([x, y]) => em(x, y))
    const comprido = forma([
      [0, 0],
      [1500, 0],
      [1500, 60],
      [200, 60],
      [200, 500],
      [0, 500],
    ])
    // [área, parâmetros, faixas em média, e na mínima]: antes dava sempre 2 e 2
    for (const [anel, params, media, minima] of [
      [rect(0, 0, 900, 134), {}, 1.5, 1],
      [rect(0, 0, 900, 200), {}, 1.67, 2],
      [rect(0, 0, 900, 60), { angle: 45 }, 1.16, 1],
      [rect(0, 0, 900, 60), { angle: 30 }, 1.37, 1],
      [comprido, {}, 1.53, 1],
    ]) {
      const p = missao(anel, params)
      const caso = JSON.stringify([params, media])
      const [m, min] = contas(p)
      expect(m, caso).toBeCloseTo(media, 1)
      expect(Math.abs(m / contadas(p, anel, 30) - 1), caso).toBeLessThan(0.02)
      expect(min, caso).toBeCloseTo(minima, 6)
      expect(p.densityMinPerM2, caso).toBeLessThan(p.densityMeanPerM2)
    }
    // o Mapper+ grava a linha toda
    const mp = missao(
      rect(0, 0, 900, 60),
      { angle: 45 },
      { drone: { aircraftId: 'M300RTK', payloadId: 'MAPPER_PLUS' } },
    )
    const real = contadas(mp, rect(0, 0, 900, 60), 0)
    expect(mp.densityMeanPerM2 / mp.densityPerM2 / real).toBeCloseTo(1, 1)
    expect(real).toBeLessThan(1.4)
  })
  test('com chão por varrer no limite não há mínima, e nunca passa a média', () => {
    const tira = (l, w) => {
      const c = Math.SQRT1_2
      return [
        [0, 0],
        [l, 0],
        [l, w],
        [0, w],
      ].map(([x, y]) => em((x - y) * c, (x + y) * c))
    }
    // 64 % por varrer: dizia «média de 72 pts/m², mínima de 86»
    const p = missao(tira(400, 30), { altitude: 100, angle: 0, sideOverlap: 20 })
    expect(p.densityMeanPerM2).toBeGreaterThan(0)
    expect(p.densityMinPerM2).toBeNull()
    let comMinima = 0
    for (const [l, w] of [
      [400, 30],
      [200, 50],
      [900, 60],
      [900, 134],
      [600, 400],
    ])
      for (const angle of [0, 20, 45, 90])
        for (const sideOverlap of [20, 35, 50, 70])
          for (const crosshatch of [false, true]) {
            const q = missao(tira(l, w), { altitude: 100, angle, sideOverlap, crosshatch })
            if (q.densityMinPerM2 == null) continue
            comMinima++
            const caso = JSON.stringify([l, w, angle, sideOverlap, crosshatch])
            expect(q.densityMinPerM2, caso).toBeLessThan(q.densityMeanPerM2)
          }
    expect(comMinima).toBeGreaterThan(80)
  })
  test('no corredor, a mínima conta as tiras da berma, e nunca passa a média', () => {
    const faixa = 160 * Math.tan((40 * Math.PI) / 180)
    for (const lateral of [20, 50, 70])
      for (const meia of [40, 60, 80, 100, 150]) {
        const spacingM = faixa * (1 - lateral / 100)
        const d = corridorDensity({
          payload: l3(350, 'linear'),
          speed: 10,
          acrossM: faixa,
          spacingM,
          stats: { offsets: passOffsets(meia, spacingM, faixa), coveredWidthM: 2 * meia },
        })
        expect(d.minimum, `${lateral} %, ${meia} m`).toBeLessThan(d.mean)
      }
  })
  test('sem plano, contas para linhas de sobra', () => {
    const o = { payload: l3(350, 'linear'), speed: 10, acrossM: 134, spacingM: 67, params: {} }
    const d = areaDensity(o)
    expect(d.mean).toBeCloseTo(2 * d.single, 6)
  })
  test('o corredor usa as passagens, a taxa e o FOV de trabalho que tem', () => {
    const corredor = (payload, passagens, larguraM, fov = 80) =>
      qualityStatsFor('corridor', {
        area: {},
        sensor: { type: 'lidar', fov },
        payload,
        corridorFlight: { altitude: 80, sideOverlap: 50, photoStepM: null },
        corridorSpeed: 8,
        corridorStats: {
          offsets: Array.from(
            { length: passagens },
            (_, i) => (i - (passagens - 1) / 2) * 80 * Math.tan((fov * Math.PI) / 360),
          ),
          coveredWidthM: larguraM,
        },
      }).pointDensity
    const uma = corredor(l3(1000, 'linear'), 1, 120)
    expect(uma.mean).toBeCloseTo((SINGLE * 10 * 1000) / (8 * 350), 6)
    expect(uma.minimum).toBeCloseTo(0.82 * uma.mean, 6)
    // três faixas de 134.3 m, a 67.1 m, em 200 m: as de fora só entram com 100 m cada uma
    const faixa = 160 * Math.tan((40 * Math.PI) / 180)
    expect(corredor(l3(350, 'linear'), 3, 200).mean).toBeCloseTo(
      ((SINGLE * 10) / 8) * ((faixa + 2 * 100) / 200),
      6,
    )
    const estreito = withAcquisition(PAYLOADS.MAPPER_PLUS, { effectiveFov: 40 })
    expect(corredor(estreito, 3, 50, 40).mean).toBeCloseTo(
      corredor(mapper, 3, (50 * tan(70.4)) / tan(40), 70.4).mean,
      6,
    )
    expect(corridorDensity({ payload: {}, speed: 8, acrossM: 100, spacingM: 50 })).toBeNull()
  })
})

test('20, 50 e 67 % valem o que dizem a qualquer altura', () => {
  const faixas = (altura, lateral) =>
    densidade(l3(350, 'linear'), { altura, v: 10, lateral }).sweeps
  for (const altura of [10, 15, 30, 50, 80, 300])
    expect([19, 20, 49, 50, 66, 67, 74, 75].map((pct) => faixas(altura, pct))).toEqual([
      null,
      1,
      1,
      2,
      2,
      3,
      3,
      4,
    ])
})

// Padrões a duas dimensões, cada um projectado na largura da faixa (o que a aeronave soma ao
// passar): a densidade no ângulo, dentro do campo de visão de 80°. O modelo não é prudente em
// todos a 50 % exactos, onde a borda da faixa vizinha é tudo o que o sítio debaixo da linha
// recebe dela: fixa-se quanto falta.
test('padrões a duas dimensões: a 50 % o pior sítio pode ficar 31 % abaixo da mínima estimada', () => {
  const A = (40 * Math.PI) / 180
  const R = Math.tan(A)
  const perfil = (dens) => {
    const g = new Float64Array(400)
    for (let i = 0; i < 400; i++) {
      const x = ((i + 0.5) / 400) * 2 * R - R
      for (let j = 0; j < 1600; j++) g[i] += dens(x, ((j + 0.5) / 1600) * 2 * R - R)
    }
    return (x) => (Math.abs(x) < 0.5 ? g[Math.floor((x + 0.5) * 400)] : 0)
  }
  // do ângulo para o chão: dA = θ dθ dφ / (r dr dφ)
  const noAngulo = (f) => (x, y) => {
    const r = Math.hypot(x, y)
    const th = Math.atan(r)
    return th < A ? (f(th / A) * th) / Math.max(r, 1e-6) / (1 + r * r) : 0
  }
  const padroes = {
    'disco uniforme no chão': (x, y) => (Math.hypot(x, y) < R ? 1 : 0),
    'disco uniforme no ângulo': noAngulo(() => 1),
    'disco denso ao centro': noAngulo((q) => 1 / Math.max(q, 0.01)),
    'quadrado uniforme no ângulo': (x, y) => 1 / ((1 + x * x) * (1 + y * y)),
  }
  const razao = (g, lateral) => {
    const s = 1 - lateral / 100
    const pior = (passo) => {
      let m = Infinity
      for (let i = 0; i < 400; i++) {
        const u = passo * ((i + 0.5) / 400 - 0.5)
        let soma = 0
        for (let j = -12; j <= 12; j++) soma += g(u + j * passo)
        m = Math.min(m, soma)
      }
      return m
    }
    return pior(s) / (Math.floor(1 / s + 1e-9) * pior(0.8))
  }
  const todos = Object.values(padroes).map(perfil)
  const menor = (lateral) => Math.min(...todos.map((g) => razao(g, lateral)))
  for (const lateral of [20, 30, 40, 45]) expect(menor(lateral)).toBeGreaterThan(0.99)
  expect(menor(50)).toBeGreaterThan(0.65)
  expect(menor(50)).toBeLessThan(0.75)
  for (const lateral of [55, 60]) expect(menor(lateral)).toBeGreaterThan(0.95)
  for (const lateral of [67, 75, 80]) expect(menor(lateral)).toBeGreaterThan(0.85)
})

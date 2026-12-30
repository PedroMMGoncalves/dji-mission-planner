/** O perfil de elevação de perto: linhas, janela, amostras do desenho e pontos baixos. */
import { describe, expect, test } from 'vitest'
import { buildProfile } from '../../src/mission/elevationProfile.js'
import {
  clampRange,
  drawSamples,
  lineInView,
  lineRange,
  lowLimitM,
  lowestIn,
  lowestRange,
  profileLines,
  sampleAt,
  zoomRange,
} from '../../src/mission/profileView.js'

const KX = 111320 * Math.cos((39 * Math.PI) / 180)
const em = (x, y, h = 20) => [-8 + x / KX, 39 + y / 110950, h]
// plano, com um cabeço de 6 m e 30 m de largura na segunda linha
const relevo = {
  resolutionM: 2,
  elevationAt: (lon, lat) => {
    const [x, y] = [(lon + 8) * KX, (lat - 39) * 110950]
    return 100 + (Math.abs(x - 300) < 15 && Math.abs(y - 50) < 10 ? 6 : 0)
  },
}
const voo = {
  waypoints: [em(0, 0), em(600, 0), em(600, 25), em(600, 50), em(0, 50), em(0, 100), em(600, 100)],
  perLine: [2, 3, 2],
  perLink: [0, 1, 0],
  controlFrom: 2,
}
const p = buildProfile(voo.waypoints, relevo, 100)

describe('as linhas do perfil', () => {
  const linhas = profileLines([voo], p.nodes)
  test('cada linha no seu troço, sem a ligação, e as de controlo contam-se à parte', () => {
    expect(linhas.map((l) => [Math.round(l.from), Math.round(l.to), l.n, l.control])).toEqual(
      [
        [0, 600, 1, false],
        [650, 1250, 2, false],
        [1300, 1900, 1, true],
      ].map(([a, b, ...r]) => [expect.closeTo(a, -1), expect.closeTo(b, -1), ...r]),
    )
  })
  test('vários voos seguidos continuam a conta; sem saber de um, não há linhas', () => {
    const dois = { waypoints: [...voo.waypoints, ...voo.waypoints] }
    const q = buildProfile(dois.waypoints, relevo, 100, [7])
    expect(profileLines([voo, voo], q.nodes).map((l) => l.n)).toEqual([1, 2, 1, 3, 4, 2])
    expect(profileLines([voo, { waypoints: voo.waypoints }], q.nodes)).toEqual([])
    expect(profileLines([voo], q.nodes)).toEqual([])
  })
  test('sem seguir o terreno, cada linha são dois waypoints', () => {
    const w = [em(0, 0), em(600, 0), em(600, 50), em(0, 50)]
    const n = buildProfile(w, relevo, 100).nodes
    expect(profileLines([{ waypoints: w, lineCount: 2 }], n)).toHaveLength(2)
    expect(profileLines([{ waypoints: w, lineCount: 3 }], n)).toEqual([])
  })
  test('o cabeço encontra-se na linha dele, e o botão leva lá', () => {
    expect(p.worst.agl).toBeCloseTo(14, 6)
    expect(linhas.map((l) => Math.round(lowestIn(p.samples, l).agl))).toEqual([20, 14, 20])
    const r = lowestRange(p.worst, linhas, p.totalM)
    expect(lineInView(linhas, r)).toBe(1)
    const sem = lowestRange(p.worst, [], p.totalM)
    expect(sem.to - sem.from).toBeCloseTo(400, 6)
    expect(p.worst.d).toBeGreaterThan(sem.from)
    expect(p.worst.d).toBeLessThan(sem.to)
  })
  test('a rota toda não é linha nenhuma', () => {
    expect(lineInView(linhas, { from: 0, to: p.totalM })).toBe(-1)
    linhas.forEach((l, i) => expect(lineInView(linhas, lineRange(l, p.totalM))).toBe(i))
  })
})

test('abaixo da tolerância, com 1 m de folga; sem altura pedida, os 15 m do preflight', () => {
  expect(lowLimitM({ heightM: 20, toleranceM: 3 })).toBe(16)
  expect(lowLimitM({ heightM: 5, toleranceM: 10 })).toBe(0)
  expect(lowLimitM(null)).toBe(15)
})

describe('a janela', () => {
  test('fica dentro do percurso e não encolhe abaixo do mínimo', () => {
    expect(clampRange({ from: -50, to: 50 }, 1000)).toEqual({ from: 0, to: 100 })
    expect(clampRange({ from: 990, to: 995 }, 1000)).toEqual({ from: 960, to: 1000 })
    expect(clampRange({ from: 0, to: 10 }, 30)).toEqual({ from: 0, to: 30 })
  })
  test('aproximar deixa parado o ponto debaixo do cursor', () => {
    const r = zoomRange({ from: 0, to: 1000 }, 0.5, 300, 1000)
    expect(r).toEqual({ from: 150, to: 650 })
    expect(zoomRange(r, 100, 300, 1000)).toEqual({ from: 0, to: 1000 })
  })
})

describe('as amostras do desenho', () => {
  test('reduzidas, nunca perdem o ponto mais baixo', () => {
    const d = drawSamples(p.samples, { from: 0, to: p.totalM }, 40)
    expect(d.length).toBeLessThan(p.samples.length / 3)
    expect(Math.min(...d.map((s) => s.alt - s.ground))).toBeCloseTo(p.aglMin, 9)
    expect(d.map((s) => s.d)).toEqual([...d.map((s) => s.d)].sort((a, b) => a - b))
  })
  test('uma janela leva uma amostra de cada lado, e as falhas ficam', () => {
    const d = drawSamples(p.samples, { from: 700, to: 720 }, 500)
    expect(d[0].d).toBeLessThan(700)
    expect(d.at(-1).d).toBeGreaterThan(720)
    const q = buildProfile([...voo.waypoints, ...voo.waypoints], relevo, 100, [7])
    const f = drawSamples(q.samples, { from: 0, to: q.totalM }, 30)
    expect(f.filter((s) => s.ground == null)).toHaveLength(1)
  })
  test('a leitura é a da amostra mais próxima', () => {
    expect(sampleAt(p.samples, 0).d).toBe(0)
    expect(Math.abs(sampleAt(p.samples, 333.3).d - 333.3)).toBeLessThan(1)
    expect(sampleAt([], 3)).toBe(null)
  })
})

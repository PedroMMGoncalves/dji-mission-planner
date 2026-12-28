/**
 * Voos feitos fixos: a meio de uma campanha marca-se uma zona, move-se uma base ou cresce o
 * contorno, e os voos feitos ficam como se voaram; só o resto se divide de novo. Mede-se nos
 * KMZ, com as contas de tests/lib/medir-voos-fixos.mjs, que não lêem nada do plano.
 */
import { beforeAll, describe, expect, test } from 'vitest'
import {
  BASES,
  CAMPO,
  P,
  campanha,
  chao,
  compridos,
  espacamentos,
  feitosEm,
  ficheiros,
  fixar,
  planear,
  quadrado,
  registo,
  repetidos,
  trocos,
} from '../lib/medir-voos-fixos.mjs'

const ESPACO = 30
const medir = async (plano) => (await ficheiros(plano)).map((v) => ({ ...v, ...trocos(v.pts) }))
const comZonas = (zonas) => ({ outsideZones: zonas.map((z) => z.map(P)) })

/** @type {{plano: any, voos: any[]}} */
let antes
beforeAll(async () => {
  const plano = await planear(campanha())
  antes = { plano, voos: await medir(plano) }
})

/** O projecto com os voos `feitos` fixos e a mudança. */
const mudado = (feitos, { split = {}, ...mais } = {}) =>
  campanha({ split: { ...split, fixedFlights: fixar(antes.plano, feitos) }, ...mais })

/** O que tem de valer depois de qualquer mudança. */
async function conferir(feitos, projecto, { campo = CAMPO, zonas = [] } = {}) {
  const plano = await planear(projecto)
  expect(plano.m.planError).toBeNull()
  const voos = await medir(plano)
  // os feitos: o mesmo ficheiro, waypoint a waypoint, e a mesma marca
  expect(feitosEm(registo(antes.plano, feitos), plano)).toEqual([...feitos].sort())
  for (const r of feitos) {
    const [a, b] = [antes.voos, voos].map((l) => l.find((v) => v.rotulo === r))
    expect(b.nome).toBe(a.nome)
    expect(b.pts.length).toBe(a.pts.length)
    a.pts.forEach((p, i) => {
      expect(Math.hypot(p[0] - b.pts[i][0], p[1] - b.pts[i][1])).toBeLessThan(0.02)
    })
  }
  expect(new Set(plano.rotulos).size).toBe(plano.rotulos.length)
  const novos = voos.filter((v) => !feitos.includes(v.rotulo) && v.linhas.length > 4)
  for (const v of novos) expect([v.rotulo, v.controlo.length]).not.toEqual([v.rotulo, 0])
  for (const b of plano.m.blocks)
    if (!b.fixed) expect(b.timeS).toBeLessThanOrEqual(plano.m.usableS + 1)
  // o chão: tão coberto como numa divisão feita de raiz
  const raiz = await medir(
    await planear({ ...projecto, split: { ...projecto.split, fixedFlights: undefined } }),
  )
  const ver = { campo, zonas, espacoM: ESPACO }
  expect(chao(voos, ver).fora).toBe(chao(raiz, ver).fora)
  // as juntas: nem linhas a mais, nem intervalos maiores do que o espaçamento
  const apertados = (l) => espacamentos(l, { campo }).filter((g) => g.m < ESPACO / 2).length
  expect(apertados(voos)).toBeLessThanOrEqual(apertados(raiz))
  if (!zonas.length)
    expect(Math.max(...espacamentos(voos, { campo }).map((g) => g.m))).toBeLessThan(ESPACO + 1)
  return { plano, voos, novos, raiz }
}

describe('uma zona em chão por voar', () => {
  const ZONA = quadrado(700, 700, 80)
  const FEITOS = ['A-1', 'B-7', 'B-8', 'A-2']

  test('sem voos fixos, perdiam-se marcas', async () => {
    const plano = await planear(campanha({ split: comZonas([ZONA]) }))
    expect(feitosEm(registo(antes.plano, FEITOS), plano).length).toBeLessThan(FEITOS.length)
  })
  test('ficam os quatro, e o chão deles não se repete além das juntas', async () => {
    const { voos, novos } = await conferir(FEITOS, mudado(FEITOS, { split: comZonas([ZONA]) }), {
      zonas: [ZONA],
    })
    const voadas = voos.filter((v) => FEITOS.includes(v.rotulo)).flatMap((v) => v.linhas)
    const m = novos.reduce((s, v) => s + repetidos(v.linhas, voadas), 0)
    // uma linha por voo vizinho e 40 m por junta: longe dos 38 % de chão repetido
    expect(m / compridos(voadas)).toBeLessThan(0.35)
    const total = (l) => compridos(l.flatMap((v) => v.linhas))
    expect(total(voos)).toBeLessThan(1.06 * total(antes.voos))
  })
})

describe('outras mudanças', () => {
  const FEITOS = ['B-8', 'B-9', 'A-3']
  test('nenhuma: o resto divide-se com as mesmas linhas', async () => {
    const { voos } = await conferir(FEITOS, mudado(FEITOS))
    expect(voos.length).toBeLessThanOrEqual(antes.voos.length + 1)
  })
  test('uma base movida: os feitos ficam na sua, os outros na mais próxima', async () => {
    const bases = [BASES[0], { ...BASES[1], point: P([1250, 500]) }]
    const { plano } = await conferir(FEITOS, mudado(FEITOS, { bases }))
    const base = (r) => plano.layout.byBlock[plano.m.blocks[plano.rotulos.indexOf(r)].id].baseId
    expect(FEITOS.map(base)).toEqual(['b', 'b', 'a'])
  })
  test('uma base a mais', async () => {
    const bases = [...BASES, { id: 'c', label: 'C', point: P([100, 850]) }]
    const { plano } = await conferir(FEITOS, mudado(FEITOS, { bases }))
    expect(plano.rotulos.some((r) => r.startsWith('C-'))).toBe(true)
  })
  test('outra bateria: os novos cabem nela', async () => {
    await conferir(FEITOS, mudado(FEITOS, { battery: { usefulMin: 20 } }))
  })
  test('o contorno que cresce', async () => {
    const campo = [CAMPO[0], [1500, 120], [1450, 1200], [-80, 1100]]
    await conferir(FEITOS, mudado(FEITOS, { ring: campo.map(P) }), { campo })
  })
  test('todos feitos: não sobra nenhum voo', async () => {
    const todos = antes.plano.rotulos
    const { plano } = await conferir(todos, mudado(todos))
    expect(plano.rotulos.sort()).toEqual([...todos].sort())
  })
})

describe('quando não se fixa', () => {
  test.each([
    ['a altura', { altitude: 20 }],
    ['o espaçamento', { manualSpacing: 40 }],
    ['o rumo', { angle: 80 }],
  ])('%s: outra missão, e o plano é o de raiz', async (_, params) => {
    const p = campanha({ params })
    const fixos = { ...p, split: { ...p.split, fixedFlights: fixar(antes.plano, ['B-8']) } }
    const [a, b] = [await planear(p), await planear(fixos)]
    expect(b.m.blocks).toEqual(a.m.blocks)
  })
  test.each(['battery', 'tiles'])('a divisão %s', async (mode) => {
    const plano = await planear(campanha({ split: { mode, tileSize: 400 } }))
    expect(fixar(plano, plano.rotulos.slice(0, 2))).toBeNull()
  })
})

describe('zonas ao acaso, com voos feitos ao acaso', () => {
  /** Um gerador com semente (mulberry32). */
  const acaso = (semente) => {
    let s = semente
    return () => {
      s = (s + 0x6d2b79f5) | 0
      let t = Math.imul(s ^ (s >>> 15), 1 | s)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  test.each([5, 13, 32, 63, 70, 93])('semente %i', async (semente) => {
    const r = acaso(semente)
    const feitos = antes.plano.rotulos.filter(() => r() < 0.4)
    if (!feitos.length) feitos.push('B-8')
    const voadas = antes.voos.filter((v) => feitos.includes(v.rotulo)).flatMap((v) => v.linhas)
    const zonas = []
    for (let k = 0; k < 40 && zonas.length < 2; k++) {
      const [a, b, x, y] = [30 + r() * 120, 30 + r() * 120, r() * 1200, r() * 950]
      const longe = (l) => l.y < y - 45 || l.y > y + b + 45 || l.x1 < x - 45 || l.x0 > x + a + 45
      if (voadas.every(longe)) zonas.push(quadrado(x, y, a, b))
    }
    await conferir(feitos, mudado(feitos, { split: comZonas(zonas) }), { zonas })
  })
})

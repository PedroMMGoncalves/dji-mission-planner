/**
 * O chao ja voado depois de uma mudanca que refaz a divisao: o registo tem o contorno do
 * que se voou, e o mapa tem de o mostrar com qualquer plano, e dizer que voos novos lhe
 * ficam por cima. Antes desaparecia com as marcas, e voava-se outra vez, ou deixava-se um
 * buraco. As areas contam-se aqui em metros, e nao pelo que o modulo devolve.
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { previousPlanRows, syncFlightLog } from '../../src/data/checklist.js'
import { flownGround, overFlown } from '../../src/mission/flownGround.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const linhas = { rumo: 90, m: 4000, nadir: false }
const missao = { altura: 12, espaco: 40, sensor: 'R3' }
const linha = (voo, ring, mais = {}) => ({
  n: voo,
  fim: '10:20',
  bloco: { id: 1, voo, contorno: ring, linhas, missao },
  ...mais,
})
const voo = (blockId, label, ring) => ({
  blockId,
  label,
  bloco: { id: blockId, voo: label, contorno: ring, linhas, missao },
})

describe('do registo para o mapa', () => {
  test('o contorno e o rotulo de cada linha, uma vez por bloco', () => {
    const a = rect(0, 0, 400, 400)
    const g = flownGround([linha('A-1', a), linha('A-1', a), linha('A-2', rect(400, 0, 400, 400))])
    expect(g.map((x) => x.label)).toEqual(['A-1', 'A-2'])
    expect(g[0]).toMatchObject({ ring: a, holes: [], end: '10:20', heightM: 12 })
  })

  test('sem bloco, ou com ele estragado, nao ha contorno para mostrar', () => {
    expect(flownGround(null)).toEqual([])
    expect(
      flownGround([
        { n: 'A-1', fim: '9:00' },
        linha('A-2', 'x'),
        // o rotulo mudou a mao: o bloco ja nao e o da linha
        linha('A-3', rect(0, 0, 9, 9), { n: 'B-9' }),
      ]),
    ).toEqual([])
    const buraco = rect(100, 100, 50, 50)
    const r = linha('A-4', rect(0, 0, 400, 400))
    r.bloco.buracos = [buraco]
    delete r.bloco.missao
    expect(flownGround([r])[0]).toMatchObject({ holes: [buraco], heightM: null })
  })
})

describe('os voos novos em cima do que se voou', () => {
  const ground = flownGround([
    linha('A-1', rect(0, 0, 400, 400)),
    linha('A-2', rect(300, 0, 300, 400)),
    // um voo de uma so linha nao cobre area
    linha('A-3', [em(0, 200), em(400, 200)]),
  ])
  const plan = [
    voo(1, 'B-1', rect(50, 50, 200, 200)), // todo dentro
    voo(2, 'B-2', rect(200, 0, 800, 400)), // 200 a 600 de 200 a 1000: metade
    voo(3, 'B-3', rect(598, 0, 400, 400)), // so a orla: 0,5 %
    voo(4, 'B-4', rect(2000, 0, 400, 400)),
    voo(5, 'B-5', [em(0, 10), em(400, 10)]),
  ]
  test('quanto, e de que voos: o que se repete conta uma vez', () => {
    const over = overFlown(ground, plan)
    expect([...over.keys()]).toEqual([1, 2])
    expect(over.get(1)).toMatchObject({ whole: true, labels: ['A-1'] })
    expect(over.get(1).fraction).toBeCloseTo(1, 3)
    expect(over.get(2)).toMatchObject({ whole: false, labels: ['A-1', 'A-2'] })
    expect(over.get(2).fraction).toBeCloseTo(0.5, 2)
  })
  test('nem os feitos, nem o voo de calibracao', () => {
    const over = overFlown(ground, plan, { done: new Set(['B-1']), skip: new Set([2]) })
    expect(over.size).toBe(0)
    expect(overFlown([], plan).size).toBe(0)
  })
})

describe('na sessao, com os hooks verdadeiros', () => {
  let s
  beforeEach(async () => {
    s = await abrirSessao()
  })
  afterEach(() => s.fechar())

  test('«Continuar» refaz a divisao e o chao voado fica no mapa', async () => {
    await s.abrir({
      version: 2,
      missionName: 'sessao',
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      battery: { usefulMin: 28 },
      ring: rect(0, 0, 1200, 800),
      areaOrigin: 'draw',
      params: { altitude: 100, angle: 90, speed: 10, spacingMode: 'manual', manualSpacing: 40 },
      split: { mode: 'tiles', tileSize: 400 },
      bases: [{ id: 'a', label: 'A', point: em(600, 400) }],
    })
    await s.act(() => s.dia.mark('A-1'))
    await s.act(() => s.dia.mark('A-2'))
    // feitos e no plano: marcados como sempre, sem outra camada por cima
    expect(flownGround(s.dia.unmatched)).toEqual([])
    const voados = s.dia.log.rows.filter((r) => r.fim).map((r) => r.bloco.contorno)

    await s.act(() => s.painel.geom.setSplitParam('tileSize', 600))
    expect(s.flown.question).toMatchObject({ lost: 2, total: 2, labels: ['A-1', 'A-2'] })
    await s.act(() => s.flown.answer(true))
    expect(s.dia.done.size).toBe(0)
    const ground = flownGround(s.dia.unmatched)
    expect(ground.map((g) => g.ring)).toEqual(voados)
    // o que o registo separa como «plano anterior» e o que o mapa mostra
    const anteriores = () => {
      const { rows, plan } = s.dia.log
      const antes = previousPlanRows(rows, plan)
      return rows.filter((r) => antes.has(r) && r.fim).map((r) => r.bloco.contorno)
    }
    expect(anteriores()).toEqual(voados)
    const over = [...overFlown(ground, s.dia.log.plan, { done: s.dia.done }).values()]
    expect(over.length).toBeGreaterThan(0)
    // os 32 ha voados estao todos por baixo de voos do plano novo
    const m2 = over.reduce((n, o) => {
      const ring = s.dia.log.plan.find((f) => f.blockId === o.blockId).bloco.contorno
      const [x, y] = [0, 1].map((k) => ring.map((p) => p[k]))
      const u = [em(1, 0)[0] - em(0, 0)[0], em(0, 1)[1] - em(0, 0)[1]]
      const side = (v, k) => (Math.max(...v) - Math.min(...v)) / u[k]
      return n + o.fraction * side(x, 0) * side(y, 1)
    }, 0)
    expect(m2 / 1e4).toBeGreaterThan(31)
    expect(m2 / 1e4).toBeLessThan(33)

    // um voo do plano novo feito a seguir é dele; os de antes ficam nos dois lados
    const novo = s.dia.log.plan[0].label
    await s.act(() => s.dia.mark(novo))
    expect([...s.dia.done]).toEqual([novo])
    expect(anteriores()).toEqual(voados)
    expect(flownGround(s.dia.unmatched).map((g) => g.ring)).toEqual(voados)
    // e o registo acertado com o plano, como a checklist o abre, não os perde
    const { rows, plan } = s.dia.log
    const acertado = syncFlightLog(
      rows,
      plan.map((f) => ({ n: f.label, area: '1', previsto: '1', duracao: '' })),
      plan,
    )
    const antes = previousPlanRows(acertado, plan)
    expect(acertado.filter((r) => antes.has(r)).map((r) => r.bloco.contorno)).toEqual(voados)
  })
})

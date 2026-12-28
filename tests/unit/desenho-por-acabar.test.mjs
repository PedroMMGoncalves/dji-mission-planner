/**
 * Um desenho novo com uma area no mapa: ate ele se concluir, a area de antes fica no projecto
 * (o que se grava, o historico) e largado (o Esc, o botao outra vez, outra ferramenta) nao
 * muda nada. Pelos hooks verdadeiros; as teclas e o mapa estao em
 * tests/e2e/cenarios/largar-ferramentas.mjs e desenho-por-acabar.mjs.
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const AREA = rect(0, 0, 1000, 800)
const projecto = {
  version: 2,
  missionName: 'sessao',
  ring: AREA,
  holes: [rect(100, 100, 100, 100)],
  areaOrigin: 'draw',
  split: { mode: 'tiles', tileSize: 300, noFlyZones: [0] },
  bases: [{ id: 'a', label: 'A', point: em(500, 400) }],
}
let s
beforeEach(async () => {
  s = await abrirSessao()
  await s.abrir(projecto)
})
afterEach(() => s.fechar())

const clicar = (p) => s.act(() => s.geom.handleAreaClick(p))
const estado = () => [
  ...[s.geom.ring, s.geom.holes, s.geom.gridCells, s.geom.areaOrigin, s.geom.anchor],
  ...[s.geom.split.noFlyZones, s.basesState.bases],
]
const passos = () => s.geom.captureGeometry().stack.length
const larga = (mode = 'idle') => s.act(() => s.setMode(mode))

describe('por acabar, a area de antes e a do projecto', () => {
  test.each([
    ['o poligono', () => s.geom.startDraw()],
    ['o rectangulo por um lado', () => s.geom.rect.choose('baseline')],
    ['o rectangulo pelo centro', () => s.geom.rect.choose('centre')],
    ['o quadrado', () => s.geom.startAnchor('square')],
  ])('%s', async (nome, comeca) => {
    await s.act(() => s.geom.handleAreaMove([0.0001, 0]))
    await s.act(() => s.geom.undoEdit())
    const [antes, n, refaz, gravado] = [estado(), passos(), s.geom.redoNext, s.gravado()]
    expect(refaz).not.toBeNull()
    await s.act(comeca)
    if (!/centro|quadrado/.test(nome)) await clicar(em(0, 0))
    // o que se gravava agora, a meio do desenho, e o plano
    expect(s.geom.redrawing).toBe(true)
    expect(s.gravado()).toEqual(gravado)
    expect(s.area.planOk).not.toBeNull()
    expect(passos()).toBe(n)
    await larga('base')
    expect(estado()).toEqual(antes)
    expect([passos(), s.mode]).toEqual([n, 'base'])
    // e o que havia por refazer tambem
    expect(s.geom.redoNext).toEqual(refaz)
  })

  test('trocar de forma a meio nao perde a area de antes', async () => {
    const antes = estado()
    await s.act(() => s.geom.startDraw())
    await clicar(em(0, 0))
    await s.act(() => s.geom.startAnchor('rect'))
    await larga()
    expect([estado(), passos()]).toEqual([antes, 0])
  })
})

describe('acabado, fica', () => {
  test('o poligono: um passo do Ctrl+Z', async () => {
    const antes = estado()
    await s.act(() => s.geom.startDraw())
    for (const p of rect(0, 0, 300, 300)) await clicar(p)
    await s.act(() => s.geom.handleFinishDraw())
    expect([s.geom.ring.length, s.mode, passos()]).toEqual([4, 'idle', 1])
    await s.act(() => s.geom.undoEdit())
    expect(estado()).toEqual(antes)
  })

  test.each([
    [
      'o rectangulo por um lado',
      async () => {
        await s.act(() => s.geom.rect.choose('baseline'))
        await clicar(em(0, 0))
        await clicar(em(400, 0))
        await s.act(() => s.geom.rect.finish(300))
      },
    ],
    [
      'o quadrado',
      async () => {
        await s.act(() => s.geom.startAnchor('square'))
        await s.act(() => s.geom.setAnchorParam('length', 420))
        await clicar(em(500, 400))
      },
    ],
  ])('%s: um passo do Ctrl+Z, que repoe tambem as medidas da ancora', async (_, desenha) => {
    const antes = estado()
    await desenha()
    expect([s.geom.areaOrigin, s.geom.holes, passos()]).toEqual(['anchor', [], 1])
    expect(s.geom.split.noFlyZones).toEqual([])
    await s.act(() => s.geom.undoEdit())
    expect(estado()).toEqual(antes)
  })

  test('largado o quadrado, o rectangulo pelo centro fica com as medidas dele', async () => {
    const { length, width } = s.geom.anchor
    await s.act(() => s.geom.startAnchor('square'))
    expect([s.geom.form.length, s.geom.form.width]).toEqual([length, length])
    await larga()
    await s.act(() => s.geom.startAnchor('rect'))
    expect([s.geom.form.length, s.geom.form.width]).toEqual([length, width])
  })

  test('pelo centro: outro clique muda o centro, e e um passo dele', async () => {
    await s.act(() => s.geom.startAnchor('rect'))
    await clicar(em(500, 400))
    await clicar(em(600, 450))
    expect([s.geom.anchor.center, s.mode]).toEqual([em(600, 450), 'anchor'])
    await larga()
    expect(s.geom.anchor.center).toEqual(em(600, 450))
    await s.act(() => s.geom.undoEdit())
    expect(s.geom.anchor.center).toEqual(em(500, 400))
  })
})

describe('o botao da ferramenta em mao larga-a', () => {
  test.each([
    ['o poligono', () => s.geom.startDraw(), 'draw'],
    ['o rectangulo', () => s.geom.rect.start(), 'rect'],
    ['o quadrado', () => s.geom.startAnchor('square'), 'anchor'],
  ])('%s', async (_, botao, modo) => {
    const antes = estado()
    await s.act(botao)
    expect(s.mode).toBe(modo)
    await s.act(botao)
    expect(s.mode).toBe('idle')
    expect(estado()).toEqual(antes)
  })

  test('com a forma ja posta, ela fica', async () => {
    await s.act(() => s.geom.rect.choose('centre'))
    await clicar(em(500, 400))
    await s.act(() => s.geom.rect.start())
    expect([s.mode, s.geom.anchor.center]).toEqual(['idle', em(500, 400)])
  })
})

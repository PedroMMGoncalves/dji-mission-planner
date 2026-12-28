/**
 * As zonas de exclusao e os vertices nos hooks verdadeiros (#274, useZones em
 * useAreaGeometry): desenhar, editar, apagar, o Ctrl+Z e a ida e volta do
 * projecto, com cada marca «nao sobrevoar» sempre na sua zona.
 *
 * O que NAO se verifica aqui: o mapa, o cartao e o teclado
 * (tests/e2e/cenarios/zonas-desenhadas.mjs).
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { normalizeProject } from '../../src/mission/project.js'
import { distanceM } from '../../src/mission/zones.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const AREA = rect(0, 0, 1000, 800)
const Z1 = rect(100, 100, 100, 100)
const Z2 = rect(400, 100, 100, 100)
const Z3 = rect(700, 100, 100, 100)
const NOVA = rect(400, 500, 100, 100)
const projecto = (mais = {}) => ({
  version: 2,
  missionName: 'zonas',
  ring: AREA,
  areaOrigin: 'draw',
  ...mais,
})
const COM_ZONAS = projecto({ holes: [Z1, Z2, Z3], split: { noFlyZones: [1] } })

let s
beforeEach(async () => {
  s = await abrirSessao()
})
afterEach(() => s.fechar())

const zonas = () => s.geom.holes
const marcas = () => s.geom.split.noFlyZones
const fora = () => s.geom.split.outsideZones
/** Os aneis marcados: a marca e da zona, nao do indice. */
const marcadas = () => marcas().map((i) => zonas()[i])
const nota = () => s.geom.zones.zoneNote?.items.map((x) => x.code) ?? null
const faz = (f) => s.act(() => f(s.geom.zones))
const undo = () => s.act(() => s.geom.undoEdit())
const clicar = async (...pts) => {
  for (const p of pts) await s.act(() => s.geom.handleAreaClick(p))
}
const comecar = async (forma) => {
  await faz((z) => z.startZone())
  await faz((z) => z.setZoneShape(forma))
}

describe('desenhar', () => {
  test('um poligono: a area fica, a zona nasce «nao levantar» e e um so passo do Ctrl+Z', async () => {
    await s.abrir(COM_ZONAS)
    await comecar('polygon')
    expect(s.mode).toBe('draw')
    await clicar(...NOVA)
    await s.act(() => s.geom.handleFinishDraw())
    expect(s.geom.ring).toEqual(AREA)
    expect(zonas()).toEqual([Z1, Z2, Z3, NOVA])
    expect(marcadas()).toEqual([Z2])
    expect([s.mode, s.draftVertices, nota()]).toEqual(['idle', [], ['made-survey']])
    await undo()
    expect(zonas()).toEqual([Z1, Z2, Z3])
    expect(marcadas()).toEqual([Z2])
    expect(nota()).toBeNull()
  })

  test('um circulo: o segundo clique da o raio, e o duplo clique no centro nao', async () => {
    await s.abrir(COM_ZONAS)
    await comecar('circle')
    await clicar(em(600, 500), em(600, 500))
    await s.act(() => s.geom.handleFinishDraw())
    expect(s.draftVertices).toHaveLength(1)
    await clicar(em(660, 500))
    expect(zonas()).toHaveLength(4)
    expect(distanceM(em(600, 500), zonas()[3][0])).toBeCloseTo(60.3, 1)
    expect(marcadas()).toEqual([Z2, zonas()[3]])
    expect(nota()).toEqual(['made-nofly'])
  })

  test('e o raio escrito no campo conta, dentro dos limites', async () => {
    await s.abrir(projecto())
    await comecar('circle')
    await clicar(em(500, 400))
    await faz((z) => z.finishCircle(NaN))
    expect(zonas()).toEqual([])
    await faz((z) => z.finishCircle(1))
    expect(distanceM(em(500, 400), zonas()[0][0])).toBeCloseTo(2, 1)
    expect(s.geom.zones.zoneTool.radiusM).toBe(2)
  })

  test('uma faixa a sair da area fica inteira, e di-lo', async () => {
    await s.abrir(projecto())
    await comecar('strip')
    await faz((z) => z.setZoneSize({ widthM: 40 }))
    await clicar(em(500, 400), em(500, 900))
    expect(s.geom.zones.canFinishZone).toBe(true)
    await faz((z) => z.finishZone())
    expect([zonas(), fora().length]).toEqual([[], 1])
    expect(nota()).toEqual(['made-outside'])
    expect(s.geom.validation.valid).toBe(true)
    await faz((z) => z.dismissZoneNote())
    expect(nota()).toBeNull()
  })

  test('um poligono no canto da area: recua e di-lo, e um vertice arrastado para la tambem', async () => {
    await s.abrir(projecto({ holes: [Z1] }))
    await comecar('polygon')
    await clicar(...rect(800, 600, 200, 200))
    await s.act(() => s.geom.handleFinishDraw())
    expect(nota()).toEqual(['made-survey', 'inset'])
    expect(s.geom.validation.valid).toBe(true)
    await faz((z) => z.moveVertex(0, 0, AREA[0]))
    expect(nota()).toEqual(['inset'])
    // os dois lados que la se juntam ficam a meio metro: num canto de 37 graus, 1,58 m
    expect(distanceM(zonas()[0][0], AREA[0])).toBeCloseTo(1.58, 1)
    expect(s.geom.zones.selectedVertex).toMatchObject({ zone: 0, index: 0 })
    expect(s.geom.zones.focusRing).toEqual({ zone: 0, n: 1, ring: zonas()[0] })
    await undo()
    expect(zonas()[0]).toEqual(Z1)
    expect(s.geom.zones.focusRing).toEqual({ zone: null, n: null, ring: AREA })
  })

  test('uma zona recusada deixa o desenho, sem passo no historico', async () => {
    await s.abrir(COM_ZONAS)
    await comecar('polygon')
    const emCima = rect(150, 150, 300, 100)
    await clicar(...emCima, emCima[3])
    await s.act(() => s.geom.handleFinishDraw())
    expect([s.mode, s.draftVertices, nota()]).toEqual(['draw', emCima, ['overlap']])
    expect(s.geom.captureGeometry().stack).toHaveLength(0)
    // o botao outra vez cancela
    await faz((z) => z.startZone())
    expect([s.mode, s.draftVertices, zonas().length]).toEqual(['idle', [], 3])
  })

  test('sem area nao se comeca, nem com o contorno cruzado', async () => {
    await faz((z) => z.startZone())
    expect(s.mode).toBe('idle')
    const [a, b, c, d] = AREA
    await s.abrir(projecto({ ring: [a, c, b, d] }))
    await faz((z) => z.startZone())
    expect([s.mode, nota()]).toEqual(['idle', ['bad-area']])
  })

  test('depois de uma zona, desenhar a area volta a ser desenhar a area', async () => {
    await s.abrir(COM_ZONAS)
    await comecar('polygon')
    await s.act(() => s.geom.startDraw())
    expect(s.geom.zones.drawingZone).toBe(false)
    // a área de antes fica até a nova se concluir
    expect([s.geom.ring, zonas(), marcadas()]).toEqual([AREA, [Z1, Z2, Z3], [Z2]])
    const nova = rect(0, 0, 300, 300)
    await clicar(...nova)
    await s.act(() => s.geom.handleFinishDraw())
    expect([s.geom.ring, zonas(), marcas()]).toEqual([nova, [], []])
    // a primeira zona da area nova nao herda a marca de uma da anterior
    await comecar('polygon')
    await clicar(...Z1)
    await s.act(() => s.geom.handleFinishDraw())
    expect([zonas(), marcas()]).toEqual([[Z1], []])
    await undo()
    await undo()
    expect([s.geom.ring, zonas(), marcadas()]).toEqual([AREA, [Z1, Z2, Z3], [Z2]])
  })

  test('limpar a area e o rectangulo tambem levam as marcas, e o Ctrl+Z tra-las', async () => {
    for (const acao of ['clearAll', 'startAnchor']) {
      await s.abrir(COM_ZONAS)
      await s.act(() => s.geom[acao]())
      if (acao === 'startAnchor') await clicar(em(500, 400))
      expect([zonas(), marcas()], acao).toEqual([[], []])
      await undo()
      expect([zonas(), marcadas()], acao).toEqual([[Z1, Z2, Z3], [Z2]])
    }
  })
})

describe('apagar e marcar', () => {
  test('a marca fica na sua zona ao apagar outra, e volta com o Ctrl+Z', async () => {
    await s.abrir(COM_ZONAS)
    await faz((z) => z.deleteZone(0))
    expect([zonas(), marcadas()]).toEqual([[Z2, Z3], [Z2]])
    expect(s.geom.noFly.indices).toEqual([0])
    await faz((z) => z.setZoneNoFly(1, true))
    await faz((z) => z.deleteZone(0))
    expect([zonas(), marcadas()]).toEqual([[Z3], [Z3]])
    await undo()
    await undo()
    await undo()
    expect([zonas(), marcadas()]).toEqual([[Z1, Z2, Z3], [Z2]])
  })

  test('o projecto gravado volta igual, sem nota nenhuma', async () => {
    await s.abrir(COM_ZONAS)
    await comecar('circle')
    await clicar(em(600, 500), em(660, 500))
    await faz((z) => z.deleteZone(0))
    const antes = [zonas(), marcas()]
    const g = s.gravado()
    expect(normalizeProject(g).corrected ?? []).toEqual([])
    await s.abrir(g)
    expect([zonas(), marcas()]).toEqual(antes)
  })
})

describe('vertices', () => {
  const area = { zone: null, index: 2 }
  test('as setas movem o seleccionado, e seguidas sao um so passo', async () => {
    await s.abrir(COM_ZONAS)
    await faz((z) => z.selectVertex(area))
    await faz((z) => z.nudgeVertex(1, 0))
    await faz((z) => z.nudgeVertex(0, 10))
    expect(distanceM(AREA[2], s.geom.ring[2])).toBeCloseTo(Math.hypot(1, 10), 2)
    expect(s.geom.zones.selectedVertex).toMatchObject(area)
    // largar e voltar a pegar e outro passo
    await faz((z) => z.selectVertex(null))
    await faz((z) => z.selectVertex(area))
    await faz((z) => z.nudgeVertex(1, 0))
    expect(s.geom.captureGeometry().stack).toHaveLength(2)
    await undo()
    await undo()
    expect(s.geom.ring).toEqual(AREA)
    // o vertice ja nao esta onde se escolheu: larga-se, e as setas nao mexem noutro
    expect(s.geom.zones.selectedVertex).toBeNull()
    await faz((z) => z.nudgeVertex(1, 0))
    await faz((z) => z.deleteSelectedVertex())
    expect(s.geom.ring).toEqual(AREA)
  })

  test('mover, inserir e remover numa zona, com a marca no sitio', async () => {
    await s.abrir(COM_ZONAS)
    await faz((z) => z.moveVertex(1, 0, em(380, 80)))
    expect(zonas()[1][0]).toEqual(em(380, 80))
    await faz((z) => z.insertVertex(1, 1, em(450, 70)))
    expect(zonas()[1]).toHaveLength(5)
    expect(s.geom.zones.selectedVertex).toMatchObject({ zone: 1, index: 1 })
    await faz((z) => z.deleteSelectedVertex())
    expect(zonas()[1]).toHaveLength(4)
    await faz((z) => z.deleteVertex(1, 0))
    await faz((z) => z.deleteVertex(1, 0))
    expect(zonas()[1]).toHaveLength(3)
    expect(nota()).toEqual(['min-vertices'])
    expect(marcas()).toEqual([1])
    expect([zonas()[0], zonas()[2]]).toEqual([Z1, Z3])
    for (let i = 0; i < 4; i++) await undo()
    expect(zonas()).toEqual([Z1, Z2, Z3])
  })

  test('uma edicao que estraga a zona, ou que deixa uma de fora da area, e recusada', async () => {
    await s.abrir(COM_ZONAS)
    await faz((z) => z.moveVertex(0, 0, em(-50, 100)))
    expect([zonas()[0], nota()]).toEqual([Z1, ['partly']])
    expect(s.geom.zones.refusedEdits).toBe(1)
    await s.abrir(projecto({ holes: [rect(900, 700, 50, 50)] }))
    await faz((z) => z.moveVertex(null, 2, em(500, 400)))
    expect([s.geom.ring, nota()]).toEqual([AREA, ['left-out']])
    expect(s.geom.zones.zoneNote.items[0].vars.n).toBe(1)
    expect(s.geom.captureGeometry().stack).toHaveLength(0)
    // atravessada pelo contorno, como sempre: ve-se e bloqueia o plano
    await faz((z) => z.moveVertex(null, 2, em(920, 720)))
    expect(s.geom.validation.valid).toBe(false)
  })

  test('sem geometria nao ha nada que mexer', async () => {
    await faz((z) => z.moveVertex(null, 0, em(0, 0)))
    await faz((z) => z.insertVertex(2, 0, em(0, 0)))
    await faz((z) => z.deleteVertex(2, 0))
    await faz((z) => z.selectVertex({ zone: 2, index: 0 }))
    expect([s.geom.ring, zonas(), s.geom.zones.selectedVertex]).toEqual([null, [], null])
  })
})

describe('zonas fora da area, ou a atravessar o contorno (#279)', () => {
  const CASA = rect(300, -200, 100, 80)
  const PORTAO = rect(-50, 300, 100, 100)
  const COM_CASA = projecto({
    holes: [Z1, Z2],
    split: { noFlyZones: [1], outsideZones: [CASA] },
  })
  const lugares = () => s.geom.zones.zonePlaces.map((p) => p.place)

  test('desenhar uma: nao mexe na area nem nos buracos, e e um passo do Ctrl+Z', async () => {
    await s.abrir(projecto({ holes: [Z1] }))
    await comecar('polygon')
    await clicar(...CASA)
    await s.act(() => s.geom.handleFinishDraw())
    expect([s.geom.ring, zonas(), marcas(), fora()]).toEqual([AREA, [Z1], [], [CASA]])
    expect([nota(), s.geom.zones.zoneNote.items[0].vars]).toEqual([
      ['made-outside'],
      { zones: 'Z2' },
    ])
    expect(lugares()).toEqual(['inside', 'outside'])
    expect(s.geom.noFly.indices).toEqual([1])
    await undo()
    expect([zonas(), fora(), s.geom.noFly]).toEqual([[Z1], [], null])
  })

  test('os vertices dela editam-se: mover, inserir, tirar, as setas', async () => {
    await s.abrir(COM_CASA)
    await faz((z) => z.moveVertex(2, 0, em(280, -210)))
    expect(fora()[0][0]).toEqual(em(280, -210))
    expect(s.geom.zones.selectedVertex).toMatchObject({ zone: 2, index: 0 })
    await faz((z) => z.nudgeVertex(1, 0))
    expect(distanceM(em(280, -210), fora()[0][0])).toBeCloseTo(1, 2)
    await faz((z) => z.insertVertex(2, 1, em(350, -220)))
    expect(fora()[0]).toHaveLength(5)
    await faz((z) => z.deleteSelectedVertex())
    expect(fora()[0]).toHaveLength(4)
    // a entrar na area, continua inteira e na lista
    await faz((z) => z.moveVertex(2, 2, em(400, 50)))
    expect([fora().length, lugares()[2], nota()]).toEqual([1, 'across', null])
    expect([zonas(), marcas()]).toEqual([[Z1, Z2], [1]])
    // por cima de outra zona, nao
    await faz((z) => z.moveVertex(2, 2, em(450, 150)))
    expect([nota(), s.geom.zones.zoneNote.items[0].vars.n]).toEqual([['overlap'], 2])
  })

  test('um vertice de uma «nao sobrevoar» puxado para fora: a zona sai com ele', async () => {
    await s.abrir(COM_CASA)
    await faz((z) => z.moveVertex(1, 0, em(400, -50)))
    expect([zonas(), marcas(), fora().length]).toEqual([[Z1], [], 2])
    expect(fora()[1]).toEqual([em(400, -50), ...Z2.slice(1)])
    expect([nota(), s.geom.zones.zoneNote.items[0].vars.zones]).toEqual([['now-outside'], 'Z2'])
    expect(s.geom.zones.selectedVertex).toMatchObject({ zone: 2, index: 0 })
    await undo()
    expect([zonas(), marcas(), fora()]).toEqual([[Z1, Z2], [1], [CASA]])
  })

  test('um contorno que deixa de conter uma «nao sobrevoar» larga-a para fora', async () => {
    await s.abrir(COM_CASA)
    const norte = [em(0, 250), em(1000, 250)]
    await faz((z) => z.moveVertex(null, 1, norte[1]))
    // (o lado de baixo passa por cima da Z1, que e «nao levantar»: bloqueia, como sempre)
    expect([zonas(), marcas(), fora()]).toEqual([[Z1], [], [CASA, Z2]])
    expect(nota()).toEqual(['now-outside'])
    await faz((z) => z.moveVertex(null, 0, norte[0]))
    expect([nota(), s.geom.zones.zoneNote.items[0].vars.n]).toEqual([['left-out'], 1])
    await undo()
    expect([s.geom.ring, zonas(), fora()]).toEqual([AREA, [Z1, Z2], [CASA]])
  })

  test('apagar, e passar a «nao levantar»: so a que entra na area, e cortada por ela', async () => {
    await s.abrir(projecto({ split: { outsideZones: [CASA, PORTAO] } }))
    expect(lugares()).toEqual(['outside', 'across'])
    await faz((z) => z.setZoneNoFly(0, false))
    expect([nota(), fora()]).toEqual([['outside'], [CASA, PORTAO]])
    await faz((z) => z.setZoneNoFly(1, true))
    expect(s.geom.captureGeometry().stack).toHaveLength(0)
    await faz((z) => z.setZoneNoFly(1, false))
    expect([nota(), fora(), zonas().length, marcas()]).toEqual([
      ['made-survey', 'clipped'],
      [CASA],
      1,
      [],
    ])
    expect(s.geom.validation.valid).toBe(true)
    await faz((z) => z.deleteZone(1))
    expect([zonas().length, fora()]).toEqual([1, []])
    await undo()
    await undo()
    expect([zonas(), fora()]).toEqual([[], [CASA, PORTAO]])
  })

  test('outro contorno nao as leva; «Limpar» leva, e o Ctrl+Z tra-las', async () => {
    await s.abrir(COM_CASA)
    await s.act(() => s.geom.startDraw())
    await clicar(...rect(0, 0, 300, 300))
    await s.act(() => s.geom.handleFinishDraw())
    expect([zonas(), marcas(), fora(), lugares()]).toEqual([[], [], [CASA], ['outside']])
    await s.act(() => s.geom.clearAll())
    expect(fora()).toEqual([])
    await undo()
    expect(fora()).toEqual([CASA])
  })

  test('mover e rodar a area: a casa fica no sitio dela', async () => {
    await s.abrir(COM_CASA)
    await s.act(() => s.geom.nudgeArea(100, 0))
    await s.act(() => s.geom.rotateArea(20))
    expect(fora()).toEqual([CASA])
    expect(zonas()[0]).not.toEqual(Z1)
  })

  test('numa area da ancora, ela continua da ancora', async () => {
    await s.abrir({
      version: 2,
      missionName: 'ancora',
      areaOrigin: 'anchor',
      anchor: { center: em(500, 400), length: 500, width: 300, orientation: 90 },
    })
    await comecar('circle')
    await clicar(em(500, -100), em(540, -100))
    expect([nota(), s.geom.areaOrigin, fora().length]).toEqual([['made-outside'], 'anchor', 1])
    const g = s.gravado()
    const antes = fora()
    await s.abrir(g)
    expect([fora(), s.geom.areaOrigin]).toEqual([antes, 'anchor'])
  })
})

describe('numa area da ancora', () => {
  const ancora = (mais = {}) => ({
    version: 2,
    missionName: 'ancora',
    areaOrigin: 'anchor',
    anchor: { center: em(500, 400), length: 500, width: 300, orientation: 90, ...mais },
  })
  test('a primeira zona passa-a a desenhada, com o contorno e as celulas; o Ctrl+Z desfaz', async () => {
    await s.abrir(ancora({ cols: 2, rows: 1 }))
    const { ring, gridCells } = s.geom
    expect(gridCells).toHaveLength(2)
    await comecar('circle')
    await clicar(em(500, 400), em(540, 400))
    expect(nota()).toEqual(['made-nofly', 'as-drawn'])
    expect([s.geom.ring, s.geom.gridCells, s.geom.areaOrigin]).toEqual([ring, gridCells, 'draw'])
    expect(s.geom.anchor.center).toBeNull()
    // e reabre igual, sem correccoes
    const g = s.gravado()
    expect(normalizeProject(g).corrected ?? []).toEqual([])
    const antes = [s.geom.ring, s.geom.gridCells, zonas(), marcas()]
    await undo()
    expect([s.geom.areaOrigin, zonas(), marcas()]).toEqual(['anchor', [], []])
    expect(s.geom.anchor.center).toEqual(em(500, 400))
    expect(s.geom.gridCells).toHaveLength(2)
    await s.abrir(g)
    expect([s.geom.ring, s.geom.gridCells, zonas(), marcas()]).toEqual(antes)
  })

  test('com o centro acabado de por, escolher um vertice acaba o modo da forma', async () => {
    await s.act(() => s.geom.startAnchor('rect'))
    await clicar(em(500, 400))
    expect(s.mode).toBe('anchor')
    await faz((z) => z.selectVertex({ zone: null, index: 0 }))
    expect(s.mode).toBe('idle')
    expect(s.geom.zones.selectedVertex).toMatchObject({ zone: null, index: 0 })
  })
})

/**
 * A area inteira (#274): move-la e roda-la com as zonas, as celulas e as partes
 * importadas, e as linhas alinhadas com um lado (src/mission/areaTransform.js), nas
 * contas e nos hooks verdadeiros.
 *
 * O que NAO se verifica aqui: as pegas, os cliques nos lados e as setas
 * (tests/e2e/cenarios/area-inteira.mjs).
 */
import * as turf from '@turf/turf'
import { turnOf } from '../../src/mission/angles.js'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import {
  areaPivot,
  areaSide,
  lineAngleFor,
  moveShape,
  mover,
} from '../../src/mission/areaTransform.js'
import { areaShift, matchCells, sameArea } from '../../src/mission/cellCarryOver.js'
import { sideOf } from '../../src/mission/drawMeasure.js'
import { distanceM, offsetPoint } from '../../src/mission/zones.js'
import { generateFlightLines, ringToPolygon } from '../../src/utils/geo.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

// quatro quilometros de lado, sem angulos certos
const AREA = [em(0, 0), em(4000, 300), em(3500, 3800), em(-200, 3000)]
const Z1 = rect(500, 600, 200, 200)
const Z2 = rect(2000, 1500, 300, 100)
const m2 = (r) => turf.area(ringToPolygon(r))
const lados = (r) => r.map((_, i) => areaSide(r, i).m)
const longe = (a, b) => Math.max(...a.map((p, i) => distanceM(p, b[i])))

describe('mover e rodar, nas contas', () => {
  const pivot = areaPivot(AREA)
  const casos = {
    'dez quilometros para norte e para leste': { to: offsetPoint(pivot, 10000, 10000) },
    'rodada 37 graus': { deg: 37 },
    'as duas coisas': { to: offsetPoint(pivot, -3000, 5000), deg: -120 },
  }
  for (const [nome, o] of Object.entries(casos))
    test(`${nome}: os lados, a area e as distancias as zonas ficam`, () => {
      const area = { ring: AREA, holes: [Z1, Z2], gridCells: [AREA], importParts: null }
      const n = moveShape(area, mover({ pivot, ...o }))
      lados(AREA).forEach((m, i) => expect(Math.abs(lados(n.ring)[i] - m)).toBeLessThan(0.01))
      expect(Math.abs(m2(n.ring) / m2(AREA) - 1)).toBeLessThan(1e-4)
      expect(n.holes).toHaveLength(2)
      ;[Z1, Z2].forEach((z, i) =>
        expect(
          Math.abs(distanceM(n.ring[0], n.holes[i][0]) - distanceM(AREA[0], z[0])),
        ).toBeLessThan(0.01),
      )
      expect(n.gridCells[0]).toEqual(n.ring)
    })

  test('uma rotacao e no sentido do azimute, a volta do centro', () => {
    const n = AREA.map(mover({ pivot, deg: 30 }))
    const antes = sideOf(pivot, AREA[1])
    const depois = sideOf(pivot, n[1])
    expect(depois.deg - antes.deg).toBeCloseTo(30, 6)
    expect(depois.m).toBeCloseTo(antes.m, 6)
    expect(distanceM(areaPivot(n), pivot)).toBeLessThan(0.05)
  })

  test('rodar e desfazer com o angulo contrario da o mesmo contorno', () => {
    const uma = AREA.map(mover({ pivot, deg: 33.3 }))
    expect(longe(uma.map(mover({ pivot, deg: -33.3 })), AREA)).toBeLessThan(1e-4)
    // e com o centro que a area rodada tem
    const volta = uma.map(mover({ pivot: areaPivot(uma), deg: -33.3 }))
    expect(longe(volta, AREA)).toBeLessThan(0.05)
  })

  test('as partes de um ficheiro por usar vao com a area; sem nada, nada', () => {
    const importParts = [{ ring: AREA, holes: [Z1] }, { ring: Z2 }]
    const move = mover({ pivot, deg: 90 })
    const n = moveShape({ ring: AREA, holes: [], gridCells: null, importParts }, move)
    expect(n.importParts[0].holes[0]).toEqual(Z1.map(move))
    expect(n.importParts[1].ring).toEqual(Z2.map(move))
    expect([n.holes, n.gridCells]).toEqual([[], null])
    expect(move(pivot)).toEqual(pivot)
  })

  test('um contorno sem area ainda tem centro', () => {
    const laco = [em(0, 0), em(100, 100), em(100, 0), em(0, 100)]
    expect(areaPivot(laco).every(Number.isFinite)).toBe(true)
  })

  test('a rotacao diz-se entre -180 e 180', () => {
    expect([0, 190, -190, 360, 180, -180].map(turnOf)).toEqual([0, -170, 170, 0, 180, 180])
  })
})

describe('o deslocamento que as escolhas por celula seguem', () => {
  test('longe para norte, a longitude estica, e e na mesma a area deslocada', () => {
    const pivot = areaPivot(AREA)
    const nova = AREA.map(mover({ pivot, to: offsetPoint(pivot, 0, 20000) }))
    const shift = areaShift(AREA, nova)
    expect(shift).toHaveLength(4)
    expect(sameArea(AREA, nova).same).toBe(true)
    // a celula antiga cai em cima da nova
    const celulas = (r) => [{ id: 7, ring: r }]
    expect([...matchCells(celulas(AREA), celulas(nova), { shift })]).toEqual([['7', '7']])
  })
  test('uma rotacao nao e um deslocamento', () => {
    expect(areaShift(AREA, AREA.map(mover({ pivot: areaPivot(AREA), deg: 20 })))).toBeNull()
  })
})

describe('as linhas e os lados', () => {
  test('o angulo vai de 0 a 180, a 0,1 grau', () => {
    expect(lineAngleFor(37.46, 'parallel')).toBe(37.5)
    expect(lineAngleFor(217.46, 'parallel')).toBe(37.5)
    expect(lineAngleFor(37.46, 'perpendicular')).toBe(127.5)
    expect(lineAngleFor(179.97, 'parallel')).toBe(0)
    expect(lineAngleFor(100, 'perpendicular')).toBe(10)
  })
  test('as linhas do plano seguem o lado', () => {
    const p = { spacingM: 200, bufferPct: 0, photoIntervalM: 50, speed: 10 }
    for (const i of [0, 1, 2, 3])
      for (const kind of ['parallel', 'perpendicular']) {
        const lado = areaSide(AREA, i).deg + (kind === 'parallel' ? 0 : 90)
        const { lines } = generateFlightLines(AREA, {
          ...p,
          angleDeg: lineAngleFor(lado, 'parallel'),
        })
        const { deg } = sideOf(lines[3][0], lines[3].at(-1))
        const d = Math.abs(deg - lado) % 180
        expect(Math.min(d, 180 - d)).toBeLessThan(0.12)
      }
  })
})

describe('na sessao', () => {
  let s
  beforeEach(async () => {
    s = await abrirSessao()
  })
  afterEach(() => s.fechar())
  const RING = rect(0, 0, 1000, 800)
  const COM_ZONAS = {
    version: 2,
    missionName: 'area inteira',
    ring: RING,
    areaOrigin: 'draw',
    holes: [rect(100, 100, 100, 100), rect(400, 100, 100, 100), rect(700, 100, 100, 100)],
    split: { noFlyZones: [1] },
  }
  const undo = () => s.act(() => s.geom.undoEdit())
  const passos = () => s.geom.captureGeometry().stack.length

  test('rodar leva as zonas e as marcas, num so passo do Ctrl+Z, e as linhas ficam', async () => {
    await s.abrir(COM_ZONAS)
    const { angle } = s.params
    const antes = s.geom.holes
    await s.act(() => s.geom.rotateArea(25))
    const move = mover({ pivot: areaPivot(RING), deg: 25 })
    expect(longe(s.geom.ring, RING.map(move))).toBeLessThan(1e-6)
    s.geom.holes.forEach((h, i) => expect(longe(h, antes[i].map(move))).toBeLessThan(1e-6))
    expect(s.geom.split.noFlyZones).toEqual([1])
    expect(s.geom.validation.valid).toBe(true)
    expect([s.params.angle, passos()]).toEqual([angle, 1])
    await undo()
    expect([s.geom.ring, s.geom.holes, s.geom.split.noFlyZones]).toEqual([RING, antes, [1]])
  })

  test('mover com a pega ou com as setas; as setas seguidas sao um passo', async () => {
    await s.abrir(COM_ZONAS)
    await s.act(() => s.geom.handleAreaMove([0, 0]))
    await s.act(() => s.geom.handleAreaMove([NaN, 1]))
    await s.act(() => s.geom.rotateArea(360))
    await s.act(() => s.geom.rotateArea(NaN))
    expect(passos()).toBe(0)
    await s.act(() => s.geom.handleAreaMove([0.01, 0.01]))
    expect(s.geom.ring[0][1]).toBeCloseTo(RING[0][1] + 0.01, 6)
    const aqui = s.geom.ring
    await s.act(() => s.geom.nudgeArea(10, 0))
    await s.act(() => s.geom.nudgeArea(0, 1))
    expect(distanceM(aqui[0], s.geom.ring[0])).toBeCloseTo(Math.hypot(10, 1), 2)
    expect(distanceM(s.geom.ring[0], s.geom.holes[1][0])).toBeCloseTo(
      distanceM(RING[0], COM_ZONAS.holes[1][0]),
      2,
    )
    await s.act(() => s.geom.turnArea(1))
    await s.act(() => s.geom.turnArea(1))
    expect(passos()).toBe(3)
    await undo()
    await undo()
    expect(s.geom.ring).toEqual(aqui)
  })

  test('uma area da ancora roda pela ancora, e o Ctrl+Z repoe a orientacao', async () => {
    const centro = em(500, 500)
    const anchor = {
      center: centro,
      shape: 'rect',
      length: 600,
      width: 300,
      orientation: 350,
      cols: 2,
      rows: 1,
    }
    await s.abrir({ version: 2, missionName: 'a', areaOrigin: 'anchor', anchor })
    const antes = s.geom.ring
    await s.act(() => s.geom.rotateArea(25.5))
    expect(s.geom.anchor.orientation).toBe(15.5)
    expect(longe(s.geom.ring, antes.map(mover({ pivot: centro, deg: 25.5 })))).toBeLessThan(0.1)
    expect(s.geom.gridCells).toHaveLength(2)
    await s.act(() => s.geom.nudgeArea(0, 50))
    expect(distanceM(s.geom.anchor.center, centro)).toBeCloseTo(50, 3)
    await undo()
    expect(s.geom.anchor).toMatchObject({ center: centro, orientation: 15.5 })
    await undo()
    expect(s.geom.anchor.orientation).toBe(350)
    expect(s.geom.ring).toEqual(antes)
  })

  test('o voo feito deixa de o estar num bloco rodado (as celulas ja nao sao as mesmas)', async () => {
    await s.abrir({ ...COM_ZONAS, holes: [], split: { mode: 'tiles', tileSize: 400 } })
    const { matchFlightLog, planFlights } = await import('../../src/mission/flownBlock.js')
    const voos = () => planFlights(s.area.blocks, s.area.baseLayout?.byBlock)
    const feito = voos().map((f) => ({ n: f.label, fim: '10:00', bloco: f.bloco }))
    expect(matchFlightLog(feito, voos()).done.size).toBe(feito.length)
    await s.act(() => s.geom.rotateArea(20))
    expect(matchFlightLog(feito, voos()).done.size).toBe(0)
    await undo()
    await s.act(() => s.geom.nudgeArea(150, 0))
    expect(matchFlightLog(feito, voos()).done.size).toBe(0)
  })

  test('alinhar com o lado escolhido: o angulo, e o Ctrl+Z repoe-no', async () => {
    const ring = [em(0, 0), em(1000, 200), em(900, 900), em(-100, 700)]
    await s.abrir({ ...COM_ZONAS, holes: [], split: {}, ring })
    const align = () => s.geom.sideAlign
    const { angle } = s.params
    expect([align().sides.length, align().side, align().isAligned('parallel')]).toEqual([
      4,
      null,
      false,
    ])
    await s.act(() => align().alignLines('parallel'))
    expect(passos()).toBe(0)
    await s.act(() => align().pickSide(0))
    expect(align().picked.index).toBe(0)
    await s.act(() => align().alignLines('parallel'))
    expect(s.params.angle).toBeCloseTo(sideOf(ring[0], ring[1]).deg, 1)
    expect([align().isAligned('parallel'), align().isAligned('perpendicular')]).toEqual([
      true,
      false,
    ])
    // outra vez o mesmo nao e um passo
    await s.act(() => align().alignLines('parallel'))
    expect(passos()).toBe(1)
    await undo()
    expect(s.params.angle).toBe(angle)
    // um angulo escrito depois fica
    await s.act(() => align().alignLines('perpendicular'))
    await s.act(() => s.setParams((p) => ({ ...p, angle: 12 })))
    await undo()
    expect(s.params.angle).toBe(12)
    await s.act(() => align().pickSide(null))
    expect(align().side).toBeNull()
  })

  test('o lado que chega ao vertice seleccionado, e a escolha cai com o contorno', async () => {
    await s.abrir(COM_ZONAS)
    const align = () => s.geom.sideAlign
    await s.act(() => s.geom.zones.selectVertex({ zone: null, index: 2 }))
    expect([align().side.index, align().picked]).toEqual([1, null])
    expect(align().side.b).toEqual(s.geom.ring[2])
    // ao primeiro chega o ultimo
    await s.act(() => s.geom.zones.selectVertex({ zone: null, index: 0 }))
    expect(align().side.index).toBe(align().sides.length - 1)
    // um vertice de uma zona nao tem lado da area
    await s.act(() => s.geom.zones.selectVertex({ zone: 0, index: 2 }))
    expect(align().side).toBeNull()
    await s.act(() => align().pickSide(3))
    expect([s.geom.zones.selectedVertex, align().picked.index]).toEqual([null, 3])
    // e ao contrario: um vertice de uma zona larga o lado, que nao volta depois dele
    await s.act(() => s.geom.zones.selectVertex({ zone: 0, index: 1 }))
    expect([align().side, align().picked]).toEqual([null, null])
    await s.act(() => s.geom.zones.selectVertex(null))
    expect(align().picked).toBeNull()
    await s.act(() => align().pickSide(3))
    await s.act(() => s.geom.rotateArea(10))
    expect(align().side).toBeNull()
  })
})

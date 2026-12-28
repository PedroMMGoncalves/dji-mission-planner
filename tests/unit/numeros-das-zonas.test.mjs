/**
 * O numero de uma zona de exclusao (Z1, Z2…) e dela: nao muda quando outra se desenha,
 * importa, apaga ou sai da area, nao volta a dar-se, e um projecto sem numeros gravados
 * abre com os da ordem, que sao os que sempre mostrou (zoneNumbers.js).
 *
 * O que NAO se verifica aqui: a etiqueta no mapa (tests/e2e/cenarios/numeros-das-zonas.mjs).
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { normalizeProject } from '../../src/mission/project.js'
import {
  addNumbers,
  dropNumber,
  freshNumbers,
  numberIn,
  numbersOut,
  savedNumbers,
  validZoneNumbers,
  zoneNumbersOf,
} from '../../src/mission/zoneNumbers.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const n = (inside, outside, last) => ({ inside, outside, last })

describe('zoneNumbers.js', () => {
  test('sem numeros gravados, ou com uns que nao se leem, sao os da ordem', () => {
    const ordem = n([1, 2], [3], 3)
    const maus = [
      null,
      undefined,
      'x',
      {},
      n([1], null, 3),
      n([1, 1], [3], 3),
      n([1, 2], [3], 2),
      n([0, 2], [3], 3),
      n([1, 2.5], [], 3),
      n([1, 2], [3], 'x'),
    ]
    for (const mau of maus) {
      expect(validZoneNumbers(mau), JSON.stringify(mau)).toBe(false)
      expect(zoneNumbersOf(mau, 2, 1)).toEqual(ordem)
    }
    expect(savedNumbers(ordem)).toBeNull()
  })
  test('listas com outro tamanho do que as zonas: corta, ou da os seguintes', () => {
    expect(zoneNumbersOf(n([4, 2], [7], 8), 3, 0)).toEqual(n([4, 2, 9], [], 9))
    expect(zoneNumbersOf(n([4, 2], [7], 8), 1, 2)).toEqual(n([4], [7, 9], 9))
  })
  test('juntar, tirar, sair e entrar: os das outras ficam, e nenhum volta', () => {
    const a = n([1, 2], [3], 3)
    expect(addNumbers(a, 1, 1)).toEqual(n([1, 2, 4], [3, 5], 5))
    const sem2 = dropNumber(a, 1)
    expect(sem2).toEqual(n([1], [3], 3))
    expect(savedNumbers(sem2)).toEqual(sem2)
    expect(savedNumbers(dropNumber(a, 2))).toEqual(n([1, 2], [], 3))
    expect(addNumbers(dropNumber(a, 2), 1)).toEqual(n([1, 2, 4], [], 4))
    expect(numbersOut(a, [0])).toEqual(n([2], [3, 1], 3))
    expect(numberIn(a, 2, 2)).toEqual(n([1, 2, 3, 4], [], 4))
    expect(freshNumbers(a)).toEqual(n([], [3], 3))
    expect(freshNumbers(a, false)).toEqual(n([], [], 3))
  })
})

const AREA = rect(0, 0, 1000, 800)
const Z1 = rect(100, 100, 100, 100)
const Z2 = rect(400, 100, 100, 100)
const CASA = rect(300, -200, 100, 100)
const NOVA = rect(400, 500, 100, 100)
const projecto = (split = {}) => ({
  version: 2,
  missionName: 'numeros',
  ring: AREA,
  areaOrigin: 'draw',
  holes: [Z1, Z2],
  split: { noFlyZones: [1], outsideZones: [CASA], ...split },
})

describe('na sessao', () => {
  let s
  beforeEach(async () => {
    s = await abrirSessao()
    await s.abrir(projecto())
  })
  afterEach(() => s.fechar())
  const nomes = () => s.geom.zones.zoneNumbers
  const faz = (f) => s.act(() => f(s.geom.zones))
  const desenhar = async (anel) => {
    await faz((z) => z.startZone())
    await faz((z) => z.setZoneShape('polygon'))
    for (const p of anel) await s.act(() => s.geom.handleAreaClick(p))
    await s.act(() => s.geom.handleFinishDraw())
  }
  const undo = () => s.act(() => s.geom.undoEdit())
  const redo = () => s.act(() => s.geom.redoEdit())

  test('um projecto sem o campo abre com os da ordem, e grava-se igual', () => {
    expect(nomes()).toEqual([1, 2, 3])
    expect(s.geom.split.zoneNumbers).toBeNull()
  })
  test('uma zona nova dentro nao muda o numero da de fora; o Ctrl+Z e o refazer tambem nao', async () => {
    await desenhar(NOVA)
    expect(s.geom.holes).toHaveLength(3)
    // a de fora esta no fim da lista e continua a ser a Z3
    expect(nomes()).toEqual([1, 2, 4, 3])
    expect(s.geom.zones.zoneNote.items[0].vars.zones).toBe('Z4')
    await undo()
    expect(nomes()).toEqual([1, 2, 3])
    await redo()
    expect(nomes()).toEqual([1, 2, 4, 3])
  })
  test('apagar uma deixa as outras como estavam, e o numero dela nao volta', async () => {
    await faz((z) => z.deleteZone(0))
    expect(nomes()).toEqual([2, 3])
    await desenhar(NOVA)
    expect(nomes()).toEqual([2, 4, 3])
    await faz((z) => z.deleteZone(1))
    await desenhar(NOVA)
    expect(nomes()).toEqual([2, 5, 3])
  })
  test('uma que sai da area leva o numero dela', async () => {
    await faz((z) => z.moveVertex(1, 0, em(400, -50)))
    expect([s.geom.holes.length, nomes()]).toEqual([1, [1, 3, 2]])
  })
  test('gravar e abrir da os mesmos', async () => {
    await faz((z) => z.deleteZone(0))
    await desenhar(NOVA)
    const { split, holes } = s.geom
    const lido = normalizeProject(JSON.parse(JSON.stringify({ ...projecto(), holes, split })))
    await s.abrir(lido)
    expect(nomes()).toEqual([2, 4, 3])
  })
  test('outra area no mesmo projecto continua a contagem; um projecto novo recomeca', async () => {
    await s.act(() => s.geom.clearAll())
    expect(nomes()).toEqual([])
    await s.act(() => s.geom.startDraw())
    for (const p of AREA) await s.act(() => s.geom.handleAreaClick(p))
    await s.act(() => s.geom.handleFinishDraw())
    await desenhar(NOVA)
    expect(nomes()).toEqual([4])
    await s.abrir(projecto())
    expect(nomes()).toEqual([1, 2, 3])
  })
})

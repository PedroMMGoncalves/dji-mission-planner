/**
 * O que se pergunta e o que se diz ao importar uma área (importCheck.js, useImportCheck.js):
 * latitude e longitude trocadas, um sítio longe, um tamanho absurdo, um polígono sem área, a
 * simplificação, o ficheiro com a extensão errada, a missão que não traz a aeronave, e as
 * bases e zonas que ficavam a quilómetros.
 */
import { describe, expect, test } from 'vitest'
import JSZip from 'jszip'
import { DOMParser } from '@xmldom/xmldom'
import {
  importDoubts,
  inPortugal,
  isFlat,
  leftBehind,
  swapLonLat,
} from '../../src/mission/importCheck.js'
import { fileKind } from '../../src/utils/fileKind.js'
import { parseAreaFile, simplifyRing } from '../../src/utils/importArea.js'
import { parseLineFile } from '../../src/utils/importLine.js'
import { parseReferenceFile } from '../../src/utils/importReference.js'
import { abrirSessao } from '../lib/sessao.mjs'

globalThis.DOMParser ??= DOMParser

const M = 1 / 111320
const quadrado = ([lon, lat], lado = 500) => {
  const [dx, dy] = [(lado * M) / Math.cos((lat * Math.PI) / 180), lado * M]
  return [
    [lon, lat],
    [lon + dx, lat],
    [lon + dx, lat + dy],
    [lon, lat + dy],
  ]
}
const LOUSAL = [-8.427, 38.035]
const EVORA = [-7.91, 38.57]
const feature = (ring) => ({ type: 'Polygon', coordinates: [[...ring, ring[0]]] })
const ficheiro = (nome, conteudo) =>
  new File([typeof conteudo === 'string' ? conteudo : JSON.stringify(conteudo)], nome)

describe('as dúvidas', () => {
  const tipos = (...a) => importDoubts(...a).map((d) => d.kind)

  test('em Portugal e sem nada no mapa, nenhuma', () => {
    const sitios = [LOUSAL, EVORA, [-8.72, 41.86], [-6.75, 41.8], [-7.4, 37.19], [-9.49, 38.78]]
    for (const s of [...sitios, [-16.9, 32.7], [-28.6, 38.5]])
      expect(tipos(quadrado(s))).toEqual([])
  })

  test('latitude e longitude trocadas, e fora de Portugal', () => {
    const [d] = importDoubts(swapLonLat(quadrado(LOUSAL)))
    expect(d).toMatchObject({
      kind: 'swapped',
      lat: expect.closeTo(-8.42, 1),
      lon: expect.closeTo(38.04, 1),
    })
    expect(tipos(quadrado([-3.7, 40.4]))).toEqual(['outside'])
    expect(tipos(quadrado([0, 0]))).toEqual(['outside'])
    expect(inPortugal([-9.9, 38.7])).toBe(false) // o mar ao largo
    expect(inPortugal([10, 95])).toBe(false)
  })

  test('longe da área ou da base que lá está; ao pé dela, nada, também lá fora', () => {
    const ring = quadrado(LOUSAL)
    const [d] = importDoubts(quadrado(EVORA), { ring })
    expect(d).toMatchObject({ kind: 'far', from: 'area', km: expect.closeTo(74.6, 0) })
    expect(importDoubts(quadrado(EVORA), { bases: [{ point: LOUSAL }] })[0].from).toBe('base')
    expect(tipos(quadrado(EVORA), { ring, bases: [{ point: EVORA }] })).toEqual([])
    const madrid = [-3.7, 40.4]
    expect(tipos(quadrado([-3.6, 40.4]), { ring: quadrado(madrid) })).toEqual([])
    expect(tipos(quadrado(madrid), { ring })).toEqual(['outside', 'far'])
  })

  test('um tamanho que ninguém voa; uma linha não tem tamanho', () => {
    expect(importDoubts(quadrado(LOUSAL, 11000))[0]).toMatchObject({ kind: 'huge' })
    expect(tipos(quadrado(LOUSAL, 9000))).toEqual([])
    expect(tipos(quadrado(LOUSAL, 11000), { line: true })).toEqual([])
  })

  test('o que fica para trás: só o que está longe por inteiro', () => {
    const ring = quadrado(EVORA)
    const was = {
      bases: [
        { id: 'a', point: LOUSAL },
        { id: 'b', point: EVORA },
      ],
      zones: [quadrado(LOUSAL), quadrado(EVORA), [...quadrado(LOUSAL).slice(0, 2), EVORA]],
    }
    expect(leftBehind(ring, was)).toEqual({ bases: ['a'], zones: [0] })
    expect(leftBehind(ring, {})).toEqual({ bases: [], zones: [] })
  })

  test('sem área: o mesmo ponto e uma linha; um laço tem-na', () => {
    const [a, b, c, d] = quadrado(LOUSAL)
    expect(isFlat([a, a, a])).toBe(true)
    expect(isFlat([a, b, [(a[0] + b[0]) / 2, a[1]]])).toBe(true)
    expect(isFlat([a, c, b, d])).toBe(false)
  })
})

describe('o ficheiro', () => {
  test('é o que traz dentro, e não o que o nome diz', async () => {
    const g = feature(quadrado(LOUSAL))
    const kml = `<?xml version="1.0"?><kml><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>${[...quadrado(LOUSAL), LOUSAL].map((p) => p.join(',')).join(' ')}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>`
    expect((await parseAreaFile(ficheiro('a.kml', g))).ring).toHaveLength(4)
    expect((await parseAreaFile(ficheiro('a.json', `\uFEFF${kml}`))).ring).toHaveLength(4)
    expect((await parseAreaFile(ficheiro('a.txt', g))).ring).toHaveLength(4)
    const z = new JSZip()
    z.file(
      'doc.kml',
      kml
        .replaceAll('Polygon', 'X')
        .replace(/<\/?outerBoundaryIs>/g, '')
        .replaceAll('LinearRing', 'LineString') + '',
    )
    const linha = await z.generateAsync({ type: 'arraybuffer' })
    expect((await parseLineFile(new File([linha], 'l.zip'))).lines).toHaveLength(1)
    z.file('doc.kml', kml)
    const area = await z.generateAsync({ type: 'arraybuffer' })
    expect((await parseAreaFile(new File([area], 'a.zip'))).ring).toHaveLength(4)
    expect((await parseReferenceFile(new File([area], 'a.zip'))).shapes.lines).toHaveLength(1)
    expect((await parseReferenceFile(new File([area], 'a.kmz'))).shapes.lines).toHaveLength(1)
  })

  test('o que não se reconhece fica pelo nome', async () => {
    expect(await fileKind(ficheiro('a.kml', 'xx'))).toBe('kml')
    expect(await fileKind(ficheiro('a.doc', 'xx'))).toBeNull()
    expect(await fileKind({ name: 'a.KMZ' })).toBe('kmz')
    expect(await fileKind({ name: 'a.doc' })).toBeNull()
  })

  test('a simplificação diz de quantos vértices para quantos, e o desvio', () => {
    const n = 5000
    const volta = Array.from({ length: n }, (_, i) => {
      const a = (2 * Math.PI * i) / n
      const r = (800 + 3 * Math.sin(40 * a)) * M
      return [LOUSAL[0] + r * Math.cos(a), LOUSAL[1] + r * Math.sin(a)]
    })
    const { ring, simplified } = simplifyRing(volta)
    expect(simplified).toMatchObject({ from: n, to: ring.length })
    expect(ring.length).toBeLessThanOrEqual(400)
    expect(simplified.m).toBeGreaterThan(0.2)
    expect(simplified.m).toBeLessThan(6)
    expect(simplifyRing(quadrado(LOUSAL)).simplified).toBeNull()
  })
})

describe('importar com uma área e bases no mapa', () => {
  const base = (id, label, point) => ({ id, label, point, radiusM: null })
  const zona = quadrado([LOUSAL[0] + 0.01, LOUSAL[1]], 60)
  const projecto = {
    version: 2,
    missionName: 'duvidas',
    ring: quadrado(LOUSAL, 600),
    areaOrigin: 'draw',
    split: { outsideZones: [zona] },
    bases: [base('b1', 'A', LOUSAL), base('b2', 'B', EVORA)],
  }
  const abrir = async () => {
    const s = await abrirSessao()
    await s.abrir(projecto)
    return s
  }
  const importar = async (s, f) => {
    await s.act(() => s.geom.handleImportFile(f))
    await s.act(() => new Promise((r) => setTimeout(r, 30)))
  }
  const responder = (s, r) => s.act(() => s.importCheck.question.answer(r))
  const outra = () => ficheiro('a.geojson', feature(quadrado(EVORA)))
  const ids = (s) => s.basesState.bases.map((b) => b.id)

  test('pergunta antes; «Cancelar» deixa tudo como estava', async () => {
    const s = await abrir()
    await importar(s, outra())
    // a base B é ao pé da área nova: o sítio não levanta dúvida, a base A e a zona sim
    expect(s.importCheck.question).toMatchObject({ doubts: [], left: { bases: ['A'], zones: [1] } })
    await responder(s, null)
    expect(s.importCheck.question).toBeNull()
    expect(s.geom.ring).toEqual(projecto.ring)
    await s.fechar()
  })

  test('«retirá-las» tira a base e a zona longe, e o Ctrl+Z repõe-nas', async () => {
    const s = await abrir()
    await importar(s, outra())
    await responder(s, 'remove')
    expect(ids(s)).toEqual(['b2'])
    expect(s.geom.split.outsideZones).toEqual([])
    expect(s.geom.ring).toEqual(quadrado(EVORA))
    await s.act(() => s.geom.undoEdit())
    expect(ids(s)).toEqual(['b1', 'b2'])
    expect(s.geom.split.outsideZones).toEqual([zona])
    expect(s.geom.ring).toEqual(projecto.ring)
    await s.fechar()
  })

  test('«deixá-las» importa e não mexe no resto', async () => {
    const s = await abrir()
    await importar(s, outra())
    await responder(s, 'yes')
    expect(ids(s)).toEqual(['b1', 'b2'])
    expect(s.geom.split.outsideZones).toEqual([zona])
    expect(s.geom.ring).toEqual(quadrado(EVORA))
    await s.fechar()
  })

  test('trocar a latitude e a longitude põe a área no sítio', async () => {
    const s = await abrir()
    const trocada = swapLonLat(quadrado(LOUSAL, 300))
    await importar(s, ficheiro('t.geojson', feature(trocada)))
    expect(s.importCheck.question.doubts.map((d) => d.kind)).toEqual(['swapped', 'far'])
    await responder(s, 'swap')
    // no sítio certo ficam por perguntar as bases: a B está a 75 km
    expect(s.importCheck.question).toMatchObject({ doubts: [], left: { bases: ['B'], zones: [] } })
    await responder(s, 'yes')
    expect(s.geom.ring).toEqual(quadrado(LOUSAL, 300))
    await importar(s, ficheiro('t.geojson', feature(trocada)))
    await responder(s, 'yes')
    expect(s.importCheck.question.left.bases).toEqual(['A', 'B'])
    await responder(s, 'yes')
    expect(s.geom.ring).toEqual(trocada)
    await s.fechar()
  })

  test('um polígono sem área recusa-se; com outros no ficheiro, diz-se', async () => {
    const s = await abrir()
    const ponto = feature([LOUSAL, LOUSAL, LOUSAL])
    await importar(s, ficheiro('p.geojson', ponto))
    expect(s.geom.importError.code).toBe('import.small-area')
    expect(s.geom.ring).toEqual(projecto.ring)
    const perto = feature(quadrado(LOUSAL, 200))
    await importar(
      s,
      ficheiro('p.geojson', { type: 'GeometryCollection', geometries: [ponto, perto] }),
    )
    await responder(s, 'yes')
    expect(s.geom.importWarning).toEqual([{ key: 'imp.flat', vars: { n: 1 } }])
    await s.fechar()
  })
})

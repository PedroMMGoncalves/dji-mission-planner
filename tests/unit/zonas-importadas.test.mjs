/**
 * Zonas de exclusao importadas para uma area que ja existe (#274,
 * src/mission/zoneImport.js e useZoneImport): o que entra, o que se corta, o que se
 * recusa, e as marcas «nao sobrevoar» sempre nas zonas do ficheiro.
 *
 * O que NAO se verifica aqui: o cartao e o aviso no mapa
 * (tests/e2e/cenarios/zonas-importadas.mjs).
 */
import { DOMParser as XmlDomParser } from '@xmldom/xmldom'
import * as turf from '@turf/turf'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { MAX_VERTICES } from '../../src/mission/limits/imports.js'
import { ZONE_IMPORT_OUTSIDE_MAX } from '../../src/mission/limits/zones.js'
import { coveringRing, importNote, importZones } from '../../src/mission/zoneImport.js'
import { makeZones } from '../../src/mission/zones.js'
import { ringToPolygon, validateRing } from '../../src/utils/geo.js'
import { parseAreaFile } from '../../src/utils/importArea.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

// o leitor de KML usa o DOMParser do browser
globalThis.DOMParser = class extends XmlDomParser {
  constructor() {
    super({ onError: () => {} })
  }
}

const AREA = rect(0, 0, 1000, 800)
const Z1 = rect(100, 100, 100, 100)
const Z2 = rect(400, 100, 100, 100)
const DENTRO = rect(100, 500, 100, 100)
const MEIA = rect(900, 500, 300, 100)
const FORA = rect(3000, 0, 100, 100)
const QUASE_FORA = [em(980, 1100), em(1200, 1100), em(1200, -10)]
const SOBRE_Z1 = rect(150, 150, 100, 100)
const LACO = [em(600, 500), em(700, 600), em(700, 500), em(600, 600)]
const partes = (...rings) => rings.map((ring) => ({ ring, holes: [] }))
const importar = (parts, mais = {}) => importZones(parts, { ring: AREA, holes: [Z1, Z2], ...mais })
const contas = ({ rings: _r, beyond: _b, cuts: _c, ...c }) =>
  Object.fromEntries(Object.entries(c).filter(([, v]) => v))

describe('o que cada poligono da', () => {
  test('dentro entra tal como esta; a sair, corta-se; fora e a tocar noutra, nao', () => {
    const res = importar(partes(DENTRO, MEIA, FORA, SOBRE_Z1, LACO))
    expect(res.rings[0]).toEqual(DENTRO)
    expect(res.rings).toHaveLength(2)
    expect(contas(res)).toEqual({ clipped: 1, outside: 1, overlap: 1, bad: 1 })
    expect(validateRing(AREA, [Z1, Z2, ...res.rings]).valid).toBe(true)
    // a cortada fica no contorno, a menos de um metro
    const [, , x] = turf.bbox(ringToPolygon(res.rings[1]))
    expect(x).toBeLessThan(AREA[1][0])
    expect(x).toBeGreaterThan(em(999, 0)[0])
  })
  test('fora, mas com a caixa a tocar na da area; a cobrir tudo; sem tres vertices', () => {
    expect(contas(importar(partes(QUASE_FORA)))).toEqual({ outside: 1 })
    expect(contas(importar(partes(rect(-100, -100, 1200, 1000)), { holes: [] }))).toEqual({
      covers: 1,
    })
    expect(contas(importar(partes([em(1, 1), em(1, 1), em(2, 2)])))).toEqual({ bad: 1 })
  })
  test('dois do ficheiro que se tocam: fica o primeiro', () => {
    const res = importar(partes(DENTRO, rect(150, 550, 100, 100)))
    expect([res.rings, contas(res)]).toEqual([[DENTRO], { overlap: 1 }])
  })
  test('encostado a outra zona ou ao contorno, recua meio metro, como um desenhado', () => {
    // dois poligonos do SIG com um lado em comum, e um com um lado no contorno
    const colado = rect(200, 500, 100, 100)
    const noContorno = rect(900, 300, 100, 100)
    const res = importar(partes(DENTRO, colado, noContorno))
    expect(contas(res)).toEqual({ inset: 2 })
    expect(res.rings.map((r) => r.length)).toEqual([4, 4, 4])
    expect(validateRing(AREA, [Z1, Z2, ...res.rings]).valid).toBe(true)
    const [oeste] = turf.bbox(ringToPolygon(res.rings[1]))
    const leste = turf.bbox(ringToPolygon(res.rings[2]))[2]
    const m = (a, b) => turf.distance([a, 39], [b, 39], { units: 'meters' })
    expect(m(oeste, colado[0][0])).toBeCloseTo(0.5, 1)
    expect(m(leste, AREA[1][0])).toBeCloseTo(0.5, 1)
    // o mesmo que da o desenho a mao
    const mao = makeZones({ shape: 'polygon', points: noContorno, ring: AREA, holes: [Z1, Z2] })
    expect(mao.rings[0]).toEqual(res.rings[2])
  })
  test('encostado a uma zona e a sair da area: recua dela e corta-se pelo contorno', () => {
    const vizinha = rect(800, 300, 100, 100)
    const res = importar(partes(rect(900, 300, 300, 100)), { holes: [vizinha] })
    expect(contas(res)).toEqual({ clipped: 1, inset: 1 })
    expect(validateRing(AREA, [vizinha, ...res.rings]).valid).toBe(true)
  })
  test('sobreposto a uma zona e encostado ao contorno: recusado', () => {
    const res = importar(partes(rect(900, 300, 100, 100)), { holes: [rect(850, 350, 100, 100)] })
    expect([res.rings, contas(res)]).toEqual([[], { overlap: 1 }])
  })
  test('um poligono com um buraco entra inteiro, e conta-se', () => {
    const res = importar([{ ring: DENTRO, holes: [rect(120, 520, 20, 20)] }])
    expect([res.rings, contas(res)]).toEqual([[DENTRO], { filled: 1 }])
  })
  test('numa parte do ficheiro da area usada como celula, tambem entra', () => {
    const outra = rect(2000, 0, 500, 500)
    const z = rect(2100, 100, 50, 50)
    expect(contas(importar(partes(z)))).toEqual({ outside: 1 })
    expect(importar(partes(z), { cells: [AREA, outra] }).rings).toEqual([z])
  })
  test('a nao sobrevoar: a que sai e a de fora entram inteiras', () => {
    const buraco = { ring: FORA, holes: [rect(3020, 20, 20, 20)] }
    const res = importar([...partes(DENTRO, MEIA, SOBRE_Z1), buraco], { noFly: true })
    expect([res.rings, res.beyond]).toEqual([[DENTRO], [MEIA, FORA]])
    expect(contas(res)).toEqual({ overlap: 1, filled: 1 })
    // encostada a outra zona, recua so dela
    const colada = importar(partes(rect(900, 300, 300, 100)), {
      noFly: true,
      holes: [rect(800, 300, 100, 100)],
    })
    expect([colada.beyond.length, contas(colada)]).toEqual([1, { inset: 1 }])
    expect(
      contas(importar(partes(rect(-100, -100, 1200, 1000)), { noFly: true, holes: [] })),
    ).toEqual({ covers: 1 })
  })
  test('com muitas de fora, entram as mais perto da area, e as outras contam-se', () => {
    const casas = Array.from({ length: ZONE_IMPORT_OUTSIDE_MAX + 5 }, (_, i) =>
      rect(1100 + 30 * i, 0, 10, 10),
    ).reverse()
    const res = importar(partes(...casas), { noFly: true })
    expect(res.beyond).toHaveLength(ZONE_IMPORT_OUTSIDE_MAX)
    expect(res.beyond[0]).toEqual(rect(1100, 0, 10, 10))
    expect(contas(res)).toEqual({ far: 5 })
    const { items, error } = importNote(res, {
      noFly: true,
      last: 3,
      lines: 0,
      points: 0,
    })
    expect(items.map((i) => i.code)).toEqual(['imported-nofly', 'import-beyond', 'import-far'])
    expect([items[0].vars.zones, error]).toEqual(['Z4–Z103', true])
  })
  test('com vertices a mais, a zona simplificada cobre a do ficheiro', () => {
    const n = MAX_VERTICES * 2
    const recorte = Array.from({ length: n }, (_, i) => {
      const a = (2 * Math.PI * i) / n
      const r = 200 + (i % 2 ? 6 : 0) + 15 * Math.sin(9 * a)
      return em(500 + r * Math.sin(a), 400 + r * Math.cos(a))
    })
    const zona = coveringRing(recorte)
    expect(zona.length).toBeLessThan(n)
    const poly = ringToPolygon(zona)
    expect(recorte.every((p) => turf.booleanPointInPolygon(p, poly))).toBe(true)
    expect(turf.area(poly) / turf.area(ringToPolygon(recorte))).toBeLessThan(1.2)
    expect(coveringRing(DENTRO)).toBe(DENTRO)
    // tirar so vertices a meio de um lado nao alarga nada
    const denso = Array.from({ length: n }, (_, i) => em(100 + (i * 400) / n, 100))
    const quadrado = [...denso, em(500, 100), em(500, 500), em(100, 500)]
    expect(coveringRing(quadrado).length).toBeLessThan(10)
  })
  test('a nota: as zonas pelo nome, o que ficou de fora, e quando e um erro', () => {
    const o = { noFly: true, last: 2, lines: 0, points: 0 }
    const codigos = (res, mais = {}) => {
      const { items, error } = importNote(res, { ...o, ...mais })
      return [items.map((i) => i.code), error]
    }
    const res = importar(partes(DENTRO, MEIA))
    expect(importNote(res, o).items[0].vars).toEqual({ zones: 'Z3–Z4' })
    expect(importNote(importar(partes(DENTRO)), o).items[0].vars).toEqual({ zones: 'Z3' })
    expect(codigos(res)).toEqual([['imported-nofly', 'import-clipped'], false])
    expect(codigos(importar(partes(DENTRO, FORA)), { noFly: false, lines: 2 })).toEqual([
      ['imported-survey', 'import-outside', 'import-ignored'],
      false,
    ])
    expect(codigos(importar(partes(FORA)))).toEqual([['import-none', 'import-outside'], true])
    // uma recusada e um obstaculo que o operador julga la estar
    expect(codigos(importar(partes(DENTRO, SOBRE_Z1)))[1]).toBe(true)
  })
})

const fecha = (r) => [...r, r[0]]
const poligono = (r) => ({ type: 'Polygon', coordinates: [fecha(r)] })
const geojson = (geoms, mais = {}) => ({
  type: 'FeatureCollection',
  ...mais,
  features: geoms.map((geometry) => ({ type: 'Feature', properties: {}, geometry })),
})
const ficheiro = (name, texto) =>
  new File([typeof texto === 'string' ? texto : JSON.stringify(texto)], name)
const LINHA = { type: 'LineString', coordinates: [em(0, 0), em(10, 10)] }
const PONTO = { type: 'Point', coordinates: em(5, 5) }

test('a leitura conta as linhas e os pontos, com e sem poligonos', async () => {
  const lido = await parseAreaFile(ficheiro('z.geojson', geojson([poligono(Z1), LINHA, PONTO])))
  expect([lido.parts.length, lido.lines, lido.points]).toEqual([1, 1, 1])
  await expect(parseAreaFile(ficheiro('z.geojson', geojson([LINHA, PONTO])))).rejects.toMatchObject(
    {
      code: 'import.no-polygon-lines',
      params: { n: 1, points: 1 },
    },
  )
  const coords = fecha(Z1)
    .map((p) => `${p.join(',')},0`)
    .join(' ')
  const kml = `<kml><Placemark><MultiGeometry><Point><coordinates>1,1</coordinates></Point><Polygon><outerBoundaryIs><LinearRing><coordinates>${coords}</coordinates></LinearRing></outerBoundaryIs></Polygon></MultiGeometry></Placemark></kml>`
  const k = await parseAreaFile(ficheiro('z.kml', kml))
  expect([k.parts.length, k.lines, k.points]).toEqual([1, 0, 1])
})

describe('na sessao', () => {
  let s
  beforeEach(async () => {
    s = await abrirSessao()
    await s.abrir({
      version: 2,
      missionName: 'zonas importadas',
      ring: AREA,
      areaOrigin: 'draw',
      holes: [Z1, Z2],
      split: { noFlyZones: [1] },
    })
  })
  afterEach(() => s.fechar())
  const imp = () => s.geom.zones.zoneImport
  const ler = async (f) => {
    let feito
    await s.act(() => {
      feito = imp().read(f)
    })
    await feito
    await s.act(() => {})
  }
  const add = (o) => s.act(() => imp().add(o))
  const marcadas = () => s.geom.split.noFlyZones.map((i) => s.geom.holes[i])
  const nota = () => s.geom.zones.zoneNote?.items.map((x) => x.code) ?? null
  const passos = () => s.geom.captureGeometry().stack.length

  test('sem a marca: a marcada e so a que ja o era; um passo desfaz tudo', async () => {
    await ler(ficheiro('z.geojson', geojson([poligono(DENTRO), poligono(MEIA), poligono(FORA)])))
    expect(imp().file).toMatchObject({ filename: 'z.geojson', needsCrs: false })
    expect(passos()).toBe(0)
    await add({ noFly: false })
    expect(s.geom.ring).toEqual(AREA)
    expect(s.geom.holes).toHaveLength(4)
    expect(marcadas()).toEqual([Z2])
    expect(nota()).toEqual(['imported-survey', 'import-clipped', 'import-outside'])
    expect([imp().file, passos()]).toEqual([null, 1])
    await s.act(() => s.geom.undoEdit())
    expect([s.geom.holes, marcadas(), nota()]).toEqual([[Z1, Z2], [Z2], null])
  })

  test('o que nao entrou fica dito ate se fechar ou se ler outro ficheiro', async () => {
    const z = ficheiro('z.geojson', geojson([poligono(DENTRO), poligono(MEIA), poligono(FORA)]))
    const ficou = () => imp().left.map((x) => [x.code, x.vars.n])
    await ler(z)
    expect(ficou()).toEqual([])
    await add({ noFly: false })
    expect(ficou()).toEqual([['import-outside', 1]])
    await s.act(() => imp().dismissLeft())
    expect(ficou()).toEqual([])
    await s.act(() => s.geom.undoEdit())
    await ler(z)
    await add({ noFly: false })
    expect(ficou()).toHaveLength(1)
    await ler(z)
    expect(ficou()).toEqual([])
  })

  test('com a marca: todas as do ficheiro, as de fora inteiras; apagar uma nao a passa', async () => {
    await ler(ficheiro('z.geojson', geojson([poligono(DENTRO), poligono(MEIA), poligono(FORA)])))
    await add({ noFly: true })
    const novas = s.geom.holes.slice(2)
    expect(novas).toEqual([DENTRO])
    expect(marcadas()).toEqual([Z2, DENTRO])
    const fora = () => s.geom.split.outsideZones
    expect(fora()).toEqual([MEIA, FORA])
    expect(nota()).toEqual(['imported-nofly', 'import-beyond'])
    expect(s.geom.zones.zoneNote.items.map((i) => i.vars.zones)).toEqual(['Z3–Z5', 'Z4–Z5'])
    await s.act(() => s.geom.zones.deleteZone(0))
    expect([marcadas(), fora()]).toEqual([
      [Z2, DENTRO],
      [MEIA, FORA],
    ])
    await s.act(() => s.geom.undoEdit())
    await s.act(() => s.geom.undoEdit())
    expect([s.geom.holes, marcadas(), fora()]).toEqual([[Z1, Z2], [Z2], []])
  })

  test('nada que sirva: a area fica e nao ha passo', async () => {
    await ler(ficheiro('z.geojson', geojson([poligono(FORA)])))
    await add({ noFly: false })
    expect([s.geom.holes, marcadas(), passos()]).toEqual([[Z1, Z2], [Z2], 0])
    expect(s.geom.zones.zoneNote.error).toBe(true)
  })

  test('os erros: sem poligonos, outro formato, uma missao, ilegivel', async () => {
    await ler(undefined)
    expect(imp().error).toBeNull()
    await ler(ficheiro('l.geojson', geojson([LINHA, PONTO])))
    expect(imp().error).toMatchObject({
      code: 'import.zones-no-polygon',
      params: { n: 1, points: 1 },
    })
    await ler(ficheiro('z.txt', 'x'))
    expect(imp().error.code).toBe('import.line-format')
    await ler({ name: 'z.kml', text: () => Promise.reject(new Error('disco')) })
    expect(imp().error).toMatchObject({ code: 'import.read-failed', params: { d: 'disco' } })
    await s.act(() => imp().cancel())
    expect(imp().error).toBeNull()
  })

  test('coordenadas projectadas: pede o sistema, e converte', async () => {
    const { default: proj4 } = await import('proj4')
    const { CRS_OPTIONS } = await import('../../src/utils/importArea.js')
    const tm06 = DENTRO.map((p) => proj4(CRS_OPTIONS[0].def, p))
    await ler(ficheiro('z.geojson', geojson([poligono(tm06)])))
    expect(imp().file.needsCrs).toBe(true)
    await add({ noFly: true, crs: 'nenhum' })
    expect(imp().error.code).toBe('import.crs-failed')
    await add({ noFly: true, crs: CRS_OPTIONS[0].code })
    expect(s.geom.holes[2][0][0]).toBeCloseTo(DENTRO[0][0], 6)
    expect(marcadas()).toEqual([Z2, s.geom.holes[2]])
  })

  test('um ficheiro por confirmar nao passa para outra area', async () => {
    await ler(ficheiro('z.geojson', geojson([poligono(DENTRO)])))
    await s.act(() => s.geom.clearAll())
    expect(imp().file).toBeNull()
    await add({ noFly: true })
    await s.act(() => s.geom.undoEdit())
    expect([imp().file, s.geom.holes]).toEqual([null, [Z1, Z2]])
    // uma leitura que acabe depois de cancelada tambem nao
    let solta
    const lenta = { name: 'z.geojson', text: () => new Promise((r) => (solta = r)) }
    await s.act(() => void imp().read(lenta))
    await s.act(() => imp().cancel())
    await s.act(() => solta(JSON.stringify(geojson([poligono(DENTRO)]))))
    expect(imp().file).toBeNull()
  })

  test('com o contorno cruzado nao entra nada, e di-lo', async () => {
    const [a, b, c, d] = AREA
    await s.abrir({ version: 2, missionName: 'x', ring: [a, c, b, d], areaOrigin: 'draw' })
    await ler(ficheiro('z.geojson', geojson([poligono(DENTRO)])))
    await add({ noFly: false })
    expect([s.geom.holes, nota()]).toEqual([[], ['bad-area']])
  })

  test('numa area da ancora, a area passa a desenhada', async () => {
    const anchor = {
      center: em(500, 400),
      shape: 'rect',
      length: 800,
      width: 800,
      cols: 1,
      rows: 1,
    }
    await s.abrir({ version: 2, missionName: 'a', areaOrigin: 'anchor', anchor })
    // a area vai de 100 a 900 m: a zona fica longe do contorno, para nao recuar
    await ler(ficheiro('z.geojson', geojson([poligono(rect(300, 500, 100, 100))])))
    await add({ noFly: true })
    expect(nota()).toEqual(['imported-nofly', 'as-drawn'])
    expect([s.geom.areaOrigin, s.geom.holes.length]).toEqual(['draw', 1])
  })
})

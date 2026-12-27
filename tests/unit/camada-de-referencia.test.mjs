/**
 * Camadas de referencia (#280): o que se le de cada formato, os limites, e a prisao aos
 * vertices, lados e pontos delas (src/utils/importReference.js,
 * src/mission/referenceLayer.js, withLayer em src/hooks/useReferenceLayers.js).
 *
 * O que NAO se verifica aqui: o desenho, a legenda e o cartao, e que o projecto e as
 * exportacoes nao as levam (tests/e2e/cenarios/camada-de-referencia.mjs).
 */
import { DOMParser as XmlDomParser } from '@xmldom/xmldom'
import JSZip from 'jszip'
import proj4 from 'proj4'
import { describe, expect, test } from 'vitest'
import { withLayer } from '../../src/hooks/useReferenceLayers.js'
import {
  REFERENCE_CHUNK_VERTICES,
  REFERENCE_FILE_MB,
  REFERENCE_VERTICES_LIMIT,
} from '../../src/mission/limits/imports.js'
import { VERTEX_SNAP_PX } from '../../src/mission/limits/precision.js'
import { boxOf, chunksOf, nearbyLines, vertexCount } from '../../src/mission/referenceLayer.js'
import { snapTo } from '../../src/mission/vertexSnap.js'
import { CRS_OPTIONS } from '../../src/utils/importArea.js'
import { parseReferenceFile, reprojectShapes } from '../../src/utils/importReference.js'
import { em, paraM, rect } from '../lib/limiares.mjs'
import { shapefileZip } from '../lib/shapefile.mjs'

// o leitor de KML usa o DOMParser do browser
globalThis.DOMParser = class extends XmlDomParser {
  constructor() {
    super({ onError: () => {} })
  }
}

const ficheiro = (name, dados) => {
  const blob = new Blob([dados])
  return Object.assign(blob, { name })
}
const geojson = (geometrias, mais = {}) =>
  ficheiro(
    'x.geojson',
    JSON.stringify({
      type: 'FeatureCollection',
      ...mais,
      features: geometrias.map((geometry) => ({ type: 'Feature', properties: {}, geometry })),
    }),
  )
const erro = async (promessa) => {
  try {
    await promessa
  } catch (e) {
    return { code: e.code, ...e.params, ...e.vars }
  }
  return null
}
const fechado = (r) => [...r, r[0]]
const LOTE = rect(0, 0, 100, 80)
const FURO = rect(20, 20, 10, 10)
const TM06 = CRS_OPTIONS[0]
const emTM06 = (p) => proj4(proj4.WGS84, TM06.def, p)
const KML = `<?xml version="1.0"?>
<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2"><Document>
<Placemark><Polygon>
 <outerBoundaryIs><LinearRing><coordinates>-8,39 -7.99,39 -7.99,39.01 -8,39</coordinates></LinearRing></outerBoundaryIs>
 <innerBoundaryIs><LinearRing><coordinates>-7.998,39.002 -7.996,39.002 -7.996,39.003 -7.998,39.002</coordinates></LinearRing></innerBoundaryIs>
</Polygon></Placemark>
<Placemark><MultiGeometry><LineString><coordinates>-8,39,10 -8.01,39.01,12</coordinates></LineString>
<Point><coordinates>-8.02,39.02,0</coordinates></Point></MultiGeometry></Placemark>
<Placemark><gx:Track><when>2026-01-01T00:00:00Z</when><gx:coord>-8.1 39.1 5</gx:coord>
<gx:coord>-8.2 39.2 5</gx:coord><gx:coord/></gx:Track></Placemark>
</Document></kml>`

describe('o que se le', () => {
  test('KML e KMZ: contornos com os furos, linhas, percursos de GPS e pontos', async () => {
    const zip = new JSZip()
    zip.file('doc.kml', KML)
    const kmz = ficheiro('x.KMZ', await zip.generateAsync({ type: 'uint8array' }))
    for (const f of [ficheiro('x.kml', KML), kmz]) {
      const { shapes, needsCrs } = await parseReferenceFile(f)
      expect(needsCrs).toBeUndefined()
      expect(shapes.lines.map((l) => l.length)).toEqual([4, 4, 2, 2])
      expect(shapes.lines[3]).toEqual([
        [-8.1, 39.1],
        [-8.2, 39.2],
      ])
      expect(shapes.points).toEqual([[-8.02, 39.02]])
    }
  })

  test('GeoJSON: todas as geometrias, simples e multiplas; o que nao e numero sai', async () => {
    const { shapes } = await parseReferenceFile(
      geojson([
        { type: 'Polygon', coordinates: [fechado(LOTE), fechado(FURO)] },
        { type: 'MultiPolygon', coordinates: [[fechado(LOTE)], [fechado(FURO)]] },
        { type: 'LineString', coordinates: [em(0, 0), [null, 'x'], em(5, 5)] },
        { type: 'LineString', coordinates: [em(0, 0)] },
        { type: 'MultiLineString', coordinates: [[em(0, 0), em(1, 1)]] },
        { type: 'Point', coordinates: [...em(3, 3), 12] },
        { type: 'MultiPoint', coordinates: [em(4, 4), em(5, 5)] },
        { type: 'Point' },
        null,
      ]),
    )
    expect(shapes.lines.map((l) => l.length)).toEqual([5, 5, 5, 5, 2, 2])
    expect(shapes.points).toEqual([em(3, 3), em(4, 4), em(5, 5)])
    // fechado fica fechado: nada se simplifica nem se corta
    expect(shapes.lines[0]).toEqual(fechado(LOTE))
  })

  test('shapefile de linhas, sem .prj: pergunta o sistema', async () => {
    const linha = [em(0, 0), em(100, 50)].map(emTM06)
    const dados = await shapefileZip('x', [{ ring: linha, props: { nome: 'a' } }], { type: 3 })
    const { shapes, needsCrs, crsHint } = await parseReferenceFile(ficheiro('x.zip', dados))
    expect([needsCrs, crsHint]).toEqual([true, null])
    const [x, y] = paraM(reprojectShapes(shapes, TM06.code).lines[0][1])
    expect(x).toBeCloseTo(100, 1)
    expect(y).toBeCloseTo(50, 1)
  })

  test('GeoJSON projectado: o sistema conhecido aplica-se, o desconhecido pergunta-se', async () => {
    const g = [
      { type: 'LineString', coordinates: LOTE.map(emTM06) },
      { type: 'Point', coordinates: emTM06(LOTE[2]) },
    ]
    const crs = (n) => ({
      crs: { type: 'name', properties: { name: `urn:ogc:def:crs:EPSG::${n}` } },
    })
    const lido = await parseReferenceFile(geojson(g, crs(3763)))
    expect(lido.needsCrs).toBeUndefined()
    expect(lido.shapes.points[0][0]).toBeCloseTo(LOTE[2][0], 7)
    expect(lido.shapes.lines[0][1][1]).toBeCloseTo(LOTE[1][1], 7)
    expect(await parseReferenceFile(geojson(g, crs(2154)))).toMatchObject({
      needsCrs: true,
      crsHint: 'EPSG:2154',
    })
  })

  test('uma extensao de varios graus nao quer dizer coordenadas projectadas', async () => {
    const costa = [
      [-9.5, 37],
      [-8.8, 41.8],
    ]
    const { needsCrs, shapes } = await parseReferenceFile(
      geojson([{ type: 'LineString', coordinates: costa }]),
    )
    expect(needsCrs).toBeUndefined()
    expect(shapes.lines).toEqual([costa])
  })
})

describe('o que se recusa', () => {
  test('ficheiro grande de mais, sem o ler', async () => {
    const f = {
      name: 'x.kml',
      size: REFERENCE_FILE_MB * 1024 * 1024 + 1,
      text: () => {
        throw new Error('leu')
      },
    }
    expect(await erro(parseReferenceFile(f))).toMatchObject({
      code: 'import.reference-size',
      max: REFERENCE_FILE_MB,
      mb: REFERENCE_FILE_MB + 1,
    })
    const mesmo = Object.assign(geojson([{ type: 'Point', coordinates: [0, 0] }]), {})
    expect(await erro(parseReferenceFile(mesmo))).toBeNull()
  })

  test('sem nada para mostrar, formato errado, ilegivel, missao', async () => {
    expect(await erro(parseReferenceFile(geojson([])))).toMatchObject({
      code: 'import.reference-empty',
    })
    expect(await erro(parseReferenceFile(ficheiro('x.dxf', '')))).toMatchObject({
      code: 'import.line-format',
    })
    expect(await erro(parseReferenceFile(ficheiro('x.json', '{')))).toMatchObject({
      code: 'import.geojson-invalid',
    })
    const zip = new JSZip()
    zip.file('wpmz/waylines.wpml', '<a/>')
    const kmz = ficheiro('x.kmz', await zip.generateAsync({ type: 'uint8array' }))
    expect(await erro(parseReferenceFile(kmz))).toMatchObject({ code: 'import.line-mission' })
  })

  test('um sistema que nao existe ou que nao serve', () => {
    const shapes = { lines: [], points: [[1e12, 1e12]] }
    const falha = (s, code) => {
      try {
        reprojectShapes(s, code)
      } catch (e) {
        return e.code
      }
      return null
    }
    expect(falha(shapes, 'EPSG:1')).toBe('import.crs-failed')
    expect(falha(shapes, TM06.code)).toBe('import.crs-failed')
    expect(falha({ lines: [], points: [[0, 0]] }, TM06.code)).toBeNull()
  })
})

const pontos = (n, x = 0) => ({ lines: [], points: Array.from({ length: n }, (_, i) => em(x, i)) })

describe('as camadas juntas', () => {
  test('o limite conta vertices e pontos, de todas as camadas', () => {
    expect(vertexCount({ lines: [LOTE, FURO], points: [em(0, 0)] })).toBe(9)
    const cheia = withLayer([], 'a.kml', pontos(REFERENCE_VERTICES_LIMIT), 'r1')
    expect(cheia[0]).toMatchObject({ id: 'r1', name: 'a.kml', visible: true })
    expect(() => withLayer([], 'a.kml', pontos(REFERENCE_VERTICES_LIMIT + 1), 'r1')).toThrow(
      expect.objectContaining({ code: 'import.reference-vertices' }),
    )
    expect(() => withLayer(cheia, 'b.kml', pontos(1), 'r2')).toThrow(
      expect.objectContaining({ code: 'import.reference-vertices-all' }),
    )
  })

  test('o mesmo ficheiro outra vez troca a camada, e o que ela tinha nao conta', () => {
    const uma = withLayer([], 'a.kml', pontos(REFERENCE_VERTICES_LIMIT), 'r1')
    const outra = withLayer(uma, 'a.kml', pontos(3), 'r2')
    expect(outra.map((l) => [l.id, l.count])).toEqual([['r2', 3]])
    expect(withLayer(outra, 'b.kml', pontos(2), 'r3').map((l) => l.name)).toEqual([
      'a.kml',
      'b.kml',
    ])
  })

  test('a caixa da camada, para a enquadrar', () => {
    const [l] = withLayer([], 'a', { lines: [LOTE], points: [em(-50, 200)] }, 'r')
    expect(l.box).toEqual(boxOf([em(-50, 0), em(100, 200)]))
  })
})

// 1 px por metro
const ecra = (p) => {
  const [x, y] = paraM(p)
  return { x, y: -y }
}
const prende = (x, y, shapes) => {
  const at = em(x, y)
  const o = { project: ecra, tolPx: VERTEX_SNAP_PX }
  return snapTo(at, { rings: [], lines: nearbyLines([{ chunks: chunksOf(shapes) }], at, o), ...o })
}

describe('a que se prende o cursor', () => {
  const linha = { lines: [[em(0, 0), em(200, 0), em(200, 200)]], points: [em(500, 500)] }
  test('aos vertices, aos lados e aos pontos', () => {
    expect(prende(5, 5, linha)).toEqual({ point: em(0, 0), kind: 'vertex' })
    expect(prende(195, 205, linha)).toEqual({ point: em(200, 200), kind: 'vertex' })
    expect(prende(504, 497, linha)).toEqual({ point: em(500, 500), kind: 'vertex' })
    const lado = prende(100, VERTEX_SNAP_PX - 1, linha)
    expect(lado.kind).toBe('side')
    expect(paraM(lado.point)[1]).toBeCloseTo(0, 6)
    expect(prende(500, 500 + VERTEX_SNAP_PX + 0.1, linha)).toBeNull()
  })

  test('uma linha aberta nao tem o lado do fim ao principio; um contorno tem-no', () => {
    expect(prende(100, 100, linha)).toBeNull()
    const fecha = { lines: [fechado(linha.lines[0])], points: [] }
    expect(prende(100, 100, fecha).kind).toBe('side')
  })

  test('sem camadas, nada', () => {
    expect(nearbyLines([], em(0, 0), { project: ecra, tolPx: 12 })).toEqual([])
  })

  test('uma linha comprida: os trocos dao o mesmo que ela inteira, e so se veem os proximos', () => {
    const longa = Array.from({ length: 5000 }, (_, i) => em(i * 7, 300 * Math.sin(i / 9)))
    const shapes = { lines: [longa], points: [] }
    const chunks = chunksOf(shapes)
    expect(chunks).toHaveLength(Math.ceil(4999 / REFERENCE_CHUNK_VERTICES))
    // nenhum lado se perde onde a linha se parte
    expect(chunks.reduce((n, c) => n + c.path.length - 1, 0)).toBe(4999)
    const o = { project: ecra, tolPx: VERTEX_SNAP_PX }
    let presos = 0
    for (let i = 0; i < 400; i++) {
      const at = em(i * 87, 300 * Math.sin((i * 87) / 63) + ((i * 13) % 40) - 20)
      const perto = nearbyLines([{ chunks }], at, o)
      expect(perto.length).toBeLessThanOrEqual(2)
      const hit = snapTo(at, { rings: [], lines: perto, ...o })
      expect(hit).toEqual(snapTo(at, { rings: [], lines: [longa], ...o }))
      if (hit) presos += 1
    }
    expect(presos).toBeGreaterThan(50)
  })
})

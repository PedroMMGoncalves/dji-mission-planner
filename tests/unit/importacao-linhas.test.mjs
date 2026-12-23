/**
 * Importação de uma linha (#170): o eixo do corredor e o pé da face, de KML,
 * KMZ, GeoJSON e shapefile. A mais comprida, sem altitude, tal como a de um
 * desenho; o que não serve recusa-se com um código traduzido.
 */
import { describe, expect, test } from 'vitest'
import JSZip from 'jszip'
import proj4 from 'proj4'
import { DOMParser as XmlDomParser } from '@xmldom/xmldom'
import errors from '../../src/i18n/dict.errors.js'
import { CRS_OPTIONS, parseAreaFile } from '../../src/utils/importArea.js'
import {
  LINE_VERTICES_LIMIT,
  MAX_LINE_VERTICES,
  parseLineFile,
  pickLine,
} from '../../src/utils/importLine.js'
import { pointPolylineDistance } from '../../src/utils/corridor.js'
import { normalizeCorridorConfig } from '../../src/utils/corridor.js'
import { normalizeFaceConfig } from '../../src/utils/faceMode.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'
import { PRJ_PT_TM06, shapefileZip } from '../lib/shapefile.mjs'

globalThis.DOMParser = class extends XmlDomParser {
  constructor() {
    super({ onError: () => {} })
  }
}

const file = (name, content) => ({
  name,
  text: async () => (typeof content === 'string' ? content : JSON.stringify(content)),
  arrayBuffer: async () =>
    content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength),
})
const SHORT = [
  [-8, 39.5],
  [-8, 39.501],
]
const LONG = [
  [-8.01, 39.5],
  [-8, 39.505],
  [-7.99, 39.5],
]
const alt = (line, z = 312) => line.map((p) => [...p, z])
const geo = (geometry, extra = {}) => ({ type: 'Feature', properties: {}, geometry, ...extra })
const lineString = (coordinates) => ({ type: 'LineString', coordinates })
const square = {
  type: 'Polygon',
  coordinates: [[...LONG, LONG[0]]],
}
const kml = (body) =>
  `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2"><Document>${body}</Document></kml>`
const kmlLine = (line) =>
  `<LineString><coordinates>${line.map((p) => p.join(',')).join(' ')}</coordinates></LineString>`
const place = (g) => `<Placemark>${g}</Placemark>`
const read = async (f) => pickLine((await parseLineFile(f)).lines)
const code = async (f) => {
  const err = await parseLineFile(f).then(
    (r) => {
      try {
        pickLine(r.lines)
        return null
      } catch (e) {
        return e
      }
    },
    (e) => e,
  )
  if (err) {
    // todos os códigos têm texto nas duas línguas, sem variáveis por preencher
    expect(errors[`err.${err.code}`]?.en, err.code).toBeTruthy()
    expect(err.message).not.toMatch(/\{\w+\}/)
  }
  return err?.code
}

describe('linhas: GeoJSON', () => {
  test('LineString: a linha como está, sem a altitude', async () => {
    const r = await read(file('eixo.geojson', geo(lineString(alt(LONG)))))
    expect(r).toEqual({ line: LONG, discarded: 0, simplified: null })
  })

  test('MultiLineString, GeometryCollection e FeatureCollection: a mais comprida, e quantas ficaram de fora', async () => {
    const multi = { type: 'MultiLineString', coordinates: [SHORT, LONG, SHORT] }
    expect(await read(file('a.geojson', geo(multi)))).toMatchObject({ line: LONG, discarded: 2 })
    const gc = {
      type: 'GeometryCollection',
      geometries: [lineString(SHORT), square, lineString(LONG)],
    }
    expect(await read(file('b.json', gc))).toMatchObject({ line: LONG, discarded: 1 })
    const fc = {
      type: 'FeatureCollection',
      features: [geo(lineString(SHORT)), geo(multi), geo(null), geo(gc)],
    }
    expect(await read(file('c.geojson', fc))).toMatchObject({ line: LONG, discarded: 5 })
  })

  test('mais comprida em metros, e não em graus nem em vértices', async () => {
    // a 60° N um grau de longitude vale metade de um de latitude
    const ew = [
      [10, 60],
      [10.0015, 60],
    ]
    const ns = [
      [10, 60],
      [10, 60.0005],
      [10, 60.001],
    ]
    const r = await read(file('n.geojson', { type: 'MultiLineString', coordinates: [ew, ns] }))
    expect(r.line).toEqual(ns)
  })

  test('vértices seguidos repetidos saem; uma linha fechada fica fechada', async () => {
    const dup = [LONG[0], LONG[0], [LONG[0][0] + 1e-8, LONG[0][1]], LONG[1], LONG[1], LONG[2]]
    expect((await read(file('d.geojson', lineString(dup)))).line).toEqual(LONG)
    const closed = [...LONG, LONG[0]]
    expect((await read(file('f.geojson', lineString(closed)))).line).toEqual(closed)
  })

  test('menos de dois pontos distintos: recusa, mas não estraga as outras linhas', async () => {
    const nula = [SHORT[0], SHORT[0], SHORT[0]]
    expect(await code(file('x.geojson', lineString(nula)))).toBe('import.line-too-short')
    expect(await code(file('x.geojson', lineString([SHORT[0]])))).toBe('import.line-too-short')
    expect(
      await code(
        file(
          'x.geojson',
          lineString([
            [null, 39],
            ['a', 1],
          ]),
        ),
      ),
    ).toBe('import.line-too-short')
    // distintos, mas a menos do que o desenho separa (~0,1 m)
    const quase = [SHORT[0], [SHORT[0][0] + 5e-7, SHORT[0][1]]]
    expect(await code(file('x.geojson', lineString(quase)))).toBe('import.line-too-short')
    const r = await read(file('x.geojson', { type: 'MultiLineString', coordinates: [nula, LONG] }))
    expect(r).toMatchObject({ line: LONG, discarded: 0 })
  })

  test('só polígonos, só pontos, vazio, ilegível e formato por conhecer: cada um com a sua razão', async () => {
    expect(await code(file('p.geojson', geo(square)))).toBe('import.no-line-polygons')
    expect(await code(file('p.geojson', { type: 'MultiPoint', coordinates: LONG }))).toBe(
      'import.no-line-points',
    )
    expect(await code(file('p.geojson', { type: 'FeatureCollection', features: [] }))).toBe(
      'import.no-line',
    )
    expect(await code(file('p.geojson', { type: 'MultiLineString' }))).toBe('import.no-line')
    expect(await code(file('p.geojson', '{'))).toBe('import.geojson-invalid')
    expect(await code(file('p.gpx', '<gpx/>'))).toBe('import.line-format')
  })
})

describe('linhas: sistema de coordenadas', () => {
  const TM06 = CRS_OPTIONS[0].def
  const metres = LONG.map((p) => proj4(proj4.WGS84, TM06, p))
  const named = (name) => ({ crs: { type: 'name', properties: { name } } })
  const near = (line) =>
    line.forEach((p, i) => {
      expect(p[0]).toBeCloseTo(LONG[i][0], 7)
      expect(p[1]).toBeCloseTo(LONG[i][1], 7)
    })

  test('declarado e conhecido: converte sem perguntar', async () => {
    const r = await read(
      file('m.geojson', { ...lineString(metres), ...named('urn:ogc:def:crs:EPSG::3763') }),
    )
    near(r.line)
  })

  test('sem declaração, ou com um que não está na lista: pergunta, e converte com o escolhido', async () => {
    const sem = await parseLineFile(file('m.geojson', lineString(metres)))
    expect(sem.needsCrs).toBe(true)
    near(pickLine(sem.lines, TM06).line)
    const outro = await parseLineFile(
      file('m.geojson', { ...lineString(metres), ...named('EPSG:2154') }),
    )
    expect(outro).toMatchObject({ needsCrs: true, crsHint: 'EPSG:2154' })
    // CRS84 e 4326 são WGS84
    const wgs = file('w.geojson', {
      ...lineString(LONG),
      ...named('urn:ogc:def:crs:OGC:1.3:CRS84'),
    })
    expect((await parseLineFile(wgs)).needsCrs).toBeUndefined()
  })

  test('KML em metros também pergunta; sem conversão nunca chega ao mapa', async () => {
    const r = await parseLineFile(file('m.kml', kml(place(kmlLine(metres)))))
    expect(r.needsCrs).toBe(true)
    expect(() => pickLine(r.lines)).toThrow(expect.objectContaining({ code: 'import.crs-failed' }))
  })

  test('uma conversão que falha, ou que não dá coordenadas possíveis, recusa-se', () => {
    const err = expect.objectContaining({ code: 'import.crs-failed' })
    expect(() => pickLine([metres], 'EPSG:sem-definicao')).toThrow(err)
    const longe = metres.map(([x, y]) => [x * 1e6, y * 1e6])
    expect(() => pickLine([longe], CRS_OPTIONS[1].def)).toThrow(err)
  })
})

describe('linhas: KML e KMZ', () => {
  test('LineString num Placemark e em MultiGeometry; o polígono e o ponto ignoram-se', async () => {
    const mg = `<MultiGeometry>${kmlLine(alt(SHORT))}${kmlLine(alt(LONG))}</MultiGeometry>`
    const ponto = '<Point><coordinates>-8,39.5,0</coordinates></Point>'
    const r = await read(file('g.kml', kml(place(mg) + place(ponto))))
    expect(r).toMatchObject({ line: LONG, discarded: 1 })
  })

  test('gx:Track e gx:MultiTrack: o percurso gravado é uma linha', async () => {
    const track = (l) =>
      `<gx:Track>${l.map((p) => `<when>2026-01-01T00:00:00Z</when><gx:coord>${p.join(' ')} 300</gx:coord>`).join('')}</gx:Track>`
    const r = await read(
      file('t.kml', kml(place(`<gx:MultiTrack>${track(SHORT)}${track(LONG)}</gx:MultiTrack>`))),
    )
    expect(r).toMatchObject({ line: LONG, discarded: 1 })
  })

  test('espaços à volta das vírgulas não criam pontos a 0° de latitude', async () => {
    const body = `<LineString><coordinates>\n -8.01, 39.5, 0\n -8 ,39.505, 0\n -7.99, 39.5\n</coordinates></LineString>`
    expect((await read(file('e.kml', kml(place(body))))).line).toEqual(LONG)
    const ring = `<Polygon><outerBoundaryIs><LinearRing><coordinates>-8.01, 39.5, 0 -8, 39.505, 0 -7.99, 39.5, 0 -8.01, 39.5, 0</coordinates></LinearRing></outerBoundaryIs></Polygon>`
    expect((await parseAreaFile(file('e.kml', kml(place(ring))))).ring).toEqual(LONG)
  })

  test('só polígonos, só pontos, linha sem coordenadas, XML partido', async () => {
    const poly = `<Polygon><outerBoundaryIs><LinearRing><coordinates>-8,39 -8.1,39 -8.1,39.1 -8,39</coordinates></LinearRing></outerBoundaryIs></Polygon>`
    expect(await code(file('a.kml', kml(place(poly))))).toBe('import.no-line-polygons')
    expect(
      await code(file('a.kml', kml(place('<Point><coordinates>-8,39</coordinates></Point>')))),
    ).toBe('import.no-line-points')
    expect(await code(file('a.kml', kml(place('<LineString/>'))))).toBe('import.line-too-short')
    expect(await code(file('a.kml', kml('')))).toBe('import.no-line')
    expect(await code(file('a.kml', '<kml><Document>'))).toBe('import.kml-invalid')
  })

  const kmz = async (entries) => {
    const zip = new JSZip()
    for (const [n, c] of Object.entries(entries)) zip.file(n, c)
    return file('eixo.kmz', await zip.generateAsync({ type: 'nodebuffer' }))
  }
  test('KMZ do Google Earth: o doc.kml, senão o primeiro KML', async () => {
    const doc = kml(place(kmlLine(LONG)))
    const outro = kml(place(kmlLine(SHORT)))
    expect((await read(await kmz({ 'a/outro.kml': outro, 'doc.kml': doc }))).line).toEqual(LONG)
    expect((await read(await kmz({ 'files/icon.png': 'x', 'eixo.kml': doc }))).line).toEqual(LONG)
  })
  test('a área também se lê de um KMZ do Google Earth, como do KML dele', async () => {
    const poligono = kml(
      place(
        `<Polygon><outerBoundaryIs><LinearRing><coordinates>${square.coordinates[0]
          .map((p) => p.join(','))
          .join(' ')}</coordinates></LinearRing></outerBoundaryIs></Polygon>`,
      ),
    )
    const area = await parseAreaFile(await kmz({ 'doc.kml': poligono }))
    expect(area.ring).toEqual((await parseAreaFile(file('a.kml', poligono))).ring)
    expect(area.ring).toHaveLength(3)
    // só com linhas, a razão é a do KML
    await expect(
      parseAreaFile(await kmz({ 'doc.kml': kml(place(kmlLine(LONG))) })),
    ).rejects.toMatchObject({ code: 'import.no-polygon-lines' })
  })
  test('KMZ de uma missão WPML, sem KML ou que não é um ZIP: recusa com a razão', async () => {
    expect(await code(await kmz({ 'wpmz/template.kml': kml(''), 'wpmz/waylines.wpml': '' }))).toBe(
      'import.line-mission',
    )
    expect(await code(await kmz({ 'x.txt': 'x' }))).toBe('import.kmz-no-kml')
    expect(await code(file('m.kmz', Buffer.from('nada')))).toBe('wpml.unreadable')
  })
})

describe('linhas: shapefile', () => {
  const TM06 = CRS_OPTIONS[0].def
  const features = [SHORT, LONG].map((l) => ({
    ring: l.map((p) => proj4(proj4.WGS84, TM06, p)),
    props: { nome: 'eixo' },
  }))
  test('com .prj converte; sem ele pergunta o sistema', async () => {
    const com = await read(
      file('e.zip', await shapefileZip('e', features, { prj: PRJ_PT_TM06, type: 3 })),
    )
    expect(com.discarded).toBe(1)
    com.line.forEach((p, i) => {
      expect(p[0]).toBeCloseTo(LONG[i][0], 6)
      expect(p[1]).toBeCloseTo(LONG[i][1], 6)
    })
    const sem = await parseLineFile(file('e.zip', await shapefileZip('e', features, { type: 3 })))
    expect(sem.needsCrs).toBe(true)
    expect(pickLine(sem.lines, TM06).line[0][0]).toBeCloseTo(LONG[0][0], 6)
  })
  test('de polígonos: recusa; dois shapefiles no mesmo ZIP: a linha de um deles', async () => {
    const aneis = [{ ring: square.coordinates[0], props: {} }]
    expect(await code(file('p.zip', await shapefileZip('p', aneis)))).toBe(
      'import.no-line-polygons',
    )
    const zip = await JSZip.loadAsync(await shapefileZip('p', aneis))
    const linhas = await JSZip.loadAsync(
      await shapefileZip('l', [{ ring: LONG, props: {} }], { type: 3 }),
    )
    for (const n of Object.keys(linhas.files)) zip.file(n, await linhas.file(n).async('nodebuffer'))
    const r = await read(file('d.zip', await zip.generateAsync({ type: 'nodebuffer' })))
    expect(r.line).toEqual(LONG)
  })
})

describe('linhas: vértices a mais', () => {
  const kx = metersPerDegLon(39.5)
  const wave = (n, amp, step = 4) =>
    Array.from({ length: n }, (_, i) => [
      -8 + (i * step) / kx,
      39.5 + (200 * Math.sin((i * step) / 300) + (i % 2 ? amp : -amp)) / M_PER_DEG_LAT,
    ])

  test('até ao limite fica como está', () => {
    const line = wave(MAX_LINE_VERTICES, 5)
    expect(pickLine([line])).toEqual({ line, discarded: 0, simplified: null })
  })

  test('acima, simplifica só o que diz: as pontas ficam e nenhum vértice se afasta mais', () => {
    const dense = wave(3000, 0.05)
    const { line, simplified } = pickLine([dense])
    expect(simplified).toEqual({ from: 3000, to: line.length, m: simplified.m })
    expect(simplified.m).toBeLessThanOrEqual(1)
    expect(line.length).toBeLessThanOrEqual(MAX_LINE_VERTICES)
    expect([line[0], line.at(-1)]).toEqual([dense[0], dense.at(-1)])
    const m = (l) => l.map(([x, y]) => [x * kx, y * M_PER_DEG_LAT])
    const kept = m(line)
    const worst = Math.max(...m(dense).map((p) => pointPolylineDistance(p, kept)))
    expect(worst).toBeLessThanOrEqual(simplified.m * 1.01)
  })

  test('com 1 m ainda entre os dois limites: passa; acima do que os modos aguentam: recusa', () => {
    const some = pickLine([wave(700, 5)])
    expect(some.line).toHaveLength(700)
    expect(some.simplified).toBeNull()
    expect(() => pickLine([wave(LINE_VERTICES_LIMIT + 200, 5)])).toThrow(
      expect.objectContaining({
        code: 'import.line-too-dense',
        params: { n: 1200, m: 1, left: 1200, max: LINE_VERTICES_LIMIT },
      }),
    )
  })
})

describe('linhas: o projecto grava-as como as desenhadas', () => {
  test('o eixo e o pé importados voltam iguais, e o lado por confirmar também', async () => {
    const { line } = await read(file('x.geojson', lineString([LONG[0], ...LONG, LONG[0]])))
    expect(normalizeCorridorConfig({ centreline: line }).centreline).toEqual(line)
    const face = { baseline: line, side: 'right', sideToConfirm: true }
    expect(normalizeFaceConfig(face)).toMatchObject(face)
    expect(normalizeFaceConfig({ ...face, baseline: null }).sideToConfirm).toBe(false)
    expect(normalizeFaceConfig({ baseline: line }).sideToConfirm).toBe(false)
  })
})

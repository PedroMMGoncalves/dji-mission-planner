/**
 * Um ZIP ou KMZ importa-se como os ficheiros soltos que traz (src/utils/archive.js): o
 * sistema de coordenadas de cada GeoJSON conta, lêem-se todos, e o que não se lê diz-se.
 */
import JSZip from 'jszip'
import proj4 from 'proj4'
import { DOMParser as XmlDomParser } from '@xmldom/xmldom'
import { describe, expect, it, vi } from 'vitest'
import { crsOfCode } from '../../src/utils/crs.js'
import { crsCodeFromGeojson } from '../../src/utils/geojsonFile.js'
import { parseAreaFile } from '../../src/utils/importArea.js'
import { parseLineFile } from '../../src/utils/importLine.js'
import { parseReferenceFile } from '../../src/utils/importReference.js'
import DICT from '../../src/i18n.jsx'

// o leitor de KML usa o DOMParser do browser
vi.stubGlobal('DOMParser', XmlDomParser)

const LON = -8.42
const LAT = 38.05
const quadrado = (lado = 0.003, lon = LON, lat = LAT) => [
  [lon, lat],
  [lon + lado, lat],
  [lon + lado, lat + lado],
  [lon, lat + lado],
  [lon, lat],
]
const kml = (...aneis) =>
  `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>${aneis
    .map(
      (r) =>
        `<Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>${r
          .map((c) => c.join(','))
          .join(' ')}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`,
    )
    .join('')}</Document></kml>`
const geojson = (geometry, name) =>
  JSON.stringify({
    type: 'FeatureCollection',
    ...(name && { crs: { type: 'name', properties: { name } } }),
    features: [{ type: 'Feature', properties: {}, geometry }],
  })
const em = (code, ring) => ring.map((c) => proj4(proj4.WGS84, crsOfCode(code).def, [...c]))
const zipDe = async (files) => {
  const zip = new JSZip()
  for (const [name, data] of Object.entries(files)) zip.file(name, data)
  return zip.generateAsync({ type: 'uint8array' })
}
const ficheiro = async (files, name = 'dados.zip') => new File([await zipDe(files)], name)
const solto = (text, name = 'dados.geojson') => new File([text], name)
const erro = (p) =>
  p.then(
    () => null,
    (e) => e,
  )
const perto = (a, b) =>
  a.forEach((c, i) => {
    expect(c[0]).toBeCloseTo(b[i][0], 6)
    expect(c[1]).toBeCloseTo(b[i][1], 6)
  })

describe('o sistema de um GeoJSON dentro de um ZIP', () => {
  for (const code of [4207, 4230, 4274, 3763, 20790, 27493]) {
    const anel = em(code, quadrado())
    const nome = `urn:ogc:def:crs:EPSG::${code}`
    const pol = geojson({ type: 'Polygon', coordinates: [anel] }, nome)
    const lin = geojson({ type: 'LineString', coordinates: anel.slice(0, 4) }, nome)
    it(`EPSG:${code}: a área, a linha e a referência ficam onde ficam as do ficheiro solto`, async () => {
      const area = await parseAreaFile(await ficheiro({ 'a.geojson': pol }))
      const so = await parseAreaFile(solto(pol))
      expect(area.needsCrs).toBeFalsy()
      perto(area.ring, so.ring)
      perto(area.ring, quadrado().slice(0, 4))
      expect(area.crs).toEqual(so.crs)
      const linha = await parseLineFile(await ficheiro({ 'a.geojson': lin }))
      expect(linha.needsCrs).toBeFalsy()
      perto(linha.lines[0], quadrado().slice(0, 4))
      const ref = await parseReferenceFile(await ficheiro({ 'a.geojson': pol }))
      expect(ref.needsCrs).toBeFalsy()
      perto(ref.shapes.lines[0], quadrado())
    })
  }

  it('um datum desconhecido em graus recusa-se, e um em metros pergunta', async () => {
    const graus = geojson({ type: 'Polygon', coordinates: [quadrado()] }, 'EPSG:4817')
    for (const ler of [parseAreaFile, parseLineFile, parseReferenceFile])
      expect((await erro(ler(await ficheiro({ 'a.geojson': graus })))).code).toBe(
        'import.crs-unknown-datum',
      )
    const metros = quadrado(500, 100000, 200000)
    const area = await parseAreaFile(
      await ficheiro({
        'a.geojson': geojson({ type: 'Polygon', coordinates: [metros] }, 'EPSG:9999'),
      }),
    )
    expect(area).toMatchObject({ needsCrs: true, crsHint: 'EPSG:9999' })
  })

  it('a versão do registo não se toma pelo código', () => {
    const code = (name) => crsCodeFromGeojson({ crs: { type: 'name', properties: { name } } })
    expect(code('urn:ogc:def:crs:EPSG:9.9:3763')).toBe(3763)
    expect(code('urn:ogc:def:crs:EPSG:6.18.3:3763')).toBe(3763)
    expect(code('urn:ogc:def:crs:EPSG::3763')).toBe(3763)
    expect(code('EPSG:3763')).toBe(3763)
    expect(code('http://www.opengis.net/def/crs/EPSG/0/3763')).toBe(3763)
    expect(code('urn:ogc:def:crs:OGC:1.3:CRS84')).toBe(4326)
  })
})

describe('tudo o que o ZIP traz', () => {
  const grande = quadrado(0.004)
  const pequeno = quadrado(0.002, LON + 0.01)
  const areas = (r) => r.parts.map((p) => p.ring[0])

  it('dois KML: os polígonos de ambos, como num só ficheiro com dois', async () => {
    const r = await parseAreaFile(await ficheiro({ 'a.kml': kml(pequeno), 'b.kml': kml(grande) }))
    const um = await parseAreaFile(solto(kml(pequeno, grande), 'x.kml'))
    expect(r.parts).toEqual(um.parts)
    expect(r.discardedParts).toBe(1)
    expect(r.skipped).toEqual([])
  })

  it('KML, GeoJSON e um KMZ lá dentro', async () => {
    const terceiro = quadrado(0.001, LON - 0.01)
    const r = await parseAreaFile(
      await ficheiro({
        'a.kml': kml(grande),
        'sub/b.geojson': geojson({ type: 'Polygon', coordinates: [pequeno] }),
        'c.kmz': await zipDe({ 'doc.kml': kml(terceiro) }),
      }),
    )
    expect(areas(r)).toEqual([grande[0], pequeno[0], terceiro[0]])
    const ref = await parseReferenceFile(
      await ficheiro({ 'a.kml': kml(grande), 'c.kmz': await zipDe({ 'doc.kml': kml(terceiro) }) }),
    )
    expect(ref.shapes.lines).toHaveLength(2)
  })

  it('o mesmo contorno em dois ficheiros é um só', async () => {
    const r = await parseAreaFile(await ficheiro({ 'a.kml': kml(grande), 'b.kml': kml(grande) }))
    expect(r.parts).toHaveLength(1)
  })

  it('a linha mais comprida é a de qualquer dos ficheiros', async () => {
    const linha = (n) =>
      geojson({
        type: 'LineString',
        coordinates: [
          [LON, LAT],
          [LON + n, LAT],
        ],
      })
    const r = await parseLineFile(
      await ficheiro({ 'a.geojson': linha(0.001), 'b.geojson': linha(0.005) }),
    )
    expect(r.lines).toHaveLength(2)
    expect(r.lines[0][1][0]).toBeCloseTo(LON + 0.005, 9)
  })

  it('o que não se lê diz-se', async () => {
    const files = { 'a.kml': kml(grande), 'b.gpkg': 'x', 'c.json': '{"versao":1}', 'leia.txt': 'x' }
    for (const ler of [parseAreaFile, parseReferenceFile])
      expect((await ler(await ficheiro(files))).skipped).toEqual(['b.gpkg', 'c.json'])
  })

  it('só com o que não se lê, a recusa diz quais', async () => {
    const e = await erro(parseAreaFile(await ficheiro({ 'b.gpkg': 'x' })))
    expect(e).toMatchObject({ code: 'import.zip-unread', params: { names: 'b.gpkg' } })
  })

  it('um KML em UTF-16', async () => {
    const texto = kml(grande)
    const bytes = new Uint8Array(2 + texto.length * 2)
    bytes.set([0xff, 0xfe])
    for (let i = 0; i < texto.length; i++) bytes[2 + i * 2] = texto.charCodeAt(i)
    expect((await parseAreaFile(await ficheiro({ 'a.kml': bytes }))).parts).toHaveLength(1)
  })
})

describe('os ZIP da própria aplicação', () => {
  const missao = () => zipDe({ 'wpmz/template.kml': '<kml/>', 'wpmz/waylines.wpml': '<kml/>' })

  it('os KML dos blocos entram e o mapa com tudo não os repete', async () => {
    const r = await parseAreaFile(
      await ficheiro({
        'base-1/m_bloco01.kml': kml(quadrado(0.002)),
        'base-1/m_bloco02.kml': kml(quadrado(0.002, LON + 0.01)),
        'mapa/m_mapa_20260101.kml': kml(quadrado(0.002), quadrado(0.03)),
      }),
    )
    expect(r.parts).toHaveLength(2)
    expect(r.skipped).toEqual(['mapa/m_mapa_20260101.kml'])
  })

  it('só com missões, a recusa diz que são missões', async () => {
    const files = { 'a.kmz': await missao(), 'b.kmz': await missao() }
    for (const ler of [parseAreaFile, parseLineFile, parseReferenceFile])
      expect(await erro(ler(await ficheiro(files)))).toMatchObject({
        code: 'import.zip-missions',
        params: { n: 2 },
      })
  })
})

describe('coordenadas que não são números', () => {
  const comPrimeiro = (c) =>
    geojson({ type: 'Polygon', coordinates: [[c, ...quadrado().slice(1, 4), c]] })

  it('escritas como texto lêem-se', async () => {
    const texto = comPrimeiro([String(LON), String(LAT)])
    for (const f of [solto(texto), await ficheiro({ 'a.geojson': texto })])
      expect((await parseAreaFile(f)).ring).toEqual(quadrado().slice(0, 4))
  })

  it('as que não são recusam o ficheiro, e não o vértice', async () => {
    for (const c of [['abc', LAT], [null, LAT], [LON]]) {
      const texto = comPrimeiro(c)
      for (const f of [solto(texto), await ficheiro({ 'a.geojson': texto })])
        expect((await erro(parseAreaFile(f)))?.code).toBe('import.bad-coordinates')
    }
  })
})

it('todos os códigos têm texto', () => {
  for (const k of ['zip-unread', 'zip-missions', 'zip-other-crs', 'bad-coordinates'])
    expect(DICT[`err.import.${k}`]?.pt).toBeTruthy()
  expect(DICT['imp.skipped']?.en).toBeTruthy()
})

/**
 * O sistema de coordenadas de um ficheiro (src/utils/crs.js e archive.js) contra pontos de
 * controlo calculados fora da aplicação: PROJ 9.5 com as grelhas NTv2 da DGT
 * (pt_dgt_DLx_ETRS89_geo.tif e pt_dgt_D73_ETRS89_geo.tif, exactas a 0,1 m), e no ED50 a
 * passagem EPSG:5040 (5 m) e a grelha do IGN espanhol (es_ign_SPED2ETV2.tif). Nada do que está aqui vem das definições que se testam.
 */
import JSZip from 'jszip'
import { describe, expect, test } from 'vitest'
import { CRS_OPTIONS, DATUMS, crsFromPrj, crsNote, crsOfCode } from '../../src/utils/crs.js'
import { parseAreaFile, reprojectRing } from '../../src/utils/importArea.js'
import { parseLineFile } from '../../src/utils/importLine.js'
import { parseReferenceFile } from '../../src/utils/importReference.js'
import { writeShapefile } from '../lib/shapefile.mjs'

/** [lon, lat] em ETRS89. */
const PONTOS = {
  Lisboa: [-9.1394, 38.7139],
  Porto: [-8.611, 41.1496],
  Faro: [-7.9304, 37.0194],
  Braganca: [-6.7567, 41.8061],
  Lousal: [-8.427, 38.035],
  CasteloBranco: [-7.4908, 39.823],
}
/** Os mesmos em cada sistema, pela mesma ordem (PROJ). */
const CONTROLO = {
  'EPSG:20790': [
    [112476.754, 194527.717],
    [159882.224, 464605.68],
    [218038.601, 5985.861],
    [314389.219, 538323.414],
    [174198.113, 118727.663],
    [254989.6, 317376.078],
  ],
  'EPSG:20791': [
    [-87523.246, -105472.283],
    [-40117.776, 164605.68],
    [18038.601, -294014.139],
    [114389.219, 238323.414],
    [-25801.887, -181272.337],
    [54989.6, 17376.078],
  ],
  'EPSG:27493': [
    [-87524.98, -105470.554],
    [-40113.665, 164604.636],
    [18034.327, -294013.271],
    [114389.267, 238320.415],
    [-25804.21, -181272.176],
    [54991.119, 17377.422],
  ],
  'EPSG:23029': [
    [488001.505, 4285249.875],
    [532762.868, 4555652.805],
    [595268.496, 4097768.796],
    [686476.371, 4630897.219],
    [550405.853, 4210064.388],
    [629282.257, 4409415.553],
  ],
  'EPSG:3763': [
    [-87522.381, -105471.313],
    [-40116.519, 164601.99],
    [18038.833, -294012.116],
    [114383.264, 238320.818],
    [-25800.983, -181271.594],
    [54990.751, 17378.332],
  ],
  'EPSG:25829': [
    [487880.647, 4285037.759],
    [532641.447, 4555437.212],
    [595146.152, 4097559.224],
    [686353.099, 4630680.648],
    [550284.154, 4209853.28],
    [629159.579, 4409201.781],
  ],
}
const metros = ([a, b], [c, d]) =>
  Math.hypot((a - c) * 111320 * Math.cos((b * Math.PI) / 180), (b - d) * 111132)

const HAYFORD = 'SPHEROID["International_1924",6378388.0,297.0]'
const GRAU = 'UNIT["Degree",0.0174532925199433]'
const geogcs = (nome, datum, elipsoide = HAYFORD, pm = 'PRIMEM["Greenwich",0.0]') =>
  `GEOGCS["${nome}",DATUM["${datum}",${elipsoide}],${pm},${GRAU}]`
const GRS80 = 'SPHEROID["GRS_1980",6378137.0,298.257222101]'
const tm = (nome, geo, [x0, y0, lon0, k, lat0], metodo = 'Transverse_Mercator', extra = '') =>
  `PROJCS["${nome}",${geo},PROJECTION["${metodo}"],PARAMETER["False_Easting",${x0}],PARAMETER["False_Northing",${y0}],PARAMETER["Central_Meridian",${lon0}],PARAMETER["Scale_Factor",${k}],PARAMETER["Latitude_Of_Origin",${lat0}],UNIT["Meter",1.0]${extra}]`
const LX = geogcs('GCS_Datum_Lisboa_Hayford', 'D_Datum_Lisboa_Hayford')
const D73 = geogcs('GCS_Datum_73', 'D_Datum_73')
const CM = -8.13190611111111
const L0 = 39.6666666666667

/** Os `.prj` como a ESRI, o QGIS (GDAL) e o PROJ (WKT 2) os escrevem. */
const PRJ = {
  'EPSG:20790': [
    tm('Lisboa_Hayford_Gauss_IGeoE', LX, [200000, 300000, CM, 1, L0]),
    tm('Lisboa_Hayford_Gauss_IGeoE', LX, [200000, 300000, CM, 1, L0], 'Gauss_Kruger'),
    // com o meridiano de Lisboa por origem
    tm(
      'Portuguese_National_Grid',
      geogcs(
        'GCS_Lisbon_Lisbon',
        'Lisbon_1937_(Lisbon)',
        HAYFORD,
        'PRIMEM["Lisbon",-9.13190611111111]',
      ),
      [200000, 300000, 1, 1, L0],
    ),
    'PROJCRS["Lisbon (Lisbon) / Portuguese National Grid",BASEGEOGCRS["Lisbon (Lisbon)",DATUM["Lisbon 1937 (Lisbon)",ELLIPSOID["International 1924",6378388,297,LENGTHUNIT["metre",1]]],PRIMEM["Lisbon",-9.13190611111111,ANGLEUNIT["degree",0.0174532925199433]],ID["EPSG",4803]],CONVERSION["Portuguese National Grid",METHOD["Transverse Mercator",ID["EPSG",9807]],PARAMETER["Latitude of natural origin",39.6666666666667,ANGLEUNIT["degree",0.0174532925199433]],PARAMETER["Longitude of natural origin",1,ANGLEUNIT["degree",0.0174532925199433]],PARAMETER["Scale factor at natural origin",1,SCALEUNIT["unity",1]],PARAMETER["False easting",200000,LENGTHUNIT["metre",1]],PARAMETER["False northing",300000,LENGTHUNIT["metre",1]]],CS[Cartesian,2],AXIS["easting (X)",east,ORDER[1],LENGTHUNIT["metre",1]],AXIS["northing (Y)",north,ORDER[2],LENGTHUNIT["metre",1]],ID["EPSG",20790]]',
  ],
  'EPSG:20791': [tm('Lisboa_Hayford_Gauss_IPCC', LX, [0, 0, CM, 1, L0])],
  'EPSG:27493': [
    tm('Datum_73_Hayford_Gauss_IPCC', D73, [180.598, -86.99, CM, 1, L0]),
    `\uFEFF${tm('Datum 73 / Modified Portuguese Grid', 'GEOGCS["Datum 73",DATUM["Datum_73",SPHEROID["International 1924",6378388,297,AUTHORITY["EPSG","7022"]],AUTHORITY["EPSG","6274"]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]', [180.598, -86.99, CM, 1, L0])}\n`,
  ],
  'EPSG:23029': [
    tm(
      'ED_1950_UTM_Zone_29N',
      geogcs('GCS_European_1950', 'D_European_1950'),
      [500000, 0, -9, 0.9996, 0],
    ),
  ],
  'EPSG:3763': [
    tm(
      'ETRS_1989_Portugal_TM06',
      geogcs('GCS_ETRS_1989', 'D_ETRS_1989', GRS80),
      [0, 0, -8.13310833333333, 1, 39.6682583333333],
    ),
  ],
  'EPSG:25829': [
    tm(
      'ETRS_1989_UTM_Zone_29N',
      geogcs('GCS_ETRS_1989', 'D_ETRS_1989', GRS80),
      [500000, 0, -9, 0.9996, 0],
    ),
  ],
}
/** Os do ED50 pela grelha do IGN espanhol, que cobre a península (PROJ, SPED2ETV2). */
const ED50_GRELHA = [
  [488004.853, 4285249.415],
  [532765.577, 4555650.96],
  [595271.418, 4097769.711],
  [686477.338, 4630895.598],
  [550408.703, 4210064.62],
  [629281.6, 4409414.996],
]
const EXACTIDAO = { 'EPSG:3763': 0.02, 'EPSG:25829': 0.02 }

describe('cada sistema da lista contra os pontos de controlo', () => {
  for (const [code, xy] of Object.entries(CONTROLO)) {
    const { def, datum } = CRS_OPTIONS.find((o) => o.code === code)
    const max = EXACTIDAO[code] ?? DATUMS[datum].errorM
    test(`${code}: a menos de ${max} m`, () => {
      const erros = reprojectRing(xy, def).map((p, i) => metros(Object.values(PONTOS)[i], p))
      expect(Math.max(...erros)).toBeLessThan(max)
    })
    test(`${code}: o .prj da ESRI, do QGIS e do PROJ dão o sistema da lista`, () => {
      for (const prj of PRJ[code]) {
        const { crs } = crsFromPrj(prj)
        expect(crs, prj).toMatchObject({ label: expect.stringContaining(code), def })
      }
    })
  }

  test('o ED50 contra a grelha espanhola: a menos do que o cartão diz', () => {
    const { def } = CRS_OPTIONS.find((o) => o.code === 'EPSG:23029')
    const erros = reprojectRing(ED50_GRELHA, def).map((p, i) => metros(Object.values(PONTOS)[i], p))
    expect(Math.max(...erros)).toBeLessThan(DATUMS.ed50.errorM)
    // e em média bem abaixo: os sete parâmetros da EPSG:1989 davam 8 m
    expect(erros.reduce((s, e) => s + e, 0) / erros.length).toBeLessThan(3)
  })

  test('a grelha militar do Datum 73 (sem código na lista) lê-se pelos seus parâmetros', () => {
    const { crs } = crsFromPrj(
      tm('Datum_73_Hayford_Gauss_IGeoE', D73, [200180.598, 299913.01, CM, 1, L0]),
    )
    expect(crs).toMatchObject({ label: null, datum: 'Datum 73', errorM: 3 })
    const xy = CONTROLO['EPSG:27493'].map(([x, y]) => [x + 200000, y + 300000])
    reprojectRing(xy, crs.def).forEach((p, i) =>
      expect(metros(Object.values(PONTOS)[i], p)).toBeLessThan(3),
    )
  })

  test('coordenadas em graus de um datum antigo também se deslocam', () => {
    const { crs } = crsFromPrj(LX)
    // Lousal em graus do Datum Lisboa (o ponto de controlo desprojectado)
    expect(
      metros(PONTOS.Lousal, reprojectRing([[-8.42578872, 38.03344631]], crs.def)[0]),
    ).toBeLessThan(6)
    expect(
      crsFromPrj(
        geogcs('GCS_WGS_1984', 'D_WGS_1984', 'SPHEROID["WGS_1984",6378137.0,298.257223563]'),
      ).crs.def,
    ).toBeNull()
  })
})

describe('um .prj que não se sabe converter', () => {
  test('um datum fora da lista diz-se, em vez de se ler sem deslocar', () => {
    const utm28 = [500000, 0, -15, 0.9996, 0]
    const madeira = tm(
      'Porto_Santo_1995_UTM_Zone_28N',
      geogcs('GCS_Porto_Santo_1995', 'D_Porto_Santo_1995'),
      utm28,
    )
    expect(crsFromPrj(madeira)).toEqual({
      unknown: 'Porto_Santo_1995_UTM_Zone_28N',
      degrees: false,
    })
    // o Datum Lisboa de 1890, no elipsóide de Bessel, não é o de 1937
    const bessel = 'SPHEROID["Bessel_1841",6377397.155,299.1528128]'
    expect(crsFromPrj(geogcs('GCS_Lisbon_1890', 'D_Lisbon_1890', bessel))).toMatchObject({
      degrees: true,
    })
    expect(crsFromPrj(geogcs('GCS_X', 'D_Datum_73', bessel)).unknown).toBe('GCS_X')
    // Lambert num datum com passagem: não se converte pela metade
    expect(crsFromPrj(tm('L', D73, [0, 0, 0, 1, 0], 'Lambert_Conformal_Conic')).unknown).toBe('L')
    expect(crsFromPrj('LOCAL_CS["obra"]').unknown).toBe('obra')
    // graus que não são graus (gons)
    const gons = LX.replace('0.0174532925199433', '0.01570796326794897')
    expect(crsFromPrj(gons).unknown).toBe('GCS_Datum_Lisboa_Hayford')
    expect(crsFromPrj(tm('t', D73, ['"x"', 0, 0, 1, 0])).unknown).toBe('t')
  })

  test('um texto que não é um sistema é como não haver .prj', () => {
    for (const s of ['', '???', 'PROJCS["a",', '"só texto"', '12']) expect(crsFromPrj(s)).toBeNull()
  })

  test('a passagem que o ficheiro traz usa-se, e diz-se que não se conhece a exactidão', () => {
    const proprio = tm(
      'Porto_Santo',
      'GEOGCS["PS",DATUM["Porto_Santo_1995",SPHEROID["International 1924",6378388,297],TOWGS84[-502.862,-247.438,312.724,0,0,0,0]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]',
      [500000, 0, -15, 0.9996, 0],
    )
    const { crs } = crsFromPrj(proprio)
    expect(crs).toMatchObject({ def: proprio, errorM: null })
    expect(crsNote(crs)).toEqual({ key: 'imp.crsOwn', vars: { name: 'Porto_Santo' } })
    // NAD83 e os outros do mesmo elipsóide do WGS84: poucos metros
    const nad = tm(
      'NAD',
      geogcs('GCS_NAD', 'D_North_American_1983', GRS80),
      [500000, 0, -81, 0.9996, 0],
    )
    expect(crsFromPrj(nad).crs.errorM).toBe(3)
    // outra projecção em ETRS89 é a do proj4
    const laea = `PROJCS["LAEA",${geogcs('E', 'D_ETRS_1989', GRS80)},PROJECTION["Lambert_Azimuthal_Equal_Area"],PARAMETER["False_Easting",4321000],PARAMETER["False_Northing",3210000],PARAMETER["Central_Meridian",10],PARAMETER["Latitude_Of_Origin",52],UNIT["Meter",1]]`
    expect(crsFromPrj(laea).crs).toMatchObject({ def: laea, errorM: 1 })
  })

  test('unidades que não são o metro', () => {
    const km = tm('ETRS km', geogcs('E', 'D_ETRS_1989', GRS80), [500, 0, -9, 0.9996, 0]).replace(
      'UNIT["Meter",1.0]]',
      'UNIT["Kilometer",1000.0]]',
    )
    const { crs } = crsFromPrj(km)
    const xy = CONTROLO['EPSG:25829'][4].map((v) => v / 1000)
    expect(metros(PONTOS.Lousal, reprojectRing([xy], crs.def)[0])).toBeLessThan(0.05)
  })
})

describe('o código EPSG de um GeoJSON', () => {
  test('graus de um datum antigo, um sistema da lista, e um que não se conhece', () => {
    expect(crsOfCode(4326).def).toBeNull()
    expect(crsOfCode(4258).def).toBeNull()
    expect(crsOfCode(4274).def).toContain('+proj=longlat')
    expect(crsOfCode(20790).label).toContain('Lisboa')
    expect(crsOfCode(2154)).toBeNull()
    expect(crsNote(crsOfCode(3763))).toBeNull()
    expect(crsNote(null)).toBeNull()
    expect(crsNote(crsOfCode(27493))).toEqual({
      key: 'imp.crs',
      vars: { name: 'Datum 73 / Hayford-Gauss (EPSG:27493)', m: 3 },
    })
  })
})

describe('o shapefile, por todos os sítios que o lêem', () => {
  const [X, Y] = CONTROLO['EPSG:20790'][4]
  const anel = [
    [X, Y],
    [X + 1000, Y],
    [X + 1000, Y + 600],
    [X, Y + 600],
    [X, Y],
  ]
  const prj = PRJ['EPSG:20790'][0]
  const zip = async (camadas) => {
    const z = new JSZip()
    for (const [nome, conteudo] of Object.entries(camadas)) z.file(nome, conteudo)
    const buf = await z.generateAsync({ type: 'arraybuffer' })
    return { name: 'a.zip', size: buf.byteLength, arrayBuffer: async () => buf }
  }
  const area = writeShapefile([{ ring: anel, props: { nome: 'a' } }]).shp
  const linha = writeShapefile([{ ring: anel.slice(0, 3), props: { nome: 'a' } }], ['nome'], {
    type: 3,
  }).shp

  test('área, linha e camada de referência em Lisboa Hayford-Gauss: a menos de 6 m, e não 201', async () => {
    const a = await parseAreaFile(await zip({ 'área.shp': area, 'ÁREA.PRJ': prj }))
    expect(Math.min(...a.ring.map((p) => metros(PONTOS.Lousal, p)))).toBeLessThan(6)
    expect(crsNote(a.crs).vars.m).toBe(6)
    const l = await parseLineFile(await zip({ 'l.shp': linha, 'l.prj': prj }))
    expect(metros(PONTOS.Lousal, l.lines[0][0])).toBeLessThan(6)
    expect(l.crs.datum).toBe('Datum Lisboa')
    const r = await parseReferenceFile(await zip({ 'r.shp': area, 'r.prj': prj }))
    expect(Math.min(...r.shapes.lines[0].map((p) => metros(PONTOS.Lousal, p)))).toBeLessThan(6)
    expect(r.crs.datum).toBe('Datum Lisboa')
  })

  test('sem .prj, ou com um que não se conhece, pergunta com as coordenadas do ficheiro', async () => {
    const sem = await parseAreaFile(await zip({ 'a.shp': area }))
    expect(sem).toMatchObject({ needsCrs: true, crsHint: null })
    expect(sem.ring[0][0]).toBeGreaterThan(1000)
    const ps = tm('PS_1995', geogcs('PS', 'D_Porto_Santo_1995'), [500000, 0, -15, 0.9996, 0])
    for (const ler of [parseAreaFile, parseReferenceFile])
      expect(await ler(await zip({ 'a.shp': area, 'a.prj': ps }))).toMatchObject({
        needsCrs: true,
        crsHint: 'PS_1995',
      })
    expect(await parseLineFile(await zip({ 'a.shp': linha, 'a.prj': ps }))).toMatchObject({
      needsCrs: true,
      crsHint: 'PS_1995',
    })
  })

  test('recusa com a razão', async () => {
    const erro = async (camadas) => {
      try {
        await parseAreaFile(await zip(camadas))
        return null
      } catch (e) {
        return e.code
      }
    }
    expect(await erro({ 'a.txt': 'x' })).toBe('import.zip-no-shapefile')
    expect(await erro({ '__MACOSX/a.shp': 'x' })).toBe('import.zip-no-shapefile')
    expect(await erro({ 'a.shp': 'x' })).toBe('import.shapefile-invalid')
    expect(await erro({ 'a.geojson': '{' })).toBe('import.geojson-invalid')
    expect(await erro({ 'a.shp': area, 'a.prj': geogcs('PS', 'D_Porto_Santo_1995') })).toBe(
      'import.crs-unknown-datum',
    )
    expect(await erro({ 'a.shp': area, 'a.prj': prj, 'b.shp': area })).toBe('import.zip-mixed-crs')
    const mau = { name: 'a.zip', arrayBuffer: async () => new ArrayBuffer(8) }
    await expect(parseAreaFile(mau)).rejects.toMatchObject({ code: 'import.zip-unreadable' })
  })

  test('várias camadas, cada uma no seu sistema, e um GeoJSON no ZIP', async () => {
    const [x, y] = CONTROLO['EPSG:3763'][4]
    const outra = writeShapefile([
      { ring: anel.map(([u, v]) => [(u - X) / 2 + x, (v - Y) / 2 + y]), props: { nome: 'b' } },
    ]).shp
    const r = await parseAreaFile(
      await zip({ 'a.shp': area, 'a.prj': prj, 'b.shp': outra, 'b.prj': PRJ['EPSG:3763'][0] }),
    )
    expect(r.parts).toHaveLength(2)
    for (const p of r.parts)
      expect(Math.min(...p.ring.map((q) => metros(PONTOS.Lousal, q)))).toBeLessThan(6)
    expect(r.crs.datum).toBe('Datum Lisboa')
    const g = {
      type: 'Polygon',
      coordinates: [
        [
          [-8, 38],
          [-8, 38.01],
          [-7.99, 38.01],
          [-8, 38],
        ],
      ],
    }
    expect((await parseAreaFile(await zip({ 'g.geojson': JSON.stringify(g) }))).ring).toHaveLength(
      3,
    )
  })
})

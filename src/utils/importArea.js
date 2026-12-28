import * as turf from '@turf/turf'
import JSZip from 'jszip'
import proj4 from 'proj4'
import shp from 'shpjs'
import { findAll, findFirst, parseXml, textOf } from './xml.js'
import { AppError } from './appError.js'
import {
  MAX_VERTICES,
  MAX_SPAN_DEG,
  SIMPLIFY_FIRST_DEG,
  SIMPLIFY_ROUNDS,
} from '../mission/limits/imports.js'

/**
 * Importação de áreas de levantamento a partir de ficheiros:
 *  - .kml, .kmz      → sempre WGS84 (o .kmz do Google Earth; uma missão WPML
 *                      lê-se com parseWpmlKmz)
 *  - .geojson/.json  → WGS84 por especificação; se as coordenadas parecerem
 *                      projetadas, o utilizador escolhe o CRS de origem
 *  - .zip (shapefile) → reprojetado automaticamente pelo shpjs via .prj
 *
 * Extrai o maior polígono do ficheiro e devolve o anel exterior aberto.
 */

/** CRS comuns em Portugal para GeoJSON/dados projetados sem .prj. */
export const CRS_OPTIONS = [
  {
    code: 'EPSG:3763',
    label: 'PT-TM06 / ETRS89 (EPSG:3763)',
    def: '+proj=tmerc +lat_0=39.6682583333333 +lon_0=-8.13310833333333 +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs',
  },
  {
    code: 'EPSG:25829',
    label: 'ETRS89 / UTM 29N (EPSG:25829)',
    def: '+proj=utm +zone=29 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs',
  },
  {
    code: 'EPSG:32629',
    label: 'WGS84 / UTM 29N (EPSG:32629)',
    def: '+proj=utm +zone=29 +datum=WGS84 +units=m +no_defs',
  },
  {
    code: 'EPSG:27493',
    label: 'Datum 73 / Hayford-Gauss (EPSG:27493)',
    def: '+proj=tmerc +lat_0=39.6666666666667 +lon_0=-8.13190611111111 +k=1 +x_0=180.598 +y_0=-86.99 +ellps=intl +towgs84=-223.237,110.193,36.649 +units=m +no_defs',
  },
  {
    code: 'EPSG:20790',
    label: 'Lisboa / Hayford-Gauss Militar (EPSG:20790)',
    // +lon_0=1 a leste do meridiano de Lisboa (−9,131 906°), como no registo
    // EPSG: com 1,065 417 (M3-T1) a área ou o MDT entravam 5,4–5,8 km a leste
    def: '+proj=tmerc +lat_0=39.6666666666667 +lon_0=1 +k=1 +x_0=200000 +y_0=300000 +ellps=intl +pm=lisbon +towgs84=-304.046,-60.576,103.64 +units=m +no_defs',
  },
]

/** Área planar (shoelace) — serve para comparar tamanhos em qualquer CRS. */
function planarArea(ring) {
  let s = 0
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i]
    const [x2, y2] = ring[(i + 1) % ring.length]
    s += x1 * y2 - x2 * y1
  }
  return Math.abs(s / 2)
}

function dropClosingVertex(ring) {
  if (ring.length > 1) {
    const [a, b] = [ring[0], ring[ring.length - 1]]
    if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) {
      return ring.slice(0, -1)
    }
  }
  return ring
}

/**
 * Recolhe todos os polígonos de um GeoJSON qualquer, cada um com o anel
 * exterior e os anéis interiores (buracos), tal como estão no ficheiro.
 */
function collectPolygons(geojson, out = []) {
  if (!geojson) return out
  if (Array.isArray(geojson)) {
    geojson.forEach((g) => collectPolygons(g, out))
    return out
  }
  const push = (coords) => {
    if (coords?.[0]?.length >= 4) {
      out.push({ ring: coords[0], holes: coords.slice(1).filter((h) => h?.length >= 4) })
    }
  }
  switch (geojson.type) {
    case 'FeatureCollection':
      geojson.features?.forEach((f) => collectPolygons(f, out))
      break
    case 'Feature':
      collectPolygons(geojson.geometry, out)
      break
    case 'Polygon':
      push(geojson.coordinates)
      break
    case 'MultiPolygon':
      geojson.coordinates?.forEach(push)
      break
    case 'GeometryCollection':
      geojson.geometries?.forEach((g) => collectPolygons(g, out))
      break
    default:
      break
  }
  return out
}

const cleanRing = (r) => dropClosingVertex(r.map((c) => [c[0], c[1]]))

/** O anel `hole` está dentro de `ring` (fronteira incluída)? */
function holeWithin(hole, ring) {
  try {
    const close = (r) => [...r, r[0]].map(([lon, lat]) => [lon, lat])
    return turf.booleanWithin(turf.polygon([close(hole)]), turf.polygon([close(ring)]))
  } catch {
    return false
  }
}

/** Polígonos em bruto → partes limpas ({ring, holes}), por ordem decrescente de área. */
function toParts(polys) {
  return polys
    .map((p) => {
      const ring = cleanRing(p.ring)
      // um «buraco» fora do anel exterior não é um buraco (sairia como um
      // polígono inválido): fica de fora
      const holes = (p.holes ?? [])
        .map(cleanRing)
        .filter((h) => h.length >= 3 && ring.length >= 3 && holeWithin(h, ring))
      return { ring, holes }
    })
    .filter((p) => p.ring.length >= 3)
    .sort((a, b) => planarArea(b.ring) - planarArea(a.ring))
}

/**
 * Coordenadas projectadas? Duas pistas, qualquer uma basta: valores fora
 * de [-180, 180] x [-90, 90], ou uma extensão acima de 2 graus em qualquer
 * eixo — nenhum levantamento mede 220 km, mas um polígono em metros locais
 * (0..5000) cabia no teste de magnitude e caía no golfo da Guiné como se
 * fosse WGS84.
 */
export function looksProjected(ring) {
  if (!Array.isArray(ring) || ring.length === 0) return false
  if (ring.some(([x, y]) => Math.abs(x) > 180 || Math.abs(y) > 90)) return true
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const [x, y] of ring) {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  return maxX - minX > MAX_SPAN_DEG || maxY - minY > MAX_SPAN_DEG
}

/**
 * Membro `crs` (GeoJSON 2008) → código EPSG, ou null. A RFC 7946 aboliu o
 * membro, mas o QGIS e outros continuam a escreve-lo, e é a única pista
 * fiável sobre dados projectados.
 */
export function crsCodeFromGeojson(geojson) {
  const name = geojson?.crs?.properties?.name
  if (typeof name !== 'string') return null
  if (/CRS84/i.test(name)) return 4326
  const m = name.match(/EPSG:{1,2}(\d+)/i)
  return m ? Number(m[1]) : null
}

/** Partes de um ficheiro projectado → WGS84 com a definição dada. */
export function reprojectParts(parts, projDef) {
  return parts.map((p) => ({
    ring: reprojectRing(p.ring, projDef),
    holes: p.holes.map((h) => reprojectRing(h, projDef)),
  }))
}

/** Reprojeta um anel de um CRS (proj string) para WGS84. */
export function reprojectRing(ring, projDef) {
  return ring.map(([x, y]) => proj4(projDef, proj4.WGS84, [x, y]))
}

/** Reduz anéis muito densos para manter a edição e o planeamento fluidos. */
export function simplifyRingIfNeeded(ring) {
  if (ring.length <= MAX_VERTICES) return ring
  let tolerance = SIMPLIFY_FIRST_DEG // ~1 m
  let current = ring
  for (let i = 0; i < SIMPLIFY_ROUNDS && current.length > MAX_VERTICES; i++) {
    const poly = turf.polygon([[...ring, ring[0]]])
    const simplified = turf.simplify(poly, { tolerance, highQuality: true })
    current = simplified.geometry.coordinates[0].slice(0, -1)
    tolerance *= 2
  }
  return current
}

/**
 * Os pontos [lon, lat] do primeiro <coordinates> de um elemento KML. Um
 * espaço à volta das vírgulas («-8.1, 39.5, 0») não separa pontos: a
 * latitude em falta lia-se como zero.
 * @returns {number[][]}
 */
export function kmlCoordinates(node) {
  return textOf(findFirst(node, 'coordinates'))
    .replace(/\s*,\s*/g, ',')
    .split(/\s+/)
    .map((triple) => triple.split(',').map((v) => (v === '' ? NaN : Number(v))))
    .filter((c) => c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]))
    .map((c) => [c[0], c[1]])
}

/**
 * Anéis exteriores de todos os `<Polygon>` de um KML.
 *
 * Procura pelo NOME LOCAL das tags (ver xml.js): um `<kml:Polygon>` de um
 * ficheiro com prefixo de namespace conta como qualquer outro. Dentro de cada
 * polígono prefere-se explicitamente o `<outerBoundaryIs>`; só quando ele não
 * existe é que se cai no primeiro `<coordinates>` encontrado — assim um
 * polígono cujo anel interior venha primeiro no documento não é confundido
 * com o exterior.
 */
function parseKml(text) {
  const doc = parseXml(text, 'KML inválido', 'import.kml-invalid')
  const polys = []
  const ringOf = (node) => {
    const ring = kmlCoordinates(node)
    return ring.length >= 4 ? ring : null
  }
  for (const poly of findAll(doc.documentElement, 'Polygon')) {
    const outer = findFirst(poly, 'outerBoundaryIs')
    const ring = ringOf(outer ?? poly)
    if (!ring) continue
    const holes = findAll(poly, 'innerBoundaryIs').map(ringOf).filter(Boolean)
    polys.push({ ring, holes })
  }
  // linhas sem polígonos: o ficheiro é um eixo (M3-U18), e a mensagem di-lo
  return Object.assign(polys, {
    lines: findAll(doc.documentElement, 'LineString').length,
    points: findAll(doc.documentElement, 'Point').length,
  })
}

/** As geometrias simples de um GeoJSON, ou de vários (um ZIP com mais de um shapefile). */
export function geometriesOf(geojson) {
  const geoms = []
  const walk = (g) => {
    if (!g || typeof g !== 'object') return
    if (Array.isArray(g)) g.forEach(walk)
    else if (g.type === 'FeatureCollection') (g.features ?? []).forEach(walk)
    else if (g.type === 'Feature') walk(g.geometry)
    else if (g.type === 'GeometryCollection') (g.geometries ?? []).forEach(walk)
    else geoms.push(g)
  }
  walk(geojson)
  return geoms
}

/** As linhas e os pontos de um GeoJSON, que uma área não usa: dizem-se nas mensagens. */
function countOthers(geojson) {
  const types = geometriesOf(geojson).map((g) => g.type)
  const count = (kind) => types.filter((x) => x === kind || x === `Multi${kind}`).length
  return { lines: count('LineString'), points: count('Point') }
}

/** O texto de um .geojson, lido; ou o erro para o ecrã. */
export function parseGeojson(text) {
  try {
    return JSON.parse(text)
  } catch {
    throw new AppError('import.geojson-invalid', {})
  }
}

/** O KML principal de um KMZ (doc.kml, senão o primeiro); uma missão WPML não é uma linha. */
export async function kmlOfKmz(file) {
  let zip
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer())
  } catch {
    throw new AppError('wpml.unreadable', {})
  }
  const files = Object.values(zip.files).filter((f) => !f.dir)
  if (files.some((f) => /(^|\/)(waylines\.wpml|template\.kml)$/i.test(f.name)))
    throw new AppError('import.line-mission', {})
  const kmls = files.filter((f) => /\.kml$/i.test(f.name))
  const main = kmls.find((f) => /^doc\.kml$/i.test(f.name)) ?? kmls[0]
  if (!main) throw new AppError('import.kmz-no-kml', {})
  return main.async('string')
}

/**
 * O shapefile de um .zip, em GeoJSON (o shpjs aplica o .prj, quando o ZIP o tem). O que o
 * shpjs diz de um ficheiro estragado («but-unzip~2») não se percebe: diz-se o que fazer.
 * @param {File} file
 * @returns {Promise<any>}
 */
export async function shapefileOfZip(file) {
  const buffer = await file.arrayBuffer()
  try {
    return await shp(buffer)
  } catch {
    throw new AppError('import.bad-shapefile', {})
  }
}

/**
 * Lê um ficheiro de área. Devolve sempre `parts` (todos os polígonos do
 * ficheiro, cada um com anel exterior e buracos, por ordem decrescente de
 * área) e o maior deles como `ring` + `holes`:
 *  { ring, holes, parts }         → pronto a usar (WGS84)
 *  discardedParts                 → polígonos a mais no ficheiro: usa-se o
 *                                   maior; quem chama avisa e pode usar todos
 *                                   como células (parts)
 *  { ..., needsCrs: true }        → coordenadas projectadas sem CRS conhecido;
 *                                   escolher CRS e chamar reprojectParts
 *  crsCode                        → CRS lido do ficheiro e já aplicado
 *  lines, points                  → as outras geometrias, que não se usam
 * Lança Error com mensagem legível em caso de falha.
 * @returns {Promise<any>}
 */
export async function parseAreaFile(file) {
  const name = file.name.toLowerCase()
  const finish = (parts, what, extra, { lines, points }) => {
    if (parts.length === 0)
      throw new AppError(lines > 0 ? 'import.no-polygon-lines' : 'import.no-polygon', {
        what,
        n: lines,
        points,
      })
    const [main] = parts
    return {
      ring: main.ring,
      holes: main.holes,
      parts,
      discardedParts: parts.length - 1,
      lines,
      points,
      ...extra,
    }
  }

  if (name.endsWith('.zip')) {
    const geojson = await shapefileOfZip(file)
    const parts = toParts(collectPolygons(geojson))
    return finish(
      parts,
      'shapefile',
      looksProjected(parts[0]?.ring) ? { needsCrs: true } : {},
      countOthers(geojson),
    )
  }

  if (name.endsWith('.kml') || name.endsWith('.kmz')) {
    const kmz = name.endsWith('.kmz')
    const polys = parseKml(kmz ? await kmlOfKmz(file) : await file.text())
    return finish(toParts(polys), kmz ? 'KMZ' : 'KML', {}, polys)
  }

  if (name.endsWith('.geojson') || name.endsWith('.json')) {
    const geojson = parseGeojson(await file.text())
    let parts = toParts(collectPolygons(geojson))
    const others = countOthers(geojson)
    if (parts.length === 0) return finish(parts, 'GeoJSON', {}, others)
    // CRS declarado no ficheiro: aplica-se se for conhecido; WGS84 nao muda nada
    const code = crsCodeFromGeojson(geojson)
    if (code && code !== 4326) {
      const option = CRS_OPTIONS.find((o) => o.code === `EPSG:${code}`)
      if (option)
        return finish(
          reprojectParts(parts, option.def),
          'GeoJSON',
          { crsCode: option.code },
          others,
        )
      return finish(parts, 'GeoJSON', { needsCrs: true, crsHint: `EPSG:${code}` }, others)
    }
    return finish(parts, 'GeoJSON', looksProjected(parts[0].ring) ? { needsCrs: true } : {}, others)
  }

  throw new AppError('import.unsupported-format', {})
}

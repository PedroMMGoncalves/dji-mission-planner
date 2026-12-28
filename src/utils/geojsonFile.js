/**
 * Um GeoJSON lido de um ficheiro, solto ou dentro de um ZIP: o texto, os números das
 * coordenadas e o sistema que declara. As regras são as mesmas nos dois casos: dentro de
 * um ZIP o membro `crs` não se lia, e uma área em Datum Lisboa caía 203 m ao lado.
 */
import { AppError } from './appError.js'
import { crsOfCode } from './crs.js'

/** Um texto que é um número («-8.42») passa a sê-lo; o resto fica como está. */
const numeric = (v) =>
  typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v

const isPosition = (c) => Array.isArray(c) && !Array.isArray(c[0])

/** As coordenadas de uma geometria, cada posição por `f`, seja qual for o encaixe. */
export function mapPositions(coordinates, f) {
  if (!Array.isArray(coordinates)) return coordinates
  return isPosition(coordinates) ? f(coordinates) : coordinates.map((c) => mapPositions(c, f))
}

/** O mesmo GeoJSON, com `f` em cada posição de todas as geometrias. */
export function mapGeojson(g, f) {
  if (!g || typeof g !== 'object') return g
  if (Array.isArray(g)) return g.map((x) => mapGeojson(x, f))
  if (g.type === 'FeatureCollection')
    return { ...g, features: Array.isArray(g.features) ? mapGeojson(g.features, f) : [] }
  if (g.type === 'Feature') return { ...g, geometry: mapGeojson(g.geometry, f) }
  if (g.type === 'GeometryCollection')
    return { ...g, geometries: Array.isArray(g.geometries) ? mapGeojson(g.geometries, f) : [] }
  return 'coordinates' in g ? { ...g, coordinates: mapPositions(g.coordinates, f) } : g
}

/** O texto de um .geojson, lido; ou o erro para o ecrã. */
export function parseGeojson(text) {
  let read
  try {
    read = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new AppError('import.geojson-invalid', {})
  }
  return mapGeojson(read, (c) => c.map(numeric))
}

/** As geometrias simples de um GeoJSON, ou de vários (um ZIP com mais de um ficheiro). */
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

/** Todas as coordenadas cabem em graus? */
export function fitsDegrees(geojson) {
  let fits = true
  for (const g of geometriesOf(geojson))
    mapPositions(g.coordinates, (c) => {
      if (Math.abs(c[0]) > 180 || Math.abs(c[1]) > 90) fits = false
      return c
    })
  return fits
}

/** O nome do sistema declarado, nas formas do GeoJSON de 2008; null sem ele. */
function crsName(geojson) {
  const crs = geojson?.crs
  if (!crs || typeof crs !== 'object') return null
  const { name, href, code } = crs.properties ?? {}
  if (crs.type === 'EPSG' && code != null) return `EPSG:${code}`
  const said = name ?? href
  return typeof said === 'string' && said.trim() ? said.trim() : null
}

/**
 * Membro `crs` (GeoJSON 2008) → código EPSG, ou null. A RFC 7946 aboliu o
 * membro, mas o QGIS e outros continuam a escreve-lo, e é a única pista
 * fiável sobre dados projectados. O URN pode levar a versão do registo antes do
 * código (`EPSG:9.9:3763`), e um endereço também (`/EPSG/0/3763`).
 */
export function crsCodeFromGeojson(geojson) {
  const name = crsName(geojson)
  if (name === null) return null
  if (/CRS84/i.test(name) || /^(GCS_)?WGS[ _]?(19)?84$/i.test(name)) return 4326
  if (/^(GCS_)?ETRS[ _]?(19)?89$/i.test(name)) return 4258
  const m =
    name.match(/EPSG:[\d.]+:(\d+)/i) ??
    name.match(/EPSG::?(\d+)/i) ??
    name.match(/EPSG\/(?:[\d.]+\/)?(\d+)/i)
  return m ? Number(m[1]) : null
}

/**
 * O sistema que um GeoJSON declara.
 * @returns {{crs: import('./crs.js').FileCrs|null, unknown: string|null}} `unknown`: o nome de
 *   um que a aplicação não sabe converter; os dois a null: não declara nenhum
 */
export function geojsonCrs(geojson) {
  const code = crsCodeFromGeojson(geojson)
  const crs = code ? crsOfCode(code) : null
  return { crs, unknown: crs ? null : code ? `EPSG:${code}` : crsName(geojson) }
}

/**
 * Em graus de um sistema que não se sabe converter não há o que perguntar: lido como WGS84,
 * o ficheiro podia cair centenas de metros ao lado.
 */
export function refuseUnknownDegrees(unknown, geojson) {
  if (unknown && fitsDegrees(geojson))
    throw new AppError('import.crs-unknown-datum', { crs: unknown })
}

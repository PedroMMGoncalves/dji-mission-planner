import JSZip from 'jszip'
import shp from 'shpjs'
import { finishDraft } from '../mission/draft.js'
import { AppError } from './appError.js'
import { simplifyPolyline } from './corridor.js'
import {
  CRS_OPTIONS,
  crsCodeFromGeojson,
  geometriesOf,
  kmlCoordinates,
  looksProjected,
  parseGeojson,
  reprojectRing,
} from './importArea.js'
import { M_PER_DEG_LAT, metersPerDegLonSafe } from './units.js'
import { findAll, parseXml, textOf } from './xml.js'

/**
 * Importação de uma linha (#170), o eixo do corredor ou o pé da face, dos
 * mesmos ficheiros da área (importArea.js) e com as mesmas regras de
 * coordenadas:
 *  - .kml, .kmz      → LineString (também dentro de MultiGeometry) e gx:Track
 *  - .geojson/.json  → LineString, MultiLineString, GeometryCollection
 *  - .zip (shapefile) → linhas, reprojectadas pelo .prj quando existe
 *
 * A altitude do ficheiro ignora-se. Com várias linhas usa-se a mais comprida,
 * e quem chama diz quantas ficaram de fora: juntá-las seria inventar um
 * traçado. Um ficheiro só com polígonos ou pontos recusa-se com a razão.
 */

/** Acima disto a linha simplifica-se, como o contorno da área. */
export const MAX_LINE_VERTICES = 400
/**
 * O que os modos ainda aguentam: o plano do corredor cresce com o quadrado
 * dos vértices e recalcula-se a cada campo escrito (2 s com 1000, meio
 * minuto com 5000, num corredor de 400 m a 50 m de altura).
 */
export const LINE_VERTICES_LIMIT = 1000
/** Tolerâncias da simplificação (m): a primeira que chegue; a última é o tecto. */
const TOLERANCES_M = [0.25, 0.5, 1]

/** A linha em metros locais, cada ponto com o índice do vértice de onde veio. */
function toMetres(line) {
  const kx = metersPerDegLonSafe(line.reduce((s, p) => s + p[1], 0) / line.length)
  return line.map(([lon, lat], i) => [lon * kx, lat * M_PER_DEG_LAT, i])
}

const lengthOf = (pts) =>
  pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0)

/** Só os pares [x, y] com dois números: a altitude e os vértices sem coordenadas saem. */
const cleanLine = (coords) =>
  (Array.isArray(coords) ? coords : [])
    .filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]))
    .map((c) => [c[0], c[1]])

/** O que há num GeoJSON: as linhas, e quantos polígonos e pontos. */
function contentsOfGeojson(geojson) {
  const out = { lines: [], polygons: 0, points: 0 }
  for (const g of geometriesOf(geojson)) {
    if (g.type === 'LineString') out.lines.push(g.coordinates)
    else if (g.type === 'MultiLineString') for (const l of g.coordinates ?? []) out.lines.push(l)
    else if (g.type === 'Polygon' || g.type === 'MultiPolygon') out.polygons += 1
    else if (g.type === 'Point' || g.type === 'MultiPoint') out.points += 1
  }
  return out
}

/** O mesmo num KML; um gx:Track é um percurso gravado: «lon lat alt» em cada gx:coord. */
function contentsOfKml(text) {
  const root = parseXml(text, 'KML inválido', 'import.kml-invalid').documentElement
  return {
    lines: [
      ...findAll(root, 'LineString').map(kmlCoordinates),
      ...findAll(root, 'Track').map((track) =>
        findAll(track, 'coord').map((c) => textOf(c).split(/\s+/).map(Number)),
      ),
    ],
    polygons: findAll(root, 'Polygon').length,
    points: findAll(root, 'Point').length,
  }
}

/** O KML principal de um KMZ (doc.kml, senão o primeiro); uma missão WPML não é uma linha. */
async function kmlOfKmz(file) {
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

/** Linhas com dois pontos distintos, a mais comprida primeiro; sem nenhuma, a razão. */
function usableLines({ lines, polygons, points }, what) {
  const usable = lines
    .map(cleanLine)
    .filter((l) => l.some((p) => p[0] !== l[0][0] || p[1] !== l[0][1]))
    .map((line) => ({
      line,
      length: lengthOf(looksProjected(line) ? line : toMetres(line)),
    }))
    .sort((a, b) => b.length - a.length)
    .map((l) => l.line)
  if (usable.length) return usable
  if (lines.length) throw new AppError('import.line-too-short', { what })
  if (polygons) throw new AppError('import.no-line-polygons', { what, n: polygons })
  if (points) throw new AppError('import.no-line-points', { what, n: points })
  throw new AppError('import.no-line', { what })
}

/**
 * As linhas de um ficheiro, a mais comprida primeiro:
 *  { lines }                     → em WGS84, para pickLine
 *  { lines, needsCrs, crsHint }  → projectadas sem sistema conhecido: escolher
 *                                  um de CRS_OPTIONS e passá-lo a pickLine
 * Lança AppError com a razão quando não há linha que sirva.
 * @returns {Promise<{lines: number[][][], needsCrs?: boolean, crsHint?: string}>}
 */
export async function parseLineFile(file) {
  const name = file.name.toLowerCase()
  let lines
  let code = null
  if (name.endsWith('.zip')) {
    lines = usableLines(contentsOfGeojson(await shp(await file.arrayBuffer())), 'shapefile')
  } else if (name.endsWith('.kml')) {
    lines = usableLines(contentsOfKml(await file.text()), 'KML')
  } else if (name.endsWith('.kmz')) {
    lines = usableLines(contentsOfKml(await kmlOfKmz(file)), 'KMZ')
  } else if (name.endsWith('.geojson') || name.endsWith('.json')) {
    const geojson = parseGeojson(await file.text())
    lines = usableLines(contentsOfGeojson(geojson), 'GeoJSON')
    code = crsCodeFromGeojson(geojson)
  } else {
    throw new AppError('import.line-format', {})
  }
  if (code && code !== 4326) {
    const crs = CRS_OPTIONS.find((o) => o.code === `EPSG:${code}`)
    return crs
      ? { lines: lines.map((l) => reprojectRing(l, crs.def)) }
      : { lines, needsCrs: true, crsHint: `EPSG:${code}` }
  }
  return looksProjected(lines[0]) ? { lines, needsCrs: true } : { lines }
}

/**
 * A linha a usar, tal como a de um desenho concluído (finishDraft tira os
 * vértices repetidos), e o que o operador tem de saber: quantas linhas
 * ficaram de fora (`discarded`) e, se tinha vértices a mais, a simplificação
 * (`simplified`: quantos havia, quantos ficaram e o desvio máximo em metros).
 * @param {number[][][]} lines a mais comprida primeiro (parseLineFile)
 * @param {string|null} [projDef] o sistema de origem, quando falta converter
 * @returns {{line: number[][], discarded: number,
 *   simplified: {from: number, to: number, m: number}|null}}
 */
export function pickLine(lines, projDef = null) {
  let raw
  try {
    raw = projDef ? reprojectRing(lines[0], projDef) : lines[0]
  } catch {
    throw new AppError('import.crs-failed', {})
  }
  if (raw.some((p) => !p.every(Number.isFinite)) || looksProjected(raw))
    throw new AppError('import.crs-failed', {})
  const { ok, clean } = finishDraft(raw, 2)
  if (!ok) throw new AppError('import.line-too-short', {})
  const discarded = lines.length - 1
  if (clean.length <= MAX_LINE_VERTICES) return { line: clean, discarded, simplified: null }
  const metres = toMetres(clean)
  let kept = metres
  let m = 0
  for (const tolerance of TOLERANCES_M) {
    m = tolerance
    kept = simplifyPolyline(metres, tolerance)
    if (kept.length <= MAX_LINE_VERTICES) break
  }
  if (kept.length > LINE_VERTICES_LIMIT)
    throw new AppError('import.line-too-dense', {
      n: clean.length,
      m,
      left: kept.length,
      max: LINE_VERTICES_LIMIT,
    })
  const line = kept.map((p) => clean[p[2]])
  // nada saiu dentro da tolerância: não há simplificação a dizer
  const same = line.length === clean.length
  return { line, discarded, simplified: same ? null : { from: clean.length, to: line.length, m } }
}

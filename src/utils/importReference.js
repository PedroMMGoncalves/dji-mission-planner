/**
 * Leitura de uma camada de referência (#280): os mesmos formatos e sistemas de
 * coordenadas da área (importArea.js), com tudo o que o ficheiro tem: contornos,
 * linhas, percursos de GPS (`gx:Track`) e pontos. Nada se simplifica nem se escolhe.
 */
import { REFERENCE_FILE_MB } from '../mission/limits/imports.js'
import { AppError } from './appError.js'
import { readArchive } from './archive.js'
import { CRS_OPTIONS } from './crs.js'
import { fileKind } from './fileKind.js'
import { geojsonCrs, geometriesOf, parseGeojson, refuseUnknownDegrees } from './geojsonFile.js'
import { kmlCoordinates, reprojectRing } from './importArea.js'
import { findAll, parseXml, textOf } from './xml.js'

/** @typedef {import('../mission/referenceLayer.js').ReferenceShapes} ReferenceShapes */

const finite = (p) => Number.isFinite(p[0]) && Number.isFinite(p[1])

/** Só as linhas com dois vértices ou mais, e as coordenadas que são números. */
function clean({ lines, points }) {
  return {
    lines: lines
      .map((line) => line.map((c) => [c[0], c[1]]).filter(finite))
      .filter((line) => line.length >= 2),
    points: points.map((c) => [c[0], c[1]]).filter(finite),
  }
}

function shapesOfKml(text) {
  const root = parseXml(text, 'KML inválido', 'import.kml-invalid').documentElement
  const track = (node) =>
    findAll(node, 'coord').map((c) =>
      textOf(c)
        .split(/\s+/)
        .map((v) => (v === '' ? NaN : Number(v))),
    )
  return clean({
    lines: [
      ...findAll(root, 'LinearRing').map(kmlCoordinates),
      ...findAll(root, 'LineString').map(kmlCoordinates),
      ...findAll(root, 'Track').map(track),
    ],
    points: findAll(root, 'Point').flatMap(kmlCoordinates),
  })
}

function shapesOfGeojson(geojson) {
  const lines = []
  const points = []
  for (const { type, coordinates: c } of geometriesOf(geojson)) {
    if (!Array.isArray(c)) continue
    if (type === 'Polygon' || type === 'MultiLineString') lines.push(...c)
    else if (type === 'MultiPolygon') lines.push(...c.flat())
    else if (type === 'LineString') lines.push(c)
    else if (type === 'MultiPoint') points.push(...c)
    else if (type === 'Point') points.push(c)
  }
  return clean({ lines, points })
}

/**
 * Coordenadas que não cabem em graus. Ao contrário da área, uma extensão grande não
 * basta: uma rede de estradas ou a linha de costa têm-na em graus.
 */
const notDegrees = ({ lines, points }) =>
  [...lines, points].some((path) => path.some(([x, y]) => Math.abs(x) > 180 || Math.abs(y) > 90))

/** Em WGS84, do sistema escolhido; ou o erro para o ecrã, se as coordenadas não cabem nele. */
export const reprojectShapes = (shapes, code) =>
  convertShapes(shapes, CRS_OPTIONS.find((c) => c.code === code)?.def)

function convertShapes({ lines, points }, def) {
  let out
  try {
    out = {
      lines: lines.map((line) => reprojectRing(line, def)),
      points: reprojectRing(points, def),
    }
  } catch {
    throw new AppError('import.crs-failed', {})
  }
  if (notDegrees(out) || ![...out.lines, out.points].every((path) => path.every(finite)))
    throw new AppError('import.crs-failed', {})
  return out
}

/**
 * @param {File} file
 * @returns {Promise<{shapes: ReferenceShapes, needsCrs?: boolean, crsHint?: string|null,
 *   crs?: import('./crs.js').FileCrs|null, skipped?: string[]}>} `crs`: o sistema do ficheiro,
 *   já aplicado; `skipped`: os ficheiros de um ZIP que não se leram;
 *   `needsCrs`: coordenadas projectadas, sem se saber em que sistema
 */
export async function parseReferenceFile(file) {
  if (file.size > REFERENCE_FILE_MB * 1024 * 1024)
    throw new AppError('import.reference-size', {
      mb: Math.ceil(file.size / 1024 / 1024),
      max: REFERENCE_FILE_MB,
    })
  const full = (shapes) => {
    if (!shapes.lines.length && !shapes.points.length)
      throw new AppError('import.reference-empty', {})
    return shapes
  }
  const kind = await fileKind(file)
  if (kind === 'kml') return { shapes: full(shapesOfKml(await file.text())) }
  if (!kind) throw new AppError('import.line-format', {})

  if (kind === 'zip' || kind === 'kmz') {
    const { kmls, geojson, crs, needsCrs, crsHint, skipped } = await readArchive(file, {
      kmz: kind === 'kmz',
      trustDegrees: true,
    })
    const read = [...kmls.map(shapesOfKml), shapesOfGeojson(geojson)]
    const shapes = full({
      lines: read.flatMap((r) => r.lines),
      points: read.flatMap((r) => r.points),
    })
    return needsCrs || notDegrees(shapes)
      ? { shapes, needsCrs: true, crsHint, skipped }
      : { shapes, crs, skipped }
  }
  const geojson = parseGeojson(await file.text())
  const shapes = full(shapesOfGeojson(geojson))
  const { crs: known, unknown } = geojsonCrs(geojson)
  refuseUnknownDegrees(unknown, geojson)
  // um sistema em metros com coordenadas que cabem em graus: o membro `crs` enganou-se
  if (known?.def && (notDegrees(shapes) || /longlat/.test(known.def)))
    return { shapes: convertShapes(shapes, known.def), crs: known }
  if (!notDegrees(shapes)) return { shapes }
  return { shapes, needsCrs: true, crsHint: unknown }
}

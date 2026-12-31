/**
 * O que um ZIP ou um KMZ traz para importar: todos os KML, GeoJSON e shapefiles, também os
 * de KMZ e ZIP lá dentro, em WGS84. A área, as zonas, as linhas e as camadas de
 * referência lêem-se todas por aqui.
 *
 * Só se lia o primeiro KML, sem o dizer, e as zonas a não sobrevoar dos outros
 * perdiam-se. O que não se lê vai em `skipped`, para o ecrã.
 *
 * A geometria de um shapefile é a do shpjs, e o sistema do `.prj` o das definições da
 * aplicação (crs.js): o shpjs aplicava o `.prj` tal como está, e um da ESRI não diz como
 * passar do datum para o WGS84. Datum Lisboa caía 201 m ao lado.
 */
import JSZip from 'jszip'
import { readEntry, unzipBudget } from './unzip.js'
import proj4 from 'proj4'
import { parseShp } from 'shpjs'
import { AppError } from './appError.js'
import { crsFromPrj } from './crs.js'
import {
  fitsDegrees,
  geojsonCrs,
  mapGeojson,
  parseGeojson,
  refuseUnknownDegrees,
} from './geojsonFile.js'

/** Outros formatos com geometria, que não se lêem: diz-se que ficaram de fora. */
const UNREAD =
  /\.(gpkg|gml|gpx|dxf|dwg|dgn|fgb|tab|mif|csv|topojson|wkt|xlsx?|kmz|zip|7z|rar|tar|t?gz)$/i
const MISSION = /(^|\/)(waylines\.wpml|template\.kml)$/i
/** O KML «Bases e blocos» que a aplicação junta aos dos blocos, por base: só para ver. */
const OWN_MAP = /(^|\/)mapa\/[^/]*_mapa_[^/]*\.kml$/i
/** ZIP dentro de ZIP: até onde se abre. */
const MAX_DEPTH = 2

/** O nome sem a extensão: o `.prj` de um `.shp` é o que tem o mesmo. */
const stem = (name) => name.replace(/\.[^.]+$/, '').toLowerCase()

/** O texto, em UTF-8 ou em UTF-16 se é o que a marca do começo diz. */
function decode(bytes) {
  const [a, b] = bytes
  const utf16 = a === 0xff && b === 0xfe ? 'utf-16le' : a === 0xfe && b === 0xff ? 'utf-16be' : null
  return new TextDecoder(utf16 ?? 'utf-8').decode(bytes)
}

/**
 * Os ficheiros de um arquivo e dos que estão dentro dele, com o caminho.
 * @returns {Promise<{files: {name: string, read: () => Promise<Uint8Array>}[], missions: string[],
 *   skipped: string[]}>} `missions`: os KMZ de voo, '' se é o próprio arquivo
 */
async function filesOf(zip, budget, prefix = '', depth = 0) {
  const inside = Object.values(zip.files).filter(
    (f) => !f.dir && !f.name.includes('__MACOSX') && !/(^|\/)\._/.test(f.name),
  )
  const out = { files: [], missions: [], skipped: [] }
  const mission = inside.some((f) => MISSION.test(f.name))
  if (mission) out.missions.push(prefix.replace(/\/$/, ''))
  for (const f of inside) {
    const name = prefix + f.name
    if (mission && (MISSION.test(f.name) || /(^|\/)wpmz\//i.test(f.name))) continue
    if (/\.(kmz|zip)$/i.test(f.name) && depth < MAX_DEPTH) {
      let nested
      try {
        nested = await JSZip.loadAsync(await readEntry(f, budget))
      } catch (err) {
        if (err instanceof AppError) throw err
        out.skipped.push(name)
        continue
      }
      const more = await filesOf(nested, budget, `${name}/`, depth + 1)
      out.files.push(...more.files)
      out.missions.push(...more.missions)
      out.skipped.push(...more.skipped)
    } else if (UNREAD.test(f.name)) out.skipped.push(name)
    else out.files.push({ name, read: () => readEntry(f, budget) })
  }
  return out
}

/**
 * @typedef {object} Archive
 * @property {string[]} kmls o texto de cada KML, o `doc.kml` primeiro
 * @property {any} geojson os shapefiles e os GeoJSON, numa só colecção
 * @property {import('./crs.js').FileCrs|null} crs o sistema lido e já aplicado
 * @property {boolean} needsCrs as coordenadas de `geojson` estão como no ficheiro
 * @property {string|null} crsHint o sistema declarado que não se sabe converter (null: nenhum)
 * @property {string[]} skipped os ficheiros que ficaram por ler
 * @property {string} what o que se leu, para as mensagens
 */

/**
 * @param {{arrayBuffer: () => Promise<ArrayBuffer>}} file
 * @param {{kmz?: boolean, trustDegrees?: boolean, maxBytes?: number}} [opts] `kmz`: diz-se de um KMZ, e não de um
 *   ZIP; `trustDegrees`: um GeoJSON que declara um sistema em metros com coordenadas que
 *   cabem em graus está em graus; `maxBytes`: quanto pode ocupar, descompactado
 * @returns {Promise<Archive>}
 */
export async function readArchive(file, { kmz = false, trustDegrees = false, maxBytes } = {}) {
  let zip
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer())
  } catch {
    throw new AppError(kmz ? 'wpml.unreadable' : 'import.zip-unreadable', {})
  }
  const { files, missions, skipped } = await filesOf(zip, unzipBudget(maxBytes))
  const named = (re) => files.filter((f) => re.test(f.name))
  const shps = named(/\.shp$/i)
  const allKmls = named(/\.kml$/i)
  const maps = allKmls.filter((f) => OWN_MAP.test(f.name))
  const kmlFiles = maps.length < allKmls.length ? allKmls.filter((f) => !maps.includes(f)) : allKmls
  if (kmlFiles !== allKmls) skipped.push(...maps.map((f) => f.name))
  const isDoc = (f) => Number(!/^doc\.kml$/i.test(f.name))
  const kmls = []
  for (const f of [...kmlFiles].sort((a, b) => isDoc(a) - isDoc(b)))
    kmls.push(decode(await f.read()))

  /** @type {{name: string, geojson: any, crs?: any, known: boolean, unknown?: string|null}[]} */
  const layers = []
  for (const f of shps) {
    let geojson
    try {
      const geometries = parseShp(await f.read()).filter(Boolean)
      geojson = { type: 'GeometryCollection', geometries }
    } catch {
      throw new AppError('import.shapefile-invalid', { name: f.name })
    }
    const prj = files.find((x) => /\.prj$/i.test(x.name) && stem(x.name) === stem(f.name))
    const read = prj ? crsFromPrj(decode(await prj.read())) : null
    if (read && 'degrees' in read && read.degrees)
      throw new AppError('import.crs-unknown-datum', { crs: read.unknown })
    layers.push({
      name: f.name,
      geojson,
      crs: read?.crs ?? null,
      known: Boolean(read?.crs),
      unknown: read?.unknown,
    })
  }
  for (const f of named(/\.(geo)?json$/i)) {
    const geojson = parseGeojson(decode(await f.read()))
    // um .json que não é um GeoJSON: um estilo, ou um projecto desta aplicação
    if (!Array.isArray(geojson) && typeof geojson?.type !== 'string') {
      skipped.push(f.name)
      continue
    }
    const { crs, unknown } = geojsonCrs(geojson)
    refuseUnknownDegrees(unknown, geojson)
    const metres = crs?.def && !/longlat/.test(crs.def)
    const degrees = fitsDegrees(geojson)
    const wrong = trustDegrees && metres && degrees
    layers.push({
      name: f.name,
      geojson,
      crs: wrong ? null : crs,
      // sem sistema, um GeoJSON em graus está em WGS84, por especificação
      known: Boolean(crs) || (!unknown && degrees),
      unknown,
    })
  }

  if (kmls.length + layers.length === 0) {
    if (missions.includes('')) throw new AppError('import.line-mission', {})
    if (missions.length) throw new AppError('import.zip-missions', { n: missions.length })
    if (kmz) throw new AppError('import.kmz-no-kml', {})
    if (skipped.length) throw new AppError('import.zip-unread', { names: fileNames(skipped) })
    throw new AppError('import.zip-no-shapefile', {})
  }
  skipped.push(...missions.map((m) => m || 'template.kml'))

  const asked = layers.filter((l) => !l.known)
  const names = asked.map((l) => l.name).join(', ')
  if (asked.length && asked.length < layers.length + kmls.length)
    throw new AppError('import.zip-mixed-crs', { names })
  if (new Set(asked.map((l) => `${l.unknown ?? ''} ${fitsDegrees(l.geojson)}`)).size > 1)
    throw new AppError('import.zip-other-crs', { names })
  const geojson = layers.map(({ geojson: g, crs }) => {
    if (!crs?.def) return g
    const convert = proj4(crs.def, proj4.WGS84)
    return mapGeojson(g, (c) =>
      Number.isFinite(c[0]) && Number.isFinite(c[1]) ? convert.forward([c[0], c[1]]) : c,
    )
  })
  // com várias camadas em sistemas diferentes diz-se o de maior erro; o que não se
  // conhece, que o ficheiro traz, à frente de todos
  const errorOf = (c) => (c.errorM === null ? Infinity : c.errorM)
  const crs = layers
    .map((l) => l.crs)
    .filter(Boolean)
    .reduce((w, c) => (!w || errorOf(c) > errorOf(w) ? c : w), null)
  return {
    kmls,
    geojson,
    crs,
    needsCrs: asked.some((l) => l.unknown != null),
    crsHint: asked[0]?.unknown ?? null,
    skipped,
    what: kmz
      ? 'KMZ'
      : shps.length && shps.length === layers.length + kmls.length
        ? 'shapefile'
        : 'ZIP',
  }
}

/** O que se diz dos ficheiros de um ZIP que não se leram (`imp.skipped`); null sem nenhum. */
export const skippedNote = (/** @type {string[]|undefined} */ skipped) =>
  skipped?.length ? { key: 'imp.skipped', vars: { names: fileNames(skipped) } } : null

/** Os nomes de uma lista de ficheiros, os primeiros quatro. */
export function fileNames(names) {
  const shown = names.slice(0, 4).join(', ')
  return names.length > 4 ? `${shown} (+${names.length - 4})` : shown
}

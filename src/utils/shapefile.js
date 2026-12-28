/**
 * Um shapefile num ZIP, em WGS84: a geometria pelo shpjs, e o sistema do `.prj` pelas
 * definições da aplicação (crs.js). O shpjs aplicava o `.prj` tal como está, e um da
 * ESRI não diz como passar do datum para o WGS84: Datum Lisboa caía 201 m ao lado.
 * A área, as zonas, as linhas e as camadas de referência lêem-se todas por aqui.
 */
import JSZip from 'jszip'
import proj4 from 'proj4'
import { parseShp } from 'shpjs'
import { AppError } from './appError.js'
import { crsFromPrj } from './crs.js'

/** O nome sem a extensão: o `.prj` de um `.shp` é o que tem o mesmo. */
const stem = (name) => name.replace(/\.[^.]+$/, '').toLowerCase()

/** As coordenadas de uma geometria, uma a uma, por `f`. */
function mapCoords(g, f) {
  if (!g) return g
  if (g.type === 'GeometryCollection')
    return { ...g, geometries: g.geometries.map((x) => mapCoords(x, f)) }
  const walk = (c) => (typeof c[0] === 'number' ? f(c) : c.map(walk))
  return { ...g, coordinates: walk(g.coordinates ?? []) }
}

/**
 * @param {{arrayBuffer: () => Promise<ArrayBuffer>}} file
 * @returns {Promise<{geojson: any, crs: import('./crs.js').FileCrs|null, needsCrs: boolean,
 *   crsHint: string|null, onlyKml?: boolean}>} `geojson`: as camadas todas; `crs`: o sistema lido e já aplicado;
 *   `needsCrs`: as coordenadas estão como no ficheiro, e `crsHint` diz o sistema do `.prj`
 *   que não se sabe converter (null: não há `.prj`, ou não se lê); `onlyKml`: o que lá está
 *   é um KML, e é por ele que se lê
 */
export async function readShapefile(file) {
  let zip
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer())
  } catch {
    throw new AppError('import.zip-unreadable', {})
  }
  const files = Object.values(zip.files).filter((f) => !f.dir && !f.name.includes('__MACOSX'))
  const shps = files.filter((f) => /\.shp$/i.test(f.name))
  const jsons = files.filter((f) => /\.(geo)?json$/i.test(f.name))
  if (shps.length + jsons.length === 0) {
    if (files.some((f) => /\.kml$/i.test(f.name)))
      return { geojson: null, crs: null, needsCrs: false, crsHint: null, onlyKml: true }
    throw new AppError('import.zip-no-shapefile', {})
  }

  const layers = []
  for (const f of shps) {
    let geometries
    try {
      geometries = parseShp(await f.async('uint8array'))
    } catch {
      throw new AppError('import.shapefile-invalid', { name: f.name })
    }
    const prj = files.find((x) => /\.prj$/i.test(x.name) && stem(x.name) === stem(f.name))
    const read = prj ? crsFromPrj(await prj.async('string')) : null
    layers.push({ name: f.name, geometries, read })
  }
  for (const f of jsons) {
    try {
      const geojson = JSON.parse(await f.async('string'))
      layers.push({ name: f.name, geometries: [geojson], read: null, json: true })
    } catch {
      throw new AppError('import.geojson-invalid', {})
    }
  }

  const unknown = layers.filter((l) => l.read?.unknown !== undefined)
  const degrees = unknown.find((l) => l.read.degrees)
  if (degrees) throw new AppError('import.crs-unknown-datum', { crs: degrees.read.unknown })
  const known = layers.filter((l) => l.read?.crs)
  if (known.length && known.length < layers.length)
    throw new AppError('import.zip-mixed-crs', {
      names: layers
        .filter((l) => !l.read?.crs)
        .map((l) => l.name)
        .join(', '),
    })
  const features = layers.flatMap(({ geometries, read, json }) => {
    if (json) return geometries
    const def = read?.crs?.def
    const convert = def && proj4(def, proj4.WGS84)
    return geometries.filter(Boolean).map((g) => ({
      type: 'Feature',
      properties: {},
      geometry: convert ? mapCoords(g, (c) => convert.forward([c[0], c[1]])) : g,
    }))
  })
  // com várias camadas em sistemas diferentes diz-se o de maior erro
  const crs = known
    .map((l) => l.read.crs)
    .reduce((w, c) => (!w || (c.errorM ?? 0) > (w.errorM ?? 0) ? c : w), null)
  return {
    geojson: { type: 'FeatureCollection', features },
    crs,
    needsCrs: unknown.length > 0,
    crsHint: unknown[0]?.read.unknown ?? null,
  }
}

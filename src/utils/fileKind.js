/**
 * O que um ficheiro de geometria é, pelo que traz dentro e não pelo nome: um GeoJSON
 * gravado como .kml dava «KML inválido», e um KMZ que o correio passou a .zip não abria.
 */

/** @type {Array<[RegExp, 'zip'|'kmz'|'kml'|'geojson']>} */
const BY_NAME = [
  [/\.zip$/i, 'zip'],
  [/\.kmz$/i, 'kmz'],
  [/\.kml$/i, 'kml'],
  [/\.(geo)?json$/i, 'geojson'],
]

/**
 * @param {any} file um File (ou o que se lhe pareça: sem um `slice` como o dele, vale o nome)
 * @returns {Promise<'zip'|'kmz'|'kml'|'geojson'|null>} null: nem o conteúdo nem o nome o dizem
 */
export async function fileKind(file) {
  const named = BY_NAME.find(([re]) => re.test(file.name))?.[1] ?? null
  const start = file.slice?.(0, 256)
  if (typeof start?.arrayBuffer !== 'function') return named
  const head = new TextDecoder().decode(await start.arrayBuffer())
  if (head.startsWith('PK')) return named === 'kmz' ? 'kmz' : 'zip'
  const first = head.trimStart()[0]
  if (first === '{' || first === '[') return 'geojson'
  if (first === '<') return 'kml'
  return named
}

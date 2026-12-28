/**
 * Os sistemas de coordenadas que se convertem para WGS84, e a leitura do `.prj` de
 * um shapefile. Um `.prj` da ESRI diz a projecção e o datum, mas não como passar do
 * datum para o WGS84: aplicado tal como está, o proj4 não desloca nada, e uma área
 * em Datum Lisboa caía 201 m ao lado, sem aviso. O `.prj` dá a projecção; a passagem
 * do datum é sempre a desta tabela. Lógica pura.
 *
 * As passagens são de Helmert, de três parâmetros e a mesma em todo o país; o erro
 * (`errorM`) é o maior no continente contra as grelhas NTv2 da DGT, e no ED50 contra a do
 * IGN espanhol, que cobre a península
 * (tests/unit/crs-prj.test.mjs e METODOS, secção 13).
 */
import proj4 from 'proj4'

/**
 * @typedef {object} Datum
 * @property {string} name como se diz ao operador
 * @property {RegExp} match o nome do datum num `.prj`, só com letras e algarismos
 * @property {string} def elipsóide e passagem para o WGS84, em proj4
 * @property {number} a semieixo maior do elipsóide (m)
 * @property {number} errorM erro da passagem no continente, no máximo (m)
 */
/** @type {Record<string, Datum>} */
export const DATUMS = {
  lisboa: {
    name: 'Datum Lisboa',
    // o de Bessel (1890) é outro, e a passagem também
    match: /^(d)?(datum)?(lisboa|lisbon)(hayford|1937)?(lisbon)?$/,
    def: '+ellps=intl +towgs84=-304.046,-60.576,103.64',
    a: 6378388,
    errorM: 6,
  },
  d73: {
    name: 'Datum 73',
    match: /^(d)?datum73$/,
    def: '+ellps=intl +towgs84=-223.237,110.193,36.649',
    a: 6378388,
    errorM: 3,
  },
  ed50: {
    name: 'ED50',
    match: /^(d)?(european(datum)?1950|ed50)$/,
    // EPSG:5040 (e 1985). Não os sete parâmetros da EPSG:1989, que o PROJ escolhe por omissão:
    // ficam a 8 m destes e da grelha espanhola (METODOS, secção 13)
    def: '+ellps=intl +towgs84=-87.987,-108.639,-121.593',
    a: 6378388,
    errorM: 5,
  },
  etrs89: {
    name: 'ETRS89',
    match: /^(d)?(etrs(19)?89|europeanterrestrialreferencesystem1989.*|ptra08|itrf(19)?93)$/,
    def: '+ellps=GRS80 +towgs84=0,0,0,0,0,0,0',
    a: 6378137,
    errorM: 1,
  },
  wgs84: {
    name: 'WGS84',
    match: /^(d)?(wgs(19)?84|worldgeodeticsystem1984.*)$/,
    def: '+datum=WGS84',
    a: 6378137,
    errorM: 1,
  },
}

/** CRS comuns em Portugal para GeoJSON e outros dados projectados sem `.prj`. */
export const CRS_OPTIONS = [
  {
    code: 'EPSG:3763',
    label: 'PT-TM06 / ETRS89 (EPSG:3763)',
    datum: 'etrs89',
    def: `+proj=tmerc +lat_0=39.6682583333333 +lon_0=-8.13310833333333 +k=1 +x_0=0 +y_0=0 ${DATUMS.etrs89.def} +units=m +no_defs`,
  },
  {
    code: 'EPSG:25829',
    label: 'ETRS89 / UTM 29N (EPSG:25829)',
    datum: 'etrs89',
    def: `+proj=utm +zone=29 ${DATUMS.etrs89.def} +units=m +no_defs`,
  },
  {
    code: 'EPSG:32629',
    label: 'WGS84 / UTM 29N (EPSG:32629)',
    datum: 'wgs84',
    def: `+proj=utm +zone=29 ${DATUMS.wgs84.def} +units=m +no_defs`,
  },
  {
    code: 'EPSG:27493',
    label: 'Datum 73 / Hayford-Gauss (EPSG:27493)',
    datum: 'd73',
    def: `+proj=tmerc +lat_0=39.6666666666667 +lon_0=-8.13190611111111 +k=1 +x_0=180.598 +y_0=-86.99 ${DATUMS.d73.def} +units=m +no_defs`,
  },
  {
    code: 'EPSG:20790',
    label: 'Lisboa / Hayford-Gauss Militar (EPSG:20790)',
    datum: 'lisboa',
    // +lon_0=1 a leste do meridiano de Lisboa (−9,131 906°), como no registo
    // EPSG: com 1,065 417 (M3-T1) a área ou o MDT entravam 5,4–5,8 km a leste
    def: `+proj=tmerc +lat_0=39.6666666666667 +lon_0=1 +k=1 +x_0=200000 +y_0=300000 +pm=lisbon ${DATUMS.lisboa.def} +units=m +no_defs`,
  },
  {
    code: 'EPSG:20791',
    label: 'Lisboa / Hayford-Gauss (EPSG:20791)',
    datum: 'lisboa',
    def: `+proj=tmerc +lat_0=39.6666666666667 +lon_0=1 +k=1 +x_0=0 +y_0=0 +pm=lisbon ${DATUMS.lisboa.def} +units=m +no_defs`,
  },
  {
    code: 'EPSG:23029',
    label: 'ED50 / UTM 29N (EPSG:23029)',
    datum: 'ed50',
    def: `+proj=utm +zone=29 ${DATUMS.ed50.def} +units=m +no_defs`,
  },
]

/* ------------------------------- o .prj -------------------------------- */

/**
 * @typedef {{key: string, args: any[]}} WktNode
 */

/** Um WKT em nós: `PARAMETER["False_Easting",0.0]` → {key: 'PARAMETER', args: [...]}. */
function parseWkt(text) {
  const tokens = text.match(/"(?:[^"]|"")*"|[A-Za-z_][\w]*|[-+]?[\d.]+(?:[eE][-+]?\d+)?|[[\](),]/g)
  if (!tokens) return null
  let i = 0
  const value = () => {
    const tk = tokens[i++]
    if (tk === undefined) throw new Error('wkt')
    if (tk.startsWith('"')) return tk.slice(1, -1).replaceAll('""', '"')
    if (/^[-+\d.]/.test(tk)) return Number(tk)
    if (tokens[i] !== '[' && tokens[i] !== '(') return tk
    i += 1
    const args = []
    while (tokens[i] !== ']' && tokens[i] !== ')') {
      args.push(value())
      if (tokens[i] === ',') i += 1
    }
    i += 1
    return { key: tk.toUpperCase(), args }
  }
  try {
    const root = value()
    return typeof root === 'object' ? /** @type {WktNode} */ (root) : null
  } catch {
    return null
  }
}

/** O primeiro nó com uma destas chaves, o de fora antes dos de dentro. */
function find(node, ...keys) {
  const inside = node.args.filter((a) => typeof a === 'object')
  const hit = inside.find((a) => keys.includes(a.key))
  if (hit) return hit
  for (const a of inside) {
    const deep = find(a, ...keys)
    if (deep) return deep
  }
  return null
}
const plain = (name) =>
  String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

/** Os parâmetros de uma projecção de Gauss, com os nomes do WKT 1, da ESRI e do WKT 2. */
const TM_PARAMS = {
  lat0: ['latitudeoforigin', 'latitudeofnaturalorigin'],
  lon0: ['centralmeridian', 'longitudeoforigin', 'longitudeofnaturalorigin'],
  k: ['scalefactor', 'scalefactoratnaturalorigin'],
  x0: ['falseeasting'],
  y0: ['falsenorthing'],
}
const TM = /^(transversemercator|gausskruger|transversemercatorcomplex)/
const DEGREE = Math.PI / 180

/**
 * O sistema de um `.prj`.
 * @typedef {object} FileCrs
 * @property {string} name o nome que o ficheiro lhe dá
 * @property {string|null} label o nome do sistema na lista (CRS_OPTIONS), se for um deles
 * @property {string|null} datum o nome do datum (DATUMS); null com a passagem do ficheiro
 * @property {string|null} def para o proj4; null em graus WGS84/ETRS89
 * @property {number|null} errorM erro da passagem; null: a do ficheiro, que não se conhece
 */

/**
 * @param {string} text
 * @returns {{crs: FileCrs, unknown?: undefined}|{unknown: string, degrees: boolean, crs?: undefined}|null}
 *   `unknown`: um sistema que não se sabe converter (o nome dele); null: não é um WKT
 */
export function crsFromPrj(text) {
  const root = parseWkt(text.replace(/^\uFEFF/, '').trim())
  if (!root) return null
  const projected = /^PROJ(CS|CRS|ECTEDCRS)$/.test(root.key)
  const geographic = /^GEO(GCS|GCRS|GRAPHICCRS|DCRS)$/.test(root.key)
  const name = String(root.args[0] ?? '')
  const unknown = { unknown: name, degrees: !projected }
  if (!projected && !geographic) return unknown
  const datumName = find(root, 'DATUM', 'GEODETICDATUM', 'TRF', 'ENSEMBLE')?.args[0]
  const a = find(root, 'SPHEROID', 'ELLIPSOID')?.args[1]
  const known = Object.values(DATUMS).find(
    (d) => d.match.test(plain(datumName)) && (a === undefined || Math.abs(a - d.a) < 1),
  )
  // a unidade dos ângulos: o proj4 lê os parâmetros em graus
  const base = projected ? find(root, 'GEOGCS', 'BASEGEOGCRS', 'BASEGEODCRS') : root
  const angle = base && find(base, 'UNIT', 'ANGLEUNIT')?.args[1]
  const degrees = angle === undefined || Math.abs(angle - DEGREE) < 1e-9
  const pm = find(root, 'PRIMEM', 'PRIMEMERIDIAN')?.args[1] ?? 0

  if (!known || !degrees) {
    // o ficheiro traz ele próprio a passagem para o WGS84 (GDAL), ou o elipsóide
    // é o dos sistemas geocêntricos, que diferem do WGS84 poucos metros
    const own = find(root, 'TOWGS84')
    const geocentric = Math.abs((a ?? 0) - 6378137) < 1
    if (!degrees || (!own && !geocentric) || !usable(text)) return unknown
    return { crs: { name, label: null, datum: null, def: text, errorM: own ? null : 3 } }
  }
  const crs = { name, label: null, datum: known.name, errorM: known.errorM }
  const shifted = known.errorM > 1
  if (!projected) {
    const def = `+proj=longlat ${known.def} +no_defs`
    const same = !shifted && !pm
    return { crs: { ...crs, def: same ? null : pm ? `${def} +pm=${pm}` : def } }
  }
  const method = plain(find(root, 'PROJECTION', 'METHOD')?.args[0])
  if (!TM.test(method)) {
    // sem passagem a fazer, qualquer projecção que o proj4 leia serve
    return shifted || !usable(text) ? unknown : { crs: { ...crs, def: text } }
  }
  const values = new Map(
    allParameters(root).map((p) => /** @type {[string, number]} */ ([plain(p.args[0]), p.args[1]])),
  )
  const p = Object.fromEntries(
    Object.entries(TM_PARAMS).map(([k, names]) => [
      k,
      names.map((n) => values.get(n)).find((v) => v !== undefined) ?? (k === 'k' ? 1 : 0),
    ]),
  )
  // o metro, ou outra unidade em metros
  const unit =
    root.args.filter((x) => x.key === 'UNIT' || x.key === 'LENGTHUNIT').at(-1)?.args[1] ?? 1
  if (![...Object.values(p), pm, unit].every(Number.isFinite) || !(unit > 0)) return unknown
  const lon0 = p.lon0 + pm
  // os falsos do WKT vêm na unidade do ficheiro, os do proj4 em metros
  const [x0, y0] = [p.x0 * unit, p.y0 * unit]
  const def = `+proj=tmerc +lat_0=${p.lat0} +lon_0=${lon0} +k=${p.k} +x_0=${x0} +y_0=${y0} ${known.def} ${
    unit === 1 ? '+units=m' : `+to_meter=${unit}`
  } +no_defs`
  const option = CRS_OPTIONS.find(
    (o) => DATUMS[o.datum] === known && unit === 1 && sameProjection(o.def, def),
  )
  return { crs: { ...crs, label: option?.label ?? null, def: option?.def ?? def } }
}

/** Os sistemas em graus com código EPSG além do 4326 (o 4979 e o 4937 com altitude), e o datum de cada um. */
const GEOGRAPHIC = {
  4258: 'etrs89',
  4937: 'etrs89',
  5013: 'etrs89',
  4979: 'wgs84',
  4274: 'd73',
  4207: 'lisboa',
  4230: 'ed50',
}

/**
 * O sistema de um código EPSG; null se não é dos que se convertem.
 * @param {number} code
 * @returns {FileCrs|null}
 */
export function crsOfCode(code) {
  const name = `EPSG:${code}`
  if (code === 4326) return { name, label: 'WGS84', datum: 'WGS84', def: null, errorM: 1 }
  const option = CRS_OPTIONS.find((o) => o.code === name)
  const datum = DATUMS[option?.datum ?? GEOGRAPHIC[code]]
  if (!datum) return null
  return {
    name,
    label: option?.label ?? datum.name,
    datum: datum.name,
    def: option?.def ?? (datum.errorM > 1 ? `+proj=longlat ${datum.def} +no_defs` : null),
    errorM: datum.errorM,
  }
}

/**
 * O que se diz de um sistema convertido com erro de metros (`imp.*`, dict.imports.js);
 * null quando não há nada a dizer.
 * @param {FileCrs|null|undefined} crs
 * @returns {{key: string, vars: Record<string, any>}|null}
 */
export function crsNote(crs) {
  if (!crs || (crs.errorM !== null && crs.errorM <= 1)) return null
  const name = crs.label ?? crs.name
  return crs.errorM === null
    ? { key: 'imp.crsOwn', vars: { name } }
    : { key: 'imp.crs', vars: { name, m: crs.errorM } }
}

const allParameters = (node) =>
  node.args.flatMap((a) =>
    typeof a !== 'object' ? [] : a.key === 'PARAMETER' ? [a] : allParameters(a),
  )

/** O proj4 lê esta definição? */
function usable(def) {
  try {
    return proj4(def, proj4.WGS84, [0, 0]).length === 2
  } catch {
    return false
  }
}

/** As duas definições dão as mesmas coordenadas, a 1 cm (o mesmo datum)? */
const sameProjection = (a, b) =>
  [
    [-9, 38],
    [-7, 41.5],
  ].every((p) => {
    const [u, v] = [a, b].map((d) => proj4(proj4.WGS84, d, p))
    return Math.hypot(u[0] - v[0], u[1] - v[1]) < 0.01
  })

import JSZip from 'jszip'
import { readEntry, unzipBudget } from './unzip.js'
import * as turf from '@turf/turf'
import { M_PER_DEG_LAT, metersPerDegLonSafe as metersPerDegLon } from './units.js'
import { childNamed, findAll, findFirst, parseXml, textOf } from './xml.js'
import { AppError } from './appError.js'
import { RECT_MARGIN_M, MIN_HULL_BBOX_RATIO } from '../mission/limits/imports.js'

/**
 * Importação de missões WPML (.kmz da DJI) — o caminho inverso de exporters.js.
 *
 * Aceita KMZ gerados por esta app (wpmz/template.kml + wpmz/waylines.wpml) e
 * pelo DJI Pilot 2, que varia na ordem/presença das tags. A leitura é
 * deliberadamente tolerante: procura sempre pelo NOME LOCAL das tags, ignorando
 * o prefixo de namespace (`wpml:`), porque nem todos os ficheiros declaram o
 * namespace da mesma forma.
 *
 * Como o WPML só guarda a rota (waypoints) e não a área de levantamento, a área
 * editável é reconstruída a partir do invólucro convexo dos waypoints.
 */

/** Lê XML de missão; erro legível quando o ficheiro está corrompido. */
function parseMissionXml(text) {
  return parseXml(
    text,
    'XML da missão ilegível — o ficheiro WPML está corrompido',
    'wpml.xml-invalid',
  )
}

/** Nome do ficheiro sem a extensão, quando o objecto o traz (File/Blob com name). */
function fileStem(file) {
  const n = typeof file?.name === 'string' ? file.name.trim() : ''
  return n ? n.replace(/\.(kmz|zip)$/i, '') || null : null
}

/**
 * Número no texto de um elemento; null sem elemento, sem texto ou sem número.
 * O texto vazio não é zero (`Number('')` dá 0): uma etiqueta vazia conta
 * como em falta.
 */
function numberOf(el) {
  const t = textOf(el)
  const v = t === '' ? NaN : Number(t)
  return Number.isFinite(v) ? v : null
}

/** Primeiro dos nomes dados que exista sob `node` e contenha um número. */
function numIn(node, ...names) {
  for (const name of names) {
    const v = numberOf(findFirst(node, name))
    if (v != null) return v
  }
  return null
}

/* ------------------------------------------------------------------ */
/* Números                                                             */
/* ------------------------------------------------------------------ */

function median(values) {
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** Arredonda a 0.1 (altitudes e velocidades); mantém null. */
function round1(v) {
  return Number.isFinite(v) ? Math.round(v * 10) / 10 : null
}

/* ------------------------------------------------------------------ */
/* Leitura do XML                                                      */
/* ------------------------------------------------------------------ */

/**
 * Primeiro par lon,lat de um bloco <coordinates> ("lon,lat[,alt] ...").
 * Devolve [lon, lat] ou null.
 */
function parseFirstCoord(text) {
  if (!text) return null
  for (const tuple of text.trim().split(/\s+/)) {
    const parts = tuple.split(',').map(Number)
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      return [parts[0], parts[1]]
    }
  }
  return null
}

/**
 * Extrai de um documento (waylines.wpml ou template.kml) tudo o que interessa.
 * Devolve { waypoints, heights, speed, speeds, globalHeight, name,
 *           droneEnumValue, payloadEnumValue }.
 */
function extractFromDoc(doc) {
  const root = doc.documentElement || doc

  // --- waypoints -----------------------------------------------------
  const rows = []
  findAll(root, 'Placemark').forEach((pm, order) => {
    const point = parseFirstCoord(textOf(findFirst(pm, 'coordinates')))
    if (!point) return // Placemarks sem geometria (ex.: POI) são ignorados
    rows.push({
      order,
      index: numberOf(findFirst(pm, 'index')),
      point,
      // waylines usa executeHeight; template usa height (ellipsoidHeight como último recurso)
      height: numIn(pm, 'executeHeight', 'height', 'ellipsoidHeight'),
      speed: numIn(pm, 'waypointSpeed'),
    })
  })

  // Ordem de voo: <wpml:index> quando existe em todos, senão ordem do documento.
  const byIndex = rows.length > 0 && rows.every((r) => r.index != null)
  const ordered = byIndex ? [...rows].sort((a, b) => a.index - b.index || a.order - b.order) : rows

  // --- configuração global -------------------------------------------
  const folder = findFirst(root, 'Folder')
  const docEl = findFirst(root, 'Document') || root
  const droneInfo = findFirst(root, 'droneInfo')
  const payloadInfo = findFirst(root, 'payloadInfo')

  const name = textOf(childNamed(folder, 'name')) || textOf(childNamed(docEl, 'name')) || null
  // M8 (revisão): o referencial das alturas — executeHeightMode no waylines,
  // heightMode no template — decide se as alturas são relativas ao ponto de
  // descolagem ou absolutas (WGS84/EGM96)
  const heightMode =
    textOf(findFirst(root, 'executeHeightMode')) || textOf(findFirst(root, 'heightMode')) || null

  return {
    waypoints: ordered.map((r) => r.point),
    heights: ordered.map((r) => r.height).filter((h) => Number.isFinite(h)),
    speeds: ordered.map((r) => r.speed).filter((s) => Number.isFinite(s)),
    speed: numIn(root, 'autoFlightSpeed'),
    globalHeight: numIn(root, 'globalHeight'),
    name,
    heightMode,
    droneEnumValue: droneInfo ? numIn(droneInfo, 'droneEnumValue') : numIn(root, 'droneEnumValue'),
    droneSubEnumValue: droneInfo ? numIn(droneInfo, 'droneSubEnumValue') : null,
    payloadEnumValue: payloadInfo
      ? numIn(payloadInfo, 'payloadEnumValue')
      : numIn(root, 'payloadEnumValue'),
    payloadSubEnumValue: payloadInfo ? numIn(payloadInfo, 'payloadSubEnumValue') : null,
  }
}

/* ------------------------------------------------------------------ */
/* Reconstrução da área                                                */
/* ------------------------------------------------------------------ */

function dropClosingVertex(ring) {
  if (ring.length > 1) {
    const [a, b] = [ring[0], ring[ring.length - 1]]
    if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) return ring.slice(0, -1)
  }
  return ring
}

/** Rectângulo de recurso: bbox dos pontos com ~20 m de folga de cada lado. */
function fallbackRect(waypoints) {
  let minLon = Infinity
  let minLat = Infinity
  let maxLon = -Infinity
  let maxLat = -Infinity
  for (const [lon, lat] of waypoints) {
    if (lon < minLon) minLon = lon
    if (lon > maxLon) maxLon = lon
    if (lat < minLat) minLat = lat
    if (lat > maxLat) maxLat = lat
  }
  const dLon = RECT_MARGIN_M / metersPerDegLon((minLat + maxLat) / 2)
  const dLat = RECT_MARGIN_M / M_PER_DEG_LAT
  return [
    [minLon - dLon, minLat - dLat],
    [maxLon + dLon, minLat - dLat],
    [maxLon + dLon, maxLat + dLat],
    [minLon - dLon, maxLat + dLat],
  ]
}

/**
 * Área editável a partir dos waypoints: invólucro convexo (anel aberto).
 * Com pontos colineares/degenerados recorre ao retângulo mínimo com folga.
 */
function buildRing(waypoints) {
  if (waypoints.length < 3) throw new AppError('wpml.too-few-waypoints', {})
  try {
    const hull = turf.convex(turf.featureCollection(waypoints.map((p) => turf.point(p))))
    const coords = hull?.geometry?.coordinates?.[0]
    const bboxArea = turf.area(turf.bboxPolygon(turf.bbox(hull ?? turf.featureCollection([]))))
    if (
      coords &&
      coords.length >= 4 &&
      bboxArea > 0 &&
      turf.area(hull) > bboxArea * MIN_HULL_BBOX_RATIO
    ) {
      const ring = dropClosingVertex(coords.map((c) => [c[0], c[1]]))
      if (ring.length >= 3) return ring
    }
  } catch {
    // invólucro degenerado (pontos colineares) — segue para o retângulo
  }
  return fallbackRect(waypoints)
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

/** JSZip aceita ArrayBuffer/Uint8Array/Blob; normaliza File/Blob para buffer. */
async function toZipInput(file) {
  if (file && typeof file.arrayBuffer === 'function') return file.arrayBuffer()
  return file
}

/** Escolhe a entrada do zip cujo nome termina em `suffix`, preferindo wpmz/. */
function pickEntry(zip, suffix) {
  const matches = Object.values(zip.files).filter(
    (f) => !f.dir && f.name.toLowerCase().endsWith(suffix),
  )
  if (matches.length === 0) return null
  return matches.find((f) => f.name.toLowerCase().includes('wpmz/')) || matches[0]
}

/**
 * Lê um .kmz WPML e devolve o necessário para reeditar a missão na app:
 *
 *   { ring, waypoints, altitude, speed, name, droneEnumValue,
 *     payloadEnumValue, waypointCount }
 *
 *  - `ring`      anel exterior ABERTO [[lon, lat], ...] da área reconstruída
 *  - `waypoints` [[lon, lat], ...] pela ordem de voo
 *  - `altitude`  altura única, ou a mediana se os waypoints diferirem (0.1 m)
 *  - `speed`     velocidade automática do troço, ou mediana por waypoint (0.1 m/s)
 *  - campos ausentes no ficheiro vêm a null
 *
 * @param {File|Blob|ArrayBuffer|Uint8Array} file ficheiro .kmz
 * @param {number} [maxBytes] quanto pode ocupar, descompactado
 * @returns {Promise<{ring: number[][], waypoints: number[][], altitude: number|null,
 *   speed: number|null, name: string|null, heightMode: string|null,
 *   droneEnumValue: number|null, droneSubEnumValue: number|null,
 *   payloadEnumValue: number|null, payloadSubEnumValue: number|null,
 *   waypointCount: number}>}
 * @throws {Error} mensagem legível (KMZ ilegível, sem waylines/template, …)
 */
export async function parseWpmlKmz(file, maxBytes) {
  let zip
  try {
    zip = await JSZip.loadAsync(await toZipInput(file))
  } catch {
    throw new AppError('wpml.unreadable', {})
  }

  // Estrutura oficial: wpmz/waylines.wpml (rota executável) + wpmz/template.kml
  // (molde). Aceita-se ambos noutras pastas ou na raiz.
  const waylinesEntry = pickEntry(zip, 'waylines.wpml')
  const templateEntry = pickEntry(zip, 'template.kml')
  if (!waylinesEntry && !templateEntry) {
    throw new AppError('wpml.not-mission', {})
  }

  const budget = unzipBudget(maxBytes)
  const text = async (entry) => new TextDecoder().decode(await readEntry(entry, budget))
  const waylines = waylinesEntry ? extractFromDoc(parseMissionXml(await text(waylinesEntry))) : null
  const template = templateEntry ? extractFromDoc(parseMissionXml(await text(templateEntry))) : null

  // A rota manda; o template serve de reserva (e dá o nome da missão).
  const main = waylines?.waypoints.length ? waylines : template
  const alt = main === waylines ? template : waylines
  if (!main || main.waypoints.length === 0) {
    throw new AppError('wpml.no-coordinates', {})
  }

  const waypoints = main.waypoints

  // M8: um KMZ do comando com alturas absolutas (WGS84, EGM96) entraria
  // como alturas relativas — 116 m acima da descolagem em vez de 116 m de
  // cota. Só se importa o referencial que a app escreve.
  const heightMode = main.heightMode ?? alt?.heightMode ?? null
  if (heightMode && heightMode !== 'relativeToStartPoint') {
    throw new AppError('wpml.height-mode', { mode: heightMode })
  }

  // Altitude: única se todas as alturas coincidirem, senão mediana.
  const heights = main.heights.length ? main.heights : (alt?.heights ?? [])
  let altitude = null
  if (heights.length) {
    const uniform = heights.every((h) => Math.abs(h - heights[0]) < 1e-6)
    altitude = uniform ? heights[0] : median(heights)
  } else {
    altitude = main.globalHeight ?? alt?.globalHeight ?? null
  }

  // Velocidade: autoFlightSpeed do Folder, senão mediana dos waypointSpeed.
  const speed =
    main.speed ??
    (main.speeds.length ? median(main.speeds) : null) ??
    alt?.speed ??
    (alt?.speeds.length ? median(alt.speeds) : null) ??
    null

  return {
    ring: buildRing(waypoints),
    waypoints,
    altitude: round1(altitude),
    speed: round1(speed),
    // o Pilot 2 não escreve <name>: o nome da rota é o do ficheiro
    name: template?.name ?? main.name ?? fileStem(file) ?? null,
    heightMode,
    droneEnumValue: main.droneEnumValue ?? alt?.droneEnumValue ?? null,
    droneSubEnumValue: main.droneSubEnumValue ?? alt?.droneSubEnumValue ?? null,
    payloadEnumValue: main.payloadEnumValue ?? alt?.payloadEnumValue ?? null,
    payloadSubEnumValue: main.payloadSubEnumValue ?? alt?.payloadSubEnumValue ?? null,
    waypointCount: waypoints.length,
  }
}

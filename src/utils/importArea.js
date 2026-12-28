import * as turf from '@turf/turf'
import proj4 from 'proj4'
import { findAll, findFirst, parseXml, textOf } from './xml.js'
import { AppError } from './appError.js'
import { fileKind } from './fileKind.js'
import { readArchive } from './archive.js'
import { geojsonCrs, geometriesOf, parseGeojson, refuseUnknownDegrees } from './geojsonFile.js'
import { distToRing } from '../mission/cellSight.js'
import { M_PER_DEG_LAT, metersPerDegLonSafe } from './units.js'
import {
  MAX_VERTICES,
  MAX_SPAN_DEG,
  SIMPLIFY_FIRST_DEG,
  SIMPLIFY_ROUNDS,
} from '../mission/limits/imports.js'

export { CRS_OPTIONS } from './crs.js'
export { crsCodeFromGeojson, geometriesOf, parseGeojson } from './geojsonFile.js'

/**
 * Importação de áreas de levantamento a partir de ficheiros:
 *  - .kml, .kmz      → sempre WGS84 (o .kmz do Google Earth; uma missão WPML
 *                      lê-se com parseWpmlKmz)
 *  - .geojson/.json  → WGS84 por especificação; se as coordenadas parecerem
 *                      projetadas, o utilizador escolhe o CRS de origem
 *  - .zip            → tudo o que traz: shapefiles, KML e GeoJSON (archive.js)
 *
 * Extrai o maior polígono do ficheiro e devolve o anel exterior aberto.
 */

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

/**
 * Um vértice que não é um par de números não se tira: o contorno ficava outro. Recusa-se o
 * ficheiro, que com ele deitava a aplicação abaixo.
 */
const cleanRing = (r) =>
  dropClosingVertex(
    r.map((c) => {
      if (!Number.isFinite(c?.[0]) || !Number.isFinite(c?.[1]))
        throw new AppError('import.bad-coordinates', {
          c: JSON.stringify(c ?? null).slice(0, 60),
        })
      return [c[0], c[1]]
    }),
  )

/**
 * Diz se um anel está dentro de `ring` (fronteira incluída), com as arestas em faixas de y:
 * com 100 000 vértices e milhares de buracos, vê-las todas de cada vez parava a página.
 */
function insideOf(ring) {
  let minY = Infinity
  let maxY = -Infinity
  for (const p of ring) {
    minY = Math.min(minY, p[1])
    maxY = Math.max(maxY, p[1])
  }
  const n = Math.ceil(Math.sqrt(ring.length))
  const step = (maxY - minY) / n || 1
  const at = (y) => Math.min(n - 1, Math.max(0, Math.floor((y - minY) / step)))
  const bands = Array.from({ length: n }, () => [])
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]
    const [from, to] = [at(Math.min(a[1], b[1])), at(Math.max(a[1], b[1]))]
    for (let k = from; k <= to; k++) bands[k].push([a, b])
  })
  const inside = ([x, y]) => {
    if (y < minY || y > maxY) return false
    let odd = false
    for (const [a, b] of bands[at(y)]) {
      const cross = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])
      const beside =
        (x - a[0]) * (x - b[0]) <= 0 && (y - a[1]) * (y - b[1]) <= 0 && Math.abs(cross) < 1e-15
      if (beside) return true
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0])
        odd = !odd
    }
    return odd
  }
  const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
  /** O troço de `p` a `q` passa de um lado ao outro do anel? */
  const crosses = (p, q) => {
    for (let k = at(Math.min(p[1], q[1])); k <= at(Math.max(p[1], q[1])); k++)
      for (const [a, b] of bands[k])
        if (side(a, b, p) * side(a, b, q) < 0 && side(p, q, a) * side(p, q, b) < 0) return true
    return false
  }
  return (hole) =>
    hole.every(inside) && !hole.some((p, i) => crosses(p, hole[(i + 1) % hole.length]))
}

/** O teste de um buraco: está o anel dentro de `ring` (fronteira incluída)? */
function holeTester(ring) {
  let inside = null
  return (hole) => {
    if (hole.length * ring.length < 1e5) return holeWithin(hole, ring)
    inside ??= insideOf(ring)
    return inside(hole)
  }
}

function holeWithin(hole, ring) {
  try {
    const close = (r) => [...r, r[0]].map(([lon, lat]) => [lon, lat])
    return turf.booleanWithin(turf.polygon([close(hole)]), turf.polygon([close(ring)]))
  } catch {
    return false
  }
}

/** Sem os polígonos iguais: o mesmo contorno em dois ficheiros de um ZIP é um só. */
function withoutRepeated(polys) {
  const seen = new Set()
  return polys.filter((p) => {
    const key = JSON.stringify([p.ring, p.holes])
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Polígonos em bruto → partes limpas ({ring, holes}), por ordem decrescente de área. */
function toParts(polys) {
  return polys
    .map((p) => {
      const ring = cleanRing(p.ring)
      const within = holeTester(ring)
      // um «buraco» fora do anel exterior não é um buraco (sairia como um
      // polígono inválido): fica de fora
      const holes = (p.holes ?? [])
        .map(cleanRing)
        .filter((h) => h.length >= 3 && ring.length >= 3 && within(h))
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

/**
 * A maior distância (m) de um vértice de `ring` ao contorno `kept`, que é o mesmo
 * simplificado; `counts` escolhe os vértices que contam. A distância ao troço que ficou no
 * lugar do vértice é um limite por cima e basta quase sempre: medir cada um a todos os troços
 * levava segundos com 100 000.
 * @param {number[][]} ring
 * @param {number[][]} kept
 * @param {(p: number[]) => boolean} [counts]
 */
export function furthestFrom(ring, kept, counts = () => true) {
  const [lon0, lat0] = ring[0]
  const kx = metersPerDegLonSafe(lat0)
  const flat = (p) => [(p[0] - lon0) * kx, (p[1] - lat0) * M_PER_DEG_LAT]
  const edges = kept.map(flat)
  const same = (a, b) => a[0] === b[0] && a[1] === b[1]
  let k = 0
  let m = 0
  for (const p of ring) {
    if (k + 1 < kept.length && same(p, kept[k + 1])) k += 1
    const q = flat(p)
    if (distToRing(q, [edges[k], edges[(k + 1) % edges.length]]) <= m || !counts(p)) continue
    m = Math.max(m, distToRing(q, edges))
  }
  return m
}

/** Reduz anéis muito densos para manter a edição e o planeamento fluidos. */
export const simplifyRingIfNeeded = (ring) => simplifyRing(ring).ring

/**
 * O mesmo, com o que se perdeu: quantos vértices havia, quantos ficaram e o maior desvio
 * (m) entre um vértice do ficheiro e o contorno que fica; `simplified` null se nada mudou.
 * @returns {{ring: number[][], simplified: {from: number, to: number, m: number}|null}}
 */
export function simplifyRing(ring) {
  if (ring.length <= MAX_VERTICES) return { ring, simplified: null }
  let tolerance = SIMPLIFY_FIRST_DEG // ~1 m
  let current = ring
  for (let i = 0; i < SIMPLIFY_ROUNDS && current.length > MAX_VERTICES; i++) {
    const poly = turf.polygon([[...ring, ring[0]]])
    const simplified = turf.simplify(poly, { tolerance, highQuality: true })
    current = simplified.geometry.coordinates[0].slice(0, -1)
    tolerance *= 2
  }
  const m = furthestFrom(ring, current)
  return { ring: current, simplified: { from: ring.length, to: current.length, m } }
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

/** As linhas e os pontos de um GeoJSON, que uma área não usa: dizem-se nas mensagens. */
function countOthers(geojson) {
  const types = geometriesOf(geojson).map((g) => g.type)
  const count = (kind) => types.filter((x) => x === kind || x === `Multi${kind}`).length
  return { lines: count('LineString'), points: count('Point') }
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
 *  crs                            → o do .prj de um shapefile (FileCrs, crs.js), idem
 *  lines, points                  → as outras geometrias, que não se usam
 *  skipped                        → os ficheiros de um ZIP que não se leram
 * Lança Error com mensagem legível em caso de falha.
 * @returns {Promise<any>}
 */
export async function parseAreaFile(file) {
  const kind = await fileKind(file)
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

  if (kind === 'zip' || kind === 'kmz') {
    const { kmls, geojson, crs, needsCrs, crsHint, skipped, what } = await readArchive(file, {
      kmz: kind === 'kmz',
    })
    const read = kmls.map(parseKml)
    const polys = withoutRepeated([...read.flat(), ...collectPolygons(geojson)])
    const others = [...read, countOthers(geojson)]
    const parts = toParts(polys)
    return finish(
      parts,
      what,
      {
        ...(needsCrs || looksProjected(parts[0]?.ring) ? { needsCrs: true, crsHint } : { crs }),
        skipped,
      },
      {
        lines: others.reduce((n, o) => n + o.lines, 0),
        points: others.reduce((n, o) => n + o.points, 0),
      },
    )
  }

  if (kind === 'kml') {
    const polys = parseKml(await file.text())
    return finish(toParts(polys), 'KML', {}, polys)
  }

  if (kind === 'geojson') {
    const geojson = parseGeojson(await file.text())
    let parts = toParts(collectPolygons(geojson))
    const others = countOthers(geojson)
    if (parts.length === 0) return finish(parts, 'GeoJSON', {}, others)
    // CRS declarado no ficheiro: aplica-se se for conhecido; WGS84 nao muda nada
    const { crs, unknown } = geojsonCrs(geojson)
    refuseUnknownDegrees(unknown, geojson)
    if (unknown) return finish(parts, 'GeoJSON', { needsCrs: true, crsHint: unknown }, others)
    if (crs && crs.name !== 'EPSG:4326')
      return finish(
        crs.def ? reprojectParts(parts, crs.def) : parts,
        'GeoJSON',
        { crsCode: crs.name, crs },
        others,
      )
    return finish(parts, 'GeoJSON', looksProjected(parts[0].ring) ? { needsCrs: true } : {}, others)
  }

  throw new AppError('import.unsupported-format', {})
}

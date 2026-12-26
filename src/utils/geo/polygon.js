// Polígonos: fechar, validar, medir, alargar e saber o que está dentro.
import * as turf from '@turf/turf'
import { EDGE_NUDGE_DEG } from '../../mission/limits/geometry.js'

/**
 * Translada um anel (ou lista de anéis) por um deslocamento em graus.
 * Usado para mover a área inteira — anel, buracos e células da grelha —
 * sem tocar na forma.
 */
export function translateRing(ring, dLon, dLat) {
  if (!Array.isArray(ring)) return ring
  return ring.map(([lon, lat]) => [lon + dLon, lat + dLat])
}

/** Fecha um anel aberto e devolve um Feature<Polygon> do Turf. */
export function ringToPolygon(ring, holes = null) {
  const rings = [[...ring, ring[0]]]
  for (const h of holes ?? []) if (Array.isArray(h) && h.length >= 3) rings.push([...h, h[0]])
  return turf.polygon(rings)
}

/**
 * Validação topológica com turf.kinks: detecta auto-intersecções.
 * Devolve { valid, kinks: [[lon,lat], ...] }.
 */
export function validateRing(ring, holes = null) {
  if (!ring || ring.length < 3) return { valid: false, kinks: [] }
  try {
    const kinks = turf.kinks(ringToPolygon(ring, holes))
    return {
      valid: kinks.features.length === 0,
      kinks: kinks.features.map((f) => f.geometry.coordinates),
    }
  } catch {
    return { valid: false, kinks: [] }
  }
}

/**
 * Distância (m) de um ponto (ex.: base do operador) ao polígono:
 * 0 se estiver dentro; caso contrário, distância mínima ao contorno.
 */
export function distanceToArea(point, ring) {
  if (!point || !ring || ring.length < 3) return null
  const poly = ringToPolygon(ring)
  if (turf.booleanPointInPolygon(turf.point(point), poly)) return 0
  return turf.pointToLineDistance(turf.point(point), turf.lineString([...ring, ring[0]]), {
    units: 'meters',
  })
}

/**
 * Vértices EXTREMOS de um Polygon ou MultiPolygon no eixo `axis` (0 = x,
 * 1 = y): os dois vizinhos do mesmo lado. Uma linha de varrimento por um
 * destes funde dois cruzamentos num só e quebra a paridade (a ponta de um
 * entalhe em V); uma linha ao longo de uma aresta horizontal, ou por um
 * canto com um vizinho nessa aresta, cruza nos dois extremos e não precisa
 * de ser deslocada — e deslocá-la mudaria todas as grelhas cujas faixas
 * caem nas arestas.
 */
export function extremeVertices(feature, axis) {
  const g = feature?.geometry
  if (!g) return []
  const polys = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]
  const out = []
  for (const rings of polys)
    for (const ring of rings) {
      const closed =
        ring.length > 1 &&
        ring[0][0] === ring[ring.length - 1][0] &&
        ring[0][1] === ring[ring.length - 1][1]
      const n = closed ? ring.length - 1 : ring.length
      for (let i = 0; i < n; i++) {
        const v = ring[i][axis]
        const a = ring[(i + n - 1) % n][axis] - v
        const b = ring[(i + 1) % n][axis] - v
        if (a * b > 0) out.push(ring[i])
      }
    }
  return out
}

/**
 * Teste de ponto dentro de um Polygon ou MultiPolygon (par-ímpar sobre todos os
 * anéis), com as arestas numa lista plana: a rota das faixas pergunta dezenas de
 * milhares de vezes, e o do Turf levava um segundo com muitos buracos.
 */
export function insideTester(feature) {
  const g = feature.geometry
  const edges = []
  for (const rings of g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates])
    for (const r of rings)
      for (let i = 0; i + 1 < r.length; i++)
        if (r[i][1] !== r[i + 1][1]) edges.push(r[i][0], r[i][1], r[i + 1][0], r[i + 1][1])
  const e = Float64Array.from(edges)
  return (x, y) => {
    let inside = false
    for (let i = 0; i < e.length; i += 4) {
      if (e[i + 1] > y === e[i + 3] > y) continue
      if (x < e[i] + ((y - e[i + 1]) * (e[i + 2] - e[i])) / (e[i + 3] - e[i + 1])) inside = !inside
    }
    return inside
  }
}

/** Afasta cada valor de qualquer `avoid` a menos de `eps`, somando `delta`. */
export function nudgeAway(values, avoid, eps = 1e-9, delta = EDGE_NUDGE_DEG) {
  if (!avoid.length) return values
  return values.map((v) => {
    let out = v
    for (let guard = 0; guard < 4 && avoid.some((a) => Math.abs(a - out) < eps); guard++)
      out += delta
    return out
  })
}

/**
 * Intervalos de x em que a horizontal de ordenada `y` está dentro do
 * polígono (com buracos), no referencial rodado das faixas.
 * @returns {number[][]}
 */
export function insideIntervals(poly, y) {
  const [minX, , maxX] = turf.bbox(poly)
  const pad = (maxX - minX) * 0.1 + 1e-6
  const xs = turf
    .lineIntersect(
      turf.lineString([
        [minX - pad, y],
        [maxX + pad, y],
      ]),
      poly,
    )
    .features.map((f) => f.geometry.coordinates[0])
    .sort((a, b) => a - b)
  const out = []
  for (let i = 0; i < xs.length - 1; i++) {
    if (xs[i + 1] - xs[i] <= 1e-10) continue
    if (turf.booleanPointInPolygon([(xs[i] + xs[i + 1]) / 2, y], poly)) out.push([xs[i], xs[i + 1]])
  }
  return out
}

/** O que sobra de [a, b] depois de tirar os intervalos `cuts` (ordenados). */
export function subtractIntervals([a, b], cuts) {
  const out = []
  let from = a
  for (const [ca, cb] of cuts) {
    if (cb <= from) continue
    if (ca >= b) break
    if (ca > from) out.push([from, ca])
    from = Math.max(from, cb)
  }
  if (from < b) out.push([from, b])
  return out
}

/**
 * Expansão (buffer) exterior: a distância do buffer é uma percentagem da
 * dimensão característica da área, L = √área. Com pct = 10, cada lado avança
 * 5% de L para fora, ou seja, a largura total da zona cresce ~10%.
 */
export function bufferDistanceMeters(polygon, pct) {
  return (pct / 100) * (Math.sqrt(turf.area(polygon)) / 2)
}

/** O maior polígono de uma feature Polygon ou MultiPolygon. */
export function largestPart(feature) {
  const g = feature?.geometry
  if (g?.type !== 'MultiPolygon') return feature
  const parts = g.coordinates.map((c) => turf.polygon(c))
  return parts.reduce((a, b) => (turf.area(b) > turf.area(a) ? b : a))
}

/**
 * A área alargada pela margem, com os buracos de origem repostos: a margem
 * cresce para fora do contorno, nunca para dentro de uma zona de exclusão
 * (o turf.buffer encolhia cada buraco da distância da margem, e um buraco
 * mais estreito do que duas margens desaparecia).
 */
export function keepHoles(buffered, holes) {
  let out = buffered
  for (const h of holes ?? []) {
    if (!Array.isArray(h) || h.length < 3) continue
    try {
      const cut = turf.difference(turf.featureCollection([out, ringToPolygon(h)]))
      if (cut) out = cut
    } catch {
      // buraco inválido: fica a área como estava
    }
  }
  return out
}

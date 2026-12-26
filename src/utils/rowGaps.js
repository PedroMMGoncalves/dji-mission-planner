/**
 * Linhas que faltam entre as da grelha.
 *
 * Uma linha acaba no contorno da área. Numa área mais estreita do que o
 * espaçamento, com as linhas quase ao longo dela, cada linha só apanha um troço
 * do comprimento, e entre o fim de uma e o princípio da seguinte fica área a que
 * nenhuma chega: num rectângulo de 1200 × 25 m, com linhas a 35 m e a 5° do lado
 * comprido, são 114 m em cada 401. Aí voa-se mais uma linha, a meio das duas, só
 * nesse troço; e a meio dessas, se ainda faltar.
 *
 * Onde a grelha já chega não se acrescenta nada. Junto de um lado oblíquo de uma
 * área larga uma das duas linhas passa sempre ao lado, e a distância nunca é maior
 * do que a dela: a meio, meio espaçamento.
 *
 * Tudo em metros, no referencial em que as linhas são horizontais.
 */

/** Mais longe do que isto de todas as linhas (× espaçamento) está por cobrir... */
const FAR_K = 0.75
/** ...salvo mais perto de uma linha do que da outra: aí é a distância à outra, com esta folga. */
const OBLIQUE_K = 1.05
/** Quantas vezes se parte um intervalo ao meio à procura de uma falha. */
const LOOK_DEPTH = 2
/** Um troço por cobrir mais curto do que isto (× espaçamento) não vale uma linha. */
const MIN_GAP_K = 0.25
/** O que a linha nova entra ao lado das vizinhas (× espaçamento). */
const JOIN_K = 0.5
/** E quantas se parte, no máximo, enquanto faltarem linhas. */
const MAX_DEPTH = 5
/** Uma linha a esta distância de um vértice corre ao longo de um lado (m). */
const ON_EDGE_M = 0.4
/** E voa-se ao lado dele, a esta distância (m), como em generateFlightLines. */
const BESIDE_M = 0.6

/** Intervalos [a, b] de x em que a horizontal `y` está dentro dos anéis (par-ímpar). */
function insideAt(rings, y) {
  const xs = []
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[j]
      const [bx, by] = ring[i]
      if (ay > y !== by > y) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay))
    }
  xs.sort((a, b) => a - b)
  const out = []
  for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]])
  return out
}

/** O que sobra de [a, b] fora dos intervalos `cuts`, por qualquer ordem. */
function outside([a, b], cuts) {
  const out = []
  let from = a
  for (const [ca, cb] of [...cuts].sort((p, q) => p[0] - q[0])) {
    if (cb <= from) continue
    if (ca >= b) break
    if (ca > from) out.push([from, ca])
    from = cb
  }
  if (from < b) out.push([from, b])
  return out
}

/**
 * @param {number[][][]} rings contorno e buracos da área
 * @param {number[]} ys as linhas da grelha, por ordem crescente
 * @param {number} spacing
 * @returns {Array<{y: number, x0: number, x1: number}>} os troços a acrescentar,
 *   por ordem de y
 */
export function missingRows(rings, ys, spacing) {
  const vertexYs = rings.flatMap((r) => r.map((p) => p[1]))
  const minY = Math.min(...vertexYs)
  const maxY = Math.max(...vertexYs)
  const onEdge = (y) => vertexYs.some((v) => Math.abs(v - y) <= ON_EDGE_M)
  const rowAt = (y) => ({
    y,
    parts: onEdge(y)
      ? [...insideAt(rings, y - BESIDE_M), ...insideAt(rings, y + BESIDE_M)]
      : insideAt(rings, y),
  })
  const added = []
  /**
   * O intervalo entre duas linhas vizinhas, de `lo` a `hi`.
   * @param {Array<{y: number, parts: number[][]}>} known as da grelha que o
   *   limitam e as que nele já se acrescentaram
   * @param {number[]} grid a altura das da grelha
   */
  const fill = (lo, hi, known, grid, depth) => {
    const y = (lo + hi) / 2
    const far = Math.max(
      FAR_K * spacing,
      ...grid.map((g) => Math.min(spacing, OBLIQUE_K * Math.abs(g - y))),
    )
    const near = known.filter((row) => Math.abs(row.y - y) < far)
    // até onde cada vizinha chega nesta altura
    const reached = near.flatMap((row) => {
      const more = Math.sqrt(far * far - (row.y - y) ** 2)
      return row.parts.map(([a, b]) => [a - more, b + more])
    })
    const beside = near.flatMap((row) => row.parts)
    const parts = []
    for (const span of insideAt(rings, y)) {
      const gaps = outside(span, reached).filter(([a, b]) => b - a > MIN_GAP_K * spacing)
      for (const [a, b] of outside(span, beside)) {
        if (!gaps.some((g) => g[0] < b && g[1] > a)) continue
        const x0 = Math.max(span[0], a - JOIN_K * spacing)
        const x1 = Math.min(span[1], b + JOIN_K * spacing)
        const last = parts[parts.length - 1]
        // dois troços da mesma linha que se tocam são um
        if (last && x0 <= last[1]) last[1] = x1
        else parts.push([x0, x1])
      }
    }
    if (parts.length) known.push({ y, parts })
    for (const [x0, x1] of parts) added.push({ y, x0, x1 })
    if (depth >= (parts.length ? MAX_DEPTH : LOOK_DEPTH)) return
    fill(lo, y, known, grid, depth + 1)
    fill(y, hi, known, grid, depth + 1)
  }
  const rows = ys.map(rowAt)
  for (let i = 0; i <= rows.length; i++) {
    const [below, above] = [rows[i - 1], rows[i]]
    const known = [below, above].filter(Boolean)
    const grid = known.map((row) => row.y)
    fill(below?.y ?? minY, above?.y ?? maxY, known, grid, 1)
  }
  return added.sort((a, b) => a.y - b.y || a.x0 - b.x0)
}

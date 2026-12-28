/**
 * TERRAIN FOLLOW — modelo digital de terreno e adaptação das linhas de voo.
 *
 * Convenções (iguais às de geo.js):
 *  - Coordenadas em WGS84 (EPSG:4326), sempre na ordem [lon, lat].
 *  - Todas as distâncias e elevações em metros.
 *
 * Fonte de elevação: tiles "Terrarium" do dataset público da AWS
 * (elevation-tiles-prod), sem chave de API. Cada píxel do PNG codifica a
 * elevação nos canais RGB:
 *
 *     elevação_m = (R × 256 + G + B / 256) − 32768
 *
 * O esquema de tiles é o XYZ/Web Mercator habitual (z/x/y.png).
 *
 * Notas de arquitetura: só `loadTerrain` toca em APIs de browser
 * (fetch / createImageBitmap / canvas). Tudo o resto — descodificação,
 * projeção, simplificação de perfis e geração dos waypoints — é matemática
 * pura e corre em Node, o que permite testar `terrainFollowLines` com um
 * objeto `terrain` sintético (basta um `elevationAt(lon, lat)`).
 */

import { TERRARIUM_DATUM } from './verticalDatum.js'
import { withTileCache } from './tileCache.js'
import { M_PER_DEG_LAT, metersPerDegLon } from './units.js'
import { AppError, ptMessage } from './appError.js'
import {
  TERRAIN_ZOOM,
  TERRAIN_ZOOM_MAX,
  MAX_TERRAIN_TILES,
  MAX_FAIL_RATIO,
  MAX_CONCURRENT_FETCHES,
  TILE_TIMEOUT_MS,
  GLOBAL_TERRAIN_RESOLUTION_M,
  SPIKE_M,
  SPIKE_MIN_NEIGHBOURS,
  SPIKE_SUPPORT_DIVISOR,
  TERRAIN_STEP_M,
  TERRAIN_MIN_STEP_M,
  TERRAIN_TOLERANCE_M,
  MAX_PROFILE_POINTS,
  CORRIDOR_HALF_WIDTH_M,
  MIN_SAFE_REL_M,
  MIN_WAYPOINT_DIST_M,
  SLOPE_GRID,
  SLOPE_MIN_POINTS,
} from '../mission/limits/terrain.js'

export { TILE_TIMEOUT_MS, MIN_SAFE_REL_M } from '../mission/limits/terrain.js'

const TERRARIUM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'

const DEFAULT_TILE_SIZE = 256 // lado dos tiles Terrarium, em píxeis

/** Latitude limite do Web Mercator (a projeção diverge nos polos). */
const MERCATOR_MAX_LAT = 85.05112878

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

/* ------------------------------------------------------------------ *
 * 1) Descodificação Terrarium
 * ------------------------------------------------------------------ */

/**
 * Converte um píxel Terrarium (RGB) em elevação, em metros.
 * Função pura — é o núcleo testável de toda a leitura dos tiles.
 *
 * @param {number} r canal vermelho (0–255)
 * @param {number} g canal verde (0–255)
 * @param {number} b canal azul (0–255)
 * @returns {number} elevação em metros (pode ser negativa: batimetria)
 */
export function decodeTerrarium(r, g, b) {
  return r * 256 + g + b / 256 - 32768
}

/* ------------------------------------------------------------------ *
 * 2) Projeção Web Mercator ↔ tiles/píxeis
 * ------------------------------------------------------------------ */

/**
 * Índices XYZ (inteiros) do tile que contém o ponto, no zoom dado.
 * Fórmula padrão do Web Mercator (esférico), com a latitude limitada aos
 * ±85.05112878° suportados pela projeção e os índices presos ao domínio
 * válido [0, 2^z − 1].
 *
 * @param {number} lon longitude em graus
 * @param {number} lat latitude em graus
 * @param {number} z nível de zoom
 * @returns {{x: number, y: number}}
 */
export function lonLatToTile(lon, lat, z) {
  const n = 2 ** z
  const px = lonLatToPixel(lon, lat, z, 1) // tileSize = 1 → coordenadas em tiles
  return {
    x: clamp(Math.floor(px.x), 0, n - 1),
    y: clamp(Math.floor(px.y), 0, n - 1),
  }
}

/**
 * Coordenadas de píxel GLOBAIS (fracionárias) no mosaico completo do zoom.
 * A origem é o canto noroeste do mundo; o mosaico tem 2^z × tileSize píxeis
 * de lado. A parte inteira dividida por `tileSize` dá o tile; o resto dá a
 * posição dentro do tile.
 *
 * @param {number} lon longitude em graus
 * @param {number} lat latitude em graus
 * @param {number} z nível de zoom
 * @param {number} [tileSize=256] lado do tile em píxeis
 * @returns {{x: number, y: number}}
 */
export function lonLatToPixel(lon, lat, z, tileSize = DEFAULT_TILE_SIZE) {
  const scale = 2 ** z * tileSize
  const latC = clamp(lat, -MERCATOR_MAX_LAT, MERCATOR_MAX_LAT)
  const latRad = (latC * Math.PI) / 180
  // Math.asinh(Math.tan(φ)) é a forma numericamente estável de
  // ln(tan(φ) + sec(φ)), a ordenada de Mercator.
  const y = (1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2
  return {
    x: ((lon + 180) / 360) * scale,
    y: y * scale,
  }
}

/* ------------------------------------------------------------------ *
 * 3) Carregamento dos tiles (browser)
 * ------------------------------------------------------------------ */

/** Canvas fora do DOM se possível; senão, um <canvas> normal. */
function createCanvas(width, height) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    return canvas
  }
  return null
}

/** Descarrega um PNG e devolve { data, width, height } com os píxeis RGBA. */
async function fetchTilePixels(url, doFetch, despike = true) {
  const res = await doFetch(url)
  if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : '?'} em ${url}`)
  const blob = await res.blob()
  // CRÍTICO: sem estas opções o browser pode aplicar conversão de espaço de
  // cor / alfa pré-multiplicado ao PNG — um desvio de ±1 no canal R equivale
  // a ±256 m de elevação (picos em cone no relevo).
  const bitmap = await createImageBitmap(blob, {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  })
  try {
    const { width, height } = bitmap
    const canvas = createCanvas(width, height)
    if (!canvas) throw new AppError('terrain.unsupported', { d: 'canvas' })
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new AppError('terrain.unsupported', { d: 'canvas 2d' })
    ctx.drawImage(bitmap, 0, 0)
    const img = ctx.getImageData(0, 0, width, height)
    // Descodifica já para metros (Float32) e remove picos residuais
    const elev = new Float32Array(width * height)
    const d = img.data
    for (let i = 0, p = 0; p < elev.length; i += 4, p++) {
      elev[p] = decodeTerrarium(d[i], d[i + 1], d[i + 2])
    }
    if (despike) despikeElevations(elev, width, height)
    return { elev, width, height }
  } finally {
    if (typeof bitmap.close === 'function') bitmap.close()
  }
}

/**
 * Remove picos isolados (outliers) numa grelha de elevações, in-place:
 * um píxel que difira mais de `thresholdM` da mediana dos seus vizinhos 3×3
 * é substituído por essa mediana. Cristas e vales reais têm suporte espacial
 * e não são afetados; erros pontuais de descodificação/dados desaparecem.
 */
export function despikeElevations(elev, width, height, thresholdM = SPIKE_M) {
  const orig = Float32Array.from(elev)
  const viz = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      viz.length = 0
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy
        if (ny < 0 || ny >= height) continue
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          if (nx < 0 || nx >= width) continue
          if (dx === 0 && dy === 0) continue
          const v = orig[ny * width + nx]
          // uma orla sem dados (bordo do mosaico) não conta como vizinho
          if (Number.isFinite(v)) viz.push(v)
        }
      }
      if (viz.length < SPIKE_MIN_NEIGHBOURS) continue
      const i = y * width + x
      if (!Number.isFinite(orig[i])) continue
      // um valor real (crista, esporão) tem pelo menos 2 vizinhos em 8 ao
      // seu nível — proporcional aos vizinhos que há; um erro pontual de
      // descodificação não tem nenhum
      let suporte = 0
      for (const v of viz) if (Math.abs(v - orig[i]) <= thresholdM) suporte++
      if (suporte >= Math.max(1, Math.ceil(viz.length / SPIKE_SUPPORT_DIVISOR))) continue
      viz.sort((a, b) => a - b)
      const mediana = viz[Math.floor(viz.length / 2)]
      if (Math.abs(orig[i] - mediana) > thresholdM) elev[i] = mediana
    }
  }
  return elev
}

/**
 * Filtro de picos sobre o MOSAICO (M2-T12): cada tile é filtrado com uma
 * orla de 1 píxel copiada dos tiles vizinhos, para a vizinhança 3×3 ser
 * completa também nos bordos e cantos. Tile a tile, a ponta de um esporão
 * ou uma crista de 1 píxel que cruzasse o bordo via só 3–5 vizinhos e era
 * rebaixada (300 → 100 m, para o lado inseguro).
 * @param {Map<string, {elev: Float32Array, width: number, height: number}>} tiles por «x/y»
 */
export function despikeMosaic(tiles) {
  for (const [key, tile] of tiles) {
    const [tx, ty] = key.split('/').map(Number)
    const { width: w, height: h } = tile
    const W = w + 2
    const H = h + 2
    const padded = new Float32Array(W * H).fill(NaN)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) padded[(y + 1) * W + (x + 1)] = tile.elev[y * w + x]
    const nb = (dx, dy) => {
      const t = tiles.get(`${tx + dx}/${ty + dy}`)
      return t && t.width === w && t.height === h ? t : null
    }
    const n = nb(0, -1)
    const s = nb(0, 1)
    const e = nb(1, 0)
    const o = nb(-1, 0)
    if (n) for (let x = 0; x < w; x++) padded[x + 1] = n.elev[(h - 1) * w + x]
    if (s) for (let x = 0; x < w; x++) padded[(H - 1) * W + x + 1] = s.elev[x]
    if (o) for (let y = 0; y < h; y++) padded[(y + 1) * W] = o.elev[y * w + (w - 1)]
    if (e) for (let y = 0; y < h; y++) padded[(y + 1) * W + (W - 1)] = e.elev[y * w]
    const no = nb(-1, -1)
    const ne = nb(1, -1)
    const so = nb(-1, 1)
    const se = nb(1, 1)
    if (no) padded[0] = no.elev[(h - 1) * w + (w - 1)]
    if (ne) padded[W - 1] = ne.elev[(h - 1) * w]
    if (so) padded[(H - 1) * W] = so.elev[w - 1]
    if (se) padded[(H - 1) * W + (W - 1)] = se.elev[0]
    despikeElevations(padded, W, H)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) tile.elev[y * w + x] = padded[(y + 1) * W + (x + 1)]
  }
  return tiles
}

/** Ponto dentro de um anel (regra par-ímpar), em lon/lat. */
function pointInRing(lon, lat, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/**
 * Executa `worker` sobre `items` com, no máximo, `limit` tarefas em voo.
 * Pool simples de "runners" que consomem um contador partilhado — evita
 * disparar centenas de pedidos de uma vez.
 */
async function runPool(items, limit, worker) {
  const results = new Array(items.length)
  let next = 0
  const runners = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    for (;;) {
      const i = next++
      if (i >= items.length) return
      results[i] = await worker(items[i], i)
    }
  })
  await Promise.all(runners)
  return results
}

/**
 * Descarrega o modelo de terreno que cobre a bbox e devolve um amostrador.
 *
 * Cobre o intervalo de tiles da bbox com **1 tile de margem** em todas as
 * direções (dá folga à interpolação e a buffers/expansões da área). Os PNGs
 * são descarregados em paralelo (limite de ~8 pedidos), convertidos em
 * `Uint8ClampedArray` (ImageData) e guardados num `Map` indexado por "x/y" —
 * a amostragem passa a ser aritmética pura, sem alocações.
 *
 * Tolerância a falhas: tiles isolados que falhem ficam simplesmente em falta
 * (`elevationAt` devolve `null` nessas zonas); se falharem mais de 20% dos
 * tiles, considera-se que o modelo não é utilizável e lança-se um erro.
 *
 * @param {[number, number, number, number]} bbox [minLon, minLat, maxLon, maxLat]
 * @param {{ zoom?: number, fetchImpl?: typeof fetch, urlTemplate?: string, cacheStorage?: any, tileTimeoutMs?: number }} [opts]
 * @returns {Promise<{zoom: number, bbox: number[], requestedBbox: number[], tileCount: number, tileSize: number,
 *   failedCount: number, cachedCount: number, cacheEnabled: boolean, verticalDatum: object, elevationAt: (lon: number, lat: number) => number|null}>}
 */
export async function loadTerrain(bbox, opts = {}) {
  const {
    zoom = TERRAIN_ZOOM,
    fetchImpl = fetch,
    urlTemplate = TERRARIUM_URL,
    tileTimeoutMs = TILE_TIMEOUT_MS,
  } = opts
  if (!Array.isArray(bbox) || bbox.length < 4 || !bbox.every((v) => Number.isFinite(v))) {
    throw new AppError('terrain.bbox-invalid', {})
  }
  const z = clamp(Math.round(zoom), 0, TERRAIN_ZOOM_MAX)

  // `fetch` desligado do objeto global rebenta em vários browsers
  // ("Illegal invocation") — reassociar ao globalThis resolve.
  const doFetch =
    typeof fetchImpl === 'function'
      ? fetchImpl === globalThis.fetch
        ? globalThis.fetch.bind(globalThis)
        : fetchImpl
      : null
  if (!doFetch) throw new AppError('terrain.unsupported', { d: 'fetch' })
  // cache persistente a frente da rede (tiles imutaveis); sem Cache API e
  // o fetch simples, com as mesmas estatisticas a zero
  const cached = withTileCache(doFetch, { cacheStorage: opts.cacheStorage ?? null })
  const fetchTile = cached.fetch
  if (typeof createImageBitmap !== 'function') {
    throw new AppError('terrain.unsupported', { d: 'createImageBitmap' })
  }

  const minLon = Math.min(bbox[0], bbox[2])
  const maxLon = Math.max(bbox[0], bbox[2])
  const minLat = Math.min(bbox[1], bbox[3])
  const maxLat = Math.max(bbox[1], bbox[3])

  // Cantos NO e SE → intervalo de tiles, com 1 tile de margem
  const nw = lonLatToTile(minLon, maxLat, z)
  const se = lonLatToTile(maxLon, minLat, z)
  const n = 2 ** z
  const x0 = clamp(Math.min(nw.x, se.x) - 1, 0, n - 1)
  const x1 = clamp(Math.max(nw.x, se.x) + 1, 0, n - 1)
  const y0 = clamp(Math.min(nw.y, se.y) - 1, 0, n - 1)
  const y1 = clamp(Math.max(nw.y, se.y) + 1, 0, n - 1)

  const wanted = []
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) wanted.push({ x, y })
  }
  if (wanted.length > MAX_TERRAIN_TILES) {
    throw new AppError('terrain.too-large', {})
  }

  const tiles = new Map()
  let failed = 0
  let failedTiles = []
  let tileSize = DEFAULT_TILE_SIZE

  const fetchOne = async ({ x, y }) => {
    const url = urlTemplate
      .replace('{z}', String(z))
      .replace('{x}', String(x))
      .replace('{y}', String(y))
    let timer
    try {
      const px = await Promise.race([
        // os picos filtram-se depois, sobre o mosaico (despikeMosaic)
        fetchTilePixels(url, fetchTile, false),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('tile timeout')), tileTimeoutMs)
        }),
      ])
      tiles.set(`${x}/${y}`, px)
      if (px.width > 0) tileSize = px.width
    } catch {
      failed++ // tile isolado em falta (ou preso): a zona fica sem dados
      failedTiles.push({ x, y })
    } finally {
      clearTimeout(timer)
    }
  }
  await runPool(wanted, MAX_CONCURRENT_FETCHES, fetchOne)
  // Um tile falhado (ou preso) é um buraco de ~7,5 km de lado a zoom 12
  // que a caixa dava como coberto (M2-T1 da revisão da matemática): pede-se
  // outra vez cada um antes de dar o relevo como pronto; o que falhar à
  // segunda fica sem dados e o preflight bloqueia a rota que o atravesse.
  if (failedTiles.length > 0) {
    const again = failedTiles
    failedTiles = []
    failed = 0
    await runPool(again, MAX_CONCURRENT_FETCHES, fetchOne)
  }

  if (wanted.length === 0 || failed > wanted.length * MAX_FAIL_RATIO) {
    throw new AppError('terrain.download-failed', {})
  }
  despikeMosaic(tiles)

  /** Elevação de um píxel global (inteiro), ou null se o tile não existir. */
  const samplePixel = (gx, gy) => {
    const tx = Math.floor(gx / tileSize)
    const ty = Math.floor(gy / tileSize)
    const tile = tiles.get(`${tx}/${ty}`)
    if (!tile) return null
    const lx = clamp(gx - tx * tileSize, 0, tile.width - 1)
    const ly = clamp(gy - ty * tileSize, 0, tile.height - 1)
    return tile.elev[ly * tile.width + lx]
  }

  /**
   * Elevação interpolada bilinearmente entre os 4 píxeis vizinhos.
   * Os píxeis são amostrados no seu centro, daí o desvio de meio píxel.
   * Vizinhos em falta (tile não descarregado) são ignorados e os pesos
   * renormalizados; sem nenhum vizinho válido, devolve null.
   */
  const elevationAt = (lon, lat) => {
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null
    const p = lonLatToPixel(lon, lat, z, tileSize)
    const fx = p.x - 0.5
    const fy = p.y - 0.5
    const gx0 = Math.floor(fx)
    const gy0 = Math.floor(fy)
    const tx = fx - gx0
    const ty = fy - gy0

    let acc = 0
    let wsum = 0
    for (let dy = 0; dy < 2; dy++) {
      const wy = dy === 0 ? 1 - ty : ty
      if (wy <= 0) continue
      for (let dx = 0; dx < 2; dx++) {
        const w = wy * (dx === 0 ? 1 - tx : tx)
        if (w <= 0) continue
        const v = samplePixel(gx0 + dx, gy0 + dy)
        if (v === null) continue
        acc += w * v
        wsum += w
      }
    }
    return wsum > 0 ? acc / wsum : null
  }

  // A caixa devolvida é a dos tiles descarregados (com o tile de margem),
  // e não a pedida: é onde há dados, e deixa as rotas que saem do contorno
  // (círculos, margem da área) cobertas sem nova descarga
  const tileLon = (x) => (x / n) * 360 - 180
  const tileLat = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI
  return {
    zoom: z,
    bbox: [tileLon(x0), tileLat(y1 + 1), tileLon(x1 + 1), tileLat(y0)],
    requestedBbox: [minLon, minLat, maxLon, maxLat],
    tileCount: tiles.size,
    tileSize,
    failedCount: failed,
    cachedCount: cached.stats.hits,
    cacheEnabled: cached.enabled,
    verticalDatum: TERRARIUM_DATUM,
    elevationAt,
  }
}

/**
 * O mesmo relevo com um `elevationAt` que nunca lança: um ponto que não se
 * consegue ler fica sem dados (null), como fora da janela, e o preflight
 * bloqueia a rota que lá passe.
 * @template {{elevationAt?: (lon: number, lat: number) => number|null}} T
 * @param {T} data
 * @returns {T}
 */
export function withSafeElevation(data) {
  const { elevationAt } = data
  if (typeof elevationAt !== 'function' || ORIGINAL_READ.has(elevationAt)) return data
  const safe = (lon, lat) => {
    try {
      return elevationAt(lon, lat)
    } catch {
      return null
    }
  }
  ORIGINAL_READ.set(safe, elevationAt)
  return { ...data, elevationAt: safe }
}

/** A leitura de origem de cada `elevationAt` de withSafeElevation. */
const ORIGINAL_READ = new WeakMap()

/**
 * O relevo com a leitura de origem, que lança num ponto que não se consegue
 * ler: para o seguimento de terreno distinguir um relevo estragado de um ponto
 * sem dados.
 * @param {any} terrain
 */
export function withOriginalElevation(terrain) {
  const read = ORIGINAL_READ.get(terrain?.elevationAt)
  return read ? { ...terrain, elevationAt: read } : terrain
}

/* ------------------------------------------------------------------ *
 * 4) Simplificação do perfil (Douglas-Peucker 1D)
 * ------------------------------------------------------------------ */

/**
 * Douglas-Peucker a uma dimensão sobre um perfil `[{ distM, value }]`.
 *
 * Ao contrário do DP clássico (distância perpendicular a uma reta 2D), aqui
 * o que interessa é o desvio VERTICAL: mantém-se o conjunto mínimo de pontos
 * tal que a interpolação linear entre eles nunca se afasta mais de
 * `toleranceM` do perfil original. É exatamente o critério de um "terrain
 * follow" — poucos waypoints, sem que o drone se desvie do relevo.
 *
 * Implementação iterativa (pilha explícita) para não estourar a stack em
 * perfis longos.
 *
 * @param {Array<{distM: number, value: number}>} points perfil, com distM crescente
 * @param {number} toleranceM tolerância vertical em metros (0 → mantém tudo)
 * @returns {number[]} índices retidos, ordenados, incluindo sempre 0 e o último
 */
export function simplifyProfile(points, toleranceM) {
  if (!Array.isArray(points) || points.length === 0) return []
  const n = points.length
  if (n <= 2) return n === 1 ? [0] : [0, 1]

  const tol = Number.isFinite(toleranceM) && toleranceM > 0 ? toleranceM : 0
  if (tol === 0) return Array.from({ length: n }, (_, i) => i)

  const keep = new Uint8Array(n)
  keep[0] = 1
  keep[n - 1] = 1

  const stack = [[0, n - 1]]
  while (stack.length > 0) {
    const [i0, i1] = stack.pop()
    if (i1 <= i0 + 1) continue

    const d0 = points[i0].distM
    const v0 = points[i0].value
    const dd = points[i1].distM - d0
    // Segmento degenerado (distâncias iguais) → compara-se só em altura
    const slope = Math.abs(dd) > 1e-9 ? (points[i1].value - v0) / dd : 0

    let worst = -1
    let worstIdx = -1
    for (let i = i0 + 1; i < i1; i++) {
      const predicted = v0 + slope * (points[i].distM - d0)
      const dev = Math.abs(points[i].value - predicted)
      if (Number.isFinite(dev) && dev > worst) {
        worst = dev
        worstIdx = i
      }
    }

    if (worstIdx >= 0 && worst > tol) {
      keep[worstIdx] = 1
      stack.push([i0, worstIdx], [worstIdx, i1])
    }
  }

  const out = []
  for (let i = 0; i < n; i++) if (keep[i]) out.push(i)
  return out
}

/* ------------------------------------------------------------------ *
 * 5) Terrain follow sobre as linhas de voo
 * ------------------------------------------------------------------ */

/**
 * Um perfil sem pontos a menos de MIN_WAYPOINT_DIST_M uns dos outros, que a aeronave
 * saltava. Só saem os que o relevo pediu: os `fixed` (pontas, dobras, fotografias) ficam
 * sempre, no seu sítio. Dos outros ficam os mais altos, e os vizinhos de um que sai sobem
 * o que faltar para a rota não passar em lado nenhum abaixo do perfil que lá estava.
 * @template {{s: number, h: number, fixed?: boolean}} T
 * @param {T[]} nodes por ordem de `s` (m ao longo do troço), com a altura `h`
 * @returns {T[]} os próprios nós, com `h` mudado nos que subiram
 */
export function spacedProfile(nodes) {
  const kept = new Set(nodes.filter((n) => n.fixed))
  const crowded = (n) => {
    for (const k of kept) if (Math.abs(k.s - n.s) < MIN_WAYPOINT_DIST_M) return true
    return false
  }
  const free = nodes.filter((n) => !n.fixed).sort((a, b) => b.h - a.h)
  for (const n of free) if (!crowded(n)) kept.add(n)
  if (kept.size === nodes.length) return nodes
  const out = nodes.filter((n) => kept.has(n))
  for (const n of nodes) {
    if (kept.has(n)) continue
    const j = out.findIndex((k) => k.s >= n.s)
    const [a, b] = [out[j - 1], out[j]]
    if (!a || !b) continue
    const t = (n.s - a.s) / (b.s - a.s || 1)
    const lacks = n.h - (a.h + (b.h - a.h) * t)
    if (!(lacks > 1e-9)) continue
    const [up, share] = t < 0.5 ? [a, 1 - t] : [b, t]
    up.h = Math.ceil((up.h + lacks / share) * 10 - 1e-6) / 10
  }
  return out
}

/** Comprimento aproximado de um segmento curto (metros por grau locais). */
function segmentLengthM(a, b) {
  const midLat = (a[1] + b[1]) / 2
  const dx = (b[0] - a[0]) * metersPerDegLon(midLat)
  const dy = (b[1] - a[1]) * M_PER_DEG_LAT
  return Math.hypot(dx, dy)
}

/**
 * A altura relativa abaixo da qual se avisa: MIN_SAFE_REL_M, ou, com o magnetómetro
 * (`disc`), que voa a 10–15 m por norma, a altura pedida menos a tolerância — o voo desce
 * abaixo do que faria em terreno plano à cota de onde descola.
 * @param {{agl: number, toleranceM: number, disc?: boolean}} o
 */
export const minSafeRelM = ({ agl, toleranceM, disc = false }) =>
  disc ? Math.min(MIN_SAFE_REL_M, Math.max(0, agl - toleranceM)) : MIN_SAFE_REL_M

/**
 * TERRAIN FOLLOW — converte linhas de voo planas em waypoints com altura
 * relativa ao ponto de descolagem, seguindo o relevo.
 *
 * Para cada segmento (já em ordem de voo, serpentina) — e também para a
 * LIGAÇÃO recta que a serpentina voa do fim de um segmento ao início do
 * seguinte; os pontos dessa ligação contam para o segmento a que conduzem em
 * `perLine` e ficam registados à parte em `perLink`:
 *  1. densifica a cada `stepM` metros (interpolação linear em lon/lat — os
 *     segmentos têm poucos km, o erro face à geodésica é desprezável);
 *  2. amostra `terrain.elevationAt` em cada ponto do perfil;
 *  3. simplifica o perfil com Douglas-Peucker 1D e tolerância `toleranceM`;
 *  4. os pontos retidos tornam-se waypoints `[lon, lat, alturaRel]`, com
 *     `alturaRel = agl + (elev − refElev)` arredondada a 0.1 m.
 *
 * `refElev` é a elevação do ponto de descolagem: as alturas exportadas são
 * relativas a ele (é assim que o DJI interpreta os waypoints "relative to
 * take-off point"). Pontos sem dados de elevação herdam a última elevação
 * válida (ou `refElev`, se ainda não houver nenhuma).
 *
 * A altura de cada ponto conta com o relevo de um corredor de
 * ±`corridorM` em torno do eixo, não só com o do eixo: usa-se o ponto mais
 * alto do corredor (ver CORRIDOR_HALF_WIDTH_M acima). A subida é limitada a
 * `aglCapM` acima do solo SÓ quando o chamador o dá (por omissão não há
 * tecto: a altura é decisão do operador); onde o tecto trava, a folga fica menor do que a
 * pedida e isso vem em `clearanceMinM` e num aviso.
 *
 * Cada linha pode ser um segmento [[lonA,latA],[lonB,latB]] (as faixas da
 * área) ou uma polilinha com dobras (as passagens do corredor): cada troço
 * entre vértices consecutivos é perfilado à parte e os vértices ficam todos,
 * porque são eles que dão a forma à passagem. `vertexIndex[i][j]` diz em
 * que índice de `waypoints` ficou o vértice j da linha i, para quem tem
 * acções presas aos vértices (a foto por waypoint do corredor) as reindexar.
 *
 * @param {{verticalDatum: object, elevationAt: (lon: number, lat: number) => number|null,
 *   resolutionM?: number}} terrain
 * @param {Array<Array<[number, number]>>} lines segmentos ou polilinhas [[lon,lat], ...]
 * @param {{agl?: number, refElev?: number, toleranceM?: number, stepM?: number,
 *   corridorM?: number, aglCapM?: number,
 *   linkVia?: ((p: number[], q: number[]) => number[][])|null, disc?: boolean}} [opts]
 *   `corridorM` 0 desliga o corredor e reproduz o comportamento anterior (só o eixo)
 * @returns {{waypoints: Array<[number, number, number]>, perLine: number[],
 *   perLink: number[], vertexIndex: number[][], elevMin: number|null, elevMax: number|null,
 *   corridorM: number, corridorRiseMaxM: number, clearanceMinM: number|null,
 *   cappedCount: number, noDataCount: number, sampleCount: number,
 *   warnings: Array<{code: string, params: any, message: string}>}}
 */
export function terrainFollowLines(
  terrain,
  lines,
  {
    agl,
    refElev,
    toleranceM = TERRAIN_TOLERANCE_M,
    stepM = TERRAIN_STEP_M,
    corridorM = CORRIDOR_HALF_WIDTH_M,
    aglCapM = null,
    // (p, q) => pontos intermédios da ligação p→q (o contorno de uma zona a
    // não sobrevoar, src/mission/noFly.js); null = ligação recta
    linkVia = null,
    // o corredor em círculo à volta de cada ponto, em vez de só na
    // perpendicular ao rumo: a altura passa a ser função do sítio, a mesma
    // para duas linhas que se cruzem (o magnetómetro, #140)
    disc = false,
  } = {},
) {
  const waypoints = []
  const perLine = []
  const perLink = []
  const vertexIndex = []
  const warnings = []

  const half = Number.isFinite(corridorM) && corridorM > 0 ? corridorM : 0
  const empty = {
    waypoints,
    perLine,
    perLink,
    vertexIndex,
    elevMin: null,
    elevMax: null,
    corridorM: half,
    corridorRiseMaxM: 0,
    clearanceMinM: null,
    cappedCount: 0,
    noDataCount: 0,
    sampleCount: 0,
    warnings,
  }
  if (!Array.isArray(lines) || lines.length === 0) return empty

  const sampler = typeof terrain?.elevationAt === 'function' ? terrain.elevationAt : null
  // Resolução do relevo (MDT importado) ou a do Terrarium (~30 m): o eixo
  // é densificado a meia resolução (pelo menos 1 m), e não aos 40 m de
  // antes, que deixavam a crista entre duas amostras 7/11/20 m abaixo do
  // planeado numa cumeada com flancos de 20°/30°/45° (M2-T2). O
  // Douglas-Peucker continua a reter só os pontos que a tolerância exige:
  // em terreno plano ou uniforme o resultado é o mesmo; numa crista fica o
  // ponto da crista.
  const resolutionM =
    Number.isFinite(terrain?.resolutionM) && terrain.resolutionM > 0
      ? terrain.resolutionM
      : GLOBAL_TERRAIN_RESOLUTION_M
  const ref = Number.isFinite(refElev) ? refElev : 0
  const height = Number.isFinite(agl) ? agl : 0
  const tol = Number.isFinite(toleranceM) && toleranceM > 0 ? toleranceM : 0
  const step = Math.min(
    Number.isFinite(stepM) && stepM > 0 ? Math.max(TERRAIN_MIN_STEP_M, stepM) : TERRAIN_STEP_M,
    Math.max(TERRAIN_MIN_STEP_M, resolutionM / 2),
  )
  // margem de subida que o tecto ainda consente sobre a altura pedida
  const riseAllowed = Number.isFinite(aglCapM) ? Math.max(0, aglCapM - height) : Infinity
  // deslocamentos laterais amostrados de cada lado do eixo
  const offsets = half > 0 ? [half / 2, half] : []
  // ou, em círculo, oito direcções fixas a cada distância (leste, norte, em m)
  const ring = disc
    ? offsets.flatMap((r) =>
        Array.from({ length: 8 }, (_, k) => [
          r * Math.cos((k * Math.PI) / 4),
          r * Math.sin((k * Math.PI) / 4),
        ]),
      )
    : []

  let elevMin = Infinity
  let elevMax = -Infinity
  let minRel = Infinity
  let noDataCount = 0
  let sampleCount = 0
  let lastValid = null
  let corridorRiseMaxM = 0
  let clearanceMinM = Infinity
  let cappedCount = 0

  // Perfil de um troço recto a→b: densifica, amostra o relevo, simplifica e
  // devolve os pontos retidos (spacedProfile), extremos incluídos.
  const profileWaypoints = (a, b) => {
    // 1) Densificação a cada `step` metros
    const lenM = segmentLengthM(a, b)
    let nSteps = lenM > 0 ? Math.max(1, Math.ceil(lenM / step)) : 0
    if (nSteps + 1 > MAX_PROFILE_POINTS) nSteps = MAX_PROFILE_POINTS - 1

    // Versor perpendicular ao troço, em graus por metro deslocado, para
    // amostrar o corredor de cada lado do eixo.
    const midLat = (a[1] + b[1]) / 2
    const mPerLon = metersPerDegLon(midLat)
    const dxM = (b[0] - a[0]) * mPerLon
    const dyM = (b[1] - a[1]) * M_PER_DEG_LAT
    const norm = Math.hypot(dxM, dyM)
    const perpLon = norm > 0 ? -dyM / norm / mPerLon : 0
    const perpLat = norm > 0 ? dxM / norm / M_PER_DEG_LAT : 0

    const profile = []
    const coords = []
    for (let i = 0; i <= nSteps; i++) {
      const t = nSteps === 0 ? 0 : i / nSteps
      const lon = a[0] + (b[0] - a[0]) * t
      const lat = a[1] + (b[1] - a[1]) * t

      // 2) Amostragem do terreno no eixo
      let elev = sampler ? sampler(lon, lat) : null
      sampleCount++
      if (Number.isFinite(elev)) {
        lastValid = elev
        if (elev < elevMin) elevMin = elev
        if (elev > elevMax) elevMax = elev
      } else {
        noDataCount++
        elev = lastValid !== null ? lastValid : ref
      }

      // 2b) O corredor: o ponto mais alto de cada lado manda na altura. As
      //     amostras sem dados são ignoradas — não contam como buraco no
      //     terreno, porque o eixo já garante um valor para este ponto.
      let top = elev
      if (sampler && disc) {
        for (const [ex, ny] of ring) {
          const e = sampler(lon + ex / mPerLon, lat + ny / M_PER_DEG_LAT)
          if (Number.isFinite(e) && e > top) top = e
        }
      } else if (sampler && norm > 0) {
        for (const off of offsets) {
          for (const side of [-1, 1]) {
            const e = sampler(lon + perpLon * off * side, lat + perpLat * off * side)
            if (Number.isFinite(e) && e > top) top = e
          }
        }
      }
      const rise = top - elev
      if (rise > corridorRiseMaxM) corridorRiseMaxM = rise
      // 2c) Tecto legal: a subida que compensa o corredor não pode levar a
      //     rota acima de `aglCapM` sobre o solo. Onde trava, a folga real
      //     fica abaixo da pedida.
      const applied = Math.min(rise, riseAllowed)
      if (applied < rise) cappedCount++
      const clearance = height + applied - rise
      if (clearance < clearanceMinM) clearanceMinM = clearance

      coords.push([lon, lat])
      // `value` já traz a subida do corredor, para a fórmula da altura
      // relativa lá em baixo continuar a ser `agl + (value − refElev)`.
      profile.push({ distM: t * lenM, value: elev + applied })
    }

    // 3) Simplificação + 4) waypoints
    const out = []
    for (const idx of simplifyProfile(profile, tol)) {
      const rel = Math.round((height + (profile[idx].value - ref)) * 10) / 10
      if (rel < minRel) minRel = rel
      const fixed = idx === 0 || idx === nSteps
      out.push({ s: profile[idx].distM, h: rel, fixed, at: coords[idx] })
    }
    return out
  }

  /**
   * Junta um troço ao que vem antes: o ponto comum tem a altura que já tinha, e o fim a
   * de `endH`, se a derem. Só sobem se for preciso, por um ponto que saia ao lado.
   */
  const addLeg = (to, leg, endH = null) => {
    if (to.length) leg[0].h = to[to.length - 1][2]
    if (endH != null) leg[leg.length - 1].h = endH
    const points = spacedProfile(/** @type {any[]} */ (leg)).map(({ at, h }) => [at[0], at[1], h])
    if (to.length) to[to.length - 1][2] = points.shift()[2]
    to.push(...points)
  }

  const validPt = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])
  let prevEnd = null
  for (const seg of lines) {
    // uma linha com um vértice inválido não se voa (como antes, quando só
    // havia segmentos de dois pontos)
    if (!Array.isArray(seg) || seg.length < 2 || !seg.every(validPt)) {
      perLine.push(0)
      perLink.push(0)
      vertexIndex.push([])
      continue
    }
    const a = seg[0]

    // 0) A LIGAÇÃO desde o fim da linha anterior. A serpentina voa do fim de
    //    uma linha ao início da seguinte em linha recta, com a altura
    //    interpolada entre os dois extremos — e só as LINHAS eram amostradas.
    //    Num polígono convexo a ligação mede o espaçamento e o relevo mal
    //    muda; num polígono côncavo, entre as duas passagens da dupla grelha
    //    ou entre células, pode ter mais de um quilómetro e cruzar uma
    //    encosta que nenhuma linha viu. Num U com uma colina de 120 m no
    //    entalhe, a ligação de 1,15 km entre duas linhas N-S passava a 17,8 m
    //    do solo com 100 m de AGL pedidos, sem aviso. Amostra-se a ligação
    //    com as mesmas regras das linhas e inserem-se os pontos interiores
    //    que a tolerância exigir (os extremos já são waypoints). Contam para
    //    a linha a que conduzem, para `perLine` continuar a somar tudo, e
    //    ficam à parte em `perLink` para quem exporta por blocos os deitar
    //    fora: cada bloco arranca da base, não do fim do bloco anterior.
    /** @type {any[]} */
    const linkLegs = []
    if (prevEnd) {
      // com contorno, a ligação é uma polilinha: cada troço é perfilado e os
      // pontos do contorno ficam todos, que são eles que a afastam da zona
      const via = typeof linkVia === 'function' ? (linkVia(prevEnd, a) ?? []) : []
      const pts = [prevEnd, ...via, a]
      for (let j = 0; j + 1 < pts.length; j++) linkLegs.push(profileWaypoints(pts[j], pts[j + 1]))
    }

    // troço a troço; o vértice partilhado por dois troços entra uma só vez
    const line = []
    const ends = [0]
    for (let j = 0; j + 1 < seg.length; j++) {
      addLeg(line, profileWaypoints(seg[j], seg[j + 1]))
      ends.push(line.length - 1)
    }
    // a ligação acaba à altura a que a linha começa
    let linkCount = 0
    if (linkLegs.length) {
      const link = [waypoints.pop()]
      linkLegs.forEach((leg, j) => addLeg(link, leg, j === linkLegs.length - 1 ? line[0][2] : null))
      line[0][2] = link[link.length - 1][2]
      // o fim da ligação já é o início da linha. Sem comprimento nenhum (um voo a
      // começar no ponto onde o anterior acaba) a ligação é só o fim da linha
      // anterior, que fica: contada a menos um, o bloco perdia o primeiro ponto
      if (link.length > 1) link.pop()
      linkCount = link.length - 1
      waypoints.push(...link)
    }
    const keptCount = line.length
    const idx = ends.map((k) => waypoints.length + k)
    waypoints.push(...line)
    vertexIndex.push(idx)
    perLine.push(linkCount + keptCount)
    perLink.push(linkCount)
    prevEnd = seg[seg.length - 1]
  }

  // Avisos operacionais
  // com código e variáveis (M3-C11): os painéis traduzem-nos; a mensagem em
  // português fica para o registo e os testes
  const warn = (code, params) => warnings.push({ code, params, message: ptMessage(code, params) })
  const safeRelM = minSafeRelM({ agl: height, toleranceM: tol, disc })
  if (Number.isFinite(minRel) && minRel < safeRelM) {
    warn('tf.min-relative', { min: minRel.toFixed(1), rec: safeRelM })
  }
  if (noDataCount > 0) {
    warn('tf.no-data', { n: noDataCount, total: sampleCount })
  }
  if (cappedCount > 0 && Number.isFinite(clearanceMinM)) {
    warn('tf.capped', {
      rise: corridorRiseMaxM.toFixed(0),
      half,
      height,
      cap: aglCapM,
      min: clearanceMinM.toFixed(0),
      n: cappedCount,
      total: sampleCount,
    })
  }

  return {
    waypoints,
    perLine,
    perLink,
    vertexIndex,
    elevMin: Number.isFinite(elevMin) ? elevMin : null,
    elevMax: Number.isFinite(elevMax) ? elevMax : null,
    corridorM: half,
    corridorRiseMaxM,
    clearanceMinM: Number.isFinite(clearanceMinM) ? clearanceMinM : null,
    cappedCount,
    // amostras do eixo sem relevo (herdaram a última cota válida): o
    // preflight bloqueia a rota que atravesse um buraco do modelo
    noDataCount,
    sampleCount,
    warnings,
  }
}

/** Resolve um sistema linear 3x3 por eliminação gaussiana (ou null). */
function solve3(A, B) {
  const M = A.map((row, i) => [...row, B[i]])
  // pivô nulo face à escala da matriz (somas em m², de 1e5 a 1e9): numa
  // faixa fina na diagonal as amostras caem numa recta e o sistema é
  // singular, mas o arredondamento (1e-10 a 1e-8) passava o limiar absoluto
  // de 1e-12 e o plano saía com qualquer inclinação
  const tol = 1e-12 * Math.max(1, ...A.flat().map(Math.abs))
  for (let c = 0; c < 3; c++) {
    let p = c
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < tol) return null
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = 0; r < 3; r++) {
      if (r === c) continue
      const f = M[r][c] / M[c][c]
      for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k]
    }
  }
  return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]]
}

/**
 * T4.5: ajusta um plano médio z = a·x + b·y + c ao terreno dentro da bbox da
 * área (amostragem n×n do DEM, mínimos quadrados em metros locais) e devolve
 * a inclinação média, o azimute descendente e a direção das curvas de nível.
 * Serve o painel de sugestões para encostas íngremes voadas com a grelha
 * nadir + terrain follow: linhas ao longo das curvas de nível e gimbal
 * ≈ −(90 − inclinação). São sugestões, não automação.
 */
export function fitSlopePlane(terrainData, ring, { n = SLOPE_GRID } = {}) {
  if (!terrainData?.elevationAt || !ring || ring.length < 3) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y] of ring) {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  const lat0 = (minY + maxY) / 2
  const mLon = metersPerDegLon(lat0)
  const mLat = M_PER_DEG_LAT

  let sx = 0
  let sy = 0
  let sz = 0
  let sxx = 0
  let syy = 0
  let sxy = 0
  let sxz = 0
  let syz = 0
  let m = 0
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const lon = minX + ((i + 0.5) / n) * (maxX - minX)
      const lat = minY + ((j + 0.5) / n) * (maxY - minY)
      // só dentro do anel: numa área em L ou diagonal a caixa envolvente
      // media encosta de fora (M2-T9)
      if (!pointInRing(lon, lat, ring)) continue
      const z = terrainData.elevationAt(lon, lat)
      if (!Number.isFinite(z)) continue
      const x = (lon - minX) * mLon
      const y = (lat - minY) * mLat
      sx += x
      sy += y
      sz += z
      sxx += x * x
      syy += y * y
      sxy += x * y
      sxz += x * z
      syz += y * z
      m += 1
    }
  }
  if (m < SLOPE_MIN_POINTS) return null
  const sol = solve3(
    [
      [sxx, sxy, sx],
      [sxy, syy, sy],
      [sx, sy, m],
    ],
    [sxz, syz, sz],
  )
  if (!sol) return null
  const [a, b] = sol
  const slopeDeg = (Math.atan(Math.hypot(a, b)) * 180) / Math.PI
  // x=Este, y=Norte: azimute = atan2(componente E, componente N); o declive
  // desce ao longo de −∇z = (−a, −b)
  const downhillAzimuthDeg = ((Math.atan2(-a, -b) * 180) / Math.PI + 360) % 360
  const contourAzimuthDeg = (downhillAzimuthDeg + 90) % 180
  return { slopeDeg, downhillAzimuthDeg, contourAzimuthDeg, samples: m }
}

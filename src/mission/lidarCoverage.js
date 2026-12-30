/**
 * Cobertura do LiDAR sobre o relevo (#175): o que as linhas de um plano de
 * área varrem de facto no terreno carregado, à altura a que se voam. Com o
 * relevo a subir debaixo da rota a faixa estreita, a sobreposição lateral
 * desce e, a partir de certa altura, fica chão por varrer entre duas linhas.
 *
 * Mede-se em cortes perpendiculares às linhas, e não com os extremos do
 * relevo da área inteira: o ponto mais alto não tem de ficar entre duas
 * linhas vizinhas, e com os extremos bloqueavam-se missões que cobrem tudo.
 * Em cada corte, o raio da borda da faixa (nadir ± FOV/2) segue-se até ao
 * perfil do terreno, dos dois lados de cada linha: numa encosta a faixa vai
 * mais longe para o lado que desce. O chão para lá do primeiro encontro está
 * na sombra dele. Entre cortes nada se vê: uma crista mais estreita do que o
 * passo escapa (docs/METODOS.md, secção 2). Lógica pura, sem React.
 */
import { M_PER_DEG_LAT, metersPerDegLon } from '../utils/units.js'
import { computeFootprint } from '../utils/geo.js'
import { GLOBAL_TERRAIN_RESOLUTION_M } from './limits/terrain.js'
import {
  MIN_LIDAR_SIDE_OVERLAP_PCT,
  GAP_MIN_WIDTH_M,
  GAP_MIN_AREA_M2,
  EDGE_GAP_MAX_FRAC,
  EDGE_LEFT_BLOCK_FRAC,
  EDGE_LEFT_WARN_FRAC,
  LIDAR_MAX_SAMPLES,
  SAME_ROW_M,
  END_SLACK_M,
  CROSS_POINTS,
  GRID_NODES,
  GROUND_PAD_M,
} from './limits/lidar.js'

export {
  MIN_LIDAR_SIDE_OVERLAP_PCT,
  GAP_MIN_WIDTH_M,
  GAP_MIN_AREA_M2,
  EDGE_GAP_MAX_FRAC,
} from './limits/lidar.js'

/**
 * @typedef {object} CoveragePlan
 * @property {number[][][]} tracks linhas voadas, cada uma [[lon, lat, cota absoluta], ...]
 * @property {Array<{ring: number[][], holes?: number[][][]|null}>} areas o que se planeou (a área, ou as
 *   células activas)
 * @property {number} angleDeg rumo das linhas da primeira grelha
 * @property {number} spacingM espaçamento entre linhas
 * @property {number} tanHalf tangente de metade do ângulo de varrimento
 *
 * @typedef {object} LidarCoverage
 * @property {{pct: number, aglM: number, at: number[]}|null} worst a menor sobreposição lateral
 *   entre duas linhas vizinhas, com a menor das duas alturas sobre o terreno e o sítio
 * @property {number} needM o maior espaçamento que, com estas faixas, daria o mínimo em todo o lado
 * @property {number} areaM2 a área medida nos cortes
 * @property {number} innerM2 chão por varrer entre linhas
 * @property {number} edgeM2 chão por varrer na orla
 * @property {boolean} gap fica chão por varrer acima da tolerância
 * @property {boolean} inner e fica entre linhas, não só na orla
 * @property {boolean} edgeLow a orla por varrer tolera-se, mas é uma parte grande da área
 * @property {boolean} low a sobreposição desce do mínimo
 * @property {{widthM: number, aglM: number|null, at: number[]}|null} gapAt a falha mais larga (entre
 *   linhas, se as há)
 * @property {[number, number]|null} swathM a faixa mais estreita e a mais larga, sobre a área,
 *   à altura do plano (sem o erro de posicionamento, que é da cobertura e não da densidade)
 * @property {number} samples cotas lidas
 * @property {{overlapPct?: number, spacingM?: number}} [asked] o que se pediu: a sobreposição
 *   lateral, ou o espaçamento manual (areaLidarCoverage)
 * @property {number} [errM] o erro de posição horizontal que a conta soma ao espaçamento
 */

/**
 * O relevo à volta da área numa malha regular, lida só onde se pergunta e uma
 * vez por nó. Um GeoTIFF em metros converte as coordenadas a cada leitura, e
 * 30 000 leituras são décimas de segundo: demais para repetir a cada parâmetro
 * que se escreve, e em cada hipótese de uma proposta. Entre nós interpola; fora
 * da malha, ou junto de um buraco, lê o original.
 * @template {{elevationAt: (lon: number, lat: number) => number|null, resolutionM?: number|null}} T
 * @param {T} terrain
 * @param {number[][]} ring
 * @returns {T}
 */
export function groundGrid(terrain, ring) {
  const xs = ring.map((p) => p[0])
  const ys = ring.map((p) => p[1])
  const [south, north] = [Math.min(...ys), Math.max(...ys)]
  const kx = metersPerDegLon((south + north) / 2)
  const padM = GROUND_PAD_M
  const [x0, y0] = [Math.min(...xs) - padM / kx, south - padM / M_PER_DEG_LAT]
  const [wM, hM] = [(Math.max(...xs) - x0) * kx + padM, (north - y0) * M_PER_DEG_LAT + padM]
  const res = terrain.resolutionM > 0 ? terrain.resolutionM : GLOBAL_TERRAIN_RESOLUTION_M
  const step = Math.max(1, res / 2, Math.sqrt((wM * hM) / GRID_NODES))
  const [nx, ny] = [Math.ceil(wM / step) + 1, Math.ceil(hM / step) + 1]
  const nodes = new Float64Array(nx * ny)
  const read = new Uint8Array(nx * ny)
  const node = (i, j) => {
    const k = j * nx + i
    if (!read[k]) {
      const z = terrain.elevationAt(x0 + (i * step) / kx, y0 + (j * step) / M_PER_DEG_LAT)
      nodes[k] = Number.isFinite(z) ? z : NaN
      read[k] = 1
    }
    return nodes[k]
  }
  const elevationAt = (lon, lat) => {
    const fx = ((lon - x0) * kx) / step
    const fy = ((lat - y0) * M_PER_DEG_LAT) / step
    const [i, j] = [Math.floor(fx), Math.floor(fy)]
    if (!(i >= 0 && j >= 0 && i < nx - 1 && j < ny - 1)) return terrain.elevationAt(lon, lat)
    const [tx, ty] = [fx - i, fy - j]
    const z =
      (node(i, j) * (1 - tx) + node(i + 1, j) * tx) * (1 - ty) +
      (node(i, j + 1) * (1 - tx) + node(i + 1, j + 1) * tx) * ty
    return Number.isFinite(z) ? z : terrain.elevationAt(lon, lat)
  }
  return { ...terrain, elevationAt }
}

/** Interpolação linear da cota de uma linha [[u, w, z], ...] na posição u. */
function at(track, u) {
  const p = track.pts
  if (u <= p[0][0]) return p[0]
  for (let i = 1; i < p.length; i++) {
    if (u > p[i][0]) continue
    const t = (u - p[i - 1][0]) / (p[i][0] - p[i - 1][0] || 1)
    return [u, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t, p[i - 1][2] + (p[i][2] - p[i - 1][2]) * t]
  }
  return p[p.length - 1]
}

/** Os intervalos de w em que o corte u está dentro de um anel [[u, w], ...]. */
function ringIntervals(ring, u) {
  const cuts = []
  for (let i = 0; i < ring.length; i++) {
    const [u1, w1] = ring[i]
    const [u2, w2] = ring[(i + 1) % ring.length]
    if (u1 > u !== u2 > u) cuts.push(w1 + ((u - u1) * (w2 - w1)) / (u2 - u1))
  }
  cuts.sort((a, b) => a - b)
  const out = []
  for (let i = 0; i + 1 < cuts.length; i += 2) out.push([cuts[i], cuts[i + 1]])
  return out
}

/** União de intervalos; os que ficam a menos de `join` juntam-se. */
function merged(list, join = 0) {
  const out = []
  for (const [a, b] of [...list].sort((p, q) => p[0] - q[0])) {
    const last = out[out.length - 1]
    if (last && a <= last[1] + join) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}

/** `list` sem o que `cuts` (já em união) ocupa. */
function minus(list, cuts) {
  const out = []
  for (const [a, b] of list) {
    let from = a
    for (const [c, d] of cuts) {
      if (d <= from || c >= b) continue
      if (c > from) out.push([from, c])
      from = d
    }
    if (from < b) out.push([from, b])
  }
  return out
}

/**
 * Os intervalos de w em que o corte u está dentro das áreas, sem os buracos.
 * @param {Array<{ring: number[][], holes: number[][][]}>} areas já no referencial das linhas
 * @param {number} u
 */
export const insideAt = (areas, u) =>
  merged(
    areas.flatMap(({ ring, holes }) => {
      const own = ringIntervals(ring, u)
      if (own.length === 0 || holes.length === 0) return own
      return minus(own, merged(holes.flatMap((h) => ringIntervals(h, u))))
    }),
    0.5,
  )

/**
 * Até onde chega um dos lados da faixa de uma linha à altura `z`: a distância
 * na horizontal a que o raio da borda encontra o terreno. `ground(d)` é a cota
 * do chão a `d` metros da linha, para esse lado.
 * @param {number} z cota da linha
 * @param {(d: number) => number} ground
 * @param {number} tanHalf
 * @param {number} stepM
 * @param {number} maxM
 */
export function swathReachM(z, ground, tanHalf, stepM, maxM) {
  let d0 = 0
  let f0 = z - ground(0)
  if (!(f0 > 0)) return 0
  while (d0 < maxM) {
    const d = Math.min(maxM, d0 + stepM)
    const f = z - d / tanHalf - ground(d)
    if (f <= 0) return d0 + ((d - d0) * f0) / (f0 - f)
    d0 = d
    f0 = f
  }
  return maxM
}

/**
 * A cobertura de um plano sobre o relevo; null sem linhas, área ou relevo.
 * Com o erro de posicionamento como em uncertainty.js: a linha mais baixa de
 * `verticalM`, e duas vizinhas mais afastadas de `horizontalM`.
 * @param {CoveragePlan & {elevationAt: (lon: number, lat: number) => number|null,
 *   resolutionM?: number|null, posError?: {verticalM: number, horizontalM: number}|null,
 *   doubleGrid?: boolean, minOverlapPct?: number}} o
 * @returns {LidarCoverage|null}
 */
export function lidarCoverage({
  tracks,
  areas,
  angleDeg,
  spacingM,
  tanHalf,
  elevationAt,
  resolutionM = null,
  posError = null,
  doubleGrid = false,
  minOverlapPct = MIN_LIDAR_SIDE_OVERLAP_PCT,
}) {
  if (!tracks?.length || !areas?.length || !(spacingM > 0) || !(tanHalf > 0)) return null
  const sv = Math.max(0, posError?.verticalM ?? 0)
  const sh = Math.max(0, posError?.horizontalM ?? 0)

  // referencial das linhas, em metros: u ao longo delas, w na perpendicular
  const [lon0, lat0] = areas[0].ring[0]
  const kx = metersPerDegLon(lat0)
  const rad = (angleDeg * Math.PI) / 180
  const [sin, cos] = [Math.sin(rad), Math.cos(rad)]
  /** @param {number[]} p */
  const toUW = ([lon, lat]) => {
    const x = (lon - lon0) * kx
    const y = (lat - lat0) * M_PER_DEG_LAT
    return [x * sin + y * cos, x * cos - y * sin]
  }
  const toLL = (u, w) => [
    lon0 + (u * sin + w * cos) / kx,
    lat0 + (u * cos - w * sin) / M_PER_DEG_LAT,
  ]
  let samples = 0
  const groundAt = (u, w) => {
    const [lon, lat] = toLL(u, w)
    samples += 1
    const z = elevationAt(lon, lat)
    return Number.isFinite(z) ? z : NaN
  }

  // as linhas desta grelha (`along`) e as que a cruzam: a segunda grelha e a
  // fiada de amarração, que também varrem
  const along = []
  const across = []
  for (const t of tracks) {
    const pts = t.map((p) => [...toUW(p), p[2] - sv])
    const [a, b] = [pts[0], pts[pts.length - 1]]
    const isAlong = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1])
    // a posição ao longo da própria linha à frente, sempre a crescer
    const own = isAlong ? pts : pts.map(([u, w, z]) => [w, u, z])
    if (own[own.length - 1][0] < own[0][0]) own.reverse()
    const track = { pts: own, from: own[0][0], to: own[own.length - 1][0] }
    ;(isAlong ? along : across).push(track)
  }
  if (along.length === 0) return null

  const polys = areas.map(({ ring, holes }) => ({
    ring: ring.map(toUW),
    holes: (holes ?? []).map((h) => h.map(toUW)),
  }))
  const bounds = [Infinity, -Infinity, Infinity, -Infinity]
  for (const { ring } of polys)
    for (const [u, w] of ring) {
      bounds[0] = Math.min(bounds[0], u)
      bounds[1] = Math.max(bounds[1], u)
      bounds[2] = Math.min(bounds[2], w)
      bounds[3] = Math.max(bounds[3], w)
    }
  const [uMin, uMax, wMin, wMax] = bounds
  if (!(uMax > uMin) || !(wMax > wMin)) return null

  // passos: meia resolução do relevo, com pelo menos 6 amostras por
  // espaçamento; acima do tecto alargam-se os dois, e na perpendicular nunca
  // para menos de 4 por espaçamento
  const res = resolutionM > 0 ? resolutionM : GLOBAL_TERRAIN_RESOLUTION_M
  let dw = Math.min(Math.max(1, res / 2), spacingM / 6)
  let du = Math.min(Math.max(2, res / 2), Math.max(2, (uMax - uMin) / 8))
  const excess = (((uMax - uMin) / du) * ((wMax - wMin) / dw)) / LIDAR_MAX_SAMPLES
  if (excess > 1) {
    const wider = Math.min(Math.sqrt(excess), Math.max(1, spacingM / 4 / dw))
    dw *= wider
    du *= excess / wider
  }
  const stations = Math.max(1, Math.round((uMax - uMin) / du))
  du = (uMax - uMin) / stations

  // o ponto (u, w) é varrido por uma linha que cruza a grelha?
  const sweptAcross = (u, w) => {
    const g = groundAt(u, w)
    for (const t of across) {
      if (w < t.from - END_SLACK_M || w > t.to + END_SLACK_M) continue
      const [, c, z] = at(t, w)
      const d = Math.abs(u - c) + sh / 2
      const side = u >= c ? 1 : -1
      if (z - d / tanHalf <= g) continue
      if (swathReachM(z, (x) => groundAt(c + side * x, w), tanHalf, dw, d) >= d) return true
    }
    return false
  }

  let areaM2 = 0
  let innerM2 = 0
  let edgeM2 = 0
  let needM = Infinity
  let worst = null
  const widest = { inner: null, edge: null }
  let swathMin = Infinity
  let swathMax = -Infinity
  // a faixa em média, para saber se o espaçamento a passa
  let swathSum = 0
  let swathN = 0
  for (let s = 0; s < stations; s++) {
    const u = uMin + (s + 0.5) * du
    const inside = insideAt(polys, u)
    if (inside.length === 0) continue

    // as cotas do corte, lidas uma só vez e só onde fazem falta
    const cache = new Map()
    const sampleAt = (k) => {
      let z = cache.get(k)
      if (z === undefined) {
        z = groundAt(u, k * dw)
        cache.set(k, z)
      }
      return z
    }
    const ground = (w) => {
      const k = Math.floor(w / dw)
      const t = w / dw - k
      return t < 1e-9 ? sampleAt(k) : sampleAt(k) * (1 - t) + sampleAt(k + 1) * t
    }

    // as faixas do corte; a mesma passagem voada duas vezes conta por uma
    const rows = []
    const flown = []
    for (const t of along) {
      if (u < t.from - END_SLACK_M || u > t.to + END_SLACK_M) continue
      const [, w, z] = at(t, u)
      if (w > wMin - spacingM && w < wMax + spacingM) flown.push([w, z])
    }
    flown.sort((a, b) => a[0] - b[0])
    // relevo em falta debaixo de uma linha: deste corte não se sabe nada (o
    // buraco já bloqueia por si, terrain-holes)
    if (flown.some(([w]) => !Number.isFinite(ground(w)))) continue
    for (const [w, z] of flown) {
      const agl = z - ground(w)
      const maxM = Math.max(spacingM, 4 * tanHalf * Math.max(0, agl))
      const left = swathReachM(z, (d) => ground(w - d), tanHalf, dw, maxM)
      const right = swathReachM(z, (d) => ground(w + d), tanHalf, dw, maxM)
      if (left + right > 0) {
        const swath = left + right + 2 * sv * tanHalf
        swathSum += swath
        swathN += 1
        if (inside.some(([a, b]) => w >= a && w <= b)) {
          swathMin = Math.min(swathMin, swath)
          swathMax = Math.max(swathMax, swath)
        }
      }
      const prev = rows[rows.length - 1]
      if (prev && w - prev.w < SAME_ROW_M) {
        prev.from = Math.min(prev.from, w - left)
        prev.to = Math.max(prev.to, w + right)
        prev.agl = Math.max(prev.agl, agl)
      } else rows.push({ w, from: w - left, to: w + right, agl })
    }

    // a sobreposição de cada par de vizinhas com o chão todo dentro da área
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = [rows[i - 1], rows[i]]
      if (!inside.some(([p, q]) => a.w >= p - END_SLACK_M && b.w <= q + END_SLACK_M)) continue
      const apart = b.w - a.w + sh
      const both = a.to - a.w + (b.w - b.from)
      const pct = both > 0 ? Math.max(-100, 100 * (1 - apart / both)) : -100
      const need = both * (1 - minOverlapPct / 100) - sh
      if (pct >= minOverlapPct && need >= needM && worst && pct >= worst.pct) continue
      // com dupla grelha, o que a outra varre não depende deste par
      const mid = Math.min(b.w, Math.max(a.w, (a.to + b.from) / 2))
      if (doubleGrid && pct < minOverlapPct && sweptAcross(u, mid)) continue
      needM = Math.min(needM, need)
      if (!worst || pct < worst.pct)
        worst = { pct, aglM: Math.min(a.agl, b.agl) + sv, at: toLL(u, mid) }
    }

    // o chão dentro da área que nenhuma faixa varre
    const swept = merged(
      rows.map((r) => [r.from + sh / 2, r.to - sh / 2]).filter(([a, b]) => b > a),
    )
    for (const [a, b] of inside) {
      areaM2 += (b - a) * du
      for (const [p, q] of minus([[a, b]], swept)) {
        if (q - p < GAP_MIN_WIDTH_M) continue
        let widthM = q - p
        if (across.length > 0) {
          const n = Math.min(CROSS_POINTS, Math.max(2, Math.ceil(widthM / dw)))
          let missed = 0
          for (let k = 0; k < n; k++) if (!sweptAcross(u, p + ((k + 0.5) * widthM) / n)) missed += 1
          widthM *= missed / n
          if (widthM < GAP_MIN_WIDTH_M) continue
        }
        const kind = p <= a || q >= b ? 'edge' : 'inner'
        if (kind === 'edge') edgeM2 += widthM * du
        else innerM2 += widthM * du
        if (widest[kind] && widthM <= widest[kind].widthM) continue
        const mid = (p + q) / 2
        // a linha mais perto da falha: é a altura dela que a faz
        const near = rows.reduce(
          (m, r) => (!m || Math.abs(r.w - mid) < Math.abs(m.w - mid) ? r : m),
          null,
        )
        widest[kind] = { widthM, aglM: near ? near.agl + sv : null, at: toLL(u, mid) }
      }
    }
  }
  if (!(areaM2 > 1)) return null
  const inner = innerM2 >= GAP_MIN_AREA_M2
  // os cantos que o espaçamento²/2 desculpa são os de linhas que se tocam; com o espaçamento
  // maior do que a faixa, o que falta na orla é uma tira inteira, como entre linhas
  const apart = swathN > 0 && spacingM > swathSum / swathN + GAP_MIN_WIDTH_M
  const corners = apart ? GAP_MIN_AREA_M2 : spacingM ** 2 / 2
  const gap =
    inner ||
    edgeM2 > Math.max(corners, EDGE_GAP_MAX_FRAC * areaM2) ||
    edgeM2 >= EDGE_LEFT_BLOCK_FRAC * areaM2
  return {
    worst,
    needM: Number.isFinite(needM) ? needM : null,
    areaM2,
    innerM2,
    edgeM2,
    gap,
    inner,
    edgeLow: !gap && edgeM2 >= EDGE_LEFT_WARN_FRAC * areaM2,
    low: !gap && Boolean(worst && worst.pct < minOverlapPct),
    gapAt: (inner ? widest.inner : null) ?? widest.edge,
    swathM: swathMax > 0 ? [swathMin, swathMax] : null,
    samples,
  }
}

/** Uma linha [[lon, lat, z], ...] sem os primeiros e os últimos `m` metros. */
function trimmed(pts, m) {
  const kx = metersPerDegLon(pts[0][1])
  const cut = (list) => {
    let left = m
    for (let i = 1; i < list.length; i++) {
      const [a, b] = [list[i - 1], list[i]]
      const len = Math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * M_PER_DEG_LAT)
      if (len > left) {
        const t = left / len
        return [a.map((v, k) => v + (b[k] - v) * t), ...list.slice(i)]
      }
      left -= len
    }
    return null
  }
  const once = cut(pts)
  const twice = once && cut([...once].reverse())
  return twice ? twice.reverse() : null
}

/**
 * As linhas de um plano de área como se voam, com a cota absoluta: a do
 * seguimento de terreno (`terrainResult`), ou a altura sobre a cota da
 * descolagem, voo a voo quando cada um tem a sua (`blockRefs`). `trimM` tira
 * as pontas onde a nuvem não se grava.
 * @param {{plan: any, blocks?: any[]|null, blockRefs?: Array<number|null>|null,
 *   refElev: number|null, altitudeM: number, terrainResult?: any, trimM?: number}} o
 * @returns {number[][][]}
 */
export function flownTracks({
  plan,
  blocks = null,
  blockRefs = null,
  refElev,
  altitudeM,
  terrainResult = null,
  trimM = 0,
}) {
  let tracks
  if (terrainResult && !terrainResult.error) {
    const ref = terrainResult.refElev
    tracks = (terrainResult.vertexIndex ?? [])
      .filter((v) => v.length > 1)
      .map((v) =>
        terrainResult.waypoints
          .slice(v[0], v[v.length - 1] + 1)
          .map((p) => [p[0], p[1], p[2] + ref]),
      )
  } else {
    const own = blockRefs && blocks?.length ? blocks : null
    const flat = (lines, ref) => lines.map((l) => l.map((p) => [p[0], p[1], altitudeM + ref]))
    tracks = own
      ? own.flatMap((b, i) => flat(b.lines ?? [], blockRefs[i] ?? refElev))
      : flat(plan?.lines ?? [], refElev)
    if (tracks.some((l) => !l.every((p) => Number.isFinite(p[2])))) return []
  }
  return trimM > 0 ? tracks.map((l) => trimmed(l, trimM)).filter(Boolean) : tracks
}

/** As pontas das linhas em que a nuvem não se grava: a L3 com a calibração do IMU só grava entre
 * o início e o fim úteis. */
export const recordedTrimM = (sensor, params) =>
  params.pcCoreMarks && sensor.pointCloud?.imuCalibration !== false
    ? Math.max(0, params.overshoot || 0)
    : 0

/** As áreas que se planearam: as células activas, ou a área, com os buracos. */
export const plannedAreas = ({ ring, holes = null, cells = null }) =>
  ring ? (cells?.length ? cells : [ring]).map((r) => ({ ring: r, holes: holes ?? [] })) : []

/**
 * A cobertura de uma missão de área com LiDAR; null com outro sensor, ou sem
 * relevo sobre a rota (fica como estava).
 * @param {{plan: any, blocks?: any[]|null, blockRefs?: Array<number|null>|null,
 *   refElev: number|null, terrain: any, terrainResult?: any, sensor: any,
 *   params: Record<string, any>, spacingM: number, posError?: any,
 *   ring: number[][]|null, holes?: number[][][]|null, cells?: number[][][]|null}} o
 */
export function areaLidarCoverage({
  plan,
  blocks = null,
  blockRefs = null,
  refElev,
  terrain,
  terrainResult = null,
  sensor,
  params,
  spacingM,
  posError = null,
  ring,
  holes = null,
  cells = null,
}) {
  if (sensor?.type !== 'lidar' || !plan?.lines?.length || !ring) return null
  if (typeof terrain?.elevationAt !== 'function') return null
  const measured = lidarCoverage({
    tracks: flownTracks({
      plan,
      blocks,
      blockRefs,
      refElev,
      altitudeM: params.altitude,
      terrainResult,
      trimM: recordedTrimM(sensor, params),
    }),
    areas: plannedAreas({ ring, holes, cells }),
    angleDeg: params.angle,
    spacingM,
    tanHalf: computeFootprint(sensor, 1).across / 2,
    elevationAt: terrain.elevationAt,
    resolutionM: terrain.resolutionM ?? null,
    posError,
    doubleGrid: Boolean(params.crosshatch),
  })
  if (!measured) return null
  const manual = params.spacingMode === 'manual'
  return {
    ...measured,
    asked: manual ? { spacingM } : { overlapPct: params.sideOverlap },
    errM: posError?.horizontalM ?? 0,
  }
}

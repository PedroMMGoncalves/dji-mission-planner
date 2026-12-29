// Relatório da missão: o mapa estático composto em <canvas> (mosaico de satélite e geometria).
import { CALIBRATION_COLOR } from '../../mission/calibrationFlight.js'
import { MARK_MIN_PX } from '../../mission/calibrationMark.js'
import { FLIGHT_DASHES, flightLabelPoints, flightPatterns } from '../../mission/flightStyle.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../utils/units.js'
import { inkOn } from '../PreflightBar.jsx'

/* ------------------- Mapa: constantes e projecção ------------------- */

export const CANVAS_W = 1200
export const CANVAS_H = 800
const TILE_SIZE = 256
const MAX_ZOOM = 19
const MIN_SPAN_PX = 1000 // resolução mínima pedida no lado maior da bbox
const BBOX_PAD = 0.125 // 12,5% por lado → ~25% de margem total
const MAX_TILES = 160 // trava contra mosaicos enormes
const TILE_TIMEOUT_MS = 9000
const MERCATOR_MAX_LAT = 85.05112878

/** Paleta dos blocos — igual à do mapa principal (ver MapView.jsx). */
const BLOCK_COLORS = [
  '#22d3ee',
  '#a3e635',
  '#f472b6',
  '#fbbf24',
  '#c084fc',
  '#34d399',
  '#fb923c',
  '#60a5fa',
]

export const LINE_COLOR = '#22d3ee'
export const BASE_COLOR = '#f59e0b'
export const GCP_COLOR = '#facc15'
const HALO = 'rgba(2, 6, 23, 0.72)'
// o fundo dos rótulos dos voos e o contorno dos pinos (os da legenda e do desenho)
export const BADGE_BG = '#111A2D'
const PIN_RING = 'rgba(10, 15, 28, 0.6)'

const tileUrl = (z, x, y) =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)

/**
 * Web Mercator: lon/lat → píxel global do mosaico do zoom `z`.
 * Origem no canto noroeste do mundo; o mosaico tem 2^z × TILE_SIZE píxeis de
 * lado (mesma fórmula de lonLatToPixel em src/utils/terrain.js).
 */
function lonLatToPixel(lon, lat, z) {
  const scale = 2 ** z * TILE_SIZE
  const latRad = (clamp(lat, -MERCATOR_MAX_LAT, MERCATOR_MAX_LAT) * Math.PI) / 180
  const y = (1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2
  return { x: ((lon + 180) / 360) * scale, y: y * scale }
}

/**
 * Tudo o que o mapa tem de mostrar inteiro: a área, as linhas (a figura de calibração
 * também), as bases com a zona de descolagem, as zonas de exclusão com a distância, o que
 * ficou fora do plano e o trânsito que as contorna.
 * @param {{ring?: number[][]|null, marks?: number[][], groups?: any[], bases?: any[]|null, zones?: any}} o
 * @returns {number[][]}
 */
export function mapPoints({ ring, marks = [], groups = [], bases = null, zones = null }) {
  const aroundBase = (b) => {
    if (!Array.isArray(b?.point)) return []
    const [lon, lat] = b.point
    const r = b.radiusM > 0 ? b.radiusM : 0
    const [dx, dy] = [r / metersPerDegLon(lat), r / M_PER_DEG_LAT]
    return [
      [lon - dx, lat - dy],
      [lon + dx, lat + dy],
    ]
  }
  return [
    ...(ring ?? []),
    ...marks,
    ...groups.flatMap((g) => g.lines.flat()),
    ...(bases ?? []).flatMap(aroundBase),
    ...(zones?.zones ?? []).flatMap((z) => z.outer ?? z.ring),
    ...(zones?.lost ?? []).flatMap((p) => p.rings[0]),
    ...(zones?.paths ?? []).flatMap((p) => p.points),
  ]
}

/** Bounding box dos pontos com margem relativa. */
function paddedBBox(ring) {
  let minLon = Infinity
  let maxLon = -Infinity
  let minLat = Infinity
  let maxLat = -Infinity
  for (const p of ring) {
    if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue
    if (p[0] < minLon) minLon = p[0]
    if (p[0] > maxLon) maxLon = p[0]
    if (p[1] < minLat) minLat = p[1]
    if (p[1] > maxLat) maxLat = p[1]
  }
  if (!Number.isFinite(minLon) || !Number.isFinite(minLat)) return null
  const dLon = Math.max(maxLon - minLon, 1e-4)
  const dLat = Math.max(maxLat - minLat, 1e-4)
  return {
    minLon: minLon - dLon * BBOX_PAD,
    maxLon: maxLon + dLon * BBOX_PAD,
    minLat: minLat - dLat * BBOX_PAD,
    maxLat: maxLat + dLat * BBOX_PAD,
  }
}

/** Menor zoom em que o lado maior da bbox atinge MIN_SPAN_PX (máx. MAX_ZOOM). */
function pickZoom(bbox) {
  for (let z = 1; z < MAX_ZOOM; z++) {
    const nw = lonLatToPixel(bbox.minLon, bbox.maxLat, z)
    const se = lonLatToPixel(bbox.maxLon, bbox.minLat, z)
    if (Math.max(se.x - nw.x, se.y - nw.y) >= MIN_SPAN_PX) return z
  }
  return MAX_ZOOM
}

/**
 * Vista do mapa: zoom, escala e função de projecção lon/lat → píxel do canvas.
 * A bbox é ajustada ao canvas preservando a proporção (letterbox centrado).
 * @param {number[][]} points o que tem de caber (mapPoints)
 */
export function buildView(points) {
  if (points.length < 2) return null
  const bbox = paddedBBox(points)
  if (!bbox) return null

  let z = pickZoom(bbox)
  let view = null
  // reduz o zoom enquanto o mosaico exigir demasiados tiles
  for (; z >= 1; z--) {
    const nw = lonLatToPixel(bbox.minLon, bbox.maxLat, z)
    const se = lonLatToPixel(bbox.maxLon, bbox.minLat, z)
    const w = se.x - nw.x
    const h = se.y - nw.y
    if (!(w > 0) || !(h > 0)) return null

    const scale = Math.min(CANVAS_W / w, CANVAS_H / h)
    const offX = (CANVAS_W - w * scale) / 2 - nw.x * scale
    const offY = (CANVAS_H - h * scale) / 2 - nw.y * scale

    const n = 2 ** z
    const x0 = clamp(Math.floor(-offX / scale / TILE_SIZE), 0, n - 1)
    const x1 = clamp(Math.floor((CANVAS_W - offX) / scale / TILE_SIZE), 0, n - 1)
    const y0 = clamp(Math.floor(-offY / scale / TILE_SIZE), 0, n - 1)
    const y1 = clamp(Math.floor((CANVAS_H - offY) / scale / TILE_SIZE), 0, n - 1)

    view = {
      z,
      scale,
      offX,
      offY,
      tiles: { x0, x1, y0, y1 },
      project: (pt) => {
        const p = lonLatToPixel(pt[0], pt[1], z)
        return [p.x * scale + offX, p.y * scale + offY]
      },
    }
    if ((x1 - x0 + 1) * (y1 - y0 + 1) <= MAX_TILES) break
  }
  return view
}

/* ---------------------- Carregamento dos tiles ---------------------- */

/**
 * Carrega uma imagem com CORS. Resolve sempre (com a imagem ou com null),
 * para que uma falha de rede/CORS nunca quebre o relatório. `pending`
 * recolhe as imagens em curso para permitir cancelamento no cleanup.
 */
function loadTile(url, pending) {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      img.onload = null
      img.onerror = null
      pending.delete(img)
      resolve(value)
    }
    const timer = setTimeout(() => {
      img.src = ''
      finish(null)
    }, TILE_TIMEOUT_MS)
    img.onload = () => finish(img)
    img.onerror = () => finish(null)
    pending.add(img)
    img.src = url
  })
}

export function loadTiles(view, pending) {
  const { z, tiles } = view
  const jobs = []
  for (let x = tiles.x0; x <= tiles.x1; x++) {
    for (let y = tiles.y0; y <= tiles.y1; y++) {
      jobs.push(loadTile(tileUrl(z, x, y), pending).then((img) => (img ? { img, x, y } : null)))
    }
  }
  return Promise.all(jobs).then((r) => r.filter(Boolean))
}

/* -------------------------- Desenho no canvas -------------------------- */

/** Fundo neutro com grelha — usado quando não há tiles disponíveis. */
export function drawFallback(ctx) {
  ctx.save()
  ctx.fillStyle = '#64748b'
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = 0; x <= CANVAS_W; x += 60) {
    ctx.moveTo(x + 0.5, 0)
    ctx.lineTo(x + 0.5, CANVAS_H)
  }
  for (let y = 0; y <= CANVAS_H; y += 60) {
    ctx.moveTo(0, y + 0.5)
    ctx.lineTo(CANVAS_W, y + 0.5)
  }
  ctx.stroke()
  ctx.restore()
}

/** Mosaico de tiles, alinhado ao píxel para não deixar costuras. */
export function drawTiles(ctx, view, tiles) {
  const { scale, offX, offY } = view
  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  for (const { img, x, y } of tiles) {
    const px0 = Math.floor(x * TILE_SIZE * scale + offX)
    const px1 = Math.ceil((x + 1) * TILE_SIZE * scale + offX)
    const py0 = Math.floor(y * TILE_SIZE * scale + offY)
    const py1 = Math.ceil((y + 1) * TILE_SIZE * scale + offY)
    try {
      ctx.drawImage(img, px0, py0, px1 - px0, py1 - py0)
    } catch {
      /* imagem inutilizável — ignorar este tile */
    }
  }
  ctx.restore()
}

function tracePath(ctx, points, view, close) {
  ctx.beginPath()
  points.forEach((pt, i) => {
    const [x, y] = view.project(pt)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  if (close) ctx.closePath()
}

/** Uma linha de voo com todos os vértices, no caminho já aberto. */
function traceLine(ctx, view, points) {
  points.forEach((pt, i) => {
    const [x, y] = view.project(pt)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
}

/** Texto com halo escuro, para se ler sobre qualquer fundo. */
function labelText(ctx, text, x, y, color, size = 13, align = 'left') {
  ctx.save()
  ctx.font = `bold ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 3.5
  ctx.strokeStyle = HALO
  ctx.strokeText(text, x, y)
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
  ctx.restore()
}

export function drawArea(ctx, view, ring) {
  ctx.save()
  ctx.lineJoin = 'round'
  tracePath(ctx, ring, view, true)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)'
  ctx.fill()
  ctx.strokeStyle = HALO
  ctx.lineWidth = 7
  ctx.stroke()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.restore()
}

/** A face (a linha de base) ou o alvo da órbita, a branco como o contorno da área. */
export function drawTarget(ctx, view, points) {
  ctx.save()
  ctx.lineJoin = 'round'
  if (points.length > 1) tracePath(ctx, points, view, false)
  else {
    const [x, y] = view.project(points[0])
    ctx.beginPath()
    ctx.arc(x, y, 9, 0, Math.PI * 2)
    ctx.moveTo(x - 15, y)
    ctx.lineTo(x + 15, y)
    ctx.moveTo(x, y - 15)
    ctx.lineTo(x, y + 15)
  }
  for (const [color, width] of /** @type {Array<[string, number]>} */ ([
    [HALO, 7],
    ['#ffffff', 3],
  ])) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  ctx.restore()
}

/** Comprimentos redondos para a escala de um mapa. */
const SCALE_STEPS = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000]
/** O maior comprimento redondo (m) que cabe em `maxM`. */
export const scaleLengthM = (maxM) => SCALE_STEPS.filter((m) => m <= maxM).pop() ?? maxM

/** A escala e o norte (o mapa tem o norte em cima), no canto de baixo. */
export function drawScale(ctx, view, lat) {
  const y0 = view.project([0, lat])[1]
  const pxPerM = Math.abs(view.project([0, lat + 100 / M_PER_DEG_LAT])[1] - y0) / 100
  if (!(pxPerM > 0)) return
  const m = scaleLengthM(260 / pxPerM)
  const [x, y, w] = [24, CANVAS_H - 24, m * pxPerM]
  ctx.save()
  roundedRect(ctx, x - 12, y - 42, w + 72, 54, 8)
  ctx.fillStyle = BADGE_BG
  ctx.fill()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(x, y - 8)
  ctx.lineTo(x, y)
  ctx.lineTo(x + w, y)
  ctx.lineTo(x + w, y - 8)
  ctx.stroke()
  const n = x + w + 34
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(n, y - 18)
  ctx.lineTo(n + 9, y + 4)
  ctx.lineTo(n, y - 2)
  ctx.lineTo(n - 9, y + 4)
  ctx.fill()
  ctx.restore()
  labelText(ctx, m >= 1000 ? `${m / 1000} km` : `${m} m`, x, y - 25, '#ffffff', 16)
  labelText(ctx, 'N', n, y - 28, '#ffffff', 16, 'center')
}

export function drawFlightLines(ctx, view, groups) {
  ctx.save()
  ctx.lineCap = 'round'

  // halo comum, por baixo de todas as faixas
  ctx.strokeStyle = HALO
  ctx.lineWidth = 4.5
  ctx.beginPath()
  for (const g of groups) {
    for (const seg of g.lines) traceLine(ctx, view, seg)
  }
  ctx.stroke()

  // faixas, uma cor por bloco
  for (const g of groups) {
    ctx.strokeStyle = g.color
    ctx.lineWidth = 2
    const dash = FLIGHT_DASHES[g.pattern ?? 0]
    // o traço cheio com as pontas redondas; os outros, com elas, juntavam-se
    ctx.lineCap = dash.length ? 'butt' : 'round'
    ctx.setLineDash(dash)
    ctx.beginPath()
    for (const seg of g.lines) traceLine(ctx, view, seg)
    ctx.stroke()
  }
  ctx.restore()
}

/** Um polígono às riscas: `slope` 1 ou -1 dá o sentido delas. */
function hatch(ctx, view, rings, { color, step, width, slope }) {
  ctx.save()
  ctx.beginPath()
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const r of rings) {
    r.forEach((pt, i) => {
      const [x, y] = view.project(pt)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
      box[0] = Math.min(box[0], x)
      box[1] = Math.min(box[1], y)
      box[2] = Math.max(box[2], x)
      box[3] = Math.max(box[3], y)
    })
    ctx.closePath()
  }
  ctx.clip('evenodd')
  const h = box[3] - box[1]
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  for (let x = box[0] - h; x <= box[2] + h; x += step) {
    ctx.moveTo(x, slope > 0 ? box[3] : box[1])
    ctx.lineTo(x + h, slope > 0 ? box[1] : box[3])
  }
  ctx.stroke()
  ctx.restore()
}

export const NO_FLY_COLOR = '#f87171'
export const SURVEY_COLOR = '#e2e8f0'

/**
 * As zonas de exclusão, que têm de se distinguir numa cópia a preto e branco: «Não
 * sobrevoar» às riscas, com o contorno cheio e a distância a tracejado à volta; «Não
 * levantar» sem riscas, com o contorno ponteado. O que ficou fora do plano, às riscas no
 * outro sentido, a claro.
 */
export function drawZones(ctx, view, data) {
  ctx.save()
  ctx.lineJoin = 'round'
  const outline = (ring, { color, width, dash }) => {
    tracePath(ctx, ring, view, true)
    ctx.setLineDash([])
    ctx.strokeStyle = HALO
    ctx.lineWidth = width + 3
    ctx.stroke()
    ctx.setLineDash(dash)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  for (const part of data.lost) {
    hatch(ctx, view, part.rings, { color: '#cbd5e1', step: 16, width: 1.5, slope: -1 })
    outline(part.rings[0], { color: '#cbd5e1', width: 1.5, dash: [3, 4] })
  }
  for (const z of data.zones) {
    if (z.noFly) {
      hatch(ctx, view, [z.ring], { color: NO_FLY_COLOR, step: 9, width: 3, slope: 1 })
      outline(z.ring, { color: NO_FLY_COLOR, width: 3, dash: [] })
      if (z.outer) {
        tracePath(ctx, z.outer, view, true)
        ctx.setLineDash([8, 6])
        ctx.strokeStyle = NO_FLY_COLOR
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
    } else outline(z.ring, { color: SURVEY_COLOR, width: 2.5, dash: [2, 5] })
  }
  ctx.restore()
}

/** Os nomes: «Z1» em cada zona e os hectares do que ficou fora do plano. */
export function drawZoneLabels(ctx, view, data, lostText) {
  for (const part of data.lost) {
    const [x, y] = view.project(part.at)
    labelText(ctx, lostText(part.ha), x, y, '#ffffff', 14, 'center')
  }
  for (const z of data.zones) {
    const c = z.ring.reduce(
      (s, p) => [s[0] + p[0] / z.ring.length, s[1] + p[1] / z.ring.length],
      [0, 0],
    )
    const [x, y] = view.project(c)
    labelText(ctx, `Z${z.n}`, x, y, '#ffffff', 18, 'center')
  }
}

/** O trânsito que contorna uma zona, na cor do voo. */
export function drawTransits(ctx, view, paths, colorOf) {
  ctx.save()
  ctx.lineJoin = 'round'
  for (const { id, points } of paths) {
    tracePath(ctx, points, view, false)
    ctx.setLineDash([])
    ctx.strokeStyle = HALO
    ctx.lineWidth = 5
    ctx.stroke()
    ctx.setLineDash([9, 6])
    ctx.strokeStyle = colorOf(id)
    ctx.lineWidth = 2.5
    ctx.stroke()
  }
  ctx.restore()
}

/** A zona de descolagem de uma base, à escala. */
export function drawTakeoffZone(ctx, view, base) {
  if (!(base.radiusM > 0)) return
  const [x, y] = view.project(base.point)
  const [, yN] = view.project([base.point[0], base.point[1] + base.radiusM / M_PER_DEG_LAT])
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, Math.abs(y - yN), 0, Math.PI * 2)
  ctx.strokeStyle = HALO
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.strokeStyle = base.color || BASE_COLOR
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.restore()
}

/** Caminho de um rectângulo de cantos redondos. */
function roundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.lineTo(x + w - rr, y)
  ctx.arcTo(x + w, y, x + w, y + rr, rr)
  ctx.lineTo(x + w, y + h - rr)
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr)
  ctx.lineTo(x + rr, y + h)
  ctx.arcTo(x, y + h, x, y + h - rr, rr)
  ctx.lineTo(x, y + rr)
  ctx.arcTo(x, y, x + rr, y, rr)
  ctx.closePath()
}

/**
 * O rótulo do voo («A-1», o mesmo do mapa do planeador e das fichas) numa
 * pastilha escura com o contorno na cor do bloco, dentro do bloco e longe dos
 * pinos das bases (flightLabelPoints) — como na legenda do relatório. `except`: o voo da
 * figura de calibração, que tem o nome ao pé dela (drawCalibration).
 */
export function drawBlockBadges(ctx, view, groups, except = null, avoid = []) {
  if (groups.length < 2) return
  // uma rota inteira numa só linha: o rótulo fica num troço dela
  const legs = (g) => g.lines.flatMap((l) => l.slice(1).map((p, i) => [l[i], p]))
  const points = flightLabelPoints(
    groups.map((g) => (Number.isInteger(g.controlFrom) ? g : { ...g, lines: legs(g) })),
    avoid,
  )
  ctx.save()
  ctx.font = 'bold 16px system-ui, -apple-system, "Segoe UI", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const g of groups) {
    if (g.id === except || !points.has(g.id)) continue
    const [x, y] = view.project(points.get(g.id))
    const w = Math.max(32, ctx.measureText(g.label).width + 22)
    const h = 32
    roundedRect(ctx, x - w / 2, y - h / 2, w, h, h / 2)
    ctx.fillStyle = BADGE_BG
    ctx.fill()
    ctx.strokeStyle = g.color
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.fillText(g.label, x, y + 0.5)
  }
  ctx.restore()
}

/**
 * A figura de calibração por cima das linhas, como no mapa do planeador (drawCalibration.js):
 * traço duplo na cor dela, a tracejado se não vai na missão, um símbolo se for pequena
 * de mais, e o nome.
 * @param {any} ctx
 * @param {any} view
 * @param {import('../../mission/calibrationMark.js').CalibrationMark} mark
 * @param {string} name calibrationName
 */
export function drawCalibration(ctx, view, mark, name) {
  const pts = mark.legs.flat().map((p) => view.project(p))
  const size = (k) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]))
  const far = Math.max(size(0), size(1)) < MARK_MIN_PX
  const [cx, cy] = view.project(mark.center)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  if (far) {
    ctx.moveTo(cx, cy - 11)
    ctx.lineTo(cx + 11, cy)
    ctx.lineTo(cx, cy + 11)
    ctx.lineTo(cx - 11, cy)
    ctx.closePath()
  } else for (const leg of mark.legs) traceLine(ctx, view, leg)
  for (const [color, width] of /** @type {Array<[string, number]>} */ ([
    ['#0a0f1c', 10],
    ['#ffffff', 7],
    [CALIBRATION_COLOR, 3.5],
  ])) {
    ctx.setLineDash(mark.out && color === CALIBRATION_COLOR ? [7, 8] : [])
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  ctx.setLineDash([])
  ctx.font = 'bold 16px system-ui, -apple-system, "Segoe UI", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const w = ctx.measureText(name).width + 18
  const y = far ? cy - 36 : view.project(mark.top)[1] - 28
  // perto da borda de cima ou dos lados, o nome não sai do mapa
  const [lx, ly] = [clamp(cx, w / 2 + 6, CANVAS_W - w / 2 - 6), Math.max(20, y)]
  roundedRect(ctx, lx - w / 2, ly - 14, w, 28, 5)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.strokeStyle = CALIBRATION_COLOR
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = '#0a0f1c'
  ctx.fillText(name, lx, ly + 0.5)
  ctx.restore()
}

/**
 * Uma base como o pino do mapa do planeador: círculo na cor da base com a
 * letra na tinta que se lê sobre ela, anel branco e contorno escuro (ver
 * .base-pin em index.css).
 */
export function drawBase(ctx, view, base) {
  const [x, y] = view.project(base.point)
  const color = base.color || BASE_COLOR
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, 19, 0, Math.PI * 2)
  ctx.fillStyle = PIN_RING
  ctx.fill()
  ctx.beginPath()
  ctx.arc(x, y, 17, 0, Math.PI * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(x, y, 14.5, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
  if (base.label) {
    ctx.font = 'bold 15px system-ui, -apple-system, "Segoe UI", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = inkOn(color)
    ctx.fillText(String(base.label), x, y + 0.5)
  }
  ctx.restore()
}

/** Alvo GCP: quadrado xadrez amarelo/preto com o identificador ao lado. */
export function drawGcps(ctx, view, gcps) {
  const S = 12 // lado do alvo
  const H = S / 2
  ctx.save()
  for (const g of gcps) {
    const pt = g?.point
    if (!Array.isArray(pt) || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue
    const [x, y] = view.project(pt)
    const left = x - H
    const top = y - H
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(left, top, S, S)
    ctx.fillStyle = GCP_COLOR
    ctx.fillRect(left, top, H, H)
    ctx.fillRect(x, y, H, H)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 1
    ctx.strokeRect(left - 0.5, top - 0.5, S + 1, S + 1)
    if (g.id != null && g.id !== '') {
      labelText(ctx, String(g.id), x + H + 4, y, GCP_COLOR, 12, 'left')
    }
  }
  ctx.restore()
}

/* ------------------------ Blocos ↔ faixas de voo ------------------------ */

/** Comprimento aproximado de um segmento [lon,lat] → [lon,lat], em metros. */
function segLengthM(seg) {
  const [a, b] = seg
  const dx = (b[0] - a[0]) * metersPerDegLon((a[1] + b[1]) / 2)
  const dy = (b[1] - a[1]) * M_PER_DEG_LAT
  return Math.hypot(dx, dy)
}

const blockColor = (id, idx) =>
  BLOCK_COLORS[
    (((Number.isFinite(id) ? id - 1 : idx) % BLOCK_COLORS.length) + BLOCK_COLORS.length) %
      BLOCK_COLORS.length
  ]

/**
 * O rótulo e a cor de um bloco, como no mapa do planeador (MapView): o
 * rótulo do voo de layoutBlocks («A-1»; sem bases, o número) e, com bases,
 * a cor da base do bloco; sem elas, uma cor por bloco. O relatório dava
 * três nomes ao mesmo voo (1, B01 e A-1) e a mesma cor laranja a todas as
 * bases.
 */
export const flightLabelOf = (byBlock, id) => String(byBlock?.[id]?.flightLabel || id)
export const flightColorOf = (byBlock, id, idx) => byBlock?.[id]?.color ?? blockColor(id, idx)

/**
 * Agrupa as faixas por bloco para colorir o mapa, com o rótulo e a cor do
 * planeador (`byBlock`, de layoutBlocks).
 *
 * Se os blocos trouxerem as suas próprias faixas (`block.lines`), usa-as
 * directamente. Caso contrário reparte a lista global — que vem na mesma ordem
 * de voo em serpentina usada por splitIntoBlocks — pelo comprimento acumulado
 * de cada bloco (`lengthM`), o que reproduz exactamente a partição original.
 */
export function groupLinesByBlock(lines, blocks, byBlock = null) {
  const segs = Array.isArray(lines) ? lines.filter((s) => Array.isArray(s) && s.length >= 2) : []
  if (segs.length === 0) return []
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return [{ id: 1, label: '1', color: LINE_COLOR, lines: segs }]
  }
  const patterns = flightPatterns(blocks, byBlock)
  const groupOf = (b, i) => {
    const id = b.id ?? i + 1
    return {
      id,
      label: flightLabelOf(byBlock, id),
      color: flightColorOf(byBlock, b.id, i),
      pattern: patterns.get(b.id) ?? 0,
      ...(Number.isInteger(b.controlFrom) ? { controlFrom: b.controlFrom } : {}),
    }
  }

  if (blocks.every((b) => Array.isArray(b?.lines) && b.lines.length > 0)) {
    return blocks.map((b, i) => ({ ...groupOf(b, i), lines: b.lines }))
  }

  const groups = []
  let idx = 0
  let acc = 0
  let cur = { ...groupOf(blocks[0], 0), lines: [] }
  for (const seg of segs) {
    const len = segLengthM(seg)
    const budget = Number.isFinite(blocks[idx]?.lengthM) ? blocks[idx].lengthM : Infinity
    if (cur.lines.length > 0 && idx < blocks.length - 1 && acc + len / 2 > budget) {
      groups.push(cur)
      idx += 1
      acc = 0
      cur = { ...groupOf(blocks[idx], idx), lines: [] }
    }
    cur.lines.push(seg)
    acc += len
  }
  groups.push(cur)
  return groups
}

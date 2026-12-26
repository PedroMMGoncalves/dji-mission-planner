// Vista 3D: a imagem de satélite do relevo, composta num canvas, com os blocos pintados.
import { imageryZoom, mercatorN } from '../../utils/scene3d.js'

/**
 * VISUALIZADOR 3D DA MISSÃO
 * -------------------------
 * Sobreposição a ecrã inteiro com o relevo da área (DEM já carregado), o
 * traçado de voo em altitude real, o contorno da área, as bases do operador
 * e os alvos GCP. Com bases e blocos, cada voo vem na cor da sua base (como
 * no mapa): o traçado, o contorno do bloco drapejado no relevo, a área do
 * bloco pintada na imagem de satélite e o rótulo do voo; cada base com o
 * rótulo e o círculo da zona de descolagem. Os saltos de um voo para o
 * seguinte (`breaks`) não se desenham.
 *
 * Convenções (iguais a utils/geo.js):
 *  - coordenadas [lon, lat] em WGS84, distâncias em metros;
 *  - a cena de pormenor é a missão com uma margem (utils/scene3d.js), não
 *    o relevo inteiro: a malha e a imagem de satélite ficam à escala do que
 *    se voa. O resto do relevo carregado desenha-se em volta, em baixa
 *    resolução, para o horizonte e as bases não ficarem no vazio;
 *  - referencial local métrico centrado no centro da caixa de pormenor, com
 *    x = Este, y = Norte e z = altitude → a cena usa "Z para cima"
 *    (`camera.up = (0,0,1)`), o que deixa a PlaneGeometry do terreno no seu
 *    plano natural XY e as altitudes diretamente no eixo Z.
 *
 * Altitudes: a altura dos waypoints é RELATIVA ao ponto de referência da
 * missão, pelo que a altitude absoluta é `refElev + alturaRel`. O exagero
 * vertical multiplica todas as cotas (terreno e voo) pelo mesmo fator, para
 * que a relação entre o drone e o relevo se mantenha correta.
 */

const TILE = 256
const MAX_IMAGERY_TILES = 324 // trava contra bboxes enormes (4096 px de lado + bordas)
/** Lado maior da imagem de satélite: do pormenor (GPU capaz ou não) e do relevo em volta. */
export const IMAGERY_PX_FINE = 4096
export const IMAGERY_PX = 2048
export const IMAGERY_PX_OUTER = 1024
const IMAGERY_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'

/** Executa `worker` sobre `items` com um limite de tarefas em paralelo. */
async function runPool(items, limit, worker) {
  let i = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const k = i++
      await worker(items[k])
    }
  })
  await Promise.all(runners)
}

/** Carrega uma imagem com CORS; resolve `null` em vez de rejeitar. */
function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

/**
 * Compõe as imagens de satélite Esri num canvas recortado EXATAMENTE pela
 * bbox (em píxeis Web Mercator), pronto a servir de textura ao terreno.
 * O zoom é o maior em que o lado maior cabe em `maxPx` píxeis.
 * Devolve `null` se os tiles falharem (CORS/rede) — o chamador mantém então o
 * sombreado hipsométrico.
 */
export async function buildImageryCanvas(
  [minLon, minLat, maxLon, maxLat],
  isCancelled,
  maxPx = IMAGERY_PX,
) {
  if (typeof document === 'undefined') return null

  const z = imageryZoom([minLon, minLat, maxLon, maxLat], maxPx)

  const n = 2 ** z
  const px0 = ((minLon + 180) / 360) * n * TILE
  const px1 = ((maxLon + 180) / 360) * n * TILE
  const py0 = mercatorN(maxLat) * n * TILE
  const py1 = mercatorN(minLat) * n * TILE
  const w = Math.max(2, Math.round(px1 - px0))
  const h = Math.max(2, Math.round(py1 - py0))

  const tx0 = Math.floor(px0 / TILE)
  const tx1 = Math.floor((px1 - 1e-6) / TILE)
  const ty0 = Math.max(0, Math.floor(py0 / TILE))
  const ty1 = Math.min(n - 1, Math.floor((py1 - 1e-6) / TILE))
  const jobs = []
  for (let y = ty0; y <= ty1; y++) {
    for (let x = tx0; x <= tx1; x++) jobs.push({ x, y })
  }
  if (jobs.length === 0 || jobs.length > MAX_IMAGERY_TILES) return null

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  let ok = 0
  await runPool(jobs, 6, async ({ x, y }) => {
    if (isCancelled()) return
    const wrapped = ((x % n) + n) % n
    const img = await loadImage(
      IMAGERY_URL.replace('{z}', String(z))
        .replace('{y}', String(y))
        .replace('{x}', String(wrapped)),
    )
    if (isCancelled() || !img) return
    ok++
    // desenha na posição do tile relativa ao canto NO da bbox
    ctx.drawImage(img, Math.round(x * TILE - px0), Math.round(y * TILE - py0), TILE, TILE)
  })

  if (isCancelled() || ok < jobs.length * 0.5) return null
  return canvas
}

/**
 * Pinta a área de cada bloco, na cor da sua base e translúcida, sobre a
 * imagem de satélite (o canvas está em píxeis Web Mercator da bbox): a
 * textura assenta no relevo, e a cor com ela.
 */
export function paintBlocks(canvas, blocks, [minLon, minLat, maxLon, maxLat]) {
  const ctx = canvas.getContext('2d')
  if (!ctx || !blocks?.length) return
  const nTop = mercatorN(maxLat)
  const nSpan = mercatorN(minLat) - nTop || 1
  const lonSpan = maxLon - minLon || 1
  const px = (p) => [
    ((p[0] - minLon) / lonSpan) * canvas.width,
    ((mercatorN(p[1]) - nTop) / nSpan) * canvas.height,
  ]
  ctx.save()
  for (const b of blocks) {
    ctx.beginPath()
    b.ring.forEach((p, i) => {
      const [x, y] = px(p)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.closePath()
    ctx.globalAlpha = 0.28
    ctx.fillStyle = b.color || '#22d3ee'
    ctx.fill()
  }
  ctx.restore()
}

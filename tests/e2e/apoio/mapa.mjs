/** Cliques e arrastos no mapa, em metros do referencial dos fixtures. */
import { hillRing, rectRing, toM } from '../fixtures.mjs'

// Os cliques no mapa dão-se em metros do referencial dos fixtures (x para
// este, y para norte: toLL), situados no ecrã pelo contorno da área
// importada (path.area-ring) e pela caixa dele em metros: o ponto é o mesmo
// qualquer que seja o enquadramento (a área fica por baixo da barra de
// desenho e à esquerda do cartão das métricas) ou o zoom. Um clique que
// caísse fora do mapa ou debaixo de um painel (uma gaveta aberta, um
// cartão, os controlos) pára o cenário em vez de cair noutro sítio.
export const caixaM = (ring) => {
  const ms = ring.map(([lon, lat]) => toM(lon, lat))
  const xs = ms.map((m) => m[0])
  const ys = ms.map((m) => m[1])
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}
export const RECT_M = caixaM(rectRing)
export const HILL_M = caixaM(hillRing)
/** A caixa do contorno da área no ecrã: a geometria (getBBox), sem o traço. */
export const caixaAnel = (page) =>
  page
    .locator('path.area-ring')
    .first()
    .evaluate((path) => {
      const b = path.getBBox()
      const m = path.getScreenCTM()
      return { x: m.a * b.x + m.e, y: m.d * b.y + m.f, w: m.a * b.width, h: m.d * b.height }
    })
/** O ponto (x, y) em metros, no ecrã, pela caixa `caixa` da área importada. */
export async function noEcra(page, x, y, caixa = RECT_M) {
  const a = await caixaAnel(page)
  return [
    a.x + ((x - caixa.x0) / (caixa.x1 - caixa.x0)) * a.w,
    a.y + ((caixa.y1 - y) / (caixa.y1 - caixa.y0)) * a.h,
  ]
}
export async function clickMap(page, x, y, caixa = RECT_M) {
  const [px, py] = await noEcra(page, x, y, caixa)
  const livre = await page.evaluate(
    ([u, v]) => {
      const el = document.elementFromPoint(u, v)
      return Boolean(el?.closest('.leaflet-container') && !el.closest('.leaflet-control-container'))
    },
    [px, py],
  )
  if (!livre)
    throw new Error(`clique no mapa em (${x}, ${y}) m: fora do mapa ou debaixo de um painel`)
  await page.mouse.click(px, py)
  await page.waitForTimeout(250)
}
/** Sem área ainda (o primeiro desenho), a vista inicial: píxeis a partir do centro do mapa. */
export async function clickMapCentro(page, dx, dy) {
  const box = await page.locator('.leaflet-container').boundingBox()
  await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy)
  await page.waitForTimeout(250)
}
/**
 * «Afastar» um nível e esperar que o mapa acabe a animação: o contorno da
 * área fica com metade da largura. Com a página ocupada (um MDT a
 * recortar), o clique chegava a meio da animação anterior e o Leaflet
 * ignorava-o; um clique sem efeito repete-se.
 */
export async function afastar(page) {
  const { w } = await caixaAnel(page)
  for (let i = 0; i < 3; i += 1) {
    await page.locator('.leaflet-control-zoom-out').click()
    const feito = await page
      .waitForFunction(
        (w0) => {
          const p = document.querySelector('path.area-ring')
          if (!p || document.querySelector('.leaflet-zoom-anim')) return false
          return Math.abs(p.getScreenCTM().a * p.getBBox().width - w0 / 2) < 3
        },
        w,
        { timeout: 8000 },
      )
      .then(
        () => true,
        () => false,
      )
    if (feito) return
  }
  throw new Error('«Afastar» não mudou o zoom do mapa')
}

export async function dragMarker(page, locator, dx, dy) {
  const box = await locator.boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 8 })
  await page.mouse.move(x + dx, y + dy, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(1200)
}

// Bacias de visão: uma cumeada entre a base A (na planície a oeste) e o
// bloco de leste. O preflight diz que voo e que base, a camada do mapa
// pinta os quadrados tapados (só para lá da sombra da cumeada), a ficha de
// campo dá a percentagem visível e o relevo usado; com a base no alto da
// cumeada tudo se vê. O rádio: o bloco de oeste vê-se todo, mas na orla
// junto da sombra a cumeada entra na zona de Fresnel (60 % a 2,4 GHz) — à
// vista e com o sinal de rádio em risco. A vegetação somada a um MDT
// alarga a sombra; com o ficheiro marcado como MDS não se soma.
/**
 * Posição no ecrã de um ponto [lon, lat], calibrada com dois marcadores de
 * posição conhecida: em Web Mercator a escala é a mesma nos dois eixos, e
 * a algumas centenas de metros é linear.
 */
export async function mapProjector(page, a, b) {
  const centre = async (loc) => {
    const box = await loc.boundingBox()
    return [box.x + box.width / 2, box.y + box.height / 2]
  }
  const merc = (lat) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI
  const [pa, pb] = [await centre(a.locator), await centre(b.locator)]
  const k = (pb[0] - pa[0]) / (b.lonlat[0] - a.lonlat[0])
  return ([lon, lat]) => [
    pa[0] + k * (lon - a.lonlat[0]),
    pa[1] - k * (merc(lat) - merc(a.lonlat[1])),
  ]
}

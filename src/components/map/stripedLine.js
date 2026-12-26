// Mapa: a linha às riscas da sobreposição entre blocos.
import L from 'leaflet'
import { stripePolygons } from '../../utils/stripes.js'

/** Espessura das faixas dos blocos no mapa (px), cheias ou às riscas. */
export const LINE_W = 2.5
/** Comprimento de cada risca da sobreposição entre blocos (px). */
const STRIPE_PX = 12

/**
 * Uma faixa voada por dois ou mais blocos (sharedStretches): uma só linha,
 * com a espessura das cheias, às riscas nas cores dos blocos, à vez, com
 * cortes a 45° e sem falhas (stripePolygons). Desenha-se no canvas das
 * faixas; sem recorte à janela, para as riscas não mudarem de sítio ao
 * arrastar o mapa.
 */
export const StripedLine = L.Polyline.extend({
  options: {
    colors: ['#22d3ee'],
    stripe: STRIPE_PX,
    weight: LINE_W,
    interactive: false,
    noClip: true,
    smoothFactor: 0,
  },
  _updatePath() {
    const ctx = this._renderer?._ctx
    const part = this._parts?.[0]
    if (!ctx || !part || part.length < 2) return
    const { colors, stripe, weight } = this.options
    // opacas: o canvas guarda a opacidade da última linha pintada (a
    // serpentina vai a 0,7)
    ctx.globalAlpha = 1
    for (let k = 1; k < part.length; k += 1) {
      const p0 = [part[k - 1].x, part[k - 1].y]
      const p1 = [part[k].x, part[k].y]
      for (const { points, index } of stripePolygons(p0, p1, { width: weight, stripe })) {
        ctx.beginPath()
        points.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.closePath()
        ctx.fillStyle = colors[((index % colors.length) + colors.length) % colors.length]
        ctx.fill()
      }
    }
  },
})

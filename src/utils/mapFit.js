/**
 * Margens do enquadramento da área no mapa (Leaflet fitBounds), para a área
 * não ficar por baixo do que flutua por cima dele: em cima a barra de
 * desenho, à direita o cartão das métricas aberto. Recebe rectângulos no
 * ecrã (getBoundingClientRect); sem um deles, a margem de base desse lado.
 * O que está em cima e à direita nunca tira mais de metade do mapa em cada eixo (`keep`): num mapa
 * estreito, o cartão aberto deixava a área minúscula (fica por baixo dele
 * na parte que não cabe, como antes).
 *
 * @typedef {{left: number, top: number, right: number, bottom: number}} Rect
 * @param {Rect} map o contentor do mapa
 * @param {{top?: Rect|null, right?: Rect|null, corner?: Rect|null, bottom?: Rect|null}} [avoid] o que fica por cima:
 *   `top` encosta ao cimo do mapa (a área fica por baixo dele), `right` à
 *   direita (a área fica à esquerda dele), `corner` fica no canto de cima à
 *   direita: a área fica por baixo dele, se não couber já ao lado de `right`; `bottom`
 *   encosta ao fundo
 * @param {{margin?: number, gap?: number, keep?: number}} [opts] margem de base e folga
 *   entre a área e o que ela evita, em píxeis; e a parte do mapa que fica sempre para ela
 * @returns {{paddingTopLeft: [number, number], paddingBottomRight: [number, number]}}
 */
export function fitPadding(map, avoid = {}, { margin = 60, gap = 16, keep = 0.5 } = {}) {
  const width = map.right - map.left
  const height = map.bottom - map.top
  const { corner, right: side } = avoid
  const besideSide = Boolean(corner && side && corner.left >= side.left - 1)
  const below = Math.max(
    avoid.top ? avoid.top.bottom - map.top + gap : 0,
    corner && !besideSide ? corner.bottom - map.top + gap : 0,
  )
  const beside = avoid.right ? map.right - avoid.right.left + gap : 0
  const top = Math.max(margin, Math.min(below, height * (1 - keep) - margin))
  const right = Math.max(margin, Math.min(beside, width * (1 - keep) - margin))
  const under = avoid.bottom ? map.bottom - avoid.bottom.top + gap : 0
  const bottom = Math.max(margin, Math.min(under, height / 4))
  return { paddingTopLeft: [margin, top], paddingBottomRight: [right, bottom] }
}

/**
 * Onde fica uma barra em baixo no mapa: o centro dela, a altura do fundo e a largura do
 * espaço que tem. Fica ao centro; se a coluna da direita chega à altura dela, ao centro do
 * que sobra à esquerda. Com `point`, se o tapava sobe para logo por cima dele; se aí tapava
 * a barra de desenho, fica em baixo, e `lift` diz quanto o mapa tem de subir para se ver o
 * ponto por cima dela.
 * @param {{w: number, h: number}} bar
 * @param {{x: number, y: number}} map largura e altura
 * @param {{column?: {left: number, bottom: number}|null, point?: {x: number, y: number}|null,
 *   rest?: number, gap?: number, top?: number}} [o] `rest`: a altura do fundo, se nada a
 *   desvia; `top`: o que está ocupado em cima do mapa
 * @returns {{x: number, bottom: number, width: number, lift: number}}
 */
export function barPlace(
  bar,
  map,
  { column = null, point = null, rest = 68, gap = 24, top = 0 } = {},
) {
  const at = (bottom) => {
    const width = column && column.bottom > map.y - bottom - bar.h ? column.left : map.x
    return { x: width / 2, bottom, width, lift: 0 }
  }
  const usual = at(rest)
  if (!point) return usual
  const fromFloor = map.y - point.y
  const beside = Math.abs(point.x - usual.x) >= bar.w / 2 + gap
  if (beside || fromFloor <= rest - gap || fromFloor >= rest + bar.h + gap) return usual
  const above = fromFloor + gap
  if (above + bar.h <= map.y - top) return at(above)
  const clear = rest + bar.h + gap
  return clear <= map.y - top ? { ...usual, lift: clear - fromFloor } : usual
}

/**
 * Se um ponto do mapa (píxeis) está à vista, a `margin` px do que o tapa e da borda.
 * @param {{x: number, y: number}} p
 * @param {any[]} covers
 * @param {{x: number, y: number}} size
 */
export function pointClear(p, covers, size, margin = 14) {
  const inside = p.x >= margin && p.y >= margin && p.x <= size.x - margin && p.y <= size.y - margin
  return (
    inside &&
    covers.every(
      ({ min, max }) =>
        p.x < min.x - margin ||
        p.x > max.x + margin ||
        p.y < min.y - margin ||
        p.y > max.y + margin,
    )
  )
}

/** De quanto em quanto se procura um sítio livre (px). */
const STEP_PX = 24

/**
 * O deslocamento mais curto (px) que põe `p` à vista; null se já está, ou se não há onde.
 * @param {{x: number, y: number}} p
 * @param {any[]} covers
 * @param {{x: number, y: number}} size
 * @returns {[number, number]|null}
 */
export function wayOut(p, covers, size, margin = 40) {
  if (pointClear(p, covers, size)) return null
  let best = null
  for (let x = margin; x <= size.x - margin; x += STEP_PX)
    for (let y = margin; y <= size.y - margin; y += STEP_PX) {
      const d = Math.hypot(x - p.x, y - p.y)
      if ((!best || d < best.d) && pointClear({ x, y }, covers, size, margin)) best = { x, y, d }
    }
  return best && [p.x - best.x, p.y - best.y]
}

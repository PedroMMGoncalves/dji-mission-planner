/**
 * Margens do enquadramento da área no mapa (Leaflet fitBounds), para a área
 * não ficar por baixo do que flutua por cima dele: em cima a barra de
 * desenho, à direita o cartão das métricas aberto. Recebe rectângulos no
 * ecrã (getBoundingClientRect); sem um deles, a margem de base desse lado.
 * O espaço livre nunca fica abaixo de metade do mapa em cada eixo: num mapa
 * estreito, o cartão aberto deixava a área minúscula (fica por baixo dele
 * na parte que não cabe, como antes).
 *
 * @typedef {{left: number, top: number, right: number, bottom: number}} Rect
 * @param {Rect} map o contentor do mapa
 * @param {{top?: Rect|null, right?: Rect|null, corner?: Rect|null}} [avoid] o que fica por cima:
 *   `top` encosta ao cimo do mapa (a área fica por baixo dele), `right` à
 *   direita (a área fica à esquerda dele), `corner` fica no canto de cima à
 *   direita: a área fica por baixo dele, se não couber já ao lado de `right`
 * @param {{margin?: number, gap?: number}} [opts] margem de base e folga
 *   entre a área e o que ela evita, em píxeis
 * @returns {{paddingTopLeft: [number, number], paddingBottomRight: [number, number]}}
 */
export function fitPadding(map, avoid = {}, { margin = 60, gap = 16 } = {}) {
  const width = map.right - map.left
  const height = map.bottom - map.top
  const { corner, right: side } = avoid
  const besideSide = Boolean(corner && side && corner.left >= side.left - 1)
  const below = Math.max(
    avoid.top ? avoid.top.bottom - map.top + gap : 0,
    corner && !besideSide ? corner.bottom - map.top + gap : 0,
  )
  const beside = avoid.right ? map.right - avoid.right.left + gap : 0
  const top = Math.max(margin, Math.min(below, height / 2 - margin))
  const right = Math.max(margin, Math.min(beside, width / 2 - margin))
  return { paddingTopLeft: [margin, top], paddingBottomRight: [right, margin] }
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

/** O que se vê por cima do quê: uma janela por cima da outra, e o mapa sem botões tapados. */

/** O centro de `loc` está à vista: nada por cima dele apanha o clique. */
export const porCima = (loc) =>
  loc.evaluate((e) => {
    const r = e.getBoundingClientRect()
    return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
  })

/** O que flutua por cima do mapa, cada um com o seu sítio. */
const CAIXAS = [
  'zone-note',
  'map-legend',
  'map-draw-tools',
  'draw-start',
  'draw-measures',
  'ruler-bar',
  'vertex-box',
  'side-bar',
  'anchor-bar',
]

/**
 * Os botões e os campos do mapa cujo centro está debaixo de outra caixa: «Pôr vértice ←
 * map-legend». Um que a sua própria caixa corta (a que rola) não conta.
 */
export const tapados = (page) =>
  page.evaluate((caixas) => {
    const sel = caixas.map((c) => `[data-testid="${c}"]`).join()
    const nome = (e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim() || e.tagName
    const out = []
    for (const e of document.querySelectorAll('main button, main input, main a')) {
      const r = e.getBoundingClientRect()
      if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') continue
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]
      const sua = e.closest(sel)?.getBoundingClientRect()
      if (sua && (y < sua.top || y > sua.bottom)) continue
      const h = document.elementFromPoint(x, y)
      const caixa = h?.closest(sel)
      if (caixa && !caixa.contains(e)) out.push(`${nome(e).slice(0, 40)} ← ${caixa.dataset.testid}`)
    }
    return out
  }, CAIXAS)

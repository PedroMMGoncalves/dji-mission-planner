/**
 * De quem é uma tecla: da camada aberta mais acima. É a única regra dos atalhos do mapa
 * (desenho, vértices, régua, base, Ctrl+Z): por trás de uma janela, da checklist ou de uma
 * gaveta não mexem em nada, que o que mudavam não se via. Todos os ouvintes globais
 * passam por aqui; as janelas têm o seu Esc em ui/Window.jsx (useEscape).
 *
 * Duas perguntas, e fazem falta as duas: a janela que o Esc fecha sai do documento antes de
 * o ouvinte seguinte correr, e então só o `defaultPrevented` diz que a tecla já teve dono.
 */

/** O que tapa a aplicação inteira: uma janela, ou a checklist e o espaço aéreo, que são páginas. */
const WINDOW = '[aria-modal="true"]'
const PAGE = `${WINDOW}, .chk-root, .air-page`
/** Uma gaveta de um cartão, por cima do mapa. */
const DRAWER = '[role="dialog"][aria-modal="false"]:not([hidden])'
/** O que se abre por cima sem tapar o resto: a lista do preflight e os menus. */
const POPOVER = '[role="dialog"]:not([aria-modal]), [role="menu"]'
const FIELD = 'input, select, textarea, [contenteditable="true"]'
const MAP = '.leaflet-container'

const has = (/** @type {string} */ selector) =>
  typeof document !== 'undefined' && Boolean(document.querySelector(selector))

/** Uma janela ou uma página inteira por cima. */
export const pageOpen = () => has(PAGE)
/** Isso, ou uma gaveta. */
export const layerOpen = () => pageOpen() || has(DRAWER)

/** Se a tecla é da página aberta: sem janela, lista do preflight nem menu por cima dela. */
export const pageOwnsKey = (/** @type {KeyboardEvent} */ e) =>
  !e.defaultPrevented && !has(WINDOW) && !has(POPOVER)

/**
 * Se a tecla é dos atalhos do mapa. Com a lista do preflight ou um menu aberto, só com o
 * foco no mapa.
 * @param {KeyboardEvent} e
 * @param {{beside?: boolean, field?: boolean}} [o] `beside`: também com uma gaveta ou a lista
 *   do preflight ao lado do mapa (o Ctrl+Z das edições, que também se fazem lá); `field`:
 *   também com o foco num campo
 */
export function mapOwnsKey(e, { beside = false, field = false } = {}) {
  if (e.defaultPrevented || (beside ? pageOpen() : layerOpen())) return false
  const el = /** @type {HTMLElement|null} */ (e.target)
  // a janela e o documento também recebem teclas, e não são elementos
  if (!el?.closest) return true
  if (!field && el.closest(FIELD)) return false
  return beside || !has(POPOVER) || Boolean(el.closest(MAP))
}

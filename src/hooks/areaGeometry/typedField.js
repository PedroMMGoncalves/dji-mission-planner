// De quem são o Ctrl+Z e o Ctrl+Y com o foco num campo: do campo, enquanto se escreve nele;
// da aplicação, se desde que tem o foco não se escreveu nada. Depois de «Continuar» na
// pergunta dos voos feitos o foco volta ao campo com o valor já aplicado, e o browser não
// tinha nada para desfazer: o Ctrl+Z não fazia nada.

/** Os campos em que se escreve; um cursor ou uma caixa de marcar não desfazem nada. */
const TEXT =
  'textarea, [contenteditable="true"], input:not([type]), ' +
  ['text', 'number', 'search', 'email', 'url', 'tel', 'password', 'date', 'time']
    .map((type) => `input[type="${type}"]`)
    .join(', ')

/** O campo em que se escreveu desde que recebeu o foco. @type {EventTarget|null} */
let typed = null
const onInput = (/** @type {Event} */ e) => {
  typed = e.target
}
const onFocus = () => {
  typed = null
}

const CAPTURE = { capture: true }

/** Começa a seguir o que se escreve; devolve a limpeza. */
export function followTyping(target = window) {
  target.addEventListener('input', onInput, CAPTURE)
  target.addEventListener('focusin', onFocus, CAPTURE)
  return () => {
    target.removeEventListener('input', onInput, CAPTURE)
    target.removeEventListener('focusin', onFocus, CAPTURE)
  }
}

/** Se o Ctrl+Z com o foco em `el` é do próprio campo. */
export const fieldOwnsUndo = (/** @type {any} */ el) =>
  Boolean(el && el === typed && el.matches?.(TEXT))

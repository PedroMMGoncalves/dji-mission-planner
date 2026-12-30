/**
 * Carregou-se com o teclado (ou um leitor de ecrã), e não com o rato ou o dedo: num botão
 * que desaparece ao carregar, o foco passa ao campo que ele mudou. Com o dedo não, que
 * abria o teclado do tablet por cima do cartão.
 * @param {{detail: number}} e o `click` do botão
 */
export const byKeyboard = (e) => e.detail === 0

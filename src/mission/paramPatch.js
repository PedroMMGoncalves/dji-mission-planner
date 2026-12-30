/**
 * O que um setter de parâmetros recebe, como os campos a mudar: `(chave, valor)`, ou vários de
 * uma vez num objecto. Vários seguidos em chamadas à parte faziam várias perguntas (e a
 * segunda contava-se sem a primeira). Lógica pura.
 * @param {string|Record<string, any>} key
 * @param {any} [value]
 * @returns {Record<string, any>}
 */
export const paramPatch = (key, value) => (typeof key === 'string' ? { [key]: value } : key)

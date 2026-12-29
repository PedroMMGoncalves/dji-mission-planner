import { createContext } from 'react'

/**
 * Um sítio do painel a abrir de fora (um botão do preflight, a ligação do
 * aviso da face, a operação do dia): o separador, o cartão (`card-<card>`),
 * se é na gaveta dele e a caixa que fecha lá dentro. O App dá-o pelo contexto
 * e tira-o depois de aberto; um pedido novo é sempre um objecto novo.
 * @typedef {{mode: string, card: string, drawer?: boolean, box?: string,
 *   group?: string, quiet?: boolean}} Reveal `group`: o grupo da gaveta a abrir; `quiet`: sem levar o foco ao cartão (o passo é no mapa)
 */
export const RevealContext = createContext(/** @type {Reveal|null} */ (null))

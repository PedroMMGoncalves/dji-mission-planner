/**
 * O que se abre de um ficheiro de projecto. Entre parênteses rectos, a unidade. A tabela do
 * METODOS (secção 15) tem de as ter a todas, com estes valores
 * (tests/unit/metodos-limiares.test.mjs).
 */

/**
 * [vértices] Um contorno, buraco ou célula de um projecto, no máximo. A importação deixa uns
 * 400; 5000 planeiam-se num segundo, e 250 000 paravam o browser.
 */
export const PROJECT_RING_VERTICES = 5000

/** [vértices] Todos os contornos de um projecto juntos, no máximo. */
export const PROJECT_VERTICES = 50000

/** [m] Lado de uma área da âncora lida de um ficheiro, no máximo. */
export const PROJECT_ANCHOR_SIDE_M = 50000

/** [caracteres] O rótulo de um voo feito fixo, no máximo. */
export const FIXED_LABEL_CHARS = 40

/** [voos] Voos feitos que um projecto diz contar, no máximo. */
export const PROJECT_FLOWN_MARKS_MAX = 5000

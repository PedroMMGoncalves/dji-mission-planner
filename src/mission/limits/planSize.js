/**
 * Quando se pergunta antes de calcular um plano. Entre parênteses rectos, a unidade. A tabela
 * do METODOS (secção 15) tem de as ter a todas, com estes valores
 * (tests/unit/metodos-limiares.test.mjs).
 */

/** [voos] Um plano com mais voos (estimados) do que isto pergunta-se antes de o calcular. */
export const DENSE_PLAN_FLIGHTS = 400

/** [linhas] O mesmo, em linhas de voo e de controlo. */
export const DENSE_PLAN_LINES = 6000

/** [s] Mudança de linha de um sensor sem um tempo medido, nessa estimativa. */
export const PLAN_TURN_S = 8

/** [factor] Até quantas vezes o plano já confirmado não se volta a perguntar. */
export const DENSE_AGREED_FACTOR = 1.2

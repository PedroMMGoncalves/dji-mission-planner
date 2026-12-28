/**
 * Zonas de exclusão desenhadas no mapa, edição de vértices e da área inteira.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/**
 * [m] Distância do contorno da área a que se corta uma zona «não levantar» que
 * saia dela: encostada ao contorno, a zona dava um polígono inválido. Menor do
 * que o alargamento da distância mínima de uma zona a não sobrevoar.
 */
export const ZONE_INSET_M = 0.5

/**
 * [m] Num projecto antigo, um vértice que não esteja a ZONE_INSET_M do contorno, com esta
 * folga, não é de um corte.
 */
export const ZONE_CUT_TOL_M = 0.05

/**
 * [m] Uma zona de fora a mais do que isto da área não entra no desenho das linhas: a
 * margem mais larga (a do magnetómetro, 1000 m) já não lhe chega.
 */
export const ZONE_AREA_REACH_M = 1100

/** [zonas] Zonas de fora que uma importação aceita: as mais perto da área. */
export const ZONE_IMPORT_OUTSIDE_MAX = 100

/** [m²] Uma zona, ou um pedaço dela, mais pequena do que isto não conta. */
export const ZONE_MIN_AREA_M2 = 1

/** [vértices] Lados do polígono com que se grava um círculo. */
export const ZONE_CIRCLE_VERTICES = 32

/** [m] Raio de uma zona circular, no campo. */
export const ZONE_RADIUS_LIMITS_M = [2, 2000]

/** [m] Raio de uma zona circular, por omissão. */
export const ZONE_RADIUS_DEFAULT_M = 25

/** [m] Largura de uma faixa. */
export const ZONE_WIDTH_LIMITS_M = [2, 500]

/** [m] Largura de uma faixa, por omissão. */
export const ZONE_WIDTH_DEFAULT_M = 30

/** [m] Quanto uma seta move o vértice seleccionado. */
export const VERTEX_STEP_M = 1

/** [m] E com Shift. */
export const VERTEX_STEP_BIG_M = 10

/** [°] Quanto uma seta roda a área, com o foco na pega de rodar. */
export const AREA_TURN_DEG = 1

/** [°] E com Shift. */
export const AREA_TURN_BIG_DEG = 10

/** [px] Altura da pega de rodar acima da área. */
export const ROTATE_STEM_PX = 32

/** [px] Um clique até esta distância de um lado da área escolhe-o. */
export const SIDE_PICK_PX = 8

/** [px] No mapa, dois vértices de uma zona mais perto do que isto mostram um só. */
export const VERTEX_GAP_PX = 18

/** [px] Lado de uma zona a partir do qual se mostra o ponto intermédio. */
export const MIDPOINT_SIDE_PX = 48

/** [px] Zona sensível de uma pega, no mínimo: o raio do ponto que se vê. */
export const HANDLE_HIT_MIN_PX = 6

/** [px] Raio de um ponto intermédio no mapa: a zona sensível de um vértice não o tapa. */
export const MIDPOINT_DOT_PX = 5

/**
 * Zonas de descolagem e proposta de bases.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/** [m] Raio máximo aceite para a zona de uma base, o mesmo do equipamento. */
export const BASE_RADIUS_MAX_M = 500

/** [m] Raio por omissão da zona de descolagem. */
export const DEFAULT_ZONE_RADIUS_M = 100

/** [m] Desnível máximo aceite dentro da zona antes de a reduzir. */
export const DEFAULT_MAX_RELIEF_M = 10

/** [m] Amostragem da zona: distância entre anéis. */
export const ZONE_RING_STEP_M = 10

/** [azimutes] Amostragem da zona: azimutes por anel. */
export const ZONE_BEARINGS = 16

/**
 * [fracção] Fracção mínima do raio pedido que a zona de descolagem tem de
 * manter (sítio plano).
 */
export const SITE_MIN_ZONE_FRAC = 0.5

/**
 * [m] Raio mínimo da zona de descolagem quando os sítios planos não vêem os voos
 * todos (relevo inclinado, voo baixo): chega para descolar junto da marca.
 */
export const SITE_SMALL_ZONE_M = 10

/** [altos] Altos do relevo guardados por bloco com a zona de SITE_SMALL_ZONE_M. */
export const SITE_SMALL_HIGHPOINTS = 12

/**
 * [fracção] Fracção mínima dos pontos de um bloco com o rádio livre para o
 * bloco aceitar a base.
 */
export const SITE_RADIO_OK_FRAC = 0.95

/** [m] Passo da grelha onde se procuram os altos do relevo. */
export const SITE_HIGHPOINT_GRID_M = 100

/**
 * [altos] Altos do relevo guardados por bloco (os mais altos que o vêem
 * inteiro).
 */
export const SITE_HIGHPOINTS_PER_BLOCK = 3

/** [nós] Nós da grelha dos altos, no máximo: acima disto o passo cresce. */
export const SITE_HIGHPOINT_MAX_NODES = 40000

/** [m] Passo da grelha das bacias de visão grosseiras da proposta. */
export const SITE_VIEW_GRID_M = 60

/** [m] Passo de leitura do relevo nos raios das bacias grosseiras. */
export const SITE_VIEW_STEP_M = 20

/**
 * [olhos] Olhos na zona de cada candidato: o ponto e SITE_EYE_DIRS pontos na
 * beira da zona.
 */
export const SITE_EYE_DIRS = 8

/**
 * [tentativas] Sítios que se verificam com a bacia fina para um voo com aviso,
 * no máximo: se nenhum for melhor do que a base que tem, fica com ela.
 */
export const SITE_FINE_TRIES = 3

/**
 * [fracção] Tolerâncias dos desempates pelo sítio: fracções de rádio e vista,
 * cota, desnível.
 */
export const SITE_FRAC_TOL = 0.005

/** [m] Desempate entre sítios: diferença de cota que não conta. */
export const SITE_ELEV_TOL_M = 0.5

/** [m] Desempate entre sítios: diferença de desnível que não conta. */
export const SITE_RELIEF_TOL_M = 0.5

/** [voos] Sem limite de voos por base na proposta de bases. */
export const DEFAULT_MAX_FLIGHTS_PER_BASE = 0

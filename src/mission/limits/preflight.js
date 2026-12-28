/**
 * Avisos do preflight, sobreposições, sol e operação.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/** [waypoints] Acima disto o Pilot 2 importa lentamente (aviso brando). */
export const WAYPOINT_SOFT_LIMIT = 2000

/**
 * [m] Base a mais do que isto da área: o trânsito passa a contar a sério
 * (aviso).
 */
export const BASE_FAR_M = 2000

/**
 * [m] Folga ao solo abaixo disto avisa; abaixo de zero bloqueia (a rota entra
 * no relevo).
 */
export const CLEARANCE_WARN_M = 15

/**
 * [m] O que se desconta à altura pedida menos a tolerância, no aviso de folga de um
 * levantamento magnético baixo (magClearanceFloorM).
 */
export const LOW_FLIGHT_SLACK_M = 1

/**
 * [m] Sem base, um desnível da área acima disto faz da cota assumida um aviso
 * e não um lembrete.
 */
export const NO_BASE_RELIEF_WARN_M = 10

/** [m] Regresso a meio do voo que não é pior do que o do fim. */
export const SAME_CLEARANCE_M = 0.5

/**
 * [m] Máximo acima do solo na categoria aberta (Reg. (UE) 2019/947,
 * UAS.OPEN.010).
 */
export const OPEN_CATEGORY_MAX_AGL_M = 120

/** [itens] A partir de quantos itens do mesmo código se faz a tabela. */
export const GROUP_MIN = 2

/**
 * [%] Sobreposições mínimas habituais em fotogrametria (aviso abaixo disto).
 */
export const MIN_FRONT_OVERLAP_PCT = 60

/** [%] Sobreposição lateral mínima no pior caso (aviso). */
export const MIN_SIDE_OVERLAP_PCT = 50

/** [°] Inclinação abaixo da qual não há GSD. */
export const GSD_MIN_PITCH_DEG = 20

/**
 * [fracção] Acima disto do tempo útil, o voo mais longo fica a âmbar (perto do
 * limite).
 */
export const OPS_NEAR_FRAC = 0.9

/** [°] Altura mínima do sol, por omissão. */
export const DEFAULT_SUN_LIMIT = 30

/**
 * [°] Sem sol à altura pedida, mostram-se as horas a menos disto da maior do
 * dia.
 */
export const NEAR_MAX_DEG = 5

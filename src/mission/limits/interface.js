/**
 * Esperas, fatias de cálculo, histórico, cena 3D e desenho no mapa.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/** [passos] Histórico de edição (Ctrl+Z). */
export const HISTORY_MAX = 100

/** [ms] Espera da gravação automática. */
export const AUTOSAVE_DELAY_MS = 500

/** [ms] Depois de uma exportação, o mesmo ficheiro não sai outra vez: era um duplo toque. */
export const EXPORT_PAUSE_MS = 1000

/** [ms] Intervalo mínimo entre actualizações do progresso no painel. */
export const PROGRESS_MS = 100

/** [ms] Espera sem mexer nos parâmetros antes de calcular o mínimo. */
export const SETTLE_MS = 350

/**
 * [ms] Espera antes de voltar a descarregar quando se edita uma geometria já
 * com relevo.
 */
export const EDIT_DEBOUNCE_MS = 800

/**
 * [ms] Espera antes de recortar de novo o MDT importado (junta mudanças
 * seguidas).
 */
export const FILE_CROP_DELAY_MS = 300

/** [ms] Novas tentativas automáticas depois de uma falha na mesma caixa. */
export const RETRY_DELAYS_MS = [3000, 10000, 30000]

/** [ms] Espera depois da última mudança antes de calcular. */
export const DEBOUNCE_MS = 350

/** [ms] Duração máxima de cada fatia de cálculo. */
export const SLICE_MS = 12

/**
 * [resultados] Resultados guardados no máximo (os mais antigos saem primeiro).
 */
export const VIEW_CACHE_MAX = 2000

/** [fracção] Perfil de elevação: o que se vê antes e depois de uma linha, face a ela. */
export const PROFILE_MARGIN = 0.03

/** [m] Perfil de elevação: a janela mais curta a que se aproxima. */
export const PROFILE_MIN_WINDOW_M = 40

/** [m] Perfil de elevação: para cada lado do ponto mais baixo, sem linhas conhecidas. */
export const PROFILE_JUMP_M = 200

/** [quadrículas] Quadrículas de lado da malha do relevo em volta. */
export const OUTER_SEGMENTS = 128

/** [quadrículas] Quadrículas de lado da malha de pormenor: mínimo e máximo. */
export const MIN_SEGMENTS = 200

/** [quadrículas] 3D: lado da malha de pormenor, no máximo. */
export const MAX_SEGMENTS = 400

/** [m] Lado alvo de uma quadrícula de pormenor: o do MDT de 2 m. */
export const TARGET_CELL_M = 2

/** [fracção] 3D: margem da caixa de pormenor, face ao lado maior. */
export const FOCUS_MARGIN_FRAC = 0.35

/** [m] 3D: margem da caixa de pormenor, no mínimo. */
export const FOCUS_MIN_MARGIN_M = 300

/**
 * [fracção] 3D: pormenor face ao relevo, a partir do qual a cena é o relevo
 * inteiro.
 */
export const SNAP_FULL_FRAC = 0.6

/** [°] Desenho com medidas: múltiplos a que o azimute de um lado se prende. */
export const DRAFT_SNAP_DEG = 45

/** [m] Desenho com medidas: o lado mais comprido que se pode escrever. */
export const DRAFT_SIDE_MAX_M = 100000

/** [px] Desenho com medidas: um lado mais curto no ecrã fica sem o rótulo. */
export const DRAFT_LABEL_MIN_PX = 60

/**
 * [ms] Dois cliques no mesmo sítio até este intervalo são um duplo clique, que
 * conclui o desenho: o segundo não põe outro vértice.
 */
export const SECOND_CLICK_MS = 300

/** [px] Afastamento dos dois cliques de um duplo clique, no máximo. */
export const SECOND_CLICK_PX = 10

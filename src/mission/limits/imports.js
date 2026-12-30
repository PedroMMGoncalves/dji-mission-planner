/**
 * Importação de áreas, linhas e missões; pontos de controlo.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/** [vértices] Contorno importado: acima disto simplifica-se. */
export const MAX_VERTICES = 400

/**
 * [°] extensão máxima plausível de uma área em graus (mais do que isto e
 * projectada)
 */
export const MAX_SPAN_DEG = 2

/**
 * [°] Contorno importado: primeira tolerância (~1 m), que duplica em cada
 * volta.
 */
export const SIMPLIFY_FIRST_DEG = 1e-5

/** [voltas] Contorno importado: voltas de simplificação, no máximo. */
export const SIMPLIFY_ROUNDS = 8

/** [m²] Um polígono importado com menos do que isto não tem área: não se usa. */
export const FLAT_AREA_M2 = 1

/** [ha] Área importada: acima disto pergunta-se se é mesmo esta. */
export const IMPORT_HUGE_HA = 10000

/** [km] Importação mais longe do que isto da área e das bases do mapa: pergunta-se. */
export const IMPORT_FAR_KM = 50

/** [km] Bases e zonas de fora mais longe do que isto da área nova: pergunta-se se ficam. */
export const IMPORT_LEFT_KM = 5

/** [km] Folga do contorno de Portugal, que é a traço grosso. */
export const PORTUGAL_MARGIN_KM = 10

/** [vértices] Acima disto a linha simplifica-se, como o contorno da área. */
export const MAX_LINE_VERTICES = 400

/**
 * [vértices] O que os modos ainda aguentam: o plano do corredor cresce com o
 * quadrado dos vértices e recalcula-se a cada campo escrito (2 s com 1000,
 * meio minuto com 5000, num corredor de 400 m a 50 m de altura).
 */
export const LINE_VERTICES_LIMIT = 1000

/**
 * [m] Tolerâncias da simplificação: a primeira que chegue; a última é o tecto.
 */
export const LINE_TOLERANCES_M = [0.25, 0.5, 1]

/**
 * [vértices] Camadas de referência: o que aguentam todas juntas (cada ponto conta
 * um). O desenho e a prisão fazem-se a cada movimento do mapa ou do rato.
 */
export const REFERENCE_VERTICES_LIMIT = 50000

/** [MB] Camada de referência: tamanho do ficheiro, antes de o ler. */
export const REFERENCE_FILE_MB = 30

/** [MB] ZIP e KMZ: o conteúdo descompactado que se lê, no máximo. */
export const UNZIPPED_MB = 200

/** [vértices] Camada de referência: troço com caixa própria, para a prisão só ver os próximos. */
export const REFERENCE_CHUNK_VERTICES = 64

/** [m] Folga do retângulo de recurso (pontos colineares) */
export const RECT_MARGIN_M = 20

/**
 * [fracção] Um invólucro é degenerado quando a sua área é ínfima face à
 * extensão dos pontos (lâmina de pontos quase-colineares): exige-se ≥ 5% da
 * área da bbox.
 */
export const MIN_HULL_BBOX_RATIO = 0.05

/** [pontos] Pontos de controlo sugeridos. @type {[number, number]} */
export const GCP_COUNT = [5, 25]

/** [ha] Hectares por ponto de controlo a mais. */
export const GCP_HA_PER_EXTRA = 5

/** [m] Recuo mínimo do bordo */
export const MIN_INSET_M = 15

/** [√área] Recuo = 3% de √área */
export const INSET_FRACTION = 0.03

/** [m] Dois alvos mais próximos que isto não acrescentam informação */
export const MIN_SEPARATION_M = 10

/** [amostras] nº de amostras ao longo do perímetro */
export const BOUNDARY_SAMPLES = 64

/** [pontos] Trava contra grelhas interiores enormes */
export const MAX_GRID_POINTS = 2500

/** [m] Passo da grelha interior, no mínimo. */
export const GCP_GRID_MIN_M = 50

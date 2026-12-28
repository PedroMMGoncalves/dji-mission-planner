/**
 * Geometria das faixas: folgas, comprimentos mínimos e tectos de contagem.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/**
 * [m] Dois pontos mais próximos do que isto são o mesmo sítio: a ponta mais perto e o
 * desenho das rotas. A distância entre waypoints é outra, MIN_WAYPOINT_DIST_M.
 */
export const SAME_POINT_M = 0.5

/** [m²] Uma área mais pequena do que isto não se levanta: são vértices quase em linha. */
export const AREA_MIN_M2 = 25

/** [m] E uma tira mais estreita do que isto, em média, também não. */
export const AREA_MIN_WIDTH_M = 1

/** [faixas] Trava de segurança contra espaçamentos minúsculos */
export const MAX_LINES = 2500

/** [m] Segmentos mais curtos que isto são descartados */
export const MIN_SEGMENT_M = 1

/**
 * [m] Troços de linhas seguidas que se sobrepõem menos do que isto não estão
 * ligados (sweepRoute.js).
 */
export const MIN_STRIP_OVERLAP_M = 1e-6

/**
 * [°] Banda da aresta de cima ou de baixo em que uma fila é puxada para dentro
 * (~1 m).
 */
export const EDGE_BAND_DEG = 1e-5

/**
 * [°] Quanto uma fila se desvia de um vértice ou para dentro da banda da
 * aresta (~1 mm).
 */
export const EDGE_NUDGE_DEG = 1e-8

/** [m] Espaçamento entre faixas a partir do qual há plano. */
export const MIN_SPACING_M = 0.05

/** [m] Recuo mínimo de uma passagem face à aresta de uma célula baixa. */
export const EDGE_INSET_M = 0.1

/** [m] Uma linha a esta distância de um vértice corre ao longo de um lado. */
export const ON_EDGE_M = 0.4

/** [m] E voa-se ao lado dele, a esta distância, como em generateFlightLines. */
export const BESIDE_M = 0.6

/**
 * [espaçamentos] Mais longe do que isto de todas as linhas (× espaçamento)
 * está por cobrir...
 */
export const FAR_K = 0.75

/**
 * [factor] ...salvo mais perto de uma linha do que da outra: aí é a distância
 * à outra, com esta folga.
 */
export const OBLIQUE_K = 1.05

/**
 * [espaçamentos] Um troço por cobrir mais curto do que isto (× espaçamento)
 * não vale uma linha.
 */
export const MIN_GAP_K = 0.25

/**
 * [espaçamentos] O que a linha nova entra ao lado das vizinhas (×
 * espaçamento).
 */
export const JOIN_K = 0.5

/**
 * [vezes] Quantas vezes se parte um intervalo ao meio à procura de uma falha.
 */
export const LOOK_DEPTH = 2

/** [vezes] E quantas se parte, no máximo, enquanto faltarem linhas. */
export const MAX_DEPTH = 5

/** [faixas] Faixas por ângulo na procura da direcção óptima, no máximo. */
export const DIRECTION_MAX_LINES = 200

/**
 * [°] Mudança de rumo a partir da qual uma mudança de linha conta inteira
 * (abaixo, metade).
 */
export const FULL_TURN_DEG = 135

/**
 * [m] Uma rota refeita não tem ligações mais curtas do que isto, a não ser que
 * a de sempre já as tenha: com o relevo, dois waypoints juntos a alturas
 * diferentes pedem uma descida que a aeronave não faz.
 */
export const MIN_LINK_M = 3

/** [m] Passo a que se mede o que uma ligação faz fora da área. */
export const LINK_STEP_M = 5

/**
 * [m] Uma ligação que poupa menos do que isto fora da área não vale outra
 * rota.
 */
export const MIN_INSIDE_GAIN_M = 1

/**
 * [m] Uma reentrância com menos do que isto não faz uma ligação sair da área.
 */
export const FLAT_M = 1

/**
 * [s] Ganho mínimo para mudar o sentido de uma célula ou de um voo: menos do
 * que isto não vale a mudança.
 */
export const MIN_GAIN_S = 2

/**
 * [m²] Restos de margem de uma célula mais pequenos são aparas das operações.
 */
export const MARGIN_SCRAP_M2 = 25

/**
 * [m] Largura da ponte entre uma célula e a sua margem, para a união sair
 * inteira.
 */
export const MARGIN_BRIDGE_M = 0.5

/** [m] Duas faixas a menos disto são a mesma faixa de blocos diferentes. */
export const SAME_LINE_M = 0.25

/**
 * [rad] Direcções a menos disto são a mesma passagem (a grelha ou a cruzada).
 */
export const SAME_ANGLE = 2e-3

/** [m] Troços mais curtos do que isto não contam. */
export const MIN_LEN_M = 0.01

/**
 * [fracção] Quanto de duas áreas tem de coincidir, sobrepostas pelo centro e à
 * mesma escala (shapeMatch), para o ângulo lembrado ainda servir. Mover ou
 * aumentar a área não a roda (#153): com os lados na mesma direcção (o mais
 * comprido pode ter passado a ser o outro) basta uma forma parecida; sem isso,
 * acertar um vértice passa, rodar um rectângulo 10° já não.
 */
export const SAME_AREA_MIN = 0.85

/**
 * [fracção] Ângulo lembrado: a mesma coincidência, com os lados na mesma
 * direcção.
 */
export const SAME_AXIS_MIN = 0.6

/** [°] Ângulo lembrado: até onde os lados contam como na mesma direcção. */
export const SAME_AXIS_DEG = 3

/**
 * [passos/°] Grelha a que os vértices se arredondam antes das operações com
 * polígonos.
 */
export const POLY_GRID_PER_DEG = 1e9

/**
 * [regiões] Até aqui a solução exacta custa poucos milissegundos e poucos
 * testes de `inside`.
 */
export const EXACT_LIMIT = 8

/** [relativa] Ordem dos troços: diferença de comprimento que não conta. */
export const ROUTE_TOLERANCE = 1e-9

/** [amostras] Ordem dos troços: amostras de uma ligação, no máximo. */
export const LINK_MAX_SAMPLES = 96

/** [voltas] Ordem dos troços: voltas de melhoria, no máximo. */
export const MAX_ROUNDS = 30

/**
 * [regiões] Ordem dos troços: regiões seguidas que se mudam de sítio de uma
 * vez.
 */
export const MAX_MOVED = 3

/** [regiões] Ordem dos troços: vizinhas experimentadas por região. */
export const NEARBY = 8

/** [começos] Ordem dos troços: começos experimentados. */
export const MAX_STARTS = 6

/** [construções] Ordem dos troços: construções que se melhoram, no máximo. */
export const MAX_IMPROVED = 3

/**
 * [regiões] Melhorar custa o quadrado das regiões: com muitas, melhoram-se
 * menos construções.
 */
export const IMPROVED_REGIONS = 100

/**
 * [m] KML dos blocos: folga mínima de cada faixa, para as vizinhas se tocarem.
 */
export const KML_STRIP_EXTRA_M = 0.05

/**
 * [espaçamentos] KML dos blocos: folga de cada faixa, em fracção do
 * espaçamento.
 */
export const KML_STRIP_EXTRA_FRAC = 0.01

/** [m²] KML dos blocos: peças até esta área são fendas numéricas. */
export const KML_MIN_PIECE_M2 = 1

/**
 * [espaçamentos] Uma linha da área é uma linha voada (rowsLeft) quando as duas ficam a
 * menos disto...
 */
export const FLOWN_ROW_FRAC = 0.1
/** [m] ...e nunca com menos folga do que a de uma linha desviada de um lado da área... */
export const FLOWN_ROW_MIN_M = 1.5
/** [espaçamentos] ...nem mais do que isto. */
export const FLOWN_ROW_MAX_FRAC = 0.2
/**
 * [espaçamentos] Na grelha dos voos fixos, a margem até ao contorno acima da qual se
 * acrescenta uma linha: a maior de uma grelha centrada.
 */
export const GRID_MARGIN_MAX_K = 0.5
/**
 * [m] O que falta na ponta de uma linha voada, abaixo do qual não se voa outra vez: não
 * vale uma linha de 100 m por meia dúzia de metros de chão...
 */
export const FLOWN_END_M = 10
/** [espaçamentos] ...e nunca mais do que isto, metade do que fica entre a linha e a do lado. */
export const FLOWN_END_FRAC = 0.25

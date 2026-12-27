/**
 * Bateria e tempo de voo: viragens, folgas do corte e procura dos blocos.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/**
 * [m/s²] CUSTO DE VIRAGEM. Uma inversão de sentido no topo de uma faixa custa
 * o tempo de travar até zero e voltar à velocidade de cruzeiro, e portanto
 * cresce com a velocidade — não é a constante de 3 s que aqui esteve até
 * agora, certa apenas perto dos 5 m/s e optimista acima disso.
 *
 * O valor da aceleração vem de 72 missões nadir reais exportadas pelo DJI
 * Pilot 2 (M300 RTK, ~1344 faixas, 2023-2026): ajustando `duração = L₃D/v +
 * n·(v/a)` ao `wpml:duration` que o Pilot 2 escreve, a = 1,71 m/s², com erro
 * RMS de 1,9 % contra 5,2 % do modelo constante. O ajuste é estável (a entre
 * 1,61 e 1,75 m/s²) em 20 variantes do critério que conta as faixas.
 *
 * ATENÇÃO: isto alinha-nos com a PREVISÃO do Pilot 2, não com voo medido — o
 * `wpml:duration` é o modelo da DJI, não um cronómetro. Continua a valer a
 * calibração 1 acima, com logs reais.
 */
export const TURN_ACCEL_MS2 = 1.7

/** [s] Tempo útil mínimo com que se corta um voo, por passagem. */
export const MIN_USABLE_S = 60

/** [s] Folga da vírgula flutuante no tempo de um voo. */
export const FLIGHT_EPS_S = 1e-6

/**
 * [s] Folga do corte com os tempos do relevo: as alturas arredondam-se a 0,1 m
 * na cota de cada base, e o mesmo voo medido noutra cota muda centésimas de
 * segundo.
 */
export const RELIEF_MARGIN_S = 1

/**
 * [cortes] Quantas vezes se corta de novo, no máximo, à procura de voos que
 * caibam com o relevo.
 */
export const RELIEF_CUTS = 6

/**
 * [linhas] Um voo precisa de duas linhas para ter troços de controlo: até lá,
 * levam-se menos troços antes de fechar o voo com uma só linha (#100)
 */
export const MIN_FLIGHT_LINES = 2

/** [ha] Área por bloco mais pequena que se aceita na divisão por área. */
export const MIN_BLOCK_HA = 0.5

/** [s] Folga antes de um voo contar como acima do tempo útil. */
export const OVER_USABLE_TOL_S = 0.5

/** [%] Reserva de bateria mais alta que se aceita (projectos antigos). */
export const RESERVE_MAX_PCT = 95

/**
 * [m] Troços mais curtos do que isto não contam para o mínimo: uma divisão
 * pode partir um canto em dois pedaços abaixo do que se voa (1 m).
 */
export const MIN_COUNTED_M = 5

/**
 * [fracção] Folga do comprimento das linhas: as filas que caem numa aresta de
 * uma célula desviam-se até 0,6 m, e o seu comprimento muda com a forma da
 * área.
 */
export const LENGTH_TOLERANCE = 0.005

/** [m] O que duas filas vizinhas se podem aproximar por esses desvios. */
export const ROW_SHIFT_M = 1.5

/** [%] A maior folga por voo. */
export const MAX_SLACK_PCT = 30

/**
 * [factor] Com o pior voo mais do que isto acima do tempo útil na folga maior,
 * nenhuma o resolve.
 */
export const HOPELESS_AT_MAX = 1.1

/** [folgas] Folgas que se experimentam a subir pelo que falta ao pior voo. */
export const SLACK_CLIMB = 6

/**
 * [voos] Voos planeados a partir dos quais já não se sobe: numa divisão de 800 voos
 * cada folga leva um segundo ou mais (#230).
 */
export const SLACK_CLIMB_FLIGHTS_MAX = 1200

/**
 * [factor] Com o pior voo mais do que isto acima do tempo útil, não se procura folga:
 * a maior que uma resolveu, em 290 missões com a base até 4 km, foi 1,31.
 */
export const HOPELESS_NOW = 1.4

/**
 * [folgas] A folga automática da divisão (#228): divisões que se fazem até haver uma
 * que sirva, com a primeira. Corre a cada alteração da missão, por isso são poucas:
 * chegam para as 244 combinações da matriz que passavam do tempo útil.
 */
export const AUTO_SLACK_TRIES_MAX = 8

/** [folgas] E à procura de menos voos, depois de haver uma. */
export const AUTO_SLACK_TRIES = 5

/** [voos] E os voos planeados ao todo nelas. */
export const AUTO_SLACK_FLIGHTS_MAX = 300

/** [folgas] Folgas que se experimentam até haver uma que sirva, no máximo. */
export const SLACK_TRIES_MAX = 20

/**
 * [folgas] E as que se experimentam à procura de menos voos, depois de haver
 * uma que serve.
 */
export const SLACK_TRIES = 12

/**
 * [voos] E os voos planeados ao todo nas tentativas: numa área grande cada uma
 * leva décimas de segundo, e o ecrã parava enquanto se procurava (#201).
 */
export const SLACK_FLIGHTS_MAX = 300

/**
 * [m] O tecto do lado não desce abaixo disto para um bloco caber no alcance
 * visual.
 */
export const MIN_CAP_M = 50

/** [m] Tolerância geométrica. */
export const BLOCK_EPS_M = 1e-4

/**
 * [m] Um troço recortado pela faixa conta a partir daqui: uma faixa sem linhas
 * mas com área não sai de graça.
 */
export const MIN_CLIP_M = 0.05

/** [m] Blocos: troços a esta distância tocam-se. */
export const BLOCK_TOUCH_M = 0.05

/** [m²] Blocos: peças do recorte até esta área não contam. */
export const BLOCK_MIN_PIECE_M2 = 0.01

/**
 * [por tecto] Posições candidatas dos limites das faixas: o passo é o tecto /
 * CAND_PER_CAP.
 */
export const CAND_PER_CAP = 12

/** [limites] Blocos: limites candidatos na malha, no máximo. */
export const MAX_CANDS = 90

/** [limites] Blocos: limites candidatos na malha, no mínimo. */
export const MIN_CANDS = 16

/** [m] Blocos: candidatos mais perto são o mesmo. */
export const CAND_GAP_M = 0.5

/**
 * [linhas] Linhas percorridas numa procura; acima disto não se experimentam
 * mais partes.
 */
export const MAX_WORK = 1.5e5

/** [alturas] Alturas de reentrância experimentadas, no máximo. */
export const MAX_PART_CUTS = 10

/** [uniões] Uniões que se confirmam com o plano (mergeConfirmed), no máximo. */
export const MAX_CONFIRMED = 40

/**
 * [factor] E só as que a estimativa não põe mais do que isto acima do tempo
 * útil.
 */
export const MERGE_TRY = 1.15

/**
 * [peso] Peso do equilíbrio na procura: só desempata o mesmo número de voos.
 */
export const TIE_WEIGHT = 1e-4

/** [voltas] Blocos: voltas da procura enquanto não há solução. */
export const BLOCK_ROUNDS = 8

/** [voltas] Blocos: voltas da procura depois de haver uma. */
export const BLOCK_ROUNDS_FOUND = 3

/** [voltas] Blocos: vezes que se partem em dois os que não cabem. */
export const SPLIT_LONG_ROUNDS = 4

/**
 * [fracção] Blocos em vez de quadrados, com os mesmos voos: ganho de
 * equilíbrio, em tempos úteis.
 */
export const EVEN_GAIN_FRAC = 0.005

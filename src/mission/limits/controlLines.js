/**
 * Linhas de controlo, blocos e alturas do levantamento magnético; zonas a não sobrevoar.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/**
 * [m] Limites do processamento dos dados magnéticos para os cruzamentos (#91):
 * linhas com menos de 100 m úteis são recusadas, um troço de controlo tem de
 * ter 100 m, e o valor num cruzamento vem das leituras 10 m para cada lado.
 */
export const CONTROL_MIN_M = 100

/** [m] Leituras para cada lado de um cruzamento. */
export const CONTROL_END_MARGIN_M = 10

/**
 * [m] Quanto o troço útil de um troço de controlo passa para lá da primeira e
 * da última linha que cruza: os 10 m do processamento e mais 1. À justa, a
 * passagem de graus a metros tirava-lhes centímetros, e a linha do bordo
 * ficava com menos de dois cruzamentos (#199).
 */
export const CONTROL_PAD_M = CONTROL_END_MARGIN_M + 1

/**
 * [m] Dois cruzamentos da mesma linha só dão a deriva se estiverem a esta
 * distância um do outro, ou mais (#99, #106).
 */
export const CONTROL_SEP_M = 30

/**
 * [m] Dois troços de controlo na mesma coluna (a menos de 1 m) que se
 * sobrepõem, ou cujas pontas ficam a esta distância ou menos, voam-se num só
 * (#198).
 */
export const CONTROL_JOIN_M = 10

/** [m] Troços de controlo mais perto estão na mesma coluna. */
export const CONTROL_SAME_COLUMN_M = 1

/** [m] Folga nas pontas de um troço junto, no limite de uma zona. */
export const CONTROL_JOIN_EPS_M = 0.5

/**
 * [m] Folga do comprimento mínimo de um troço de controlo, a do processamento.
 */
export const CLIP_TOL_M = 0.05

/** [m] Folga nas pontas do troço útil de uma linha cruzada. */
export const CROSSING_SLACK_M = 0.002

/**
 * [m] Folga ao decidir se uma coluna de controlo cruza uma linha, ao cortar as
 * faixas.
 */
export const CONTROL_TOL_M = 0.1

/** [intervalos] Largura a mais que não pede outra linha de controlo. */
export const TIE_EXTRA_FRAC = 0.1
/**
 * [intervalos] Na malha dos voos fixos, a distância da primeira ou da última linha de
 * controlo à ponta da área acima da qual se acrescenta outra: a maior da malha centrada.
 */
export const TIE_MARGIN_MAX_K = 0.55

/** [m] Distância máxima entre linhas de controlo. */
export const CONTROL_MAX_M = 1000

/** [m] Troço de controlo voado por dois voos que os liga. */
export const SHARED_CONTROL_M = 50

/**
 * [m] Espaçamento mínimo entre linhas: abaixo disto nem a aeronave o cumpre, e
 * o plano são milhares de linhas (#146).
 */
export const MAG_MIN_SPACING_M = 5

/** [m] Amortecimento das curvas coordenadas, o do ficheiro de referência. */
export const MAG_TURN_DAMPING_M = 20

/** [m] Amortecimento das curvas coordenadas, no mínimo. */
export const MAG_MIN_DAMPING_M = 1

/**
 * [m/s] Velocidade a que o MagDrone R3, fixo ao trem, foi voado: o único
 * levantamento de que há dados. Acima dela nem a montagem nem o modelo de
 * tempo foram confirmados, e o preflight avisa (#87).
 */
export const MAG_VALIDATED_SPEED = 10

/**
 * [espaçamento/altura] DESENHO DO LEVANTAMENTO (Reid, 1980, «Aeromagnetic
 * survey design», Geophysics 45(5), 973–976). Com h a altura sobre as fontes,
 * o espaçamento entre linhas não deve passar de 2h para o mapa do campo total,
 * de h para as derivadas e o ângulo de tilt, e de h/2 para a modelação. Aqui h
 * é a altura sobre o terreno: fontes à superfície, o caso mais exigente.
 */
export const MAG_OBJECTIVES = { map: 2, derivatives: 1, modelling: 0.5 }

/** [m] Altura mínima que o desenho do levantamento propõe. */
export const MAG_MIN_ALTITUDE_M = 15

/** [m] Lado mínimo de cada quadrado do voo de calibração. */
export const CAL_MIN_SIDE_M = 40

/**
 * [linhas] Menos linhas do que isto não dão uma malha para interpolar (regra
 * prática, #147).
 */
export const MAG_MIN_ROWS = 8

/** [m] Centro da calibração a mais do que isto da área: aviso (#139). */
export const CAL_FAR_M = 500

/**
 * [m] Abaixo desta altura o relevo global (~30 m de resolução) não chega
 * (#139).
 */
export const COARSE_TERRAIN_MIN_AGL_M = 50

/** [m] Diferença de altura nos cruzamentos que se avisa, no mínimo. */
export const CROSSING_LIMIT_MIN_M = 2

/**
 * [alturas] Diferença de altura nos cruzamentos que se avisa, em fracção da
 * altura de voo.
 */
export const CROSSING_LIMIT_FRAC = 0.1

/**
 * [divisor] Tolerância do relevo com o magnetómetro: altura a dividir por
 * isto.
 */
export const MAG_TOLERANCE_DIVISOR = 20

/** [m] Tolerância do relevo com o magnetómetro, no mínimo. */
export const MAG_MIN_TOLERANCE_M = 1

/**
 * [m] Quanto cada pedaço de linha passa para lá de um limite interior: a
 * janela de leituras que o processamento pede num cruzamento (10 m), mais 10 m
 * para um corte um segundo mais comprido não os perder todos.
 */
export const STRIP_OVERLAP_M = CONTROL_END_MARGIN_M + 10

/**
 * [comprimentos] Faixa mais comprida, em múltiplos do pedido, que ainda se
 * aceita para os limites caírem sobre linhas de controlo que já lá estão;
 * acima disto as faixas são iguais e os limites levam linhas de controlo
 * próprias.
 */
export const SNAP_MAX = 1.7

/**
 * [s] Uma faixa da ponta com menos do que isto de linhas, mudanças de linha
 * incluídas, não fica com um voo seu: as linhas passam para a faixa vizinha.
 */
export const MIN_STRIP_FLIGHT_S = 300

/**
 * [m] Duas partes de uma faixa a mais do que isto uma da outra (os braços de
 * uma área côncava) não partilham voos.
 */
export const PART_GAP_M = 800

/** [m] Folga numérica de uma comparação de comprimentos. */
export const STRIP_EPS_M = 1e-3

/** [alcances] Comprimento automático dos blocos, no máximo. */
export const STRIP_VLOS_FACTOR = 1.5

/** [factor] Faixa mais comprida, sobre o comprimento automático máximo. */
export const STRIP_CAP_FACTOR = 1.1

/** [comprimentos] Área a mais que ainda fica numa faixa. */
export const STRIP_EXTRA_FRAC = 0.1

/**
 * [factor] Faixa sobre o comprimento pedido, a partir da qual se junta outra.
 */
export const STRIP_LONGEST_FACTOR = 1.15

/**
 * [fracção] Linhas cortadas que uma coluna de controlo tem de cruzar para ser
 * limite.
 */
export const STRIP_COVER_FRAC = 0.9

/**
 * [fracção] Múltiplo do intervalo de controlo, face ao comprimento calculado,
 * que ainda se usa.
 */
export const TIE_LENGTH_MIN_FRAC = 0.75

/** [m] Comprimento automático mais pequeno de um bloco. */
export const MIN_BLOCK_LENGTH_M = 50

/** [espaçamentos] Vão entre linhas a partir do qual falta uma. */
export const LANE_GAP_K = 1.6

/**
 * [linhas] Linhas até às quais se verificam os cruzamentos e a ligação entre
 * voos.
 */
export const MAX_CHECKED_LINES = 8000

/**
 * [fracções] Intervalos entre linhas de controlo que se experimentam para ligar voos, em partes do
 * que está escolhido: a 5 espaçamentos, 4, 3 e 2.
 */
export const LINK_CONTROL_STEPS = [0.8, 0.6, 0.4]

/**
 * [linhas] Plano maior em que se procura o que liga os voos: são até nove planos, um de cada vez,
 * e acima disto cada um já se sentia no ecrã.
 */
export const LINK_MAX_LINES = 1500

/** [°] Ângulo entre as linhas e as estruturas, abaixo do qual as linhas vão oblíquas de mais. */
export const MIN_STRIKE_ANGLE_DEG = 60

/** [m] Margem por omissão entre a rota e uma zona a não sobrevoar. */
export const NO_FLY_DEFAULT_MARGIN_M = 10

/** [m] Distância a uma zona a não sobrevoar que se aceita. @type {[number, number]} */
export const NO_FLY_MARGIN_LIMITS_M = [1, 500]

/**
 * [margens] Por onde passam os extremos das linhas e o contorno, em múltiplos
 * da margem: a folga de 30 % deixa uma ligação ao longo da zona sem contorno
 * (não toca o anel da margem) e cobre o que o arco poligonal do alargamento
 * tira aos cantos.
 */
export const OUTER_K = 1.3

/**
 * [margens] O anel que nenhuma ligação cruza: a margem, mais 5 % pelos cantos
 * em arco.
 */
export const INNER_K = 1.05

/** [margens] Rota mais perto de uma zona do que isto está perto de mais. */
export const NO_FLY_NEAR_FRAC = 0.98

/** [m] Quanto o contorno pode passar do voo e ainda contar como dentro dele. */
export const NO_FLY_WITHIN_M = 1

/** [ha] Área perdida para as zonas que se avisa. */
export const NO_FLY_LOST_HA = 0.005

/**
 * [margens] Zonas que se tocam contornam-se juntas: o anel que o caminho não pode
 * cruzar fica esta parte da margem para dentro do contorno das duas.
 */
export const NO_FLY_JOIN_K = 0.2

/** [lados] Os círculos do trânsito (zona de descolagem e alcance visual). */
export const TRANSIT_CIRCLE_SIDES = 36

/** [m] Precisão do raio a que se pode descolar sem o trânsito tocar uma zona. */
export const TAKEOFF_RADIUS_TOL_M = 1

/**
 * [m] A que distância da marca se deve poder descolar, no contorno de uma zona: o que um GPS
 * de mão ou o olho erram no campo.
 */
export const TAKEOFF_ROOM_M = 3

/**
 * [fracção] Linhas com menos de dois cruzamentos com o controlo a partir da qual a causa não são
 * linhas curtas ou isoladas, nas pontas do contorno, mas o intervalo do controlo.
 */
export const CONTROL_FEW_FRAC = 0.2

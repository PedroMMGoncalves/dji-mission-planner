/**
 * LiDAR: cobertura, propostas e gravação da nuvem de pontos.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/**
 * [%] Sobreposição lateral mínima do LiDAR: abaixo disto, no pior ponto,
 * avisa-se. É a omissão da DJI para o laser (manual da Zenmuse L2, que manda
 * aumentá-la com relevo ou para mais densidade): o que sobra para ajustar as
 * faixas umas às outras no processamento.
 */
export const MIN_LIDAR_SIDE_OVERLAP_PCT = 20

/**
 * [m] Falhas mais estreitas do que isto não contam: é a precisão com que se
 * seguem as linhas.
 */
export const GAP_MIN_WIDTH_M = 1

/**
 * [fracção] A mesma tolerância ao contar as faixas que passam em todo o lado, em fracção da
 * faixa: abaixo de 133 m de faixa é menos de 1 m, que a 10 m de altura fazia 47 % valer 50.
 */
export const SWEEP_TOL_FRAC = 0.0075

/**
 * [fracção] Densidade mínima: o chão com menos linhas lado a lado que não conta, em fracção da
 * área. São os bicos onde a área acaba, com uma só linha em qualquer missão de viés.
 */
export const FEWEST_LINES_FRAC = 0.05

/**
 * [m²] Chão por varrer entre linhas que ainda não conta: um quadrado de 10 m.
 */
export const GAP_MIN_AREA_M2 = 100

/**
 * [fracção] O mesmo na orla, em fracção da área: onde o contorno corta as
 * linhas de viés, o canto entre o fim de uma linha e a seguinte fica por
 * varrer com menos de 50 % de sobreposição, também em terreno plano. Numa área
 * pequena vale antes metade de um quadrado com o lado do espaçamento: os bicos
 * para lá da primeira e da última linha existem com qualquer sobreposição
 * (cada um até um oitavo desse quadrado, a 45°), e não são uma falha do plano.
 */
export const EDGE_GAP_MAX_FRAC = 0.001

/**
 * [fracção] Quando a orla por varrer se tolera (o espaçamento²/2 de cima), a partir de que
 * fracção da área uma nota diz quanto fica: numa área pequena pode ser vários por cento.
 */
export const EDGE_LEFT_NOTE_FRAC = 0.01

/**
 * [fracção] A partir daqui a orla por varrer já não são os bicos da área: avisa-se, também numa
 * área pequena, onde o espaçamento²/2 a tolera.
 */
export const EDGE_LEFT_WARN_FRAC = 0.05

/** [fracção] E a partir daqui bloqueia, como as falhas entre linhas. */
export const EDGE_LEFT_BLOCK_FRAC = 0.2

/**
 * [amostras] Tecto de amostras do relevo nos cortes: o custo é este, seja qual
 * for a área.
 */
export const LIDAR_MAX_SAMPLES = 30000

/**
 * [m] Linhas com menos do que isto entre si são a mesma passagem (a terceira
 * grelha).
 */
export const SAME_ROW_M = 2

/**
 * [m] Folga nas pontas das linhas: duas linhas seguidas de células vizinhas
 * tocam-se.
 */
export const END_SLACK_M = 1

/** [pontos] Pontos de uma falha que se procuram nas outras grelhas. */
export const CROSS_POINTS = 12

/** [nós] Nós da malha de groundGrid: chegam para as amostras dos cortes. */
export const GRID_NODES = 40000

/** [m] Margem da malha do relevo à volta da área. */
export const GROUND_PAD_M = 200

/**
 * [%] Acima desta sobreposição não se propõe apertar: são cinco vezes as
 * linhas de uma missão a 50 %, e o que está mal é a altura.
 */
export const MAX_PROPOSED_OVERLAP_PCT = 90

/** [factor] Quanto encolhe o espaçamento a cada tentativa, até cobrir tudo. */
export const LIDAR_SPACING_STEP = 0.92

/** [tentativas] Tentativas de encolher o espaçamento até cobrir. */
export const LIDAR_MAX_TRIES = 12

/**
 * [espaçamentos] Espaçamentos experimentados para uma densidade: sem células,
 * e com um mosaico.
 */
export const TRIES_LINES = 24

/**
 * [espaçamentos] Densidade pedida: espaçamentos experimentados com um mosaico.
 */
export const TRIES_CELLS = 8

/** [fracção] Alcance da taxa de impulsos abaixo do qual se propõe outra. */
export const FASTER_RATE_FRAC = 0.95

/** [fracção] Densidade que sai acima da pedida a partir da qual se diz o que a limita. */
export const DENSITY_OVER_FRAC = 1.03

/**
 * [por voo] Calibrações do IMU em cada voo: no início da primeira linha e no
 * fim da última.
 */
export const CALIBRATIONS_PER_FLIGHT = 2

/**
 * [m] Distância da ida e volta de uma calibração do IMU a meio de uma linha.
 */
export const LINE_CALIBRATION_M = 30

/**
 * [s] O maior troço de uma linha sem calibração do IMU. Nos dois ficheiros do
 * Pilot 2 com linhas longas num só troço (#156), uma linha de 256 s leva uma
 * calibração a meio e as de 549 a 665 s levam duas, a passos iguais: o maior
 * troço que ficou tem 222 s, e o limite está entre 222 e 256 s. Usa-se o lado
 * que calibra mais. Nas rotas que seguem um modelo do terreno (linhas até 277
 * s, partidas em muitos waypoints) o Pilot 2 não calibra a meio.
 */
export const PC_MAX_LINE_S = 225

/**
 * [m] Amortecimento das curvas sem calibração do IMU, o dos ficheiros do Pilot
 * 2 (#150): a rota deixa de parar nos extremos das linhas.
 */
export const PC_TURN_DAMPING_M = 10

/**
 * [s] Intervalo mínimo entre fotos RGB da L3, o mais curto visto nos
 * ficheiros.
 */
export const PC_MIN_SHOOT_S = 2.00099945068359

/** [alturas] Pegada de uma foto da L3 no sentido do voo, em alturas de voo. */
export const PC_PHOTO_FOOTPRINT = 0.82214

/**
 * [%] L3: folga antes de a sobreposição das fotos contar como abaixo da
 * pedida.
 */
export const PC_SHORT_TOL_PCT = 0.5

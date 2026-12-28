/**
 * Divisão em células e passagem de escolhas entre divisões.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/** [m] Lado mais pequeno de uma célula por bateria ou por alcance visual. */
export const MIN_SIDE_M = 50

/** [m] Arredondamento do lado das células. */
export const SIDE_STEP_M = 10

/** [m] Tecto mais pequeno que se aceita para o lado por bateria. */
export const MIN_SIDE_CAP_M = 100

/** [m] Lado mínimo do mosaico. */
export const MIN_TILE_M = 10

/** [células] Células de uma divisão, no máximo. */
export const MAX_CELLS = 800

/**
 * [factor] Células da caixa envolvente, em múltiplos do máximo, antes de
 * recusar sem calcular.
 */
export const BBOX_CELLS_FACTOR = 50

/**
 * [fracção] Preenchimento abaixo do qual uma célula é uma tira, que se funde
 * na vizinha.
 */
export const MIN_FILL_FRAC = 0.25

/** [por eixo] Deslocamentos experimentados na grelha do mosaico. */
export const OFFSET_STEPS = 4

/**
 * [células] Acima desta estimativa de células a pesquisa de deslocamentos
 * baixa para 2×2, e acima de MANY_CELLS_1x1 para a grelha única: o custo
 * cresce com o nº de células de fronteira × nº de ensaios.
 */
export const MANY_CELLS_2x2 = 150

/** [células] Acima disto experimenta-se só a grelha centrada. */
export const MANY_CELLS_1x1 = 600

/**
 * [°] Afastamento máximo (graus, cerca de 1 cm) entre a ida e a volta de um
 * espinho.
 */
export const SPIKE_EPS_DEG = 1e-7

/** [m] Lados que se experimentam: o maior. */
export const LADDER_TOP_M = 5000

/** [factor] Lados que se experimentam: cada um face ao anterior. */
export const LADDER_RATIO = 0.9

/**
 * [factor] Com poucas células, até onde se procura acima do lado que serviu.
 */
export const CLIMB_FACTOR = 1.25

/** [células] Quantas das células duvidosas se voam primeiro. */
export const FIRST_CELLS = 4

/**
 * [células] Numa divisão até estas células procura-se também acima do lado que
 * falhou.
 */
export const FEW_CELLS = 24

/**
 * [pontos/lado] Pontos por lado da grelha onde se procura o maior disco livre.
 */
export const DISC_STEPS = 24

/**
 * [fracção] Parte comum mínima, da área de cada um, para dois blocos serem o
 * mesmo.
 */
export const SAME_BLOCK_MIN_FRACTION = 0.98

/**
 * [fracção] Parte da área de um voo por fazer a partir da qual se diz que já se voou ali:
 * abaixo, é só a orla de dois contornos que se tocam.
 */
export const FLOWN_PART_FRACTION = 0.02

/**
 * [°] Diferença máxima da direcção das linhas, e do comprimento e do
 * espaçamento.
 */
export const SAME_BEARING_DEG = 5

/** [fracção] Registo de voos: diferença do comprimento e do espaçamento. */
export const SAME_LENGTH_FRACTION = 0.02

/**
 * [m] Um voo mais estreito do que isto é uma só linha, e a mesma linha não se
 * afasta mais do que isto: metade do menor espaçamento (1 m), para nunca se
 * tomar pela vizinha.
 */
export const LINE_WIDTH_M = 0.5

/**
 * [fracção] Fracção da área de uma célula nova coberta pela antiga para herdar
 * dela.
 */
export const CARRY_MIN_FRACTION = 0.5

/**
 * [m] Num corte por linhas, quanto o voo antigo tem de voar a mais do que metade das
 * linhas do novo: com metade certa (voos de duas linhas, uma repetida) o voo ao lado
 * tem tantas ou mais, e os extremos gravam-se a 0,1 m.
 */
export const CARRY_LEAD_M = 1

/**
 * [fracção] Fracção da área de uma célula nova coberta pelas desactivadas,
 * somadas, para o ficar. Dois terços e não metade: somando, metade desligava
 * 39 % mais área voada do que a regra anterior (uma a uma, metade), e área por
 * voar é outra ida ao campo; com dois terços desliga menos 40 % (METODOS
 * §4.2).
 */
export const OFF_MIN_FRACTION = 2 / 3

/**
 * [fracção] O que muda de estado até esta fracção da célula mais pequena conta
 * como nada. Da célula e não do total: com 179 de 180 desactivadas, 1 % do
 * total eram duas células que voltavam a ser voadas sem se dizer.
 */
export const OFF_WHOLE_TOL = 0.01

/**
 * [fracção] Fracção da menor das duas áreas em comum para ser «a mesma área».
 */
export const SAME_AREA_MIN_FRACTION = 0.5

/** [m] Tolerância para reconhecer uma área deslocada inteira. */
export const SHIFT_TOL_M = 1

/**
 * [co-seno] Duas direcções a mais do que isto (45°) são de grelhas diferentes.
 */
export const SAME_GRID_COS = Math.SQRT1_2

/**
 * [fracção] Fracção das linhas através das outras a partir da qual há duas
 * grelhas (as de controlo do magnetómetro ficam por um sexto; a segunda grelha
 * por um terço).
 */
export const TWO_GRIDS_FRACTION = 0.25

/**
 * [m] Meia faixa quando nenhum voo tem duas linhas de onde tirar o
 * espaçamento.
 */
export const LONE_LINE_HALF_M = 1

/** [co-seno] Duas linhas do mesmo voo contam como paralelas. */
export const PARALLEL_COS = 0.999

/** [m] Linhas paralelas mais perto são pedaços da mesma. */
export const SAME_ROW_GAP_M = 0.5

/** [m²] Área que mudou de estado e que só se diz se não houver mais nada. */
export const GAP_TEXT_MIN_M2 = 50

/**
 * [fracção] Uma linha do que falta voar que os voos fixos já cobrem em mais do que isto só
 * os repete (a sobreposição entre voos): não conta como área nova.
 */
export const FLOWN_AGAIN_FRAC = 0.99

/**
 * [m] Uma ligação entre linhas novas que passe mais do que isto por cima do chão já voado
 * atravessa-o: as duas linhas não vão no mesmo voo.
 */
export const FLOWN_CROSS_M = 5

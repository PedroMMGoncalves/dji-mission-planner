/**
 * Relevo: descarga, amostragem, seguimento de terreno e folga ao solo.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/** [zoom] Nível dos tiles do relevo global. */
export const TERRAIN_ZOOM = 12

/** [zoom] Nível mais fino que se pede. */
export const TERRAIN_ZOOM_MAX = 15

/** [tiles] Trava de segurança contra bboxes/zooms absurdos */
export const MAX_TERRAIN_TILES = 600

/** [fracção] Acima de 20% de tiles em falha, desiste */
export const MAX_FAIL_RATIO = 0.2

/** [pedidos] Pedidos HTTP simultâneos */
export const MAX_CONCURRENT_FETCHES = 8

/**
 * [ms] Um tile que não chega neste tempo conta como falhado (uma ligação presa
 * não prende o relevo).
 */
export const TILE_TIMEOUT_MS = 20000

/** [m] Resolução assumida do relevo global (Terrarium, SRTM ~1"). */
export const GLOBAL_TERRAIN_RESOLUTION_M = 30

/** [m] Filtro de picos: diferença para a mediana dos vizinhos. */
export const SPIKE_M = 150

/** [vizinhos] Filtro de picos: vizinhos com dados para decidir. */
export const SPIKE_MIN_NEIGHBOURS = 3

/**
 * [divisor] Filtro de picos: um em cada tantos vizinhos ao mesmo nível torna o
 * valor real.
 */
export const SPIKE_SUPPORT_DIVISOR = 4

/** [m] Passo mais largo a que se lê o relevo de uma rota. */
export const TERRAIN_STEP_M = 40

/**
 * [pontos] Terreno onde se pode descolar sem base: pontos lidos entre os voos, no
 * máximo; acima disto o passo cresce.
 */
export const TAKEOFF_GRID_MAX = 4000

/** [m] Passo mínimo de densificação */
export const TERRAIN_MIN_STEP_M = 1

/** [m] Tolerância do seguimento de terreno por omissão. */
export const TERRAIN_TOLERANCE_M = 5

/** [pontos] Trava contra `stepM` minúsculos */
export const MAX_PROFILE_POINTS = 20000

/**
 * [m] CORREDOR DE SEGURANÇA DO SEGUIMENTO DE TERRENO.
 *
 * O perfil era construído só com o relevo DEBAIXO do eixo da faixa. Numa
 * encosta isso mede a coisa errada: o que ameaça a aeronave não é o chão que
 * ela sobrevoa, é o que está ao lado e mais alto. Medido nos modelos de
 * terreno que os próprios KMZ do Pilot 2 trazem (ASTER GDEM V3, ~23 m), em 40
 * missões reais: a 30 m do eixo existe terreno que o eixo não vê, com mediana
 * de 1 a 11 m e máximos de 8 a 68 m conforme a missão. No pior caso (FB09,
 * planeado a 120 m) havia terreno 70 m mais alto a 50 m do eixo — a folga real
 * nesse ponto era de 50 m, não os 120 m do plano.
 *
 * Passa a amostrar-se uma faixa de ±CORRIDOR_HALF_WIDTH_M em torno do eixo e a
 * usar-se o ponto MAIS ALTO para calcular a altura. A largura não é inocente:
 * mais larga sobe mais a rota e estraga o GSD, mais estreita deixa risco de
 * fora.
 *
 * SEM TECTO. A altura de voo é uma decisão operacional: 30, 80, 120 ou 300 m
 * acima do solo, conforme a categoria em que se voa e a autorização que se
 * tem. O motor sobe o que o relevo ao lado exige e não corta nada; a aplicação
 * só informa, no preflight, quando a rota passa os 120 m acima do solo, o
 * máximo da categoria aberta (Regulamento (UE) 2019/947, UAS.OPEN.010). Um
 * tecto antes aplicado aqui por omissão cortava a protecção lateral justamente
 * a quem voa mais alto. Continua disponível a quem o pedir explicitamente
 * (`aglCapM`).
 */
export const CORRIDOR_HALF_WIDTH_M = 30

/**
 * [m] Altura relativa mínima confortável: abaixo dela o seguimento de terreno
 * avisa (a proposta de bases não a troca pelo rádio nem pela vista: deixa o
 * aviso falar).
 */
export const MIN_SAFE_REL_M = 20

/** [m] Um waypoint do plano mais perto de um vértice do relevo é o mesmo. */
export const MERGE_VERTEX_M = 0.5

/**
 * [fracção] Parte da descida da aeronave usada ao sair da figura de
 * calibração.
 */
export const CAL_DESCENT_FRAC = 0.9

/** [nós/lado] Plano de encosta: grelha na caixa da área. */
export const SLOPE_GRID = 12

/** [pontos] Plano de encosta: pontos com relevo dentro da área. */
export const SLOPE_MIN_POINTS = 8

/** [°] Plano de encosta: declive a partir do qual se sugere. */
export const SLOPE_MIN_DEG = 8

/** [amostras] Relevo debaixo de uma rota: amostras, no máximo. */
export const ROUTE_MAX_SAMPLES = 20000

/** [m] Verificação da rota: passo mais largo. */
export const CHECK_STEP_M = 10

/** [amostras] Verificação da rota: amostras, no máximo. */
export const CHECK_MAX_SAMPLES = 60000

/** [m] Regresso à base: passo dos pontos de partida ao longo da rota. */
export const RETURN_STEP_M = 50

/**
 * [regressos] Regressos amostrados ao todo: repartem-se pelos voos (entre 20 e
 * 150 cada).
 */
export const RETURN_RAYS = 3000

/** [regressos] Regresso à base: amostrados por voo. @type {[number, number]} */
export const RETURN_RAYS_PER_FLIGHT = [20, 150]

/**
 * [m] Passo mínimo do regresso a meio do voo: são milhares de rectas até à
 * base, e só dá um aviso; a 1 m custava segundos numa área grande.
 */
export const RETURN_MIN_STEP_M = 5

/** [m] Troço entre waypoints mais comprido sem aviso. */
export const MAX_SEGMENT_M = 5000

/**
 * [m] Distância mínima, em 3D, entre waypoints consecutivos: a DJI pede mais de 2 m (a
 * aeronave salta um waypoint mais perto), e 0,1 m de margem.
 */
export const MIN_WAYPOINT_DIST_M = 2.1

/** [m] O que falta à distância mínima por arredondamento não conta. */
export const WAYPOINT_DIST_EPS_M = 1e-3

/** [m] Troço mais curto não tem taxa de subida. */
export const CLIMB_MIN_RUN_M = 0.05

/**
 * [km] Acima disto as geometrias não partilham o relevo: carrega-se o do
 * separador aberto.
 */
export const TERRAIN_UNION_MAX_KM = 20

/** [°] Margem da descarga à volta da área (~1 km). */
export const BASE_BOX_MARGIN_DEG = 0.01

/**
 * [°] Margem para a amostragem dos lados da faixa (±30 m) e para as ligações
 */
export const COVER_MARGIN_DEG = 0.001

/** [m] Passo alvo de amostragem do terreno */
export const PROFILE_STEP_M = 25

/** [amostras] Trava de performance: o passo cresce se preciso */
export const PROFILE_MAX_SAMPLES = 2000

/** [m] Margem do recorte de um MDT importado à volta da área. */
export const DEM_MARGIN_M = 500

/** [px] Trava superior para `maxDim` (8192² × 4 B ≈ 256 MB) */
export const MAX_MAX_DIM = 8192

/** [px] Lado do recorte de um MDT, por omissão. */
export const DEFAULT_MAX_DIM = 2048

/** [pontos/aresta] Pontos por aresta ao projectar bounding boxes */
export const EDGE_SAMPLES = 8

/** [m] Sentinela típico de "sem dados" em bandas float (−3.4e38 e afins). */
export const HUGE_SENTINEL = 1e30

/** [nós/lado] MDT importado contra o relevo global: grelha na caixa a cobrir. */
export const DEM_CHECK_GRID = 15

/** [pontos] MDT importado: pontos com as duas cotas para comparar. */
export const DEM_CHECK_MIN_POINTS = 20

/** [m] MDT importado: desvio mediano do relevo global a partir do qual se pergunta. */
export const DEM_OFFSET_M = 100

/** [vezes] MDT importado: desnível, em relação ao global, a partir do qual se pergunta. */
export const DEM_RELIEF_RATIO = 2

/** [m] MDT importado: com menos desnível do que isto não se compara a escala. */
export const DEM_RELIEF_MIN_M = 30

/** [r] MDT importado: correlação com o global para ser o mesmo relevo noutra escala. */
export const DEM_CORRELATION = 0.8

/**
 * [m] Cotas que pode haver em Portugal, com as minas a céu aberto e o Pico.
 * @type {[number, number]}
 */
export const DEM_ELEVATION_PT_M = [-150, 2500]

/** [m] Cotas que pode haver na Terra. @type {[number, number]} */
export const DEM_ELEVATION_WORLD_M = [-450, 8900]

/** [ms] MDT importado: espera pelo relevo global para comparar. */
export const DEM_COMPARE_MS = 10000

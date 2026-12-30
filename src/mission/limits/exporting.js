/**
 * Exportação WPML e disparo.
 * Entre parênteses rectos, a unidade. A tabela do METODOS (secção 15) tem de
 * as ter a todas, com estes valores (tests/unit/metodos-limiares.test.mjs).
 */

/**
 * [waypoints] wpml:index tem alcance [0, 65535], logo no máximo 65536
 * waypoints por rota. É a única constante do tecto: o preflight importa-a
 * (src/mission/preflight.js).
 */
export const MAX_WAYPOINTS_PER_ROUTE = 65536

/**
 * [m] Troço mais comprido que vai para o ficheiro: acima, entram pontos pelo meio
 * (src/utils/legLimit.js). A DJI recusa mais de 2000 m entre waypoints; os 50 m de margem
 * cobrem a diferença entre a conta dela e a nossa.
 */
export const MAX_LEG_M = 1950

/**
 * [m/s] Limiar de sanidade, não limite de modelo nem da especificação: apanha
 * unidades trocadas e campos em bruto antes de chegarem ao ficheiro. Fica
 * acima do intervalo das tabelas (autoFlightSpeed [1, 15] na CN) de propósito:
 * o próprio Pilot 2 escreve 21 m/s numa missão de waypoints de um M4E
 * (autoFlightSpeed e globalTransitionalSpeed). O limite de cada aeronave é o
 * speedRange da interface, e o preflight avisa acima de 15 m/s.
 */
export const MAX_SPEED_MS = 30

/**
 * [m/s] WPML: globalTransitionalSpeed vai de 0 a 15 m/s (EN) ou de 1 a 15
 * (CN): escreve-se em [1, 15].
 */
export const MAX_TRANSITIONAL_SPEED_MS = 15

/** [m] Altura de segurança da descolagem escrita por omissão. */
export const DEFAULT_TAKEOFF_SECURITY_HEIGHT_M = 30

/** [m] WPML: takeOffSecurityHeight no comando vai de 1,2 a 1500 m. */
export const MIN_TAKEOFF_SECURITY_HEIGHT_M = 1.2

/** [m] Altura de segurança da descolagem, no máximo. */
export const MAX_TAKEOFF_SECURITY_HEIGHT_M = 1500

/**
 * [m] WPML: globalRTHHeight vai de 2 a 1500 m (template-kml e waylines-wpml,
 * EN e CN).
 */
export const MIN_GLOBAL_RTH_HEIGHT_M = 2

/** [m] Altura de regresso, no máximo. */
export const MAX_RTH_HEIGHT_M = 1500

/**
 * [m] Altura de regresso mínima aceite no campo: a das aeronaves DJI
 * suportadas.
 */
export const MIN_RTH_HEIGHT_M = 20

/** [m] Altura de regresso por omissão, no mínimo. */
export const DEFAULT_RTH_MIN_M = 100

/** [m] Altura de regresso por omissão, acima do ponto mais alto da rota. */
export const DEFAULT_RTH_ABOVE_M = 20

/** [°] Inclinação do gimbal que o ficheiro aceita. @type {[number, number]} */
export const WPML_PITCH_DEG = [-120, 60]

/** [s] Espera num waypoint que o ficheiro aceita. @type {[number, number]} */
export const WPML_HOVER_S = [0, 900]

/** [inclinações] Inclinações por ponto que o ficheiro aceita. */
export const WPML_MAX_SHOTS = 10

/**
 * [por unidade] PARÂMETRO DE DISPARO PERIÓDICO. O wpml:actionTriggerParam vai
 * no ficheiro com uma casa decimal — segundos em multipleTiming, metros em
 * multipleDistance. Arredondar ao mais próximo deixa o intervalo passar para
 * cima de metade das vezes, e um intervalo maior do que o pedido entrega MENOS
 * sobreposição frontal do que o operador pediu, sem aviso nenhum.
 *
 * Por isso arredonda-se sempre por defeito: dispara-se no máximo um passo mais
 * cedo, que é o lado seguro (sobra cobertura, não falta). Medido sobre 11 025
 * combinações de payload, altura, sobreposição e velocidade, o arredondamento
 * ao mais próximo custava até 3,34 pontos percentuais de sobreposição (térmica
 * do M4T a 40 m e 14,5 m/s) — dois terços da tolerância de aceitação de ±5
 * pontos, gastos em silêncio. Em modo tempo o passo de 0,1 s vale 0,1×v
 * metros, e por isso o erro cresce com a velocidade; em modo distância o passo
 * é de 0,1 m e o pior caso era 0,20 pontos.
 */
export const TRIGGER_PARAM_SCALE = 10

/** [s ou m] Disparo: valor escrito mais pequeno. */
export const MIN_TRIGGER_PARAM = 0.1

/** [s] Intervalo mínimo entre fotos de um payload que não o declara. */
export const DEFAULT_MIN_TRIGGER_S = 0.7

/** [espaçamentos] Ligação entre faixas que quebra o disparo. */
export const TRIGGER_LINK_SPACINGS = 2.5

/** [m] Ligação entre faixas mais curta que pode quebrar o disparo. */
export const TRIGGER_LINK_MIN_M = 60

/**
 * [°] A focagem no primeiro ponto (a P1 no Matrice 400, #74, #152): o gimbal
 * na inclinação da missão, foco automático na metade central da imagem e
 * depois fixo, como o Pilot 2 escreve. Só nos modos que levantam o chão
 * (`autoFocus`: área, corredor e circular) e com a câmara a olhar para ele,
 * pela inclinação da missão: numa fachada, numa órbita ou em pontos de
 * inspecção a distância muda, e o foco ficava preso à do primeiro ponto.
 */
export const FOCUS_MAX_PITCH = -45

/**
 * [m] PONTOS DE PASSAGEM. O modo das grelhas pára em cada waypoint; nos pontos
 * intermédios (fotos, vértices do terreno, dobras do corredor) a paragem não
 * foi pedida — no primeiro voo real o M3E parava em cada foto. Aí escreve-se o
 * modo que o Pilot 2 chama «Turns before waypoint. Flies through»
 * (common-element.md: curvatura contínua com useStraightLine a 1, e
 * amortecimento obrigatório). O amortecimento é o menor que serve, e nunca
 * mais de 0,45 do troço adjacente mais curto, para cada troço ser maior do que
 * a soma das curvas das suas pontas, como a DJI exige; abaixo de
 * PASS_MIN_DAMPING_M o ponto fica com paragem. No M300/M350, sem
 * useStraightLine, só os pontos colineares passam (NO_STRAIGHT_LINE_DRONES).
 */
export const PASS_DAMPING_M = 1

/** [m] Ponto de passagem: amortecimento mais pequeno; abaixo, pára. */
export const PASS_MIN_DAMPING_M = 0.2

/** [fracção] Ponto de passagem: amortecimento face ao troço mais curto. */
export const PASS_LEG_FRAC = 0.45

/** [°] Mudança de rumo até à qual um ponto conta como em linha recta. */
export const PASS_COLLINEAR_DEG = 5

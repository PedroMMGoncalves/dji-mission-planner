/**
 * Valores por omissão do estado que o ficheiro de projecto guarda. Ficam
 * num módulo puro para o App, os hooks, o esquema JSON e os testes
 * partirem da mesma forma.
 */
import { TERRAIN_TOLERANCE_M } from './limits/terrain.js'
import { PARAM_LIMITS } from './limits/params.js'

export { PARAM_LIMITS } from './limits/params.js'

/** Nome da missão com que um projecto novo nasce. */
export const DEFAULT_MISSION_NAME = 'missao-drone'

/** Parâmetros de voo da missão de área. */
export const DEFAULT_PARAMS = {
  altitude: 100,
  speed: 10,
  frontOverlap: 80,
  sideOverlap: 70,
  angle: 90,
  bufferPct: 0,
  triggerMode: 'distance', // 'distance' | 'waypoint'
  spacingMode: 'auto', // 'auto' (sobreposição) | 'manual' (distância em m)
  manualSpacing: 50,
  // intervalo de disparo: 'auto' (pela sobreposição frontal) | 'manual' (o
  // valor escrito: metros em Distância e Waypoint, segundos em Tempo)
  intervalMode: 'auto',
  manualIntervalM: 20,
  manualIntervalS: 2,
  crosshatch: false, // dupla grelha perpendicular (3D)
  includeNadir: false, // passagem nadir extra no fim do crosshatch — R2.10
  gimbalPitch: -90, // inclinação da câmara: -90 nadir · -60/-45 oblíqua
  // oblíqua inteligente (smartOblique.js): o Pilot 2 roda a câmara entre fotografias
  smartOblique: false,
  smartObliquePitch: -45,
  overshoot: 0, // prolongamento de cada faixa nos dois extremos (m) — T2.2
  tieLine: false, // fiada de amarração perpendicular no fim — T2.3
  waypointStops: 'corners', // 'corners' | 'all': paragem só nos cantos das faixas, ou em todos os waypoints
  // rumo da aeronave na grelha: 'route' (segue a rota) | 'fixed' (sempre
  // `headingDeg`, seja qual for o sentido da faixa)
  headingMode: 'route',
  headingDeg: 0,
  // Magnetómetro (src/mission/magnetometer.js); só lidos com esse sensor.
  // Os valores são os de um levantamento com o MagDrone R3 num M300 RTK
  // (Dezembro de 2026): uma só área, ordem de grandeza.
  magCutS: 2, // segundos cortados no processamento em cada extremo da linha
  magLineChangeS: 41, // tempo medido entre o fim de uma linha e o início da seguinte
  // Dos 6 a 7 min medidos por voo fora das linhas, com a base a meio do
  // bloco: cerca de 2 no chão a gravar, 1,2 de trânsito (345 m para cada
  // lado a 10 m/s) e o resto na descolagem, subida, descida e aterragem (#94)
  magOverheadMin: 3.5, // descolagem e aterragem: gasta bateria
  magGroundMin: 2, // no chão, a gravar: só conta para o dia de campo
  // desenho do levantamento (magDesign, critérios de Reid 1980)
  magObjective: 'map', // 'map' | 'derivatives' | 'modelling'
  magMinSourceM: 100, // a fonte mais pequena que interessa (m)
  magStrikeOn: false, // a direcção das estruturas é conhecida
  magStrikeDeg: 0, // direcção das estruturas geológicas (0–179°)
  // linhas de controlo a cada N espaçamentos (0 = sem elas); 5 por omissão,
  // dentro dos 5 a 10 da regra prática (#134, #180)
  magControlEvery: 5,
  // troços de controlo a mais, fora da malha, para as linhas curtas dos cantos
  // ficarem com dois cruzamentos (#91); desligado, a malha é só a regular
  magCornerControl: false,
  // linhas repetidas entre voos vizinhos: uma, para os voos do mesmo bloco
  // ficarem ligados no nivelamento (#142)
  magOverlapLines: 1,
  magReciprocal: false, // duas linhas voadas também ao contrário (#147)
  magMargin: false, // margem à volta da área de interesse
  magMarginM: 100,
  // voo de calibração (calibrationLegs): um oito nos rumos das linhas e do
  // controlo, no ponto escolhido no mapa, à cabeça do primeiro voo. Uma vez
  // por dia de campo: ligado por omissão (#147)
  magCalibration: true,
  magCalPlaced: false, // o ponto já foi escolhido no mapa
  magCalLon: 0,
  magCalLat: 0,
  // com bases, o voo de calibração descola da mais próxima (#268); ligado, descola
  // do ponto de calibração
  magCalFromPoint: false,
  magCalSideM: 150, // lado de cada quadrado do oito (m)
  magCalHeightM: 120, // altura sobre o terreno (m), nunca abaixo da do levantamento
}

/** Os valores que cada parâmetro de escolha aceita; o primeiro é a omissão. */
export const PARAM_CHOICES = {
  triggerMode: ['distance', 'time', 'waypoint'],
  spacingMode: ['auto', 'manual'],
  intervalMode: ['auto', 'manual'],
  waypointStops: ['corners', 'all'],
  headingMode: ['route', 'fixed'],
  magObjective: ['map', 'derivatives', 'modelling'],
}

/** Os parâmetros que são contagens: 2,7 linhas ficava escrito e valia 2. */
const COUNT_PARAMS = new Set(['magControlEvery', 'magOverlapLines'])

/** Valor de um parâmetro dentro dos seus limites (sem limites, tal como veio). */
export function clampParam(key, value) {
  const lim = PARAM_LIMITS[key]
  if (!lim || typeof value !== 'number' || !Number.isFinite(value)) return value
  if (COUNT_PARAMS.has(key)) value = Math.round(value)
  return Math.min(lim[1], Math.max(lim[0], value))
}

/**
 * Tecto do lado das células por bateria. Por omissão é a distância VLOS da
 * aeronave, lida do equipamento (1000 m no M300 RTK e no M400, 500 m nas
 * restantes): um valor fixo de 500 m deixava os voos das aeronaves grandes
 * a meio do tempo útil (#121). Um valor escrito no painel prevalece
 * (`maxSideAuto: false`); os 500 m dos projectos anteriores, que eram a
 * omissão fixa, lêem-se como automático.
 * @param {{maxSide?: number, maxSideAuto?: boolean}|null|undefined} split
 * @param {number|null|undefined} vlosM
 * @returns {number}
 */
export function maxSideFor(split, vlosM) {
  const typed = Number.isFinite(split?.maxSide) && split.maxSide > 0 ? split.maxSide : null
  const auto = split?.maxSideAuto ?? (typed == null || typed === 500)
  if (!auto && typed != null) return typed
  return vlosM > 0 ? vlosM : (typed ?? 500)
}

/** Divisão da missão em blocos. */
export const DEFAULT_SPLIT = {
  // 'none' | 'area' | 'lines' (voos pelo tempo útil, cortados no fim de uma
  // linha) | 'blocks' (o mesmo, em faixas de blocos; magnetómetro, #134) |
  // 'battery' | 'tiles'
  mode: 'none',
  // divisão em blocos: a forma ('rect', 2:1 ao longo das linhas, ou
  // 'square') e o comprimento ao longo das linhas, automático (pela bateria)
  // ou escrito à mão (magBlocks.js, blockLengthFor)
  blockShape: 'rect',
  blockLengthAuto: true,
  blockLengthM: 1000,
  maxAreaHa: 20,
  // Reserva sobre a bateria: 0, porque o tempo útil por voo (equipamento,
  // Configuração) já desconta a reserva com que se aterra. Só os projectos
  // antigos traziam 30 %, que a leitura incorpora no tempo útil (project.js).
  reservePct: 0,
  // tecto do lado do bloco por bateria, quando escrito à mão; por omissão
  // vale a distância VLOS da aeronave (maxSideFor)
  maxSide: 500,
  // blocos por bateria: tempo a deixar livre em cada voo, em % do que o bloco
  // gasta em planta com uma base no canto dele (batteryMosaic), para as subidas
  // do relevo e para uma base mais longe. É o mínimo: a divisão aplica mais se um
  // voo não couber (withAutoSlack), e isso não se grava
  slackPct: 0,
  // zonas de exclusão a não sobrevoar: índices em `holes` (as outras são
  // zonas a não levantar) e a distância mínima da rota a elas (noFly.js)
  noFlyZones: [],
  noFlyMarginM: 10,
  // e os anéis das que ficam fora da área ou atravessam o contorno (#279): não
  // são buracos dela, e são sempre a não sobrevoar
  outsideZones: [],
  // os números delas (Z1, Z2…), que não mudam com as outras (zoneNumbers.js); null: os
  // da ordem
  zoneNumbers: null,
  // e a forma inteira das «não levantar» que o contorno cortou, para voltar com «não
  // sobrevoar» (cutZones.js)
  cutZones: [],
  tileSize: 250, // lado dos quadrados do mosaico (m)
  tileOrientation: 0, // azimute da malha do mosaico (quando não segue as faixas)
  // quadrados com as arestas paralelas às linhas de voo (mosaicOrientationForLines)
  tileOrientationAuto: true,
  // geração da divisão em células (project.js, MOSAIC_VERSION): 2 = quadrados
  // (buildSquareMosaic); 3 = no modo «Bateria», blocos rectangulares
  // (batteryBlocks.js); 4 = com o magnetómetro, «Bateria» divide como «Blocos»
  // (plannedSplit.js)
  mosaic: 4,
}

/** Rectângulo ou grelha gerados a partir de um ponto-âncora. */
export const DEFAULT_ANCHOR = {
  center: null,
  length: 500,
  width: 300,
  orientation: 90,
  shape: 'rect', // 'rect' | 'square'
  cols: 1, // grelha de blocos: colunas ao longo da orientação
  rows: 1, // grelha de blocos: linhas perpendiculares
}

/** O que um ficheiro que não o diz tem: os projectos antigos abrem como estavam. */
export const DEFAULT_TERRAIN_FOLLOW = { enabled: false, tolerance: TERRAIN_TOLERANCE_M }
/** Uma missão nova segue o terreno: o relevo descarrega-se sozinho, e sem ele não se exporta. */
export const NEW_TERRAIN_FOLLOW = { ...DEFAULT_TERRAIN_FOLLOW, enabled: true }

// count null = auto; manual: alvos arrastados no mapa, por id (lon, lat)
export const DEFAULT_GCP_CONFIG = { enabled: false, count: null, manual: {} }

/**
 * O que o botão de cada item do preflight faz (#160): uma tabela pura, código
 * → acção, ou a razão de não haver nenhuma. Só tem botão que age (ligar,
 * dividir, escolher no mapa) o item com uma resolução única; com várias, o
 * botão leva ao cartão onde se decide. Nada muda sem o clique, e o rótulo de
 * uma acção que muda um parâmetro di-lo.
 *
 * Os sítios (PLACES) são o cartão de cada separador, pelo seu id
 * (`card-<id>`), e se é na gaveta dele: o controlo pode mudar de lugar dentro
 * do cartão sem mexer aqui. Um código novo do preflight sem entrada nesta
 * tabela falha em tests/unit/preflight-accoes.test.mjs.
 */
import { WPML_VERSIONS } from '../utils/exporters.js'

/**
 * @typedef {{card: string, title: string, drawer?: boolean, box?: string,
 *   group?: string}} Place
 *   `title`: a chave i18n do nome do sítio; `drawer`: na gaveta «Mais opções»
 *   do cartão, e `group` o grupo dela; `box`: a caixa que fecha dentro do cartão
 * @typedef {{place: string, label?: string}} PreflightLink
 * @typedef {{do?: string, also?: string[], place?: string, else?: string, mode?: string, reason?: string,
 *   byError?: Record<string, string>, label?: string, links?: PreflightLink[]}} PreflightRule
 *   `do`, ou `reason`: porque não há botão; `also`: outras maneiras de resolver o mesmo item, cada
 *   uma com o seu botão; `byError`: o sítio dos erros do plano que não se
 *   resolvem em `place`; `label`: a chave do rótulo, quando «Abrir «sítio»» não diz o
 *   que lá se faz; `links`: sítios onde se resolve de outra maneira, em ligação ao lado do botão
 */

/** @type {Record<string, Record<string, Place>>} */
export const PLACES = {
  aircraft: {
    area: { card: 'missao', title: 'cards.mission' },
    corridor: { card: 'corredor-aeronave', title: 'ap.title' },
    circular: { card: 'circular-aeronave', title: 'ap.title' },
    face: { card: 'fachada-aeronave', title: 'ap.title' },
    orbit: { card: 'orbita-aeronave', title: 'ap.title' },
  },
  // as fotografias da L3, nos parâmetros dela
  lidarPhotos: { area: { card: 'missao', title: 'cp.acq.photos', box: 'l3-fotos' } },
  // o que se desenha ou marca (a área, o eixo, o pé da face, o POI)
  draw: {
    area: { card: 'area', title: 'cards.area' },
    corridor: { card: 'corredor-1', title: 'co.axis.title' },
    circular: { card: 'circular-1', title: 'ci.area.title' },
    face: { card: 'fachada-1', title: 'fp.baseline.title' },
    orbit: { card: 'orbita-1', title: 'op.poi.title' },
  },
  flight: {
    area: { card: 'voo', title: 'cards.flight' },
    corridor: { card: 'corredor-2', title: 'cards.flight' },
    circular: { card: 'circular-voo', title: 'cards.flight' },
    face: { card: 'fachada-2', title: 'fp.params.title' },
    orbit: { card: 'orbita-3', title: 'op.geom.title' },
  },
  // onde se resolve um plano com erro: no circular, quase sempre o raio (#169)
  plan: {
    area: { card: 'voo', title: 'cards.flight' },
    corridor: { card: 'corredor-2', title: 'cards.flight' },
    circular: { card: 'circular-2', title: 'ci.params.title' },
    face: { card: 'fachada-2', title: 'fp.params.title' },
    orbit: { card: 'orbita-3', title: 'op.geom.title' },
  },
  capture: {
    area: { card: 'voo', title: 'cards.capture', drawer: true, group: 'disparo' },
    corridor: { card: 'corredor-2', title: 'cards.flight' },
    circular: { card: 'circular-voo', title: 'cards.flight' },
    face: { card: 'fachada-captura', title: 'fp.capture.title' },
    orbit: { card: 'orbita-2', title: 'op.capture.title' },
  },
  // a inclinação do gimbal
  gimbal: {
    area: { card: 'voo', title: 'cards.passesCamera', drawer: true, group: 'passagens' },
    corridor: { card: 'corredor-2', title: 'cards.flight' },
    circular: { card: 'circular-voo', title: 'cards.flight' },
    face: { card: 'fachada-captura', title: 'fp.capture.title' },
    orbit: { card: 'orbita-3', title: 'op.geom.title' },
  },
  // descarregar ou importar o relevo (com relevo carregado, na área é na gaveta)
  terrain: {
    area: { card: 'area', title: 'cards.terrainSource', drawer: true },
    corridor: { card: 'corredor-3', title: 'co.terrain.title' },
    circular: { card: 'circular-voo', title: 'cards.flight' },
  },
  split: {
    area: { card: 'divisao', title: 'cards.split' },
    corridor: { card: 'corredor-voos', title: 'co.flights.title' },
    circular: { card: 'circular-voos', title: 'ci.blocks.title' },
    face: { card: 'fachada-2', title: 'fp.params.title' },
    orbit: { card: 'orbita-3', title: 'op.geom.title' },
  },
  bases: {
    area: { card: 'bases', title: 'cards.bases' },
    corridor: { card: 'corredor-voos', title: 'co.flights.title' },
    face: { card: 'fachada-seguranca', title: 'mp.takeoffSafety' },
    orbit: { card: 'orbita-seguranca', title: 'mp.takeoffSafety' },
  },
  // altura de regresso, altura de segurança e versão do WPML
  safety: {
    area: { card: 'bases', title: 'safety.title', box: 'seguranca' },
    corridor: { card: 'corredor-seguranca', title: 'mp.returnSafety', box: 'seguranca' },
    circular: { card: 'circular-seguranca', title: 'mp.returnSafety', box: 'seguranca' },
    face: { card: 'fachada-seguranca', title: 'mp.takeoffSafety', box: 'seguranca' },
    orbit: { card: 'orbita-seguranca', title: 'mp.takeoffSafety', box: 'seguranca' },
  },
  // só existem no separador da área: dos outros, o botão muda de separador
  areaCard: { area: { card: 'area', title: 'cards.area' } },
  declares: { area: { card: 'missao', title: 'cp.drone.declares', drawer: true } },
  magDesign: {
    area: { card: 'voo', title: 'cp.mag.designTitle', drawer: true, group: 'desenho' },
  },
  // os grupos do cartão 3 com o magnetómetro
  magCalc: { area: { card: 'voo', title: 'cp.mag.calcTitle', box: 'voo-calcular' } },
  magLines: { area: { card: 'voo', title: 'cp.mag.orientTitle', box: 'voo-orientacao' } },
  magEnds: { area: { card: 'voo', title: 'cp.mag.endsTitle', drawer: true, group: 'extremos' } },
}

const open = (place) => ({ do: 'open', place })
/** Leva a onde se importa o modelo de superfície: com relevo carregado, na gaveta. */
const loadDsm = () => ({ ...open('terrain'), label: 'preflight.act.loadDsm' })
/** O espaçamento que o objectivo pede, ou então outra altura. */
const spacing = () => ({
  do: 'use-spacing',
  else: 'flight',
  links: [{ place: 'flight', label: 'preflight.act.changeHeight' }],
})
const why = (reason) => ({ reason })

const NOTE = 'nota: informa, não há nada a resolver'
const FIELD = 'resolve-se no comando ou no campo, não na aplicação'

/** @type {Record<string, PreflightRule>} */
export const PREFLIGHT_ACTIONS = {
  'no-plan': open('draw'),
  'airspace-prohibited': { do: 'open-airspace' },
  'airspace-restricted': { do: 'open-airspace' },
  'airspace-authorization': { do: 'open-airspace' },
  'airspace-conditional': { do: 'open-airspace' },
  'airspace-notam': { do: 'open-airspace' },
  'airspace-coast': { do: 'open-airspace' },
  'airspace-know': why(NOTE),
  'airspace-old': { do: 'open-airspace' },
  'airspace-aan': { do: 'open-airspace' },
  'airspace-aan-unread': { do: 'open-airspace' },
  'airspace-unread': { do: 'open-airspace' },
  // os da inclinação e da altura do circular são do cartão do voo; o contorno
  // inválido corrige-se no da área
  'plan-error': {
    ...open('plan'),
    byError: {
      'pitch-too-shallow': 'flight',
      'invalid-altitude': 'flight',
      'invalid-ring': 'draw',
      'small-area': 'draw',
    },
  },

  // a divisão em células sem nenhuma para voar
  'cells-all-off': { do: 'restore-cells' },
  'cells-too-many': open('split'),
  'cells-failed': open('split'),
  // calcular mesmo assim pede-se no aviso por baixo do cabeçalho
  'dense-plan': open('flight'),

  /* ---- relevo ---- */
  'terrain-missing': { do: 'load-terrain' },
  'terrain-download-error': { do: 'load-terrain' },
  'terrain-file-outside': { do: 'load-terrain' },
  'terrain-file-error': { do: 'load-terrain' },
  'terrain-not-loaded': { do: 'load-terrain' },
  'terrain-loading': why('a descarga está em curso: resolve-se sozinho'),
  'terrain-error': open('flight'),
  // recarregar o global deitava fora um MDT importado: a escolha é na fonte
  'terrain-holes': open('terrain'),
  'transit-holes': open('terrain'),
  'return-holes': open('terrain'),
  'base-zone-partial': open('terrain'),
  'terrain-doubt-offset': open('terrain'),
  'terrain-doubt-relief': open('terrain'),
  'terrain-doubt-range': open('terrain'),
  'terrain-datum-ellipsoidal': why(
    'as alturas relativas estão certas: é uma advertência de leitura',
  ),
  'terrain-collision': open('flight'),
  'terrain-collision-face': open('flight'),
  'terrain-collision-orbit': open('flight'),
  'clearance-low': open('flight'),
  'clearance-low-follow': open('flight'),
  'clearance-low-mag': open('flight'),
  'clearance-low-face': open('flight'),
  'clearance-low-orbit': open('flight'),

  /* ---- rota e parâmetros de voo ---- */
  'photo-pass-unverified': open('capture'),
  'too-many-waypoints': open('split'),
  'waypoints-many': open('split'),
  'speed-above-documented': open('flight'),
  // a altura que o tira, verificada com o plano (heightUnderCap)
  'agl-cap': { do: 'use-height', else: 'flight', links: [{ place: 'flight' }] },
  shutter: open('flight'),
  'shutter-step': open('flight'),
  'shutter-min': open('flight'),
  'shutter-min-step': open('flight'),
  'shutter-short-line': open('flight'),
  'speed-lowered': open('flight'),
  blur: open('flight'),
  'overlap-uncertain': open('flight'),
  'gimbal-range': open('gimbal'),
  // o intervalo entre fotos, a sobreposição, a distância à face ou o raio
  'route-duplicate-waypoint': open('flight'),
  'route-duplicate-waypoint-corridor': open('flight'),
  'route-duplicate-waypoint-circular': open('plan'),
  'route-duplicate-waypoint-face': open('flight'),
  'route-duplicate-waypoint-orbit': open('flight'),
  'route-climb-rate': open('flight'),
  'route-climb-rate-face': open('flight'),
  'route-climb-rate-orbit': open('split'),
  'route-descent-rate': open('flight'),
  'route-long-segment': why('pede uma confirmação do terreno nesse segmento, não uma mudança'),
  'lidar-too-low': open('flight'),
  'lidar-gap': { do: 'follow-terrain', also: ['tighten-lines'], else: 'flight' },
  // em terreno plano seguir o relevo não a tira
  'lidar-gap-edge': { do: 'cover-edge', also: ['follow-terrain'], else: 'flight' },
  'lidar-gap-edge-no-line': { do: 'cover-edge', also: ['follow-terrain'], else: 'flight' },
  'lidar-overlap-low': { do: 'follow-terrain', also: ['tighten-lines'], else: 'flight' },
  'lidar-overlap-low-spacing': { do: 'follow-terrain', also: ['tighten-lines'], else: 'flight' },
  'lidar-edge-low': { do: 'cover-edge', also: ['follow-terrain'], else: 'flight' },
  'lidar-edge-left': open('flight'),
  'p1-focus-first': why(NOTE),
  'p1-focus-unset': why(FIELD),
  'face-unverified': open('areaCard'),
  'face-clearance': open('flight'),
  'face-uncovered': open('flight'),
  'corridor-uncovered': open('draw'),

  /* ---- baterias, bases e regresso ---- */
  battery: open('split'),
  'battery-circular': open('plan'),
  'battery-face': open('split'),
  'battery-orbit': open('split'),
  'battery-orbit-level': open('split'),
  'battery-block': { do: 'block-slack', else: 'split' },
  // numa grelha de blocos a divisão não conta: as células mudam-se no cartão da área
  'battery-block-grid': open('areaCard'),
  'battery-block-base': { do: 'block-slack', else: 'bases' },
  'battery-slack-auto': why(NOTE),
  'battery-side-auto': why(NOTE),
  'block-base-unreachable': open('bases'),
  'block-no-base': open('bases'),
  'block-vlos': { do: 'propose-bases', else: 'bases' },
  // maior do que a distância VLOS: nenhuma base o resolve
  'block-vlos-split': open('split'),
  'block-vlos-split-grid': open('areaCard'),
  'block-vlos-detour': open('bases'),
  'block-vlos-zone': open('split'),
  'block-viewshed': open('bases'),
  'block-viewshed-minor': why(NOTE),
  'block-radio': open('bases'),
  'block-radio-minor': why(NOTE),
  'base-zone-no-terrain': open('bases'),
  'base-zone-reduced': why(NOTE),
  // o raio pedido passa a ser o que o relevo deixa; ou então move-se a base
  'base-zone-drop': { do: 'use-zone-radius', links: [{ place: 'bases' }] },
  'base-zone-zero': open('bases'),
  'base-far': open('bases'),
  'base-unreachable': open('bases'),
  'base-no-terrain': open('bases'),
  'no-base': { do: 'mark-base' },
  'no-base-centre': { do: 'mark-base' },
  'no-base-beside': { do: 'mark-base' },
  'no-base-relief': { do: 'mark-base' },
  'route-vlos': open('bases'),
  'route-vlos-split': open('split'),
  // a base muda-se no mapa, e a que se usa escolhe-se no cartão da descolagem
  'route-vlos-corridor': open('bases'),
  'route-vlos-circular': open('bases'),
  'route-vlos-face': open('bases'),
  'route-vlos-face-near': open('bases'),
  'route-vlos-orbit': open('bases'),
  'route-vlos-orbit-near': open('bases'),
  'vlos-no-base': open('split'),
  'vlos-no-base-grid': open('areaCard'),
  'vlos-no-base-corridor': open('draw'),
  // os círculos vão até onde vai a área, que se desenha no cartão dela
  'vlos-no-base-circular': open('draw'),
  'vlos-no-base-face': open('draw'),
  'vlos-no-base-orbit': open('flight'),
  'vlos-zone-short': open('split'),
  'transit-collision': open('bases'),
  'transit-low': open('bases'),
  'orbit-levels-collision': open('bases'),
  'orbit-levels-holes': open('terrain'),
  'return-collision': open('safety'),
  'return-low': open('safety'),
  // a escolha da descolagem está à vista no cartão, fora da caixa da segurança
  'takeoff-base-missing': open('bases'),
  'takeoff-terrain-missing': { do: 'load-terrain' },
  'takeoff-ref-outside-terrain': open('bases'),
  'takeoff-above-route': open('bases'),
  // com várias bases e uma rota só: de qual se descola
  'takeoff-base': why(NOTE),
  'takeoff-base-one': why(NOTE),
  'takeoff-other-crosses': open('bases'),
  'takeoff-other-near': open('bases'),

  /* ---- zonas a não sobrevoar ---- */
  'nofly-crossed': open('flight'),
  'nofly-crossed-flat': { do: 'follow-terrain', else: 'flight' },
  'nofly-crossed-mode': open('draw'),
  // a distância à zona, no cartão da área
  'nofly-curve': open('areaCard'),
  'nofly-crossed-cal': { do: 'pick-calibration' },
  'nofly-near-cal': { do: 'pick-calibration' },
  'nofly-curve-near': open('areaCard'),
  'nofly-near': open('flight'),
  'nofly-near-mode': open('draw'),
  'nofly-transit-mode': open('bases'),
  'nofly-transit-near-mode': open('bases'),
  'nofly-transit-inside': open('bases'),
  // o ponto de calibração põe-se no cartão do voo
  'nofly-transit-cal': open('flight'),
  'nofly-transit-base': open('bases'),
  'nofly-transit-closed': open('bases'),
  'nofly-transit-path': open('bases'),
  'nofly-transit-flat': { do: 'follow-terrain', else: 'flight' },
  'nofly-transit-zone': why(FIELD),
  'nofly-no-base': { do: 'mark-base' },
  'nofly-rth': why(NOTE),
  'nofly-area-gone': open('draw'),
  'nofly-area-lost': why('consequência da zona marcada: nenhuma mudança a evita'),
  'nofly-zone-cut': open('draw'),
  'nofly-zones': why(NOTE),
  'nofly-zones-away': why(NOTE),
  'nofly-zones-unheld': why(NOTE),
  'nofly-flown': why(NOTE),
  'flown-outside': why(NOTE),
  'area-parts-left': why(NOTE),
  'nofly-zones-checked': why(NOTE),

  /* ---- o que o KMZ declara, versões e primeiros voos ---- */
  'custom-enums-missing': open('declares'),
  'custom-enums-missing-payload': open('declares'),
  'custom-enums-confirm': open('declares'),
  'custom-enums-confirm-payload': open('declares'),
  'custom-enums-declared': why(NOTE),
  'custom-enums-declared-payload': why(NOTE),
  'wpml-version': why(NOTE),
  'wpml-version-aircraft': { do: 'set-wpml', else: 'safety' },
  'pointcloud-wpml-version': { do: 'set-wpml', else: 'safety' },
  'pointcloud-unconfirmed': open('aircraft'),
  'pointcloud-area-only': { do: 'go-mode', mode: 'area' },
  'pointcloud-photo-overlap': open('lidarPhotos'),
  'pointcloud-photo-overlap-min': open('lidarPhotos'),
  'pointcloud-imu-off': open('aircraft'),
  'pointcloud-reference': why(NOTE),
  'pointcloud-reference-continuous': why(NOTE),
  'pair-blocked': open('aircraft'),
  'standin-flown': why(NOTE),
  'unverified-combo-enums': why(FIELD),

  /* ---- oblíqua inteligente ---- */
  'oblique-terrain': { do: 'unfollow-terrain' },
  'oblique-zones': open('areaCard'),
  'oblique-split': { do: 'split-battery', else: 'split' },
  'oblique-lines': why(FIELD),

  /* ---- magnetómetro ---- */
  'mag-mode-unsupported': { do: 'go-mode', mode: 'geo' },
  'mag-needs-terrain-follow': { do: 'follow-terrain', else: 'flight' },
  'mag-reid-over': spacing(),
  'mag-objective-derivatives': spacing(),
  'mag-objective-modelling': spacing(),
  'mag-reid-map': why(NOTE),
  'mag-reid-derivatives': why(NOTE),
  'mag-reid-modelling': why(NOTE),
  'mag-source-lost': open('magCalc'),
  'mag-source-between': why(NOTE),
  'mag-lines-oblique': open('magLines'),
  'mag-no-control': open('magDesign'),
  'mag-control-few': open('magDesign'),
  'mag-control-wide': open('magDesign'),
  'mag-flight-no-control': open('split'),
  'mag-flights-unlinked': open('magDesign'),
  // o que os liga, verificado com o plano (linkFlights); sem nada que resolva, a direcção e o contorno
  'mag-flights-unlinked-active': { do: 'link-flights', else: 'flight' },
  'mag-flights-unlinked-cells': { do: 'split-battery', else: 'split' },
  'mag-flights-unlinked-kept': { do: 'split-battery', else: 'split' },
  'mag-flights-unlinked-area': open('magDesign'),
  'mag-flights-unlinked-grid': open('areaCard'),
  'mag-reciprocal-missing': open('split'),
  'mag-reciprocal-kept': { do: 'divide-again' },
  'mag-reciprocal-split': open('split'),
  'mag-reciprocal-flight': why(NOTE),
  'mag-coarse-terrain': loadDsm(),
  'mag-bare-terrain': loadDsm(),
  'mag-cal-unplaced': { do: 'pick-calibration' },
  'mag-cal-far': { do: 'pick-calibration' },
  'mag-cal-alone': { do: 'pick-calibration' },
  'mag-cal-stand': why(NOTE),
  'mag-cal-from-base': why(NOTE),
  'mag-cal-base-vlos': { do: 'calibration-from-point', also: ['pick-calibration'] },
  'mag-cal-no-terrain': { do: 'pick-calibration' },
  'mag-cal-vlos': open('magDesign'),
  // o ficheiro avulso, onde a figura não está no plano
  'mag-cal-file-point': { do: 'pick-calibration' },
  'mag-cal-file-terrain': { do: 'pick-calibration' },
  'mag-cal-file-nofly': { do: 'pick-calibration' },
  'mag-cal-file-nofly-base': { do: 'calibration-from-point', also: ['pick-calibration'] },
  'mag-cal-file-nofly-path': { do: 'pick-calibration' },
  'mag-cal-file-nofly-zone': why(FIELD),
  'mag-cal-file-near': { do: 'pick-calibration' },
  'mag-cal-file-collision': open('magDesign'),
  'mag-cal-file-low': open('magDesign'),
  'mag-cal-file-base': { do: 'calibration-from-point', also: ['pick-calibration'] },
  'mag-cal-file-transit-holes': { do: 'calibration-from-point', also: ['pick-calibration'] },
  'mag-cal-file-transit': { do: 'calibration-from-point', also: ['pick-calibration'] },
  'mag-cal-file-transit-low': { do: 'calibration-from-point', also: ['pick-calibration'] },
  'mag-cal-file-battery': open('magDesign'),
  'mag-cal-battery': open('magDesign'),
  'mag-cal-cells': { do: 'mark-base', also: ['split-battery'] },
  'mag-cal-kept': { do: 'divide-again' },
  // o voo de calibração à parte exporta-se na gaveta
  'mag-cal': open('magDesign'),
  'mag-cal-apart': open('magDesign'),
  'mag-crossing-height': open('magEnds'),
  'mag-tolerance': why(NOTE),
  'mag-few-lines': open('flight'),
  'mag-edge': open('magDesign'),
  'mag-speed-unvalidated': open('flight'),
  'mag-short-lines': open('flight'),
  'mag-time-model': why(NOTE),

  /* ---- lembretes ---- */
  'open-category-agl': why('pede uma autorização, ou uma decisão de quem planeia'),
  'open-category-rth': why('pede uma autorização, ou uma decisão de quem planeia'),
  'heights-relative': why(NOTE),
  'heights-relative-face': why(NOTE),
  'heights-relative-orbit': why(NOTE),
  'heights-relative-base': why(NOTE),
}

/**
 * O sítio `name` visto do separador `missionMode`: o cartão dele, ou o da
 * área quando o separador não o tem (`mode` diz em qual fica).
 * @param {string} name
 * @param {string} missionMode
 * @returns {Place & {mode: string}}
 */
export function resolvePlace(name, missionMode) {
  const own = PLACES[name][missionMode]
  return own ? { ...own, mode: missionMode } : { ...PLACES[name].area, mode: 'area' }
}

/**
 * @typedef {{do: string, place?: Place & {mode: string}, mode?: string, version?: string,
 *   label?: string, link?: boolean}} PreflightAction `link`: em ligação, ao lado do botão
 */

/**
 * A acção de um item no estado actual, ou null se não tem. Uma acção directa
 * que agora não se pode fazer (ligar «Seguir o terreno» sem relevo que cubra a
 * área, dividir por «Bateria» uma área em células importadas) passa a levar ao
 * sítio (`else`).
 * @param {{code: string, params?: any}} item
 * @param {{missionMode: string, canFollowTerrain?: boolean, canSplitBattery?: boolean,
 *   canTightenLines?: boolean, canCoverEdge?: boolean, canBlockSlack?: boolean, canUseSpacing?: boolean,
 *   canProposeBases?: boolean, canLinkFlights?: boolean, canUseHeight?: boolean}} c
 * @returns {PreflightAction|null}
 */
export function preflightAction(item, c) {
  return preflightActionsFor(item, c)[0] ?? null
}

/**
 * Todas as acções de um item, pela ordem da tabela: quase sempre uma; com
 * `also`, as que agora se podem fazer.
 * @param {{code: string, params?: any}} item
 * @param {Parameters<typeof preflightAction>[1]} c
 * @returns {PreflightAction[]}
 */
export function preflightActionsFor(
  item,
  {
    missionMode,
    canFollowTerrain,
    canSplitBattery,
    canTightenLines,
    canCoverEdge,
    canBlockSlack,
    canUseSpacing,
    canProposeBases,
    canLinkFlights,
    canUseHeight,
  },
) {
  const rule = PREFLIGHT_ACTIONS[item.code]
  if (!rule?.do) return []
  if (rule.do === 'open')
    return [
      {
        do: 'open',
        place: resolvePlace(rule.byError?.[item.params?.code] ?? rule.place, missionMode),
        ...(rule.label ? { label: rule.label } : {}),
      },
    ]
  if (rule.do === 'open-airspace') return [{ do: 'open-airspace' }]
  if (rule.do === 'go-mode') return [{ do: 'go-mode', mode: rule.mode }]
  const version = item.params?.ref
  /** @type {Record<string, boolean>} */
  const possible = {
    'follow-terrain': Boolean(canFollowTerrain),
    'unfollow-terrain': true,
    'split-battery': Boolean(canSplitBattery),
    'tighten-lines': Boolean(canTightenLines),
    'cover-edge': Boolean(canCoverEdge),
    'block-slack': Boolean(canBlockSlack),
    'use-spacing': Boolean(canUseSpacing),
    'use-height': Boolean(canUseHeight),
    'propose-bases': Boolean(canProposeBases),
    'link-flights': Boolean(canLinkFlights),
    'set-wpml': WPML_VERSIONS.includes(version),
  }
  const can = [rule.do, ...(rule.also ?? [])].filter((d) => possible[d] !== false)
  if (can.length === 0) return [{ do: 'open', place: resolvePlace(rule.else, missionMode) }]
  return [
    ...can.map((d) => (d === 'set-wpml' ? { do: d, version } : { do: d })),
    ...(rule.links ?? []).map((l) => ({
      do: 'open',
      place: resolvePlace(l.place, missionMode),
      ...(l.label ? { label: l.label } : {}),
      link: true,
    })),
  ]
}

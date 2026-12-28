/**
 * Parâmetros de exportação WPML dos modos fachada, órbita, corredor e
 * pontos de inspecção: funções puras que devolvem o objecto que
 * exportWPMLKmz / exportBlocksZip recebem. Viviam nos handlers do App.jsx;
 * aqui são testáveis sem browser. A área tem o seu módulo (areaExport.js),
 * porque junta terrain follow, blocos e grelha nadir. Todos levam as acções
 * de segurança escolhidas (`safety`, src/mission/safety.js).
 */
import { buildExportName, MissionExportError } from '../utils/exporters.js'
import { passThroughFor, triggerRangesForLines } from '../utils/geo.js'
import { nameFromBase, onlyFlightName } from './flightFiles.js'
import { labelAmong } from './takeoffBases.js'
import { inspectionToWaypoints } from '../utils/inspect.js'
import { safetyParams } from './safety.js'
import { routeChecks } from './uncertainty.js'
import { TRIGGER_LINK_SPACINGS, TRIGGER_LINK_MIN_M } from './limits/exporting.js'

/**
 * O nome com a base de onde se descola, quando há várias marcadas: o voo (`_A-1`) num
 * ficheiro que leva a missão num voo, a base (`_base-A`) num que faz parte de vários.
 * @param {string} name
 * @param {{bases?: any[], base?: any, several?: boolean}|null|undefined} from `bases`: as do
 *   projecto; `base`: a deste ficheiro (null: não se sabe, e o nome não a diz)
 */
export function nameWithBase(name, from) {
  const label = labelAmong(from?.bases ?? [], from?.base)
  if (!label) return name
  return from?.several ? nameFromBase(name, from.base.label) : onlyFlightName(name, label)
}

/**
 * Nome do KMZ da face (sem extensão): o tipo e as passagens. O painel
 * mostra-o antes de exportar.
 * @param {string} missionName
 * @param {{stats: {passCount: number}}} plan
 * @param {Parameters<typeof nameWithBase>[1]} [from]
 */
export function faceExportName(missionName, plan, from = null) {
  return nameWithBase(
    buildExportName(missionName, 'face', { part: `p1-${plan.stats.passCount}` }),
    from,
  )
}

/**
 * Nome do KMZ da órbita (sem extensão): em vídeo leva a variante
 * (`_orbit-video_n5`), e os níveis. O painel mostra-o antes de exportar.
 * @param {string} missionName
 * @param {{stats: {capture: string, levelCount: number}}} plan
 * @param {Parameters<typeof nameWithBase>[1]} [from]
 */
export function orbitExportName(missionName, plan, from = null) {
  return nameWithBase(
    buildExportName(missionName, 'orbit', {
      variant: plan.stats.capture === 'video' ? 'video' : null,
      part: `n${plan.stats.levelCount}`,
    }),
    from,
  )
}

/**
 * O que a exportação escreveria, num texto só: a mesma assinatura é o mesmo
 * ficheiro (a da área é exportSignature, em areaExport.js). O guia compara-a
 * com a da última exportação (#167).
 * @param {any} params os de exportWPMLKmz; null sem nada exportável
 * @param {any[]|null} [blocks] os de exportBlocksZip
 * @returns {string|null}
 */
export function missionSignature(params, blocks = null) {
  return params?.waypoints?.length >= 2 ? JSON.stringify({ params, blocks }) : null
}

/** Fachada: uma foto por waypoint, rumo fixo; a altitude global é a passagem mais alta. */
export function faceExportParams({
  missionName,
  plan,
  speed,
  wpml,
  gimbalPitch,
  sensorType,
  safety = null,
  // a base de onde se descola, no nome (nameWithBase)
  from = null,
}) {
  return {
    // acções de segurança (fim da missão, sinal perdido): src/mission/safety.js
    ...safetyParams(safety),
    name: faceExportName(missionName, plan, from),
    waypoints: plan.waypoints,
    perWaypoint: plan.perWaypoint,
    altitude: Math.round(plan.stats.heights[plan.stats.heights.length - 1]),
    speed,
    wpml,
    photoIntervalM: 0,
    triggerMode: 'distance',
    gimbalPitch,
    sensorType,
    durationS: plan.stats.flightTimeS,
  }
}

/**
 * Órbita: voo curvo contínuo (turnMode do plano), pitch do primeiro nível.
 * Em vídeo o nome leva a variante (`_orbit-video_n5`): o KMZ grava uma
 * espiral, não tira fotografias, e convém distingui-lo à vista.
 */
export function orbitExportParams({
  missionName,
  plan,
  speed,
  wpml,
  sensorType,
  safety = null,
  from = null,
}) {
  return {
    // acções de segurança (fim da missão, sinal perdido): src/mission/safety.js
    ...safetyParams(safety),
    name: orbitExportName(missionName, plan, from),
    waypoints: plan.waypoints,
    perWaypoint: plan.perWaypoint,
    turnMode: plan.turnMode,
    altitude: Math.round(plan.stats.heights[plan.stats.heights.length - 1]),
    speed,
    wpml,
    photoIntervalM: 0,
    triggerMode: 'distance',
    gimbalPitch: plan.perLevel[0]?.gimbalPitch ?? -45,
    sensorType,
    durationS: plan.stats.flightTimeS,
  }
}

/**
 * Circular: voo curvo contínuo, rumo ao centro e uma foto em cada ponto do
 * círculo; pitch fixo. `waypoints` são os do plano ou os do seguimento de
 * terreno (mesmos índices); com terreno o nome leva `tf`.
 */
export function circularExportParams({
  missionName,
  plan,
  waypoints = null,
  terrainOk = false,
  altitude,
  speed,
  wpml,
  sensorType,
  durationS = null,
  safety = null,
  from = null,
}) {
  return {
    // acções de segurança (fim da missão, sinal perdido): src/mission/safety.js
    ...safetyParams(safety),
    name: nameWithBase(
      buildExportName(missionName, 'circular', {
        variant: terrainOk ? 'tf' : null,
        part: `n${plan.stats.circleCount}`,
      }),
      from,
    ),
    waypoints: waypoints ?? plan.waypoints,
    perWaypoint: plan.perWaypoint,
    turnMode: plan.turnMode,
    altitude: Math.round(altitude),
    speed,
    wpml,
    photoIntervalM: 0,
    triggerMode: 'distance',
    gimbalPitch: plan.stats.gimbalPitch,
    autoFocus: true,
    sensorType,
    durationS: durationS ?? plan.stats.flightTimeS,
  }
}

/**
 * Corredor: nadir. No modo por waypoint cada ponto dispara a sua foto e não
 * há gatilho por distância; no modo distância é o inverso, e a ligação entre
 * troços de uma passagem partida por uma dobra não dispara (ver
 * triggerRangesForLines).
 */
export function corridorExportParams({
  missionName,
  plan,
  photoMode,
  altitude,
  speed,
  wpml,
  photoIntervalM,
  sensorType,
  waypointStops = 'corners',
  // resultado de planCorridorTerrain; null = alturas planas, como sempre
  terrainResult = null,
  safety = null,
  from = null,
}) {
  const perWaypointPhotos = photoMode === 'waypoint'
  const tf = terrainResult && !terrainResult.error ? terrainResult : null
  // pontos por passagem (com os da ligação que a antecede) e ligações
  const perLine = tf ? tf.perLine : (plan.perLine ?? plan.lines.map((l) => l.length))
  const perLink = tf ? tf.perLink : null
  const perWaypoint = tf ? tf.perWaypoint : plan.perWaypoint
  return {
    // acções de segurança (fim da missão, sinal perdido): src/mission/safety.js
    ...safetyParams(safety),
    name: nameWithBase(
      buildExportName(missionName, 'corridor', {
        variant: tf ? 'tf' : null,
        part: `n${plan.stats.passCount}`,
      }),
      from,
    ),
    waypoints: tf ? tf.waypoints : plan.waypoints,
    ...(perWaypoint ? { perWaypoint } : {}),
    altitude,
    speed,
    wpml,
    photoIntervalM: perWaypointPhotos ? 0 : (photoIntervalM ?? 0),
    triggerMode: perWaypointPhotos ? 'waypoint' : 'distance',
    triggerRanges: perWaypointPhotos
      ? null
      : triggerRangesForLines(plan.lines, perLine, perLink, {
          maxLinkM: Math.max(TRIGGER_LINK_SPACINGS * plan.stats.spacingM, TRIGGER_LINK_MIN_M),
        }),
    gimbalPitch: -90,
    autoFocus: true,
    sensorType,
    durationS: tf ? tf.flightTimeS : plan.stats.flightTimeS,
    // fotos e dobras das passagens sem paragem; as pontas dos troços param
    passThrough: passThroughFor(perLine, perLink, waypointStops),
  }
}

/** Pontos de inspecção (R2.9): rumo e pitch por ponto, sem disparo por distância. */
export function inspectionExportParams({
  missionName,
  points,
  altitude,
  speed,
  wpml,
  gimbalPitch,
  sensorType,
  safety = null,
}) {
  const { waypoints, perWaypoint } = inspectionToWaypoints(points)
  // este ficheiro não passa pelo preflight: os pontos marcam-se à mão, e a aeronave
  // salta um que esteja a menos de 2 m do anterior
  const close = routeChecks(waypoints).duplicates[0]
  if (close) {
    // com os nomes da lista, e não só o número de ordem
    const names = [close - 1, close].map((i) => points[i].label || String(i + 1))
    throw new MissionExportError('inspection-points-close', names.join(', '))
  }
  return {
    // acções de segurança (fim da missão, sinal perdido): src/mission/safety.js
    ...safetyParams(safety),
    name: buildExportName(missionName, 'inspect', { part: `n${points.length}` }),
    waypoints,
    perWaypoint,
    altitude,
    speed,
    wpml,
    photoIntervalM: 0,
    triggerMode: 'distance',
    gimbalPitch,
    sensorType,
  }
}

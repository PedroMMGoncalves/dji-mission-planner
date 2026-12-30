/**
 * As partes de um projecto que não são `params`, `split`, `battery` nem
 * `terrainFollow`: o que cada uma aceita e o que fica de um valor inválido. As
 * regras são as de quem as lê (drones.js, safety.js, bases.js); aqui comparam-se
 * com o que o ficheiro trazia, para nada mudar sem se dizer (#264).
 *
 * Um campo em falta, ou a null, não é uma correcção: um projecto anterior a ele
 * abre com a omissão, sem nota. Lógica pura.
 */
import { KIND_PARAMS } from './modeMemory.js'
import {
  AIRCRAFT,
  DEFAULT_CUSTOM_SENSOR,
  PAYLOADS,
  keptAcquisition,
  migrateDroneSelection,
  normalizeCustomEnums,
} from '../data/drones.js'
import { legacyBases, normalizeBlockBase } from './bases.js'
import { DEFAULT_PARAMS, DEFAULT_TERRAIN_FOLLOW } from './defaults.js'
import { DEFAULT_TAKEOFF_SECURITY_HEIGHT_M } from './limits/exporting.js'
import {
  BATTERY_RULES,
  CUSTOM_RULES,
  PARAM_RULES,
  SPLIT_RULES,
  TUNING_RULES,
  fixFields,
  isObject,
  isPoint,
  readNumber,
} from './projectFields.js'
import { normalizeSafety } from './safety.js'
import { OVERLAP_DEFAULTS } from './sensorOverlaps.js'
import { DEFAULT_WPML_VERSION, WPML_VERSIONS } from '../utils/exporters.js'
import { normalizeCircularConfig } from '../utils/circular.js'
import { normalizeCorridorConfig } from '../utils/corridor.js'
import { normalizeFaceConfig } from '../utils/faceMode.js'
import { normalizeOrbitConfig } from '../utils/orbit.js'
import { normalizeObstacleM } from './viewshedPlan.js'

export const MISSION_MODES = ['area', 'face', 'orbit', 'corridor', 'circular']

/** @typedef {import('./projectMigration.js').CorrectedField} CorrectedField */

/**
 * Os campos da aeronave que não são os que ficaram.
 * @param {string} name o caminho da selecção, «drone»
 * @param {Record<string, any>} stored
 * @param {Record<string, any>} drone a que ficou (migrateDroneSelection)
 * @returns {CorrectedField[]}
 */
export function droneFixes(name, stored, drone) {
  /** @type {CorrectedField[]} */
  const bad = []
  for (const k of ['aircraftId', 'payloadId'])
    if (stored[k] !== drone[k])
      bad.push({ field: `${name}.${k}`, from: stored[k] ?? null, to: drone[k] })
  const [from, to] = [stored.payloadPositionIndex ?? 0, drone.payloadPositionIndex ?? 0]
  if (from !== to) bad.push({ field: `${name}.payloadPositionIndex`, from, to })
  return bad
}

/** A velocidade `v` (m/s) dentro do que a aeronave voa. */
export function speedFor(drone, v) {
  const { min, max } = AIRCRAFT[drone?.aircraftId]?.speedRange ?? { min: 1, max: 20 }
  return typeof v === 'number' ? Math.min(max, Math.max(min, v)) : v
}

/** @typedef {{value: any, bad: CorrectedField[]}} Fixed `value` undefined: a parte sai */

/** @returns {Fixed} */
const removed = (field, from) => ({ value: undefined, bad: [{ field, from, to: null }] })

/** O separador aberto; sem ele, a Área. @returns {Fixed} */
function fixMissionMode(v) {
  if (MISSION_MODES.includes(v)) return { value: v, bad: [] }
  return { value: undefined, bad: [{ field: 'missionMode', from: v, to: 'area' }] }
}

/** Os números da óptica, que em texto («50») sempre se leram. */
const OPTICS = ['sensorWidth', 'sensorHeight', 'focalLength', 'imageWidth', 'fov']

/**
 * O sensor próprio. Um enum ilegível fica por declarar e a confirmação cai com
 * ele (normalizeCustomEnums): a exportação volta a pedi-la.
 * @returns {Fixed}
 */
function fixCustom(v) {
  if (!isObject(v)) return removed('custom', v)
  const read = Object.fromEntries(Object.entries(v).filter(([, x]) => x != null))
  for (const k of OPTICS) if (k in read) read[k] = readNumber(read[k])
  const { values } = fixFields(read, CUSTOM_RULES, DEFAULT_CUSTOM_SENSOR)
  const value = { ...read, ...values }
  if (value.enumsConfirmed === true)
    value.enumsConfirmed = normalizeCustomEnums(value).enumsConfirmed
  const bad = Object.keys(CUSTOM_RULES)
    .filter((k) => read[k] !== undefined && value[k] !== read[k])
    .map((k) => ({ field: `custom.${k}`, from: v[k], to: value[k] }))
  // um enum por declarar é o mesmo que em falta
  return { value: Object.fromEntries(Object.entries(value).filter(([, x]) => x !== null)), bad }
}

/**
 * As afinações por payload: um modo de aquisição que o LiDAR não tem fica no
 * que ele voaria (keptAcquisition: os retornos pedidos que outra taxa de impulsos
 * dá ficam, sem correcção), e o resto que não se lê sai.
 * @returns {Fixed}
 */
function fixPayloadTuning(v) {
  if (!isObject(v)) return removed('payloadTuning', v)
  /** @type {CorrectedField[]} */
  const bad = []
  /** @type {Record<string, any>} */
  const value = {}
  for (const [pid, raw] of Object.entries(v)) {
    if (raw == null) continue
    if (!isObject(raw)) {
      bad.push({ field: `payloadTuning.${pid}`, from: raw, to: null })
      continue
    }
    const entry = Object.fromEntries(Object.entries(raw).filter(([, x]) => x != null))
    for (const k of ['effectiveFov', 'lensMm']) if (k in entry) entry[k] = readNumber(entry[k])
    const wrong = fixFields(entry, TUNING_RULES).bad
    /** @type {Record<string, any>} */
    const flown = keptAcquisition(PAYLOADS[pid], entry) ?? {}
    for (const k of Object.keys(TUNING_RULES)) {
      if (!(k in entry)) continue
      const to = k in flown ? flown[k] : wrong.includes(k) ? null : entry[k]
      if (to === entry[k]) continue
      bad.push({ field: `payloadTuning.${pid}.${k}`, from: raw[k], to })
      if (to === null) delete entry[k]
      else entry[k] = to
    }
    value[pid] = entry
  }
  return { value, bad }
}

/** Um id de GCP, a chave de `gcpConfig.manual`. */
const GCP_ID = /^[A-Za-z0-9_-]{1,20}$/

/**
 * Os GCP: um número com casas decimais fica no inteiro que se planeava com ele
 * (planGcps); o que não é um número positivo passa a automático (null).
 * @returns {Fixed}
 */
function fixGcpConfig(v) {
  if (!isObject(v)) return removed('gcpConfig', v)
  /** @type {CorrectedField[]} */
  const bad = []
  const value = { ...v }
  const fix = (k, to) => {
    bad.push({ field: `gcpConfig.${k}`, from: v[k], to })
    value[k] = to
  }
  if (v.enabled != null && typeof v.enabled !== 'boolean') fix('enabled', false)
  const n = v.count
  if (n != null && !(Number.isInteger(n) && n > 0))
    fix('count', Number.isFinite(n) && n > 0 ? Math.max(1, Math.floor(n)) : null)
  if (v.manual != null && !isObject(v.manual)) {
    fix('manual', null)
    delete value.manual
  } else if (v.manual) {
    const ok = ([k, p]) => GCP_ID.test(k) && isPoint(p)
    const all = Object.entries(v.manual)
    for (const e of all.filter((e) => !ok(e)))
      bad.push({ field: `gcpConfig.manual.${e[0]}`, from: e[1] ?? null, to: null })
    value.manual = Object.fromEntries(all.filter(ok))
  }
  return { value, bad }
}

/**
 * As acções de segurança (normalizeSafety): uma altura fora dos limites fica
 * neles, e uma que não se lê na automática (30 m, na da descolagem).
 * @returns {Fixed}
 */
function fixSafety(v) {
  if (!isObject(v)) return removed('safety', v)
  /** @type {Record<string, any>} */
  const read = normalizeSafety(v)
  /** @type {CorrectedField[]} */
  const bad = []
  const value = { ...v }
  for (const k of [
    'finishAction',
    'exitOnRCLost',
    'executeRCLostAction',
    'takeOffSecurityHeightM',
    'rthHeightM',
  ]) {
    if (v[k] == null || read[k] === v[k]) continue
    value[k] = read[k] ?? null
    const to =
      k === 'takeOffSecurityHeightM' ? (value[k] ?? DEFAULT_TAKEOFF_SECURITY_HEIGHT_M) : value[k]
    bad.push({ field: `safety.${k}`, from: v[k], to })
  }
  return { value, bad }
}

/**
 * Os números da Face, do Corredor, da Órbita e da Circular, com os limites dos seus campos: a
 * leitura (`normalize`) já os recortava, sem o dizer.
 * @param {string} name
 * @param {(v: any) => any} normalize
 * @returns {(v: any) => Fixed}
 */
const fixConfig = (name, normalize) => (v) => {
  if (!isObject(v)) return removed(name, v)
  const read = normalize(v)
  /** @type {CorrectedField[]} */
  const bad = []
  const value = { ...v }
  for (const [k, from] of Object.entries(v)) {
    const to = read[k]
    const numbers = typeof to === 'number' || (k === 'multiPitches' && Array.isArray(from))
    // o rumo da circular lê-se módulo 180
    if (from == null || !numbers || k === 'angleDeg') continue
    if (JSON.stringify(readNumber(from)) === JSON.stringify(to)) continue
    bad.push({ field: `${name}.${k}`, from, to })
    value[k] = to
  }
  return { value, bad }
}

/** As regras das sobreposições, as dos parâmetros de voo. */
const OVERLAP_RULES = {
  frontOverlap: PARAM_RULES.frontOverlap,
  sideOverlap: PARAM_RULES.sideOverlap,
}

/**
 * As sobreposições lembradas de cada tipo de sensor (sensorOverlaps.js). Um tipo sem as
 * da área não diz nada, e sai.
 * @returns {Fixed}
 */
function fixOverlapMemory(v) {
  if (!isObject(v)) return removed('overlapMemory', v)
  /** @type {CorrectedField[]} */
  const bad = []
  /** @type {Record<string, any>} */
  const value = {}
  for (const [kind, raw] of Object.entries(v)) {
    const defaults = Object.hasOwn(OVERLAP_DEFAULTS, kind) ? OVERLAP_DEFAULTS[kind] : null
    if (!defaults || !isObject(raw) || !isObject(raw.area)) {
      bad.push({ field: `overlapMemory.${kind}`, from: raw, to: null })
      continue
    }
    value[kind] = {}
    for (const where of ['area', 'corridor']) {
      if (raw[where] == null) continue
      const fixed = fixFields(raw[where], OVERLAP_RULES, defaults)
      for (const k of fixed.bad)
        bad.push({
          field: `overlapMemory.${kind}.${where}.${k}`,
          from: raw[where][k],
          to: fixed.values[k],
        })
      value[kind][where] = { ...defaults, ...fixed.values }
    }
  }
  return { value: Object.keys(value).length ? value : undefined, bad }
}

/** A altura dos obstáculos das bacias de visão. @returns {Fixed} */
function fixObstacle(v) {
  const to = normalizeObstacleM(v)
  return { value: to, bad: to === readNumber(v) ? [] : [{ field: 'obstacleHeightM', from: v, to }] }
}

/** A versão do WPML. @returns {Fixed} */
function fixWpmlVersion(v) {
  if (WPML_VERSIONS.includes(v)) return { value: v, bad: [] }
  return {
    value: DEFAULT_WPML_VERSION,
    bad: [{ field: 'wpmlVersion', from: v, to: DEFAULT_WPML_VERSION }],
  }
}

/**
 * As atribuições de blocos: as de um bloco que não é um número, ou a uma base
 * que o projecto não tem, saem (o bloco volta à base automática).
 * @param {any} v
 * @param {import('./bases.js').Base[]} bases as que ficaram
 * @returns {Fixed}
 */
function fixBlockBase(v, bases) {
  if (!isObject(v)) return removed('blockBase', v)
  const value = normalizeBlockBase(v, bases)
  const bad = Object.keys(v)
    .filter((k) => !Object.hasOwn(value, k))
    .map((k) => ({ field: `blockBase.${k}`, from: v[k] ?? null, to: null }))
  return { value, bad }
}

/**
 * Corrige em `project` as partes deste módulo que o ficheiro traz.
 * @param {any} p o ficheiro
 * @param {any} project o que fica, a escrever, já com as suas bases
 * @param {Array<string|CorrectedField>} bad
 */
export function correctOtherParts(p, project, bad) {
  const bases = project.bases ?? legacyBases(project.basePoint)
  /** @type {Record<string, (v: any) => Fixed>} */
  const parts = {
    missionMode: fixMissionMode,
    custom: fixCustom,
    payloadTuning: fixPayloadTuning,
    overlapMemory: fixOverlapMemory,
    gcpConfig: fixGcpConfig,
    safety: fixSafety,
    wpmlVersion: fixWpmlVersion,
    wpmlChosen: (v) => (typeof v === 'boolean' ? { value: v, bad: [] } : removed('wpmlChosen', v)),
    obstacleHeightM: fixObstacle,
    faceConfig: fixConfig('faceConfig', normalizeFaceConfig),
    orbitConfig: fixConfig('orbitConfig', normalizeOrbitConfig),
    corridorConfig: fixConfig('corridorConfig', normalizeCorridorConfig),
    circularConfig: fixConfig('circularConfig', normalizeCircularConfig),
    blockBase: (v) => fixBlockBase(v, bases),
  }
  for (const [name, fix] of Object.entries(parts)) {
    if (p[name] == null) continue
    const fixed = fix(p[name])
    bad.push(...fixed.bad)
    if (fixed.value === undefined) delete project[name]
    else project[name] = fixed.value
  }
}

/**
 * Os ids e os nomes das bases que se refizeram (normalizeBases). Um nome em
 * minúsculas ou com espaços é o mesmo nome.
 * @param {number} i a posição da base no ficheiro
 * @param {any} raw
 * @param {import('./bases.js').Base} base
 * @returns {CorrectedField[]}
 */
export function baseNameFixes(i, raw, base) {
  const same = {
    id: (v) => typeof v === 'string' && v.trim() === base.id,
    label: (v) => typeof v === 'string' && v.trim().toUpperCase() === base.label,
  }
  return ['id', 'label']
    .filter((k) => raw[k] != null && !same[k](raw[k]))
    .map((k) => ({ field: `bases.${i}.${k}`, from: raw[k], to: base[k] }))
}

/**
 * A memória do outro lado (src/mission/modeMemory.js), ou null, e o que nela se
 * corrigiu. Sem a aeronave com o seu payload não se sabe de que lado é, e sai.
 * @param {any} v
 * @returns {{memory: import('./modeMemory.js').KindMemory|null, bad: CorrectedField[]}}
 */
export function readModeMemory(v) {
  if (v == null) return { memory: null, bad: [] }
  const gone = { memory: null, bad: removed('modeMemory', v).bad }
  if (!isObject(v) || !isObject(v.drone) || !isObject(v.params)) return gone
  const drone = { rtk: false, ...migrateDroneSelection(v.drone) }
  if (drone.payloadId !== v.drone.payloadId) return gone

  const bad = droneFixes('modeMemory.drone', v.drone, drone)
  /** Um campo da memória: o que ficou, dito se não é o que lá estava. */
  const kept = (field, from, to) => {
    if (from != null && from !== to) bad.push({ field: `modeMemory.${field}`, from, to })
    return to
  }
  const params = fixFields(v.params, PARAM_RULES, DEFAULT_PARAMS)
  // um parâmetro que sai volta à omissão ao trocar de lado (switchKind)
  for (const k of KIND_PARAMS)
    if (params.bad.includes(k)) kept(`params.${k}`, v.params[k], params.values[k])
  if ('speed' in params.values)
    params.values.speed = kept(
      'params.speed',
      params.values.speed,
      speedFor(drone, params.values.speed),
    )
  const splitMode = SPLIT_RULES.mode.ok(v.splitMode) ? v.splitMode : 'none'
  kept('splitMode', v.splitMode, splitMode)

  const tf = isObject(v.terrainFollow) ? v.terrainFollow : {}
  const tol = readNumber(tf.tolerance)
  const terrainFollow = {
    enabled: tf.enabled === true,
    tolerance: tol >= 1 ? Math.min(20, tol) : DEFAULT_TERRAIN_FOLLOW.tolerance,
  }
  if (v.terrainFollow != null && !isObject(v.terrainFollow))
    kept('terrainFollow', v.terrainFollow, terrainFollow.enabled)
  kept('terrainFollow.enabled', tf.enabled, terrainFollow.enabled)
  kept('terrainFollow.tolerance', tol, terrainFollow.tolerance)

  // a bateria desse lado, com o tempo útil posto à mão (null segue o equipamento)
  const battery = isObject(v.battery) ? fixFields(v.battery, BATTERY_RULES) : null
  if (!battery) kept('battery', v.battery, null)
  for (const k of battery?.bad ?? []) kept(`battery.${k}`, v.battery[k], null)

  const isLonLat = (q) => isPoint(q) && q.length === 2
  const areaRing = Array.isArray(v.areaRing) && v.areaRing.every(isLonLat) ? v.areaRing : null
  kept('areaRing', v.areaRing, areaRing)
  return {
    memory: {
      drone,
      params: Object.fromEntries(
        KIND_PARAMS.filter((k) => k in params.values).map((k) => [k, params.values[k]]),
      ),
      splitMode,
      ...(v.keptCells === true ? { keptCells: /** @type {true} */ (true) } : {}),
      terrainFollow,
      ...(battery
        ? {
            battery: {
              // a escolha feita noutra aeronave não vale nesta (resolveMissionBattery): dita
              // desta, um tempo útil acertado à mão passava de uma para a outra ao reabrir
              aircraftId: Object.keys(AIRCRAFT).includes(v.battery.aircraftId)
                ? v.battery.aircraftId
                : drone.aircraftId,
              batteryId: battery.values.batteryId?.trim() || null,
              usefulMin: battery.values.usefulMin ?? null,
            },
          }
        : {}),
      areaRing,
    },
    bad,
  }
}

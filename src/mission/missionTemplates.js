/**
 * Modelos de missão (#163): uma configuração com nome (aeronave, sensor e a
 * sua afinação, bateria, parâmetros de voo, divisão, seguimento de terreno e
 * acções de segurança) para repetir noutra área. O que é do local fica de
 * fora: área, zonas, bases, relevo, pontos, nome da missão, ângulo das
 * linhas, direcção das estruturas, rumo fixo, ponto de calibração e alturas de
 * regresso e de descolagem (dependem dos obstáculos e do relevo).
 *
 * Na Face, na Órbita, no Corredor e no Circular (#168) o modelo diz o modo
 * (`mode`) e leva a configuração desse modo (`config`), em vez dos parâmetros
 * da área, da divisão e do seguimento de terreno, que são da Área.
 *
 * Os modelos vivem no browser (TEMPLATES_KEY), à parte do projecto, e
 * passam-se a outro computador num ficheiro JSON. Tudo o que se lê, do
 * browser ou de um ficheiro, passa pela leitura do projecto
 * (normalizeProject) e pelos limites dos campos do painel. Um modelo que
 * esta versão não sabe ler (uma aeronave que não conhece) nunca se troca por
 * outro: recusa-se com a razão, e o gravado fica guardado. Lógica pura.
 */
import {
  AIRCRAFT,
  DEFAULT_CUSTOM_SENSOR,
  PAYLOADS,
  isGeophysical,
  lensOf,
  lidarAcquisition,
} from '../data/drones.js'
import {
  DEFAULT_PARAMS,
  DEFAULT_SPLIT,
  DEFAULT_TERRAIN_FOLLOW,
  PARAM_CHOICES,
  clampParam,
} from './defaults.js'
import { aircraftEquipmentFor } from './equipment.js'
import { PROJECT_VERSION, normalizeProject } from './project.js'
import { normalizeSafety } from './safety.js'
import { DEFAULT_CIRCULAR_CONFIG } from '../utils/circular.js'
import { DEFAULT_CORRIDOR_CONFIG } from '../utils/corridor.js'
import { DEFAULT_FACE_CONFIG } from '../utils/faceMode.js'
import { DEFAULT_ORBIT_CONFIG } from '../utils/orbit.js'
import { AppError, errorInfo } from '../utils/appError.js'
import {
  SPLIT_LIMITS,
  TOLERANCE_LIMITS,
  FOV_LIMITS_DEG,
  MAX_TEMPLATES_BYTES,
  MAX_TEMPLATES,
  MAX_NAME_LENGTH,
} from './limits/params.js'

export { MAX_TEMPLATES_BYTES, MAX_TEMPLATES, MAX_NAME_LENGTH } from './limits/params.js'

export const TEMPLATES_KEY = 'dji-mission-planner:templates'
/** Marcador do ficheiro exportado, e do que fica no browser. */
export const TEMPLATES_KIND = 'dji-mission-planner/templates'
export const TEMPLATES_VERSION = 1
/**
 * A versão de um ficheiro com modelos da Face, da Órbita, do Corredor ou do
 * Circular (#168): a aplicação anterior a eles recusa-o e pede para se
 * actualizar. Só com modelos da Área e da Geofísica, o ficheiro continua na 1.
 */
export const TEMPLATES_VERSION_MODES = 2
const READABLE_VERSIONS = [TEMPLATES_VERSION, TEMPLATES_VERSION_MODES]

/** Os parâmetros de voo que são do local e um modelo nunca leva nem mexe. */
export const SITE_PARAMS = [
  'angle',
  // o rumo fixo vira as oblíquas para a encosta: é uma direcção do local, e
  // o modo sem ela apontava a câmara a um rumo que ninguém escolheu
  'headingMode',
  'headingDeg',
  'magStrikeOn',
  'magStrikeDeg',
  'magCalPlaced',
  'magCalLon',
  'magCalLat',
  'magCalFromPoint',
]

/**
 * As acções de segurança de um modelo. As alturas (SITE_SAFETY) são as que os
 * obstáculos e o relevo do local pedem: não se gravam, e as que um modelo
 * antigo ou um ficheiro tragam ignoram-se.
 */
export const TEMPLATE_SAFETY = ['finishAction', 'exitOnRCLost', 'executeRCLostAction']
export const SITE_SAFETY = ['takeOffSecurityHeightM', 'rthHeightM']

/** Os parâmetros de voo que os dois modos lêem. */
const COMMON_PARAMS = ['altitude', 'speed', 'manualSpacing']

/**
 * Os que só a Área lê: na Geofísica o sensor impõe-nos (sensorParams). Um
 * modelo leva os do seu modo, para não mexer nos do outro, que a sessão
 * também guarda.
 */
export const AREA_PARAMS = [
  ...COMMON_PARAMS,
  'spacingMode',
  'frontOverlap',
  'sideOverlap',
  'bufferPct',
  'triggerMode',
  'intervalMode',
  'manualIntervalM',
  'manualIntervalS',
  'crosshatch',
  'includeNadir',
  'gimbalPitch',
  'overshoot',
  'tieLine',
  'waypointStops',
]

export const GEO_PARAMS = [
  ...COMMON_PARAMS,
  'magCutS',
  'magLineChangeS',
  'magOverheadMin',
  'magGroundMin',
  'magObjective',
  'magMinSourceM',
  'magControlEvery',
  'magCornerControl',
  'magOverlapLines',
  'magReciprocal',
  'magMargin',
  'magMarginM',
  'magCalibration',
  'magCalSideM',
  'magCalHeightM',
]

/**
 * Os parâmetros de voo de um modelo, pelo modo. Um parâmetro novo
 * (DEFAULT_PARAMS) tem de entrar numa destas listas ou em SITE_PARAMS: o
 * teste não passa sem isso.
 */
const paramKeys = (geo) => (geo ? GEO_PARAMS : AREA_PARAMS)

/**
 * O que na divisão é do local: as zonas e a distância a elas (a folga é a do
 * obstáculo que lá está), a folga por voo (o relevo e as bases de lá) e a orientação dos quadrados. `reservePct` e
 * `mosaic` não se escolhem.
 */
export const SITE_SPLIT = [
  'noFlyZones',
  'noFlyMarginM',
  'outsideZones',
  'zoneNumbers',
  'cutZones',
  'slackPct',
  'tileOrientation',
  'tileOrientationAuto',
  'reservePct',
  'mosaic',
]

const SPLIT_MODES = ['none', 'area', 'lines', 'blocks', 'battery', 'tiles']
/** A divisão de um modelo (o resto é SITE_SPLIT); os blocos são só da Geofísica. */
export const AREA_SPLIT = ['mode', 'maxAreaHa', 'maxSide', 'maxSideAuto', 'tileSize']
export const GEO_SPLIT = [...AREA_SPLIT, 'blockShape', 'blockLengthAuto', 'blockLengthM']

/**
 * Os modos com configuração própria (#168): onde está no projecto (`key`), as
 * omissões, o que é do local (`site`) e o que o modelo leva (`keys`). Um campo
 * novo na configuração de um modo tem de entrar numa das duas listas: o teste
 * não passa sem isso.
 */
export const MODE_CONFIGS = {
  face: {
    key: 'faceConfig',
    defaults: DEFAULT_FACE_CONFIG,
    site: ['baseline', 'sideToConfirm', 'side', 'takeoffBaseId'],
    keys: [
      'heightM',
      'standoffM',
      'verticalOverlapPct',
      'horizontalOverlapPct',
      'gimbalPitch',
      'minClearanceM',
      'speedMS',
      'extendEnds',
      'hoverS',
      'capture',
      'multiPitches',
    ],
  },
  orbit: {
    key: 'orbitConfig',
    defaults: DEFAULT_ORBIT_CONFIG,
    site: ['poi', 'poiHeightM', 'takeoffBaseId'],
    keys: [
      'radiusM',
      'levelCount',
      'levelStartM',
      'levelStepM',
      'horizontalOverlapPct',
      'clockwise',
      'speedMS',
      'capture',
      'multiPitches',
      'hoverS',
    ],
  },
  corridor: {
    key: 'corridorConfig',
    defaults: DEFAULT_CORRIDOR_CONFIG,
    site: ['centreline'],
    keys: [
      'bufferM',
      'speedMS',
      'photoMode',
      'simplifyM',
      'waypointStops',
      'ownParams',
      'altitude',
      'frontOverlap',
      'sideOverlap',
      'split',
    ],
  },
  circular: {
    key: 'circularConfig',
    defaults: DEFAULT_CIRCULAR_CONFIG,
    // `enabled`: a missão circular existe neste projecto
    site: ['angleDeg', 'enabled'],
    keys: [
      'radiusM',
      'overlapPct',
      'gimbalPitch',
      'speedMS',
      'ownParams',
      'altitude',
      'frontOverlap',
    ],
  },
}

/**
 * @typedef {object} MissionTemplate
 * @property {string} name
 * @property {string|null} savedAt data ISO em que se gravou
 * @property {{aircraftId: string, payloadId: string, rtk?: boolean, payloadPositionIndex?: number}} drone
 * @property {Record<string, any>|null} tuning a afinação do payload (LiDAR), ou null
 * @property {Record<string, any>|null} custom o sensor próprio, só com «Personalizado»
 * @property {{batteryId: string|null, label: string|null, usefulMin: number|null}} battery
 *   `usefulMin` null: o tempo útil da bateria, tal como estiver na Configuração
 * @property {Record<string, any>} safety só TEMPLATE_SAFETY, sem as alturas
 * @property {'face'|'orbit'|'corridor'|'circular'} [mode] em falta, o modelo é da
 *   Área ou da Geofísica, conforme o sensor
 * @property {Record<string, any>} [config] com `mode`: os `keys` de MODE_CONFIGS
 * @property {Record<string, any>} [params] sem `mode`: AREA_PARAMS ou GEO_PARAMS
 * @property {Record<string, any>} [split] sem `mode`: AREA_SPLIT ou GEO_SPLIT
 * @property {{enabled: boolean, tolerance: number}} [terrainFollow] sem `mode`
 *
 * @typedef {{getItem: (key: string) => (string|null), setItem: (key: string, value: string) => void}} StorageLike
 */

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const own = (o, k) => (typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : null)
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]))
const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v))
/** Os primeiros `max` caracteres, sem partir um par substituto ao meio. */
const cut = (s, max) => [...s].slice(0, max).join('')
/** Texto numa linha, aparado e sem caracteres de controlo; '' se não for texto. */
const text = (v, max) =>
  typeof v === 'string' ? cut(v.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim(), max).trim() : ''

/** O nome de um modelo: aparado, sem quebras de linha e com um máximo. */
export const cleanTemplateName = (v) => text(v, MAX_NAME_LENGTH)

/** O modo de um modelo; entre a Área e a Geofísica, decide o sensor. */
export const templateMode = (tpl) =>
  tpl.mode ?? (isGeophysical(PAYLOADS[tpl.drone.payloadId]) ? 'geo' : 'area')

/** A chave de um modelo: o nome, sem distinguir maiúsculas, em cada modo. */
export const templateKey = (tpl) =>
  `${templateMode(tpl)}:${tpl.name.normalize('NFC').toLowerCase()}`

/** Um nome livre no modo do modelo: «X», «X (2)», «X (3)»… */
function uniquelyNamed(tpl, taken) {
  const keys = new Set(taken.map(templateKey))
  let out = tpl
  for (let i = 2; keys.has(templateKey(out)); i++) {
    const suffix = ` (${i})`
    out = { ...tpl, name: cut(tpl.name, MAX_NAME_LENGTH - suffix.length) + suffix }
  }
  return out
}

/** Os números fora dos limites do painel ficam no limite, e não na omissão. */
const inLimits = (params) =>
  Object.fromEntries(Object.entries(params).map(([k, v]) => [k, clampParam(k, v)]))

/** Os parâmetros lidos de `params`, com os limites e as escolhas do painel. */
function readParams(params, aircraft, geo) {
  const full = { ...DEFAULT_PARAMS, ...params }
  const { min, max } = aircraft.speedRange
  return Object.fromEntries(
    paramKeys(geo).map((k) => {
      if (k === 'speed') return [k, clamp(full.speed, [min, max])]
      const choices = PARAM_CHOICES[k]
      if (choices && !choices.includes(full[k])) return [k, DEFAULT_PARAMS[k]]
      return [k, clampParam(k, full[k])]
    }),
  )
}

/** A divisão, campo a campo: o que não for válido fica na omissão. */
function readSplit(split, geo) {
  const number = (k) =>
    typeof split[k] === 'number' && Number.isFinite(split[k])
      ? clamp(split[k], SPLIT_LIMITS[k])
      : DEFAULT_SPLIT[k]
  const mode = SPLIT_MODES.includes(split.mode) ? split.mode : DEFAULT_SPLIT.mode
  const maxSide = number('maxSide')
  const read = {
    // a divisão em blocos é só da Geofísica (modeMemory.js)
    mode: mode === 'blocks' && !geo ? 'lines' : mode,
    blockShape: split.blockShape === 'square' ? 'square' : 'rect',
    blockLengthAuto: split.blockLengthAuto !== false,
    // sem o campo, a mesma leitura de maxSideFor
    maxSideAuto:
      typeof split.maxSideAuto === 'boolean'
        ? split.maxSideAuto
        : maxSide === DEFAULT_SPLIT.maxSide,
    ...Object.fromEntries(Object.keys(SPLIT_LIMITS).map((k) => [k, number(k)])),
  }
  return pick(read, geo ? GEO_SPLIT : AREA_SPLIT)
}

/** A afinação do payload (a lente, ou o corte do feixe e a aquisição do LiDAR), ou null. */
function readTuning(raw, payload) {
  if (!isObject(raw)) return null
  const lens = lensOf(payload, raw)
  if (lens) return lens === payload.focalLength ? null : { lensMm: lens }
  if (payload.type !== 'lidar') return null
  const out = {}
  const fov = raw.effectiveFov
  if (typeof fov === 'number' && fov > 0 && fov < payload.fov)
    out.effectiveFov = Math.max(FOV_LIMITS_DEG[0], fov)
  const acq = lidarAcquisition(payload, raw)
  if (acq)
    Object.assign(out, pick(acq, ['rateKhz', 'returns', 'scanMode', 'photoSize', 'imuCalibration']))
  return Object.keys(out).length ? out : null
}

/** O sensor próprio: os enums como no projecto, o resto números positivos. */
function readCustom(custom) {
  const out = { ...DEFAULT_CUSTOM_SENSOR }
  for (const k of ['sensorWidth', 'sensorHeight', 'focalLength', 'imageWidth', 'fov'])
    if (typeof custom[k] === 'number' && Number.isFinite(custom[k]) && custom[k] > 0)
      out[k] = custom[k]
  out.fov = Math.min(FOV_LIMITS_DEG[1], out.fov)
  if (custom.mode === 'lidar') out.mode = 'lidar'
  // normalizeProject já os leu (normalizeCustomEnums)
  return {
    ...out,
    ...pick(custom, [
      'droneEnumValue',
      'droneSubEnumValue',
      'payloadEnumValue',
      'payloadSubEnumValue',
      'enumsConfirmed',
    ]),
  }
}

/**
 * A configuração de um modo tal como está em uso: a velocidade já dentro dos
 * limites da aeronave e a altura e as sobreposições que o plano usa (`flight`),
 * mesmo quando são as da Área. No modelo passam a ser do modo.
 * @param {Record<string, any>} config
 * @param {number} speedMS
 * @param {{altitude: number, frontOverlap: number, sideOverlap?: number}} flight
 */
export function configInUse(config, speedMS, { altitude, frontOverlap, sideOverlap }) {
  return {
    ...config,
    speedMS,
    ownParams: true,
    altitude,
    frontOverlap,
    ...(sideOverlap === undefined ? {} : { sideOverlap }),
  }
}

/**
 * A configuração de um modo, pela leitura do projecto. Antes saem os valores
 * do tipo errado, que ficam na omissão (um projecto lê `null` como zero).
 */
function readConfig(mode, raw, aircraft) {
  const { key, defaults, keys } = MODE_CONFIGS[mode]
  const typed = keys.filter((k) => {
    const v = raw[k]
    if (Array.isArray(v)) return defaults[k] === null
    return typeof v === typeof defaults[k] && (typeof v !== 'number' || Number.isFinite(v))
  })
  const project = normalizeProject({ version: PROJECT_VERSION, [key]: pick(raw, typed) })
  const config = pick(/** @type {any} */ (project)[key], keys)
  if (!keys.includes('ownParams')) return config
  // como o plano destes dois modos: a velocidade dentro dos limites da aeronave
  const { min, max } = aircraft.speedRange
  return { ...config, ownParams: true, speedMS: clamp(config.speedMS, [min, max]) }
}

/**
 * Lê um modelo, do browser ou de um ficheiro. Os campos em falta (um modelo
 * de uma versão anterior) ficam nas omissões, como num projecto; os do local
 * que lá venham escritos ignoram-se. Lança um AppError quando não tem nome
 * ou parâmetros, ou quando o modo, a aeronave ou o sensor não existem nesta
 * versão, ou não se voam juntos.
 * @param {any} raw
 * @returns {MissionTemplate}
 */
export function readTemplate(raw) {
  const name = isObject(raw) ? cleanTemplateName(raw.name) : ''
  const mode = isObject(raw) ? (raw.mode ?? null) : null
  if (!name || !isObject(raw.drone)) throw new AppError('templates.invalid', { name: name || '?' })
  if (mode !== null && !own(MODE_CONFIGS, mode))
    throw new AppError('templates.unknown-mode', { name, id: text(mode, 40) || '?' })
  if (!isObject(mode ? raw.config : raw.params)) throw new AppError('templates.invalid', { name })
  const aircraft = own(AIRCRAFT, raw.drone.aircraftId)
  if (!aircraft)
    throw new AppError('templates.unknown-aircraft', {
      name,
      id: text(raw.drone.aircraftId, 40) || '?',
    })
  const payload = own(PAYLOADS, raw.drone.payloadId)
  if (!payload || !aircraft.payloads.includes(payload.id))
    throw new AppError('templates.unknown-sensor', {
      name,
      id: text(raw.drone.payloadId, 40) || '?',
      aircraft: aircraft.id,
    })
  const geo = isGeophysical(payload)
  // os sensores geofísicos só se voam na Geofísica (#135)
  if (mode && geo) throw new AppError('templates.wrong-sensor', { name, id: payload.id })
  const battery = isObject(raw.battery) ? raw.battery : {}
  // a leitura do projecto, sem área: só com a aeronave e o sensor já conferidos
  const n = /** @type {Record<string, any>} */ (
    normalizeProject({
      version: PROJECT_VERSION,
      drone: raw.drone,
      custom: isObject(raw.custom) ? raw.custom : {},
      battery: { batteryId: battery.batteryId, usefulMin: battery.usefulMin },
      params: mode ? {} : inLimits(raw.params),
      terrainFollow: isObject(raw.terrainFollow) ? raw.terrainFollow : DEFAULT_TERRAIN_FOLLOW,
      safety: raw.safety,
    })
  )
  const common = {
    name,
    savedAt:
      typeof raw.savedAt === 'string' && !Number.isNaN(Date.parse(raw.savedAt))
        ? new Date(raw.savedAt).toISOString()
        : null,
    drone: n.drone,
    tuning: readTuning(raw.tuning, payload),
    custom: aircraft.id === 'CUSTOM' || payload.id === 'CUSTOM' ? readCustom(n.custom) : null,
    battery: {
      batteryId: n.battery.batteryId,
      label: text(battery.label, 80) || null,
      usefulMin: n.battery.usefulMin,
    },
    safety: pick(normalizeSafety(n.safety), TEMPLATE_SAFETY),
  }
  if (mode) return { ...common, mode, config: readConfig(mode, raw.config, aircraft) }
  const tolerance = n.terrainFollow.tolerance
  return {
    ...common,
    params: readParams(n.params, aircraft, geo),
    split: readSplit(isObject(raw.split) ? raw.split : {}, geo),
    terrainFollow: {
      enabled: n.terrainFollow.enabled === true,
      tolerance:
        typeof tolerance === 'number' && Number.isFinite(tolerance)
          ? clamp(tolerance, TOLERANCE_LIMITS)
          : DEFAULT_TERRAIN_FOLLOW.tolerance,
    },
  }
}

/**
 * O modelo da configuração corrente, com o nome dado.
 * @param {string} name
 * @param {object} now
 * @param {any} now.drone
 * @param {any} now.custom
 * @param {Record<string, any>} now.payloadTuning
 * @param {{id: string, label: string}} now.battery a bateria em uso
 * @param {number|null} now.usefulMin o tempo útil acertado à mão, ou null
 * @param {any} now.safety
 * @param {string} [now.mode] um dos modos de MODE_CONFIGS, com o seu `config`
 * @param {Record<string, any>} [now.config]
 * @param {Record<string, any>} [now.params] na Área e na Geofísica
 * @param {Record<string, any>} [now.split]
 * @param {any} [now.terrainFollow]
 * @param {Date} [date]
 * @returns {MissionTemplate}
 */
export function captureTemplate(name, now, date = new Date()) {
  return readTemplate({
    ...now,
    name,
    savedAt: date.toISOString(),
    tuning: now.payloadTuning[now.drone.payloadId],
    battery: { batteryId: now.battery.id, label: now.battery.label, usefulMin: now.usefulMin },
  })
}

/**
 * A bateria de um modelo no equipamento deste browser: a do mesmo nome (o id
 * «bateria-2» é outra bateria noutro computador). Sem ela, a de omissão da
 * aeronave com o tempo útil dela, e `missing`, a que falta.
 * @param {MissionTemplate} tpl
 * @param {any} equipment
 */
function resolveBattery(tpl, equipment) {
  const { aircraftId } = tpl.drone
  const { batteryId, label, usefulMin } = tpl.battery
  const { batteries } = aircraftEquipmentFor(equipment, aircraftId)
  const found =
    label == null
      ? batteries.find((b) => b.id === batteryId)
      : (batteries.find((b) => b.id === batteryId && b.label === label) ??
        batteries.find((b) => b.label === label))
  if (!found) {
    const missing =
      batteryId || label ? { id: batteryId ?? label, label: label ?? batteryId } : null
    // o tempo útil era o da bateria que falta: não passa para outra
    return {
      choice: { aircraftId, batteryId: null, usefulMin: missing ? null : usefulMin },
      missing,
    }
  }
  return {
    choice: {
      aircraftId,
      batteryId: found.id,
      usefulMin: usefulMin === found.usefulMin ? null : usefulMin,
    },
    missing: null,
  }
}

/**
 * O estado a que um modelo leva a missão corrente: só muda o que o modelo
 * tem, e o que é do local fica como está. O de um modo de MODE_CONFIGS só
 * devolve a configuração dele: os parâmetros da Área não mudam.
 * @param {MissionTemplate} tpl
 * @param {{custom: any, payloadTuning: Record<string, any>, safety: any,
 *   params?: Record<string, any>, split?: Record<string, any>, config?: Record<string, any>}} now
 * @param {any} equipment
 */
export function applyTemplate(tpl, now, equipment) {
  const { payloadId } = tpl.drone
  const { [payloadId]: _own, ...otherTuning } = now.payloadTuning
  const { choice, missing } = resolveBattery(tpl, equipment)
  return {
    drone: { ...tpl.drone },
    custom: tpl.custom ? { ...tpl.custom } : now.custom,
    payloadTuning: tpl.tuning ? { ...otherTuning, [payloadId]: { ...tpl.tuning } } : otherTuning,
    battery: choice,
    safety: { ...now.safety, ...pick(tpl.safety, TEMPLATE_SAFETY) },
    ...(tpl.mode
      ? { config: { ...now.config, ...tpl.config } }
      : {
          params: { ...now.params, ...tpl.params },
          // uma divisão escolhida agora usa os blocos de agora (project.js)
          split: { ...now.split, ...tpl.split },
          terrainFollow: { ...tpl.terrainFollow },
        }),
    // a bateria do modelo que não existe na Configuração deste browser
    missingBattery: missing,
  }
}

/* ------------------------------------------------------------------ */
/* Ficheiro                                                            */
/* ------------------------------------------------------------------ */

/** Texto JSON com os modelos dados, para um ficheiro. */
export function templatesToJson(templates) {
  const version = templates.some((tpl) => tpl.mode) ? TEMPLATES_VERSION_MODES : TEMPLATES_VERSION
  return JSON.stringify({ kind: TEMPLATES_KIND, version, templates }, null, 2)
}

/** Um ficheiro acima do limite não chega a ler-se. */
export function checkTemplatesSize(bytes) {
  if (bytes > MAX_TEMPLATES_BYTES)
    throw new AppError('templates.too-big', { max: MAX_TEMPLATES_BYTES / 1024 / 1024 })
}

/** Lê cada modelo de uma lista: os válidos, e a razão e o original dos outros. */
function readAll(list) {
  /** @type {MissionTemplate[]} */
  const templates = []
  const rejected = []
  for (const raw of list) {
    try {
      // dois com o mesmo nome no mesmo modo: ficam os dois
      templates.push(uniquelyNamed(readTemplate(raw), templates))
    } catch (err) {
      rejected.push({ raw, error: errorInfo(err) })
    }
  }
  return { templates, rejected }
}

/**
 * Lê um ficheiro de modelos. Lança um AppError quando não é um (não é JSON,
 * é um projecto, é de uma versão mais recente, é grande demais) ou quando
 * nenhum dos modelos se lê; senão os válidos, e em `rejected` os outros.
 * @param {string} content
 */
export function templatesFromJson(content) {
  checkTemplatesSize(content.length)
  let data
  try {
    data = JSON.parse(content)
  } catch {
    throw new AppError('templates.not-json', {})
  }
  if (!isObject(data) || data.kind !== TEMPLATES_KIND || !Array.isArray(data.templates))
    throw new AppError('templates.wrong-kind', {})
  if (!READABLE_VERSIONS.includes(data.version)) throw new AppError('templates.newer', {})
  if (data.templates.length === 0) throw new AppError('templates.empty', {})
  if (data.templates.length > MAX_TEMPLATES)
    throw new AppError('templates.too-many', { max: MAX_TEMPLATES })
  const { templates, rejected } = readAll(data.templates)
  if (templates.length === 0) {
    const { code, params } = rejected[0].error
    throw new AppError(/** @type {string} */ (code), params)
  }
  return { templates, rejected }
}

/* ------------------------------------------------------------------ */
/* Browser                                                             */
/* ------------------------------------------------------------------ */

/**
 * Os modelos gravados no browser. `unread`: os que esta versão não lê, tal
 * como estão, para uma gravação não os perder; `rejected`, a razão de cada
 * um; `corrupt`, o texto que não é de modelos (fica numa cópia ao gravar).
 * Nunca lança.
 * @param {StorageLike|null|undefined} storage
 */
export function loadTemplates(storage) {
  /** @type {{templates: MissionTemplate[], unread: any[], rejected: any[], corrupt: string|null}} */
  const none = { templates: [], unread: [], rejected: [], corrupt: null }
  let stored = null
  try {
    stored = storage?.getItem(TEMPLATES_KEY) ?? null
  } catch {
    return none
  }
  if (!stored) return none
  try {
    const data = JSON.parse(stored)
    if (data.kind !== TEMPLATES_KIND || !READABLE_VERSIONS.includes(data.version))
      return { ...none, corrupt: stored }
    const { templates, rejected } = readAll(data.templates)
    return {
      templates,
      unread: rejected.map((r) => r.raw),
      rejected: rejected.map((r) => r.error),
      corrupt: null,
    }
  } catch {
    return { ...none, corrupt: stored }
  }
}

/**
 * Relê o que está gravado (outro separador pode ter gravado entretanto),
 * muda-o com `change` e grava. Lança um AppError se o browser recusar: nada
 * fica gravado, nem se diz que ficou.
 * @param {StorageLike|null|undefined} storage
 * @param {(templates: MissionTemplate[]) => MissionTemplate[]} change
 */
function update(storage, change) {
  const { templates, unread, corrupt } = loadTemplates(storage)
  const next = change(templates)
  if (next.length > MAX_TEMPLATES) throw new AppError('templates.too-many', { max: MAX_TEMPLATES })
  try {
    if (!storage) throw new Error('storage')
    // o que lá estava e não se leu fica numa cópia antes de se escrever por cima
    if (corrupt) storage.setItem(`${TEMPLATES_KEY}:recusado:${Date.now()}`, corrupt)
    storage.setItem(
      TEMPLATES_KEY,
      JSON.stringify({
        kind: TEMPLATES_KIND,
        // sempre a 1: uma versão anterior da aplicação mostra os que lê e
        // guarda os outros tal como estão; a 2 dava-lhe tudo por ilegível
        version: TEMPLATES_VERSION,
        templates: [...next, ...unread],
      }),
    )
  } catch {
    throw new AppError('templates.not-saved', {})
  }
  return loadTemplates(storage)
}

/** Junta `added` a `list`: por cima dos do mesmo nome, ou com um nome novo. */
function merge(list, added, replace) {
  const out = [...list]
  for (const tpl of added) {
    const at = out.findIndex((x) => templateKey(x) === templateKey(tpl))
    if (at < 0) out.push(tpl)
    else if (replace) out[at] = tpl
    else out.push(uniquelyNamed(tpl, out))
  }
  return out
}

const content = (tpl) => JSON.stringify({ ...tpl, name: '', savedAt: null })

/** Os de `added` que têm em `list` um do mesmo nome e outro conteúdo. */
export function templateConflicts(list, added) {
  return added.filter((tpl) =>
    list.some((x) => templateKey(x) === templateKey(tpl) && content(x) !== content(tpl)),
  )
}

/**
 * Grava modelos no browser. Sem `onConflict`, e havendo um do mesmo nome com
 * outro conteúdo, não grava nada e devolve-os em `conflicts`, para se
 * perguntar; um igual a um que lá está não se repete. `saved`: os que se
 * juntaram ou substituíram.
 * @param {StorageLike|null|undefined} storage
 * @param {MissionTemplate[]} added
 * @param {'replace'|'both'|null} [onConflict]
 */
export function saveTemplates(storage, added, onConflict = null) {
  const now = loadTemplates(storage)
  const conflicts = templateConflicts(now.templates, added)
  if (conflicts.length && !onConflict) return { ...now, conflicts, saved: [] }
  const same = (list, tpl) =>
    list.some((x) => templateKey(x) === templateKey(tpl) && content(x) === content(tpl))
  /** @type {MissionTemplate[]} */
  let saved = []
  const next = update(storage, (list) => {
    saved = added.filter((tpl) => !same(list, tpl))
    return merge(list, saved, onConflict === 'replace')
  })
  return { ...next, conflicts: [], saved }
}

/** Apaga um modelo (pela chave, templateKey) do browser. */
export function deleteTemplate(storage, key) {
  return update(storage, (list) => list.filter((x) => templateKey(x) !== key))
}

/** O nome proposto para um modelo novo: o que se deu, ou livre com «(2)». */
export const freeTemplateName = (tpl, list) => uniquelyNamed(tpl, list).name

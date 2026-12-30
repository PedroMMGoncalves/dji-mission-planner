/**
 * Os valores que cada campo de `split`, `battery`, `params`, `terrainFollow`,
 * `anchor` e dos pontos de inspecção aceita num ficheiro de projecto, os mesmos do esquema publicado
 * (public/schema/project-v3.schema.json; tests/unit/migracao-projecto.test.mjs
 * compara-os campo a campo). Um valor inválido passa à omissão e fica na lista
 * do que se corrigiu. Lógica pura.
 */
import { DEFAULT_PARAMS, DEFAULT_SPLIT, DEFAULT_TERRAIN_FOLLOW, PARAM_CHOICES } from './defaults.js'
import { validZoneNumbers } from './zoneNumbers.js'
import { MAX_SLACK_PCT } from './batteryBlocks.js'
import { EQUIPMENT_LIMITS } from './equipment.js'
import { MAX_CELLS } from './limits/division.js'
import { FOV_LIMITS_DEG, PARAM_LIMITS, SPLIT_LIMITS, TOLERANCE_LIMITS } from './limits/params.js'
import { FIXED_LABEL_CHARS, PROJECT_ANCHOR_SIDE_M } from './limits/projectFile.js'
import { DEFAULT_CUSTOM_SENSOR } from '../data/drones.js'

/** O maior «Lado máx. (VLOS)» que o painel aceita (m): acima dele, só um ficheiro mexido à mão. */
export const MAX_SIDE_M = 5000
/** A maior margem às zonas a não sobrevoar (m), a de noFlyMarginM. */
const MAX_NO_FLY_MARGIN_M = 500

export function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

/** [lon, lat] (ou [lon, lat, h]) em graus do mundo. */
export function isPoint(v) {
  return (
    Array.isArray(v) &&
    (v.length === 2 || v.length === 3) &&
    v.every((c) => typeof c === 'number' && Number.isFinite(c)) &&
    Math.abs(v[0]) <= 180 &&
    Math.abs(v[1]) <= 90
  )
}

/** Anel com pelo menos 3 vértices, todos pontos válidos. */
export function validRing(r) {
  return Array.isArray(r) && r.length >= 3 && r.every(isPoint)
}

/** Uma zona cortada pelo contorno (cutZones.js). */
const validCut = (c) =>
  isObject(c) &&
  Array.isArray(c.zones) &&
  c.zones.length > 0 &&
  c.zones.every((n) => Number.isInteger(n) && n >= 1) &&
  (c.ring === null || validRing(c.ring))

/** Um troço de linha com duas pontas em graus. */
const validLine = (l) => Array.isArray(l) && l.length === 2 && l.every(isPoint)
const isCount = (v, max) => v === undefined || (Number.isInteger(v) && v >= 0 && v <= max)
const isAmount = (v) => v === undefined || (Number.isFinite(v) && v >= 0)
/** Um voo feito fixo (fixedFlights.js). */
const validFixedFlight = (f) => {
  if (!isObject(f) || !Number.isInteger(f.n) || f.n < 1) return false
  if (typeof f.label !== 'string' || !f.label || f.label.length > FIXED_LABEL_CHARS) return false
  if (f.base !== null && typeof f.base !== 'string') return false
  if (f.calibrationOnly !== undefined) return f.calibrationOnly === true
  if (!Array.isArray(f.lines) || !f.lines.length || !f.lines.every(validLine)) return false
  const n = f.lines.length
  const head = (f.figure ?? 0) + (f.back ?? 0)
  return (
    isCount(f.figure, n) &&
    isCount(f.back, n) &&
    (f.controlFrom == null || isCount(f.controlFrom, n)) &&
    head < (f.controlFrom ?? n) &&
    isAmount(f.overshootM) &&
    isAmount(f.areaHa) &&
    (f.ties === undefined || (Array.isArray(f.ties) && f.ties.every(validLine)))
  )
}
/** Os voos fixos inteiros, ou nenhum: meia grelha punha linhas fora do sítio. */
const validFixed = (v) =>
  isObject(v) &&
  isObject(v.frame) &&
  isPoint(v.frame.pivot) &&
  ['yRef', 'midLat', 'xRef'].every((k) => Number.isFinite(v.frame[k])) &&
  Number.isFinite(v.frame.latStep) &&
  v.frame.latStep > 0 &&
  (v.frame.cuts === undefined || (Array.isArray(v.frame.cuts) && v.frame.cuts.every(isPoint))) &&
  isObject(v.mission) &&
  Array.isArray(v.flights) &&
  v.flights.length > 0 &&
  v.flights.every(validFixedFlight) &&
  new Set(v.flights.map((f) => f.n)).size === v.flights.length

/**
 * `fix`: em vez da omissão; undefined, a omissão.
 * @typedef {{ok: (v: any) => boolean, fix?: (v: any) => any}} Rule
 */

/** @returns {Rule} */
const within = (min, max = Infinity) => ({
  ok: (v) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max,
})
/**
 * Os limites do campo do painel: um número fora deles fica no mais próximo. Zero ou menos
 * onde só cabe um número positivo não é um valor por excesso, é um erro: fica a omissão (uma
 * altitude de -10 m não passa a 5 m do chão).
 * @param {number[]} limits
 * @returns {Rule}
 */
const field = ([min, max]) => ({
  ...within(min, max),
  fix: (v) =>
    typeof v === 'number' && !Number.isNaN(v) && (min <= 0 || v > 0)
      ? Math.min(max, Math.max(min, v))
      : undefined,
})
const POSITIVE = { ok: (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 }
const BOOL = { ok: (v) => typeof v === 'boolean' }
/** @returns {Rule} */
const oneOf = (list) => ({ ok: (v) => list.includes(v) })
const PCT = within(0, 100)
const DEGREES = within(0, 360)
const isIndex = (v) => Number.isInteger(v) && v >= 0

/** Os números de `params`: os limites dos campos (PARAM_LIMITS), e o que não é um campo. */
const PARAM_NUMBERS = {
  ...Object.fromEntries(Object.entries(PARAM_LIMITS).map(([k, limits]) => [k, field(limits)])),
  // o tecto é o da aeronave (correctSpeed, projectMigration.js)
  speed: POSITIVE,
  // 360 é 0
  angle: DEGREES,
  headingDeg: DEGREES,
  magStrikeDeg: within(0, 180),
  magCalLon: within(-180, 180),
  magCalLat: within(-90, 90),
}

/** @type {Record<string, Rule>} */
export const PARAM_RULES = Object.fromEntries(
  Object.entries(DEFAULT_PARAMS).map(([k, def]) => [
    k,
    typeof def === 'boolean'
      ? BOOL
      : (PARAM_NUMBERS[k] ?? (PARAM_CHOICES[k] ? oneOf(PARAM_CHOICES[k]) : within(0))),
  ]),
)

/** @type {Record<string, Rule>} */
export const SPLIT_RULES = {
  mode: oneOf(['none', 'area', 'lines', 'blocks', 'battery', 'tiles']),
  blockShape: oneOf(['rect', 'square']),
  blockLengthAuto: BOOL,
  blockLengthM: field(SPLIT_LIMITS.blockLengthM),
  maxAreaHa: field(SPLIT_LIMITS.maxAreaHa),
  reservePct: PCT,
  // sem `fix`: o máximo do campo levava os blocos para fora da vista
  maxSide: within(SPLIT_LIMITS.maxSide[0], MAX_SIDE_M),
  maxSideAuto: BOOL,
  // acima do máximo, o máximo: a omissão encurtava a folga e a distância às
  // zonas a não sobrevoar que o ficheiro pedia
  slackPct: { ...within(0, MAX_SLACK_PCT), fix: (v) => (v > MAX_SLACK_PCT ? MAX_SLACK_PCT : 0) },
  noFlyMarginM: {
    ...within(1, MAX_NO_FLY_MARGIN_M),
    fix: (v) =>
      typeof v === 'number' && v > MAX_NO_FLY_MARGIN_M
        ? MAX_NO_FLY_MARGIN_M
        : DEFAULT_SPLIT.noFlyMarginM,
  },
  // as marcas que se lêem ficam: sem elas voava-se por cima das zonas
  noFlyZones: {
    ok: (v) => Array.isArray(v) && v.every(isIndex),
    fix: (v) => (Array.isArray(v) ? v.filter(isIndex) : []),
  },
  // uma que não se lê recusa o ficheiro (validGeometry, projectMigration.js)
  outsideZones: { ok: (v) => Array.isArray(v) && v.every(validRing) },
  zoneNumbers: { ok: (v) => v === null || validZoneNumbers(v), fix: () => null },
  // uma forma que não se lê fica por saber: a aplicação avisa
  cutZones: {
    ok: (v) => Array.isArray(v) && v.every(validCut),
    fix: (v) =>
      Array.isArray(v)
        ? v
            .filter((c) => validCut({ ...c, ring: null }))
            .map((c) => (validCut(c) ? c : { ...c, ring: null }))
        : undefined,
  },
  // sem eles, a área divide-se inteira, e o registo de voos diz o que se voou
  fixedFlights: { ok: validFixed, fix: () => undefined },
  // o magnetómetro nas células em que uma versão anterior voou (settleDivision)
  keptCells: { ok: (v) => v === true, fix: () => undefined },
  tileSize: field(SPLIT_LIMITS.tileSize),
  tileOrientation: DEGREES,
  tileOrientationAuto: BOOL,
}

const { min: USEFUL_MIN, max: USEFUL_MAX } = EQUIPMENT_LIMITS.usefulMin
/** O tempo útil null segue a bateria do equipamento, e é a omissão. */
export const BATTERY_RULES = {
  batteryId: {
    ok: (v) => v === null || typeof v === 'string',
    fix: () => null,
  },
  usefulMin: { ok: (v) => v === null || within(USEFUL_MIN, USEFUL_MAX).ok(v), fix: () => null },
}

export const TERRAIN_RULES = { enabled: BOOL, tolerance: field(TOLERANCE_LIMITS) }

/** Colunas e linhas da grelha da âncora: juntas também não passam das células de uma divisão. */
const GRID_COUNT = { ok: (v) => Number.isInteger(v) && v >= 1 && v <= MAX_CELLS }
const SIDE = {
  ok: (v) => POSITIVE.ok(v) && v <= PROJECT_ANCHOR_SIDE_M,
  fix: (v) => (POSITIVE.ok(v) ? PROJECT_ANCHOR_SIDE_M : undefined),
}
/** @type {Record<string, Rule>} */
export const ANCHOR_RULES = {
  center: { ok: (v) => v === null || isPoint(v), fix: () => null },
  length: SIDE,
  width: SIDE,
  // lê-se módulo 360 (normalizeAnchor)
  orientation: within(-Infinity),
  shape: oneOf(['rect', 'square']),
  cols: GRID_COUNT,
  rows: GRID_COUNT,
}

const orNull = (rule) => ({ ok: (v) => v === null || rule.ok(v) })
/** Os campos de um ponto de inspecção que vão para o voo, além das coordenadas. */
export const INSPECT_RULES = {
  heightM: within(-Infinity),
  heading: orNull(within(-180, 360)),
  // o gimbal da P1 desce até −120°; acima do que alcança, o preflight avisa
  gimbalPitch: orNull(within(-120, 90)),
  photo: BOOL,
  hoverS: orNull(within(0)),
}
/** Os valores com que um ponto sem eles se voa (utils/inspect.js). */
export const INSPECT_DEFAULTS = {
  heightM: 30,
  heading: null,
  gimbalPitch: null,
  photo: true,
  hoverS: null,
}

const ENUM = orNull({ ok: isIndex })
/** O sensor próprio (`custom`); um enum que não se lê fica por declarar. */
export const CUSTOM_RULES = {
  mode: oneOf(['camera', 'lidar']),
  sensorWidth: POSITIVE,
  sensorHeight: POSITIVE,
  focalLength: POSITIVE,
  imageWidth: POSITIVE,
  // acima do máximo, o máximo do painel, como num modelo de missão
  fov: {
    ok: (v) => POSITIVE.ok(v) && v <= 180,
    fix: (v) => (POSITIVE.ok(v) ? FOV_LIMITS_DEG[1] : DEFAULT_CUSTOM_SENSOR.fov),
  },
  droneEnumValue: ENUM,
  droneSubEnumValue: ENUM,
  payloadEnumValue: ENUM,
  payloadSubEnumValue: ENUM,
  enumsConfirmed: BOOL,
}
/** A afinação de um payload (`payloadTuning`); os modos que o LiDAR tem são os do catálogo. */
export const TUNING_RULES = {
  // a lente da P1 (PAYLOADS.P1.lenses)
  lensMm: oneOf([24, 35, 50]),
  effectiveFov: { ok: (v) => POSITIVE.ok(v) && v <= 180 },
  rateKhz: POSITIVE,
  returns: { ok: (v) => Number.isInteger(v) && v >= 1 },
  scanMode: oneOf(['linear', 'star', 'nonRepetitive']),
  photoSize: oneOf(['25mp', '100mp']),
  imuCalibration: BOOL,
}

/**
 * Um número escrito em texto («24») lido como número; o resto como veio.
 * @param {any} v
 */
export function readNumber(v) {
  if (typeof v !== 'string' || !v.trim()) return v
  const n = Number(v)
  return Number.isFinite(n) ? n : v
}

/**
 * Os campos conhecidos de `raw`, cada um válido ou na omissão.
 * @param {any} raw
 * @param {Record<string, Rule>} rules
 * @param {Record<string, any>} [defaults] um campo inválido sem omissão sai
 * @returns {{values: Record<string, any>, bad: string[]}} `bad`: os que eram inválidos
 */
export function fixFields(raw, rules, defaults = {}) {
  /** @type {Record<string, any>} */
  const values = {}
  const bad = []
  for (const [k, { ok, fix }] of Object.entries(rules)) {
    const v = raw?.[k]
    if (v === undefined) continue
    if (ok(v)) {
      values[k] = v
      continue
    }
    bad.push(k)
    const to = fix?.(v)
    if (to !== undefined) values[k] = to
    else if (k in defaults) values[k] = defaults[k]
  }
  return { values, bad }
}

/**
 * Parâmetros de voo lidos de um ficheiro: só as chaves que existem na omissão,
 * com valores que o esquema aceita; o resto fica de fora.
 */
export const normalizeParams = (params) =>
  isObject(params) ? fixFields(params, PARAM_RULES).values : {}

/** As omissões de cada parte corrigida. */
export const FIELD_DEFAULTS = {
  params: DEFAULT_PARAMS,
  split: DEFAULT_SPLIT,
  terrainFollow: DEFAULT_TERRAIN_FOLLOW,
}

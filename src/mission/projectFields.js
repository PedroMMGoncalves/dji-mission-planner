/**
 * Os valores que cada campo de `split`, `battery`, `params` e `terrainFollow`
 * aceita num ficheiro de projecto, os mesmos do esquema publicado
 * (public/schema/project-v2.schema.json; tests/unit/migracao-projecto.test.mjs
 * compara-os campo a campo). Um valor inválido passa à omissão e fica na lista
 * do que se corrigiu. Lógica pura.
 */
import { DEFAULT_PARAMS, DEFAULT_SPLIT, DEFAULT_TERRAIN_FOLLOW, PARAM_CHOICES } from './defaults.js'
import { MAX_SLACK_PCT } from './batteryBlocks.js'
import { EQUIPMENT_LIMITS } from './equipment.js'

/** O maior «Lado máx. (VLOS)» que o painel aceita (m): acima dele, só um ficheiro mexido à mão. */
export const MAX_SIDE_M = 5000
/** A maior margem às zonas a não sobrevoar (m), a de noFlyMarginM. */
const MAX_NO_FLY_MARGIN_M = 500

export function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

/** [lon, lat] (ou [lon, lat, h]) com números finitos. */
export function isPoint(v) {
  return (
    Array.isArray(v) &&
    (v.length === 2 || v.length === 3) &&
    v.every((c) => typeof c === 'number' && Number.isFinite(c))
  )
}

/** Anel com pelo menos 3 vértices, todos pontos válidos. */
export function validRing(r) {
  return Array.isArray(r) && r.length >= 3 && r.every(isPoint)
}

/** @typedef {{ok: (v: any) => boolean, fix?: (v: any) => any}} Rule `fix`: em vez da omissão */

/** @returns {Rule} */
const within = (min, max = Infinity) => ({
  ok: (v) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max,
})
const POSITIVE = { ok: (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 }
const BOOL = { ok: (v) => typeof v === 'boolean' }
/** @returns {Rule} */
const oneOf = (list) => ({ ok: (v) => list.includes(v) })
const PCT = within(0, 100)
const DEGREES = within(0, 360)
const isIndex = (v) => Number.isInteger(v) && v >= 0

/** Os números de `params` que não são só «zero ou mais». */
const PARAM_NUMBERS = {
  altitude: POSITIVE,
  speed: POSITIVE,
  frontOverlap: PCT,
  sideOverlap: PCT,
  angle: DEGREES,
  bufferPct: within(-50, 100),
  manualSpacing: POSITIVE,
  manualIntervalM: POSITIVE,
  manualIntervalS: POSITIVE,
  gimbalPitch: within(-90, 0),
  headingDeg: DEGREES,
  magStrikeDeg: within(0, 180),
  magCalLon: within(-Infinity),
  magCalLat: within(-Infinity),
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
  blockLengthM: POSITIVE,
  maxAreaHa: POSITIVE,
  reservePct: PCT,
  maxSide: { ok: (v) => POSITIVE.ok(v) && v <= MAX_SIDE_M },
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
  tileSize: POSITIVE,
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

export const TERRAIN_RULES = { enabled: BOOL, tolerance: within(0) }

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
    if (fix) values[k] = fix(v)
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

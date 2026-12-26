/**
 * A única camada que conhece os formatos de projecto anteriores ao de agora:
 * migrateProject recebe o ficheiro lido (JSON) e devolve-o no formato actual,
 * uma só vez, ao abrir. O painel e o motor sem interface passam os dois por
 * aqui, em normalizeProject (project.js); o resto do código só conhece o
 * formato de agora. Lógica pura.
 *
 * Os formatos, do mais antigo para o de agora (`from.format`):
 * - 1: `droneId`, ou a duração da bateria em `split.batteryMin`;
 * - 2: sem `battery`: a duração nominal em `batteryByCombo` e a reserva em
 *   `split.reservePct`;
 * - 3: a base única (`basePoint`), outra geração da divisão (`split.mosaic`), ou
 *   escolhas de blocos gravadas só com o número, sem a sua divisão;
 * - 4: o de agora.
 * Cada passo leva um formato ao seguinte e corre só se o ficheiro precisar dele.
 *
 * A divisão antiga não se refaz: o projecto abre com a de agora, e as células
 * desligadas e as bases à mão que vinham sem a sua divisão saem. Fica uma nota
 * (`divisionNote`), gravada com o projecto até o operador a dispensar.
 *
 * Os valores inválidos (projectFields.js) corrigem-se antes dos passos, e
 * dizem-se em `corrected`. Migrar o resultado outra vez dá o mesmo ficheiro.
 */
import { KIND_PARAMS } from './modeMemory.js'
import { hasLayout, layoutToSave } from './splitChoices.js'
import {
  AIRCRAFT,
  DEFAULT_SELECTION,
  PAYLOADS,
  batteryMinFor,
  isGeophysical,
  migrateDroneSelection,
} from '../data/drones.js'
import { cellLayoutOf } from './areaPipeline/division.js'
import { legacyBases, normalizeBases, normalizeBlockBase } from './bases.js'
import { DEFAULT_ANCHOR } from './defaults.js'
import { EQUIPMENT_LIMITS, legacyUsefulMin } from './equipment.js'
import {
  BATTERY_RULES,
  FIELD_DEFAULTS,
  PARAM_RULES,
  SPLIT_RULES,
  TERRAIN_RULES,
  fixFields,
  isObject,
  isPoint,
  normalizeParams,
  validRing,
} from './projectFields.js'
import { anchorArea } from '../utils/geo.js'

export const PROJECT_VERSION = 2
/** O formato de agora (`from.format`). */
export const PROJECT_FORMAT = 4
/**
 * Geração da divisão em células que o ficheiro grava (`split.mosaic`): 3 =
 * quadrados na «Quadrícula» (squareMosaic.js) e, na «Bateria», blocos
 * rectangulares quando dão menos voos (batteryBlocks.js, #174). Um ficheiro com
 * outra abre com esta.
 */
export const MOSAIC_VERSION = 3

/** Os estados de `divisionNote`: escolhas que saíram, ou só a divisão que é outra. */
export const DIVISION_NOTES = ['dropped', 'redone']

/**
 * @typedef {object} CorrectedField
 * @property {string} field o caminho no ficheiro, «split.tileSize»
 * @property {any} from o valor que lá estava
 * @property {any} to o que ficou (null: o do equipamento)
 */
/**
 * @typedef {object} ProjectSource
 * @property {1|2} version o campo `version` do ficheiro
 * @property {string|null} appVersion a aplicação que o gravou (null até à 1.4.2)
 * @property {number} format o formato em que vinha, de 1 a PROJECT_FORMAT
 */

/**
 * O projecto lido, no formato de agora; null se não for um projecto.
 * Geometria validada à entrada (M3-C5): um anel, um buraco ou uma célula com
 * coordenadas que não são números deixavam a página em branco — e, vindos do
 * localStorage, em todos os arranques. Um ficheiro assim recusa-se inteiro.
 * @param {any} p
 * @returns {{project: any, from: ProjectSource, corrected: CorrectedField[]}|null}
 */
export function migrateProject(p) {
  if (!isObject(p) || (p.version !== 1 && p.version !== 2) || !validGeometry(p)) return null
  const { project: valid, bad } = correctValues(p)
  let project = valid
  let format = PROJECT_FORMAT
  for (const step of STEPS) {
    if (!step.applies(project)) continue
    format = Math.min(format, step.from)
    project = step.run(project)
  }
  project = {
    ...project,
    version: PROJECT_VERSION,
    bases: project.bases ?? [],
    // a reserva já está no tempo útil
    split: { ...project.split, reservePct: 0, mosaic: MOSAIC_VERSION },
  }
  const at = (o, path) => path.split('.').reduce((v, k) => v?.[k], o) ?? null
  return {
    project,
    from: {
      version: p.version,
      appVersion:
        typeof p.appVersion === 'string' && /^\d+\.\d+\.\d+/.test(p.appVersion)
          ? p.appVersion
          : null,
      format,
    },
    corrected: bad.map((field) => ({ field, from: at(p, field), to: at(project, field) })),
  }
}

/**
 * O que a migração tem a dizer, para quem não tem painel: os mesmos avisos.
 * @param {any} n projecto normalizado (normalizeProject)
 * @returns {Array<{code: string, fields?: CorrectedField[]}>}
 */
export function migrationWarnings(n) {
  const corrected = n?.migration?.corrected ?? []
  return [
    ...(n?.divisionNote ? [{ code: `division-${n.divisionNote}` }] : []),
    ...(n?.confirmChoices ? [{ code: 'choices-unconfirmed' }] : []),
    ...(corrected.length ? [{ code: 'values-corrected', fields: corrected }] : []),
  ]
}

function validGeometry(p) {
  if (p.ring != null && !validRing(p.ring)) return false
  return [p.holes, p.cells].every((l) => !Array.isArray(l) || l.every(validRing))
}

/* ------------------------------ valores -------------------------------- */

/** `split.batteryMin` só existe no formato 1, que o gasta. */
const READ_SPLIT = {
  ...SPLIT_RULES,
  batteryMin: { ok: (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 },
}
/**
 * A orientação e a reserva inválidas saem, e os passos dão-lhes a omissão do
 * formato em que o ficheiro vem.
 */
const {
  reservePct: _reserve,
  tileOrientationAuto: _orientation,
  ...SPLIT_DEFAULTS
} = FIELD_DEFAULTS.split

/** O projecto com os valores dos seus campos válidos, e os que não o eram. */
function correctValues(p) {
  const project = { ...p }
  const bad = []
  const part = (name, rules, defaults) => {
    if (p[name] == null) {
      delete project[name]
      return
    }
    if (!isObject(p[name])) {
      bad.push(name)
      delete project[name]
      return
    }
    const fixed = fixFields(p[name], rules, defaults)
    project[name] = fixed.values
    bad.push(...fixed.bad.map((k) => `${name}.${k}`))
  }
  part('params', PARAM_RULES, FIELD_DEFAULTS.params)
  part('split', READ_SPLIT, SPLIT_DEFAULTS)
  if (project.split) project.split.mosaic = p.split.mosaic
  part('battery', BATTERY_RULES, {})
  if (project.battery) project.battery.batteryId = project.battery.batteryId?.trim() || null
  part('terrainFollow', TERRAIN_RULES, FIELD_DEFAULTS.terrainFollow)
  if (p.drone || p.droneId)
    project.drone = { rtk: false, ...migrateDroneSelection(p.drone ?? p.droneId) }
  project.modeMemory = normalizeModeMemory(p.modeMemory)
  project.bases = Array.isArray(p.bases) ? normalizeBases(p.bases) : undefined
  if (!DIVISION_NOTES.includes(p.divisionNote) || !hasArea(p)) delete project.divisionNote
  return { project, bad }
}

/**
 * A memória do outro lado (src/mission/modeMemory.js), ou null.
 * @param {any} v
 * @returns {import('./modeMemory.js').KindMemory|null}
 */
function normalizeModeMemory(v) {
  if (!isObject(v) || !isObject(v.drone) || !isObject(v.params)) return null
  const drone = { rtk: false, ...migrateDroneSelection(v.drone) }
  if (drone.payloadId !== v.drone.payloadId) return null
  const params = normalizeParams(v.params)
  const tol = Number(v.terrainFollow?.tolerance)
  const battery = isObject(v.battery) ? fixFields(v.battery, BATTERY_RULES).values : null
  return {
    drone,
    params: Object.fromEntries(KIND_PARAMS.filter((k) => k in params).map((k) => [k, params[k]])),
    splitMode: SPLIT_RULES.mode.ok(v.splitMode) ? v.splitMode : 'none',
    terrainFollow: {
      enabled: v.terrainFollow?.enabled === true,
      tolerance: tol >= 1 ? Math.min(20, tol) : 5,
    },
    // a bateria desse lado, com o tempo útil posto à mão (null segue o equipamento)
    ...(battery
      ? {
          battery: {
            aircraftId: drone.aircraftId,
            batteryId: battery.batteryId?.trim() || null,
            usefulMin: battery.usefulMin ?? null,
          },
        }
      : {}),
    areaRing:
      Array.isArray(v.areaRing) && v.areaRing.every((q) => isPoint(q) && q.length === 2)
        ? v.areaRing
        : null,
  }
}

/* ------------------------------- passos -------------------------------- */

const droneOf = (p) => p.drone ?? DEFAULT_SELECTION

/** Formato 1: a aeronave por um só nome e a duração da bateria na divisão. */
const FROM_1 = {
  from: 1,
  applies: (p) => p.version === 1 || 'droneId' in p || p.split?.batteryMin !== undefined,
  run({ droneId: _id, ...p }) {
    const { batteryMin, ...split } = p.split ?? {}
    const { aircraftId, payloadId } = droneOf(p)
    return {
      ...p,
      split,
      ...(batteryMin === undefined
        ? {}
        : { batteryByCombo: { [`${aircraftId}:${payloadId}`]: batteryMin } }),
    }
  },
}

/** Tempo útil no intervalo do equipamento (1-120 min). */
const usefulFrom = (nominalMin, reservePct) => {
  const useful = legacyUsefulMin(nominalMin, reservePct)
  const { min, max } = EQUIPMENT_LIMITS.usefulMin
  return useful === null ? null : Math.min(max, Math.max(min, useful))
}

/**
 * Formato 2: a duração NOMINAL (a da combinação, ou a da aeronave no catálogo)
 * com a reserva de então (30 % quando falta) passa a tempo útil
 * (legacyUsefulMin); o tipo de bateria fica o do equipamento. Uma reserva ao
 * lado de `battery` (ficheiro editado à mão) entra no tempo útil, para não
 * ficar escondida.
 */
const FROM_2 = {
  from: 2,
  applies: (p) => !p.battery || p.split?.reservePct > 0,
  run({ batteryByCombo, ...p }) {
    const { aircraftId, payloadId } = droneOf(p)
    const reserve = p.split?.reservePct
    if (p.battery) {
      const { usefulMin } = p.battery
      return usefulMin == null
        ? p
        : { ...p, battery: { ...p.battery, usefulMin: usefulFrom(usefulMin, reserve) } }
    }
    const nominal = batteryMinFor(
      AIRCRAFT[aircraftId],
      payloadId,
      isObject(batteryByCombo) ? batteryByCombo : {},
    )
    return { ...p, battery: { batteryId: null, usefulMin: usefulFrom(nominal, reserve ?? 30) } }
  },
}

/** A área vem no projecto, ou refaz-se da âncora. */
const hasArea = (p) => Boolean(p.ring) || (p.areaOrigin === 'anchor' && isPoint(p.anchor?.center))

/** As células que vêm no projecto: partes importadas ou a grelha da âncora. */
function gridOf(p) {
  if (Array.isArray(p.cells) && p.cells.length) return { cells: p.cells, ring: p.ring }
  if (p.areaOrigin !== 'anchor') return null
  const area = anchorArea({ ...DEFAULT_ANCHOR, ...normalizeAnchor(p.anchor) })
  return area?.cells?.length ? { cells: area.cells, ring: area.ring } : null
}

const offOf = (p) =>
  Array.isArray(p.disabledTiles)
    ? [...new Set(p.disabledTiles)].filter((i) => Number.isInteger(i) && i >= 0)
    : []
const manualOf = (p) => normalizeBlockBase(p.blockBase, p.bases ?? legacyBases(p.basePoint))
/** As escolhas que vêm sem a sua divisão, ou com ela estragada. */
const looseOff = (p) => offOf(p).length > 0 && !hasLayout(p.disabledTilesLayout, offOf(p))
const looseManual = (p) => {
  const ids = Object.keys(manualOf(p))
  return ids.length > 0 && !hasLayout(p.blockBaseLayout, ids)
}
/** O magnetómetro só se voa na área (#145). */
const magElsewhere = (p) =>
  Boolean(p.missionMode) && p.missionMode !== 'area' && isGeophysical(PAYLOADS[p.drone?.payloadId])
/** Antes do marcador `enabled`, a missão circular existia se se gravou no seu separador. */
const circularUnmarked = (p) =>
  isObject(p.circularConfig) &&
  p.circularConfig.enabled === undefined &&
  p.missionMode === 'circular'

/** Formato 3: a base única, a divisão de outra geração e as escolhas sem divisão. */
const FROM_3 = {
  from: 3,
  applies: (p) =>
    (!p.bases && isPoint(p.basePoint)) ||
    p.split?.mosaic !== MOSAIC_VERSION ||
    p.split.tileOrientationAuto === undefined ||
    circularUnmarked(p) ||
    magElsewhere(p) ||
    looseOff(p) ||
    looseManual(p),
  run({ basePoint, ...p }) {
    const { split = {} } = p
    /** @type {Record<string, any>} */
    const out = {
      ...p,
      bases: p.bases ?? legacyBases(basePoint),
      // um mosaico manual mantém a orientação guardada; a divisão por bateria não
      // a tinha na interface, e segue as faixas
      split: { ...split, tileOrientationAuto: split.tileOrientationAuto ?? split.mode !== 'tiles' },
    }
    if (circularUnmarked(p)) out.circularConfig = { ...p.circularConfig, enabled: true }
    if (magElsewhere(p)) out.missionMode = 'area'
    const grid = gridOf(p)
    let dropped = false
    if (looseOff(p)) {
      out.disabledTiles = []
      delete out.disabledTilesLayout
      dropped = true
    }
    if (looseManual(out)) {
      delete out.blockBaseLayout
      // as células de uma grelha vêm no projecto: os números são os delas
      const ids = Object.keys(manualOf(out))
      const layout =
        grid &&
        layoutToSave(
          { ...cellLayoutOf({ tiles: null, gridCells: grid.cells }), ring: grid.ring },
          ids,
        )
      if (hasLayout(layout, ids)) {
        out.blockBaseLayout = layout
      } else {
        out.blockBase = {}
        dropped = true
      }
    }
    const cellMode = split.mode === 'tiles' || split.mode === 'battery'
    const redone = cellMode && !grid && split.mosaic !== MOSAIC_VERSION
    if (hasArea(p) && (dropped || redone))
      out.divisionNote = dropped || p.divisionNote === 'dropped' ? 'dropped' : 'redone'
    return out
  },
}

const STEPS = [FROM_1, FROM_2, FROM_3]

/**
 * Âncora lida de um ficheiro: o centro é um ponto ou null, as dimensões são
 * números positivos, a forma é conhecida, colunas e linhas são inteiros;
 * o que não cumprir cai para a omissão (não vale a pena recusar o projecto
 * por uma âncora mal escrita — o anel gravado é o que conta).
 */
export function normalizeAnchor(a) {
  const out = { ...DEFAULT_ANCHOR }
  if (!isObject(a)) return out
  out.center = isPoint(a.center) ? a.center : null
  for (const k of ['length', 'width'])
    if (typeof a[k] === 'number' && Number.isFinite(a[k]) && a[k] > 0) out[k] = a[k]
  if (typeof a.orientation === 'number' && Number.isFinite(a.orientation))
    out.orientation = ((a.orientation % 360) + 360) % 360
  if (a.shape === 'rect' || a.shape === 'square') out.shape = a.shape
  for (const k of ['cols', 'rows']) if (Number.isInteger(a[k]) && a[k] >= 1) out[k] = a[k]
  return out
}

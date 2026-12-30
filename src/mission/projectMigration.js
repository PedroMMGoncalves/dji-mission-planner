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
import { hasLayout, layoutToSave } from './splitChoices.js'
import {
  AIRCRAFT,
  DEFAULT_SELECTION,
  PAYLOADS,
  batteryMinFor,
  isGeophysical,
  isLegacyDroneId,
  migrateDroneSelection,
} from '../data/drones.js'
import { suspectedCuts } from './cutZones.js'
import { zoneNumbersOf } from './zoneNumbers.js'
import { cellLayoutOf } from './areaPipeline/division.js'
import {
  isBase,
  legacyBases,
  normalizeBases,
  normalizeBlockBase,
  normalizeRadius,
} from './bases.js'
import { DEFAULT_ANCHOR } from './defaults.js'
import { EQUIPMENT_LIMITS, legacyUsefulMin } from './equipment.js'
import { MAX_CELLS } from './limits/division.js'
import { fieldLogCounts, readFieldLog } from './fieldLog.js'
import {
  ANCHOR_RULES,
  BATTERY_RULES,
  FIELD_DEFAULTS,
  INSPECT_DEFAULTS,
  INSPECT_RULES,
  PARAM_RULES,
  SPLIT_RULES,
  TERRAIN_RULES,
  fixFields,
  isObject,
  isPoint,
  readNumber,
  validRing,
} from './projectFields.js'
import { geometryRefusal } from './projectGeometry.js'
import {
  baseNameFixes,
  correctOtherParts,
  droneFixes,
  readModeMemory,
  speedFor,
} from './projectValues.js'
import { anchorArea } from '../utils/geo.js'

/**
 * O campo `version` do ficheiro. 3: leva a checklist de campo e o registo de voos
 * (`checklist`, fieldLog.js); um ficheiro 2 é igual, sem ela.
 */
export const PROJECT_VERSION = 3
/** As versões que se abrem. */
const READABLE = [1, 2, 3]
/** O formato de agora (`from.format`). */
export const PROJECT_FORMAT = 4
/**
 * Geração da divisão em células que o ficheiro grava (`split.mosaic`): 3 =
 * quadrados na «Quadrícula» (squareMosaic.js) e, na «Bateria», blocos
 * rectangulares quando dão menos voos (batteryBlocks.js, #174); 4 = com o
 * magnetómetro, a «Bateria» divide como «Blocos» (plannedSplit.js). Um ficheiro com
 * outra abre com esta, salvo o que settleDivision deixa como estava.
 */
export const MOSAIC_VERSION = 4
/** As gerações com as células de agora: da 3 para a 4 só mudou o magnetómetro. */
const SAME_CELLS = [3, MOSAIC_VERSION]

/**
 * Os estados de `divisionNote`: escolhas que saíram, só a divisão que é outra, ou a
 * «Bateria» do magnetómetro que passou a ligar os voos.
 */
export const DIVISION_NOTES = ['dropped', 'redone', 'linked']

/**
 * @typedef {object} CorrectedField
 * @property {string} field o caminho no ficheiro, «split.tileSize»
 * @property {any} from o valor que lá estava
 * @property {any} to o que ficou (null: saiu do projecto, ou, com
 *   followsEquipment, vale o do equipamento)
 */
/**
 * @typedef {object} ProjectSource
 * @property {1|2|3} version o campo `version` do ficheiro
 * @property {string|null} appVersion a aplicação que o gravou (null até à 1.4.2)
 * @property {number} format o formato em que vinha, de 1 a PROJECT_FORMAT
 */

/**
 * O projecto lido, no formato de agora; null se não for um projecto.
 * Geometria validada à entrada (M3-C5): um anel, um buraco ou uma célula com
 * coordenadas que não são números deixavam a página em branco — e, vindos do
 * localStorage, em todos os arranques. Um ficheiro assim recusa-se inteiro.
 * @param {any} p
 * @returns {{project: any, from: ProjectSource, corrected: CorrectedField[],
 *   oldCells: OldCells|null}|null} `oldCells`: por decidir (settleDivision)
 */
export function migrateProject(p) {
  if (!isObject(p) || !READABLE.includes(p.version)) return null
  if (geometryRefusal(p) || !validGeometry(p)) return null
  const { project: valid, bad } = correctValues(p)
  const oldCells = oldMagCells(valid)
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
  // gravado antes de se guardar a forma das zonas cortadas: diz-se quais o parecem
  if (project.split.cutZones === undefined && project.ring && project.holes?.length) {
    const { holes, split } = project
    const { inside } = zoneNumbersOf(
      split.zoneNumbers,
      holes.length,
      split.outsideZones?.length ?? 0,
    )
    const cut = suspectedCuts(project.ring, project.cells ?? null, holes, inside)
    if (cut.length) split.cutZones = cut
  }
  const at = (o, path) => path.split('.').reduce((v, k) => v?.[k], o) ?? null
  /** @returns {CorrectedField} */
  const said = (b) => (typeof b === 'string' ? { field: b, from: at(p, b), to: at(project, b) } : b)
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
    corrected: bad.map(said),
    oldCells,
  }
}

/**
 * Onde um ficheiro anterior à geração 4 tem o magnetómetro em células que hoje dão outros
 * voos: na divisão da área, ou na que a Geofísica lembra (modeMemory.js). São os quadrados
 * da «Bateria» (`links`: na área, os que passam a ligar os voos), e a «Quadrícula» ou a
 * grelha importada com um voo de calibração ou linhas nos dois sentidos, que ali não entravam.
 * @typedef {{area: boolean, memory: boolean, links: boolean, note?: string|null}} OldCells
 */

/** @param {any} p @returns {OldCells|null} */
function oldMagCells(p) {
  if (p.split?.mosaic === MOSAIC_VERSION || !hasArea(p)) return null
  const grid = Boolean(gridOf(p))
  const { magReciprocal, magCalibration, magCalPlaced } = p.params ?? {}
  const more = Boolean(magReciprocal || (magCalibration !== false && magCalPlaced))
  const other = (/** @type {string|undefined} */ mode) =>
    (mode === 'battery' && !grid) || (more && (grid || mode === 'tiles'))
  const mag = (/** @type {any} */ drone) => isGeophysical(PAYLOADS[drone?.payloadId])
  const area = mag(p.drone) && other(p.split?.mode)
  const memory = mag(p.modeMemory?.drone) && other(p.modeMemory.splitMode)
  const links = area && p.split?.mode === 'battery' && !grid
  return area || memory ? { area, memory, links } : null
}

/**
 * A divisão de um projecto com o magnetómetro nas células de antes (`oldCells`), com a
 * checklist da missão. Com voos feitos fica como se voou (`split.keptCells`), com as mesmas
 * rotas, números e bases, e sem o voo de calibração nem as linhas nos dois sentidos; sem
 * eles, abre com os voos de agora, e diz-se se passaram a estar ligados.
 *
 * O ficheiro pode não trazer os voos feitos, que também estão no browser: quem abre o
 * projecto volta a decidir com a checklist com que se fica (useProjectSession).
 * @template {Record<string, any>} T
 * @param {T} n projecto normalizado (normalizeProject)
 * @param {any} log a checklist (fieldLog.js), ou null
 * @returns {T}
 */
export function settleDivision(n, log) {
  const { oldCells } = n
  if (!oldCells) return n
  const kept = fieldLogCounts(log).flights > 0
  const marked = (/** @type {any} */ o, /** @type {boolean} */ on) => {
    const { keptCells: _, ...rest } = o
    return on ? { ...rest, keptCells: true } : rest
  }
  const { divisionNote: _note, ...out } = n
  const note = kept || !oldCells.links || oldCells.note === 'dropped' ? oldCells.note : 'linked'
  return /** @type {any} */ ({
    ...out,
    split: marked(n.split, kept && oldCells.area),
    ...(oldCells.memory ? { modeMemory: marked(n.modeMemory, kept) } : {}),
    ...(note ? { divisionNote: note } : {}),
  })
}

/** O campo corrigido, a null, segue o equipamento: a bateria e o raio da zona de uma base. */
export const followsEquipment = (field) =>
  /^(modeMemory\.)?battery(\.|$)|^bases\.\d+\.radiusM$/.test(field)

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

/**
 * Buracos, células ou zonas de fora que não são uma lista recusam-se como os de coordenadas
 * inválidas: abertos sem eles, voava-se por cima das zonas a não sobrevoar.
 */
function validGeometry(p) {
  if (p.ring != null && !validRing(p.ring)) return false
  return [p.holes, p.cells, p.split?.outsideZones].every(
    (l) => l == null || (Array.isArray(l) && l.every(validRing)),
  )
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

/** @typedef {string|CorrectedField} Bad o caminho do campo, ou o que dizer dele */

/**
 * A aeronave e o payload do catálogo; o que não é de lá diz-se.
 * @param {any} p
 * @param {any} project o que fica, a escrever
 * @param {Bad[]} bad
 */
function correctDrone(p, project, bad) {
  const stored = p.drone ?? p.droneId
  if (stored == null) return
  const drone = { rtk: false, ...migrateDroneSelection(stored) }
  project.drone = drone
  const name = p.drone != null ? 'drone' : 'droneId'
  if (!isObject(stored)) {
    // um nome antigo diz a aeronave; outra coisa qualquer deu a omissão
    if (!isLegacyDroneId(stored)) bad.push({ field: name, from: stored, to: drone.aircraftId })
    return
  }
  bad.push(...droneFixes('drone', stored, drone))
}

/** O mesmo contorno, vértice a vértice (1e-9° são 0,1 mm). */
const sameRing = (a, b) =>
  a.length === b.length &&
  a.every((q, i) => Math.abs(q[0] - b[i][0]) < 1e-9 && Math.abs(q[1] - b[i][1]) < 1e-9)

/**
 * A âncora, a origem da área, as células e os buracos, com uma só regra para o
 * painel e o motor: uma área da âncora refaz-se dela, e as células que venham ao
 * lado saem. Com um contorno gravado e uma âncora que não o sabe refazer, vale o
 * contorno (com as suas células) e a área deixa de ser da âncora: refazê-la com
 * as omissões mudava a área.
 *
 * Uma área da âncora não tem buracos (refazê-la tira-os): os que venham ao lado
 * eram zonas de exclusão que se passavam a voar. A área fica como desenhada, com
 * o contorno, as células e os buracos do ficheiro; o que ele não grava é o que a
 * âncora dá. Sem área nenhuma, os buracos e as marcas saem, e diz-se (#264).
 * @param {any} p
 * @param {any} project
 * @param {Bad[]} bad
 */
function correctAnchor(p, project, bad) {
  const { anchor, bad: wrong } = readAnchor(p.anchor)
  if (p.anchor != null && !isObject(p.anchor)) {
    bad.push('anchor')
    delete project.anchor
  } else if (wrong.length) {
    bad.push(...wrong.map((k) => `anchor.${k}`))
    project.anchor = anchor
  }
  if (p.areaOrigin !== 'anchor') return
  const broken = (p.anchor != null && !isObject(p.anchor)) || wrong.some((k) => k !== 'shape')
  const hasCells = Array.isArray(p.cells) && p.cells.length > 0
  const rebuilt = anchorArea(anchor)
  const hasHoles = p.holes?.length > 0
  const area = p.ring ?? rebuilt?.ring
  const asDrawn = p.ring ? broken || hasHoles || (hasCells && !rebuilt) : hasHoles && rebuilt
  if (asDrawn) {
    bad.push('areaOrigin')
    project.areaOrigin = 'draw'
    project.anchor = { ...anchor, center: null }
    project.ring = area
  }
  if (hasCells && !(asDrawn && p.ring)) {
    bad.push('cells')
    delete project.cells
  }
  // as células da grelha não se gravam: sem isto, a área deixava de ser uma grelha
  if (asDrawn && !project.cells?.length && rebuilt?.cells && !(p.ring && broken)) {
    if (sameRing(area, rebuilt.ring)) project.cells = rebuilt.cells
    else
      for (const k of ['cols', 'rows'])
        if (anchor[k] > 1) {
          // a grelha é de outro contorno: sai
          bad.push({ field: `anchor.${k}`, from: anchor[k], to: 1 })
          project.anchor[k] = 1
        }
  }
  if (hasHoles && !area) {
    bad.push('holes')
    delete project.holes
    if (project.split?.noFlyZones?.length) {
      bad.push({ field: 'split.noFlyZones', from: p.split.noFlyZones, to: [] })
      project.split.noFlyZones = []
    }
  }
}

/**
 * As bases: as que não têm ponto saem, um raio fora do intervalo fica nele, e um
 * id ou um nome vazio, repetido ou que não se lê refaz-se.
 * @param {any} p
 * @param {any} project
 * @param {Bad[]} bad
 */
function correctBases(p, project, bad) {
  const usable = (b) => isBase(b) && isPoint(b.point)
  project.bases = Array.isArray(p.bases) ? normalizeBases(p.bases.filter(usable)) : undefined
  if (!Array.isArray(p.bases)) {
    if (p.bases != null) bad.push({ field: 'bases', from: p.bases, to: null })
    if (p.basePoint != null && !legacyBases(p.basePoint).length) {
      bad.push({ field: 'basePoint', from: p.basePoint, to: null })
      delete project.basePoint
    }
    return
  }
  // as que ficam vêm pela ordem do ficheiro
  let kept = 0
  for (const [i, b] of p.bases.entries()) {
    if (!usable(b)) {
      bad.push({ field: `bases.${i}`, from: b ?? null, to: null })
      continue
    }
    bad.push(...baseNameFixes(i, b, project.bases[kept++]))
    const from = readNumber(b.radiusM)
    if (from != null && from !== '' && normalizeRadius(from) !== from)
      bad.push({ field: `bases.${i}.radiusM`, from, to: normalizeRadius(from) })
  }
}

/**
 * Os pontos de inspecção: sem coordenadas saem, e a altura, o rumo ou a
 * inclinação que não se lêem ficam na omissão.
 * @param {any} p
 * @param {any} project
 * @param {Bad[]} bad
 */
function correctInspectPoints(p, project, bad) {
  if (p.inspectPoints == null) return
  if (!Array.isArray(p.inspectPoints)) {
    bad.push('inspectPoints')
    delete project.inspectPoints
    return
  }
  project.inspectPoints = p.inspectPoints.flatMap((q, i) => {
    if (!isObject(q) || !isPoint(q.point)) {
      bad.push({ field: `inspectPoints.${i}`, from: q ?? null, to: null })
      return []
    }
    const known = Object.keys(INSPECT_RULES).filter((k) => q[k] !== undefined)
    const read = Object.fromEntries(known.map((k) => [k, readNumber(q[k])]))
    const fixed = fixFields(read, INSPECT_RULES, INSPECT_DEFAULTS)
    for (const k of fixed.bad)
      bad.push({ field: `inspectPoints.${i}.${k}`, from: q[k], to: fixed.values[k] })
    return [{ ...q, ...fixed.values }]
  })
}

/**
 * A duração nominal por combinação (formato 2), em número. Sem bateria no
 * ficheiro é ela que dá o tempo útil: a da combinação do projecto, se não se lê,
 * passa à do catálogo, e diz-se.
 * @param {any} p
 * @param {any} project
 * @param {Bad[]} bad
 */
function correctBatteryByCombo(p, project, bad) {
  if (p.batteryByCombo == null || project.battery || project.split?.batteryMin !== undefined) return
  const { aircraftId, payloadId } = droneOf(project)
  const to = AIRCRAFT[aircraftId].batteryMin
  if (!isObject(p.batteryByCombo)) {
    bad.push({ field: 'batteryByCombo', from: p.batteryByCombo, to })
    return
  }
  project.batteryByCombo = Object.fromEntries(
    Object.entries(p.batteryByCombo).map(([k, v]) => [k, readNumber(v)]),
  )
  const key = `${aircraftId}:${payloadId}`
  const from = project.batteryByCombo[key]
  if (from !== undefined && !(Number.isFinite(from) && from > 0))
    bad.push({ field: `batteryByCombo.${key}`, from, to })
}

/** Os campos do ficheiro que a aplicação lê, de agora e dos formatos anteriores. */
const KNOWN = {
  project: new Set([
    ...['$schema', 'version', 'appVersion', 'missionName', 'drone', 'droneId', 'custom'],
    ...['payloadTuning', 'battery', 'batteryByCombo', 'inspectPoints', 'missionMode'],
    ...['faceConfig', 'corridorConfig', 'orbitConfig', 'circularConfig', 'params', 'split'],
    ...['anchor', 'ring', 'holes', 'cells', 'areaOrigin', 'partsLeftOut'],
    ...['bases', 'basePoint', 'blockBase'],
    ...['blockBaseLayout', 'disabledTiles', 'disabledTilesLayout', 'confirmChoices'],
    ...['divisionNote', 'terrainFollow', 'modeMemory', 'overlapMemory'],
    ...['gcpConfig', 'obstacleHeightM', 'safety'],
    ...['wpmlVersion', 'wpmlChosen', 'demFile', 'flownMarks', 'checklist', 'autosave'],
  ]),
  // a linha de referência do magnetómetro já não se voa
  params: new Set([...Object.keys(PARAM_RULES), 'magReferenceLine']),
  split: new Set([...Object.keys(SPLIT_RULES), 'mosaic', 'batteryMin']),
}
/**
 * Os que ninguém lê, de um ficheiro mexido à mão ou de uma versão mais recente: saem, e
 * diz-se. Os de `params` e de `split` já saíram (fixFields).
 */
function dropUnread(p, project, bad) {
  for (const [part, known] of Object.entries(KNOWN)) {
    const from = part === 'project' ? p : p[part]
    if (!isObject(from)) continue
    for (const k of Object.keys(from)) {
      if (known.has(k)) continue
      bad.push({ field: part === 'project' ? k : `${part}.${k}`, from: from[k], to: null })
      if (part === 'project') delete project[k]
    }
  }
  // a revisão da gravação automática não é do projecto
  delete project.autosave
}

/** A velocidade dentro do que a aeronave do projecto voa, como o campo do painel. */
function correctSpeed(project, bad) {
  const v = project.params?.speed
  const to = speedFor(droneOf(project), v)
  if (v === undefined || to === v) return
  // a inválida já está na lista, com a omissão
  if (!bad.includes('params.speed')) bad.push({ field: 'params.speed', from: v, to })
  project.params.speed = to
}

/**
 * As marcas de zonas que o ficheiro não tem saem, e diz-se. Num ficheiro sem zonas ficam: a
 * aplicação grava as de uma área que já não há, e não valem nada (noFlyIndices).
 */
function correctMarks(p, project, bad) {
  const marks = project.split?.noFlyZones
  const zones = project.holes?.length ?? 0
  const kept = marks?.filter((i) => i < zones)
  if (!marks || !zones || kept.length === marks.length) return
  project.split.noFlyZones = kept
  if (!bad.some((b) => (b.field ?? b) === 'split.noFlyZones'))
    bad.push({ field: 'split.noFlyZones', from: p.split.noFlyZones, to: kept })
}

/**
 * O ponto de calibração sem uma das coordenadas, ou com ela por ler, deixa de estar marcado: a
 * omissão de uma só dava um ponto que ninguém escolheu.
 * @param {any} p
 * @param {any} project
 * @param {Bad[]} bad
 */
function correctCalibrationPoint(p, project, bad) {
  if (!project.params?.magCalPlaced) return
  const names = ['magCalLon', 'magCalLat']
  const from = names.map((k) => p.params[k] ?? null)
  if (names.every((k, i) => from[i] !== null && !bad.includes(`params.${k}`))) return
  project.params.magCalPlaced = false
  // diz-se uma vez, pelo ponto, e não por cada coordenada
  for (const k of names) {
    project.params[k] = FIELD_DEFAULTS.params[k]
    const at = bad.indexOf(`params.${k}`)
    if (at >= 0) bad.splice(at, 1)
  }
  bad.push({ field: 'params.magCalPlaced', from, to: null })
}

/**
 * O projecto com os valores dos seus campos válidos, e os que não o eram.
 * @returns {{project: any, bad: Bad[]}}
 */
function correctValues(p) {
  const project = { ...p }
  /** @type {Bad[]} */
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
  correctCalibrationPoint(p, project, bad)
  part('split', READ_SPLIT, SPLIT_DEFAULTS)
  if (project.split) project.split.mosaic = p.split.mosaic
  part('battery', BATTERY_RULES, {})
  if (project.battery) project.battery.batteryId = project.battery.batteryId?.trim() || null
  part('terrainFollow', TERRAIN_RULES, FIELD_DEFAULTS.terrainFollow)
  correctDrone(p, project, bad)
  correctSpeed(project, bad)
  correctBatteryByCombo(p, project, bad)
  correctAnchor(p, project, bad)
  correctMarks(p, project, bad)
  correctBases(p, project, bad)
  correctInspectPoints(p, project, bad)
  correctOtherParts(p, project, bad)
  if (p.checklist != null && !readFieldLog(p.checklist)) {
    bad.push({ field: 'checklist', from: p.checklist, to: null })
    delete project.checklist
  }
  const { memory, bad: forgotten } = readModeMemory(p.modeMemory)
  project.modeMemory = memory
  bad.push(...forgotten)
  if (!DIVISION_NOTES.includes(p.divisionNote) || !hasArea(p)) delete project.divisionNote
  dropUnread(p, project, bad)
  return { project, bad }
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
    !SAME_CELLS.includes(p.split?.mosaic) ||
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
    const redone = cellMode && !grid && !SAME_CELLS.includes(split.mosaic)
    if (hasArea(p) && (dropped || redone))
      out.divisionNote = dropped || p.divisionNote === 'dropped' ? 'dropped' : 'redone'
    return out
  },
}

const STEPS = [FROM_1, FROM_2, FROM_3]

/**
 * Âncora lida de um ficheiro: o centro é um ponto ou null, as dimensões são
 * números positivos, a forma é conhecida, colunas e linhas são inteiros, com
 * MAX_CELLS células no máximo (3000 × 3000 esgotavam a memória); o que não
 * cumprir cai para a omissão, em `bad` (não vale a pena recusar o projecto por
 * uma âncora mal escrita — o anel gravado é o que conta, correctAnchor).
 * @param {any} a
 * @returns {{anchor: any, bad: string[]}}
 */
function readAnchor(a) {
  const { values, bad } = fixFields(isObject(a) ? a : {}, ANCHOR_RULES, DEFAULT_ANCHOR)
  const anchor = { ...DEFAULT_ANCHOR, ...values }
  anchor.orientation = ((anchor.orientation % 360) + 360) % 360
  if (anchor.cols * anchor.rows > MAX_CELLS) {
    bad.push('cols', 'rows')
    anchor.cols = DEFAULT_ANCHOR.cols
    anchor.rows = DEFAULT_ANCHOR.rows
  }
  return { anchor, bad }
}
export const normalizeAnchor = (a) => readAnchor(a).anchor

/**
 * Ficheiro de projecto (e gravação automática): o que se guarda e como se
 * lê um projecto guardado. Lógica pura; o App.jsx só distribui o resultado
 * pelo estado. Um ficheiro de uma versão antiga passa primeiro ao formato de
 * agora (migrateProject, projectMigration.js): aqui só se conhece esse.
 *
 * A missão guarda `battery` {batteryId, usefulMin}: o tempo útil por voo, já com
 * a reserva de aterragem, e a reserva `split.reservePct` fica a 0.
 *
 * Bases múltiplas: `bases` [{id, label, point, radiusM, proposed}] e as atribuições
 * manuais `blockBase` {idDoBloco: idDaBase}. As atribuições e as células
 * desactivadas gravam-se com a disposição de blocos em que foram feitas
 * (`blockBaseLayout` e `disabledTilesLayout`, splitChoices.js, #192).
 *
 * `divisionNote`: o projecto veio de uma versão com outra divisão, e o operador
 * ainda não dispensou a nota que o diz (DIVISION_NOTES). `confirmChoices`: as
 * escolhas foram refeitas por uma versão intermédia a partir de um projecto sem
 * a sua divisão, e estão por confirmar.
 *
 * Acções de segurança (`safety`, src/mission/safety.js): fim da missão e
 * sinal perdido, as mesmas em todos os modos. Um projecto sem elas abre com
 * as omissões (regressar à base; interromper e regressar).
 *
 * Versão do WPML (`wpmlVersion`): o namespace dos dois ficheiros do KMZ, de
 * todos os modos (WPML_VERSIONS, src/utils/exporters.js). Um projecto sem
 * ela, ou com uma que não é da lista, abre com a 1.0.2. `wpmlChosen` diz se foi
 * o piloto a escolhê-la: por escolher, segue a aeronave (wpmlChoice.js); sem a
 * marca, de um projecto anterior, não se sabe.
 *
 * A checklist de campo e o registo de voos (`checklist`, fieldLog.js) vão no ficheiro
 * (projectFileText), e não na gravação automática: no browser têm a sua chave
 * (data/checklistStore.js), que outro separador também escreve.
 */
import { dropUnknown, layoutToSave, readLayout } from './splitChoices.js'
import { AIRCRAFT, DEFAULT_SELECTION, normalizeCustomEnums } from '../data/drones.js'
import { normalizeFaceConfig } from '../utils/faceMode.js'
import { normalizeOrbitConfig } from '../utils/orbit.js'
import { normalizeCorridorConfig } from '../utils/corridor.js'
import { normalizeCircularConfig } from '../utils/circular.js'
import { normalizeBlockBase } from './bases.js'
import { normalizeObstacleM } from './viewshedPlan.js'
import { normalizeSafety } from './safety.js'
import { isObject, isPoint } from './projectFields.js'
import { MISSION_MODES } from './projectValues.js'
import {
  MOSAIC_VERSION,
  PROJECT_VERSION,
  migrateProject,
  normalizeAnchor,
  settleDivision,
} from './projectMigration.js'
import { normalizeFlownMarks } from './flownMarks.js'
import { limitName } from './missionName.js'
import { readFieldLog } from './fieldLog.js'
import { textMark } from '../utils/textMark.js'
import { DEFAULT_WPML_VERSION, WPML_VERSIONS, safeFileStem } from '../utils/exporters.js'

export { MOSAIC_VERSION, PROJECT_VERSION, normalizeAnchor } from './projectMigration.js'
export { MAX_SIDE_M, isPoint, normalizeParams, validRing } from './projectFields.js'
export { MISSION_MODES } from './projectValues.js'

/**
 * Os campos do estado que o projecto guarda (serializeProject) e devolve
 * (normalizeProject), pela ordem do ficheiro. O App monta `projectState` com
 * estes nomes e o teste de ida e volta percorre-os todos: um campo novo
 * esquecido num dos sítios (estado, gravação, leitura, aplicação, esquema)
 * deixava de ir e vir sem nenhum teste o dizer (M3-T4).
 */
export const PROJECT_KEYS = [
  'missionName',
  'drone',
  'custom',
  'payloadTuning',
  'battery',
  'inspectPoints',
  'missionMode',
  'faceConfig',
  'corridorConfig',
  'orbitConfig',
  'circularConfig',
  'params',
  'split',
  'anchor',
  'ring',
  'holes',
  'cells',
  'areaOrigin',
  'partsLeftOut',
  'bases',
  'blockBase',
  'blockBaseLayout',
  'disabledTiles',
  'disabledTilesLayout',
  'confirmChoices',
  'divisionNote',
  'terrainFollow',
  'modeMemory',
  'overlapMemory',
  'gcpConfig',
  'obstacleHeightM',
  'safety',
  'wpmlVersion',
  'wpmlChosen',
  'demFile',
  'flownMarks',
]
/** Esquema JSON (draft 2020-12) do ficheiro v3, servido com a aplicação: public/schema/. */
export const PROJECT_SCHEMA_URL =
  'https://pedrommgoncalves.github.io/dji-mission-planner/schema/project-v3.schema.json'
export const PROJECT_STORAGE_KEY = 'dji-mission-planner:project:v1'
/** Versão da aplicação (vite.config.js); nos testes em Node não há (null). */
export const APP_VERSION = (() => {
  // `import.meta.env.APP_VERSION` é definido pelo Vite (define); em Node não há
  const env = import.meta.env
  return env && typeof env.APP_VERSION === 'string' && env.APP_VERSION ? env.APP_VERSION : null
})()

/**
 * A versão com o commit da build, «1.7.0 (7a4f63a)»: o site publica-se a cada
 * commit de `main`, e duas builds com a mesma versão podem planear de maneira
 * diferente. Sem commit, a versão só; sem versão, null.
 * @param {string|null|undefined} version
 * @param {string|null|undefined} commit
 * @returns {string|null}
 */
export function buildLabel(version, commit) {
  if (!version) return null
  const c = typeof commit === 'string' ? commit.trim() : ''
  return /^[0-9a-f]{7,40}$/i.test(c) ? `${version} (${c.slice(0, 7)})` : version
}

/** A versão e o commit desta build (null nos testes em Node). */
export const APP_BUILD = buildLabel(APP_VERSION, import.meta.env?.APP_COMMIT)

/**
 * a < b em versões «x.y.z»; uma versão em falta conta como a mais antiga
 * (os projectos anteriores a esta marca não a trazem).
 */
export function versionBefore(a, b) {
  const num = (v) =>
    String(v ?? '0.0.0')
      .split(/[^0-9]+/)
      .map((x) => Number(x) || 0)
  const [x, y] = [num(a), num(b)]
  for (let i = 0; i < 3; i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0)
  }
  return false
}

/** Objecto serializável com tudo o que o projecto guarda (a mesma forma do autosave). */
export function serializeProject(state) {
  const {
    missionName,
    drone,
    custom,
    payloadTuning,
    battery,
    inspectPoints,
    missionMode,
    faceConfig,
    corridorConfig,
    orbitConfig,
    circularConfig,
    params,
    split,
    anchor,
    ring,
    holes,
    cells,
    areaOrigin,
    partsLeftOut,
    bases,
    blockBase,
    blockBaseLayout,
    disabledTiles,
    disabledTilesLayout,
    confirmChoices,
    divisionNote,
    terrainFollow,
    modeMemory,
    overlapMemory,
    gcpConfig,
    obstacleHeightM,
    demFile,
    flownMarks,
    safety,
    wpmlVersion,
    wpmlChosen,
  } = state
  const hasChoices =
    [...(disabledTiles ?? [])].length > 0 || Object.keys(blockBase ?? {}).length > 0
  return {
    $schema: PROJECT_SCHEMA_URL,
    version: PROJECT_VERSION,
    // a versão da aplicação que gravou (M3-U17): ao reabrir com uma versão
    // mais recente, o cartão 1 diz o que mudou no plano desde então
    ...(APP_VERSION ? { appVersion: APP_VERSION } : {}),
    missionName,
    drone,
    custom,
    payloadTuning,
    // bateria da missão: o tipo e o tempo útil efectivo (o que dimensionou os blocos)
    battery: battery
      ? { batteryId: battery.batteryId ?? null, usefulMin: battery.usefulMin ?? undefined }
      : undefined,
    inspectPoints,
    missionMode,
    faceConfig,
    corridorConfig,
    orbitConfig,
    circularConfig,
    params,
    split: split ? { ...split, mosaic: MOSAIC_VERSION } : split,
    anchor,
    ring,
    holes,
    // as células de uma área importada em partes («Usar todas as partes como
    // células»): sem elas o projecto reabria só com a maior parte (M3-C3).
    // Com a área vinda da âncora as células regeneram-se dela e não se gravam
    cells: areaOrigin !== 'anchor' && Array.isArray(cells) && cells.length ? cells : undefined,
    areaOrigin,
    // quantos polígonos do ficheiro da área ficaram de fora (só o maior é que conta)
    partsLeftOut: partsLeftOut > 0 ? partsLeftOut : undefined,
    bases: (bases ?? []).map((b) => ({
      id: b.id,
      label: b.label,
      point: b.point,
      radiusM: b.radiusM ?? null,
      ...(b.proposed ? { proposed: true } : {}),
      ...(b.proposed && b.moved ? { moved: true } : {}),
    })),
    blockBase: { ...(blockBase ?? {}) },
    // os blocos a que os números acima se referem (#192)
    blockBaseLayout: layoutToSave(blockBaseLayout, Object.keys(blockBase ?? {})),
    disabledTiles: [...(disabledTiles ?? [])],
    disabledTilesLayout: layoutToSave(disabledTilesLayout, disabledTiles ?? []),
    // o operador ainda as tem de confirmar
    confirmChoices: (hasChoices && confirmChoices) || undefined,
    // a nota da divisão que mudou ao abrir, até ele a dispensar
    divisionNote: divisionNote ?? undefined,
    terrainFollow,
    // o que a Geofísica (ou os outros modos) tinha ao sair-se dela (#145)
    modeMemory: modeMemory ?? undefined,
    // as sobreposições que o outro tipo de sensor tinha (sensorOverlaps.js)
    overlapMemory: overlapMemory ?? undefined,
    gcpConfig,
    // bacias de visão: vegetação e obstáculos a somar a um MDT (m)
    obstacleHeightM: normalizeObstacleM(obstacleHeightM),
    // fim da missão e sinal perdido (WPML missionConfig)
    safety: normalizeSafety(safety),
    // o namespace WPML dos dois ficheiros do KMZ
    wpmlVersion: normalizeWpmlVersion(wpmlVersion),
    // e se foi o piloto a escolhê-lo (ausente quando não se sabe)
    wpmlChosen: wpmlChosen ?? undefined,
    // o ficheiro de relevo não vai no projecto: só o nome e se é MDT ou
    // MDS, para a escolha voltar quando o mesmo ficheiro for reimportado
    demFile: normalizeDemFile(demFile) ?? undefined,
    // os voos feitos que contavam, e a Configuração com que se planearam: ao reabrir,
    // diz-se se algum deixou de contar (flownMarks.js)
    flownMarks: flownMarks ?? undefined,
  }
}

/**
 * O trabalho que um projecto leva, resumido, para saber se já está num ficheiro: dois
 * projectos iguais dão o mesmo. O separador aberto, as notas de abertura, quem escolheu a
 * versão do WPML (conta a versão) e o tempo útil da
 * bateria, que também muda na Configuração, não são trabalho que se perca; a bateria
 * escolhida (`missionBattery`) é.
 * @param {any} state o de serializeProject
 */
export function projectFingerprint(state) {
  const saved = serializeProject({
    ...state,
    battery: null,
    missionMode: null,
    confirmChoices: null,
    divisionNote: null,
    wpmlChosen: null,
    // sai do registo de voos, que se conta à parte
    flownMarks: null,
  })
  const text = JSON.stringify([{ ...saved, appVersion: null }, state.missionBattery ?? null])
  return textMark(text)
}

/**
 * O texto do ficheiro de «Guardar projecto»: o projecto e, se houver, a
 * checklist de campo da missão com o seu registo de voos.
 * @param {any} state
 * @param {any} [checklist] a gravada no browser (useFlightLog: checklistOf)
 */
export function projectFileText(state, checklist = null) {
  const log = readFieldLog(checklist)
  return JSON.stringify({ ...serializeProject(state), ...(log ? { checklist: log } : {}) }, null, 2)
}

/**
 * Nome e tipo (MDT/MDS) do ficheiro de relevo importado, ou null.
 * @param {any} v
 * @returns {{label: string, surface: 'dtm'|'dsm'}|null}
 */
export function normalizeDemFile(v) {
  if (!isObject(v) || typeof v.label !== 'string') return null
  const label = v.label.trim().slice(0, 200)
  if (!label) return null
  return { label, surface: v.surface === 'dsm' ? 'dsm' : 'dtm' }
}

/**
 * A versão do WPML lida de um ficheiro: uma das da lista, tal e qual; o
 * resto (ausente, outra versão, um número) é a de omissão.
 * @param {any} v
 * @returns {string}
 */
export function normalizeWpmlVersion(v) {
  return WPML_VERSIONS.includes(v) ? v : DEFAULT_WPML_VERSION
}

/** Nome do ficheiro de projecto a partir do nome da missão. */
export function projectFileName(missionName) {
  // a mesma regra dos KML e KMZ (safeFileStem, K-E3): «Évora» dava
  // `-vora-projeto.json` ao lado de `Evora_area.kmz` (M3-T15)
  return `${safeFileStem(missionName)}-projecto.json`
}

/**
 * Lê um projecto guardado, de hoje ou de uma versão antiga: passa-o ao formato
 * de agora (migrateProject) e devolve um objecto só com os campos presentes e já
 * normalizados, pronto a ser distribuído pelo estado; null se não for um
 * projecto. Campos:
 *  - migration: {from, corrected}, a versão de origem e os valores inválidos que
 *    passaram à omissão (projectMigration.js)
 *  - divisionNote: 'dropped' ou 'redone' com a nota da divisão por dispensar
 *  - confirmChoices: true com as escolhas por confirmar
 *  - drone: a selecção, ou ausente
 *  - battery: {aircraftId, batteryId, usefulMin}, sempre presente; usefulMin null
 *    segue o equipamento
 *  - split: sempre com reservePct 0 (a reserva vive no tempo útil)
 *  - inspectPoints: só os pontos com coordenadas; nextInspectId para o contador
 *  - disabledTiles: Set; ring só quando é array
 *  - bases: lista normalizada; blockBase: só atribuições a bases existentes
 *  - blockBaseLayout, disabledTilesLayout: a disposição de blocos das escolhas.
 *    Os números que a disposição não tem saem das escolhas, contados em `missing`
 *    (dropUnknown)
 *  - obstacleHeightM: vegetação e obstáculos das bacias de visão, 0-60 m
 *  - demFile: nome e tipo (MDT/MDS) do ficheiro de relevo importado, ou null
 *  - flownMarks: os voos feitos que contavam ao gravar, se o ficheiro o traz e se lê
 *  - safety: acções de segurança, sempre presente
 *  - wpmlVersion: o namespace WPML, sempre presente; wpmlChosen: se o piloto o
 *    escolheu, só quando o ficheiro o diz
 *  - checklist: a checklist de campo com o registo de voos, se o ficheiro a traz
 */
export function normalizeProject(file) {
  const migrated = migrateProject(file)
  if (!migrated) return null
  const { project: p, from, corrected, oldCells } = migrated
  const out = {}
  out.migration = { from, corrected }
  if (from.appVersion) out.appVersion = from.appVersion
  if (typeof p.missionName === 'string') out.missionName = limitName(p.missionName.trim())
  if (p.drone) out.drone = p.drone
  // os enums do sensor próprio: só inteiros, e a escolha só quando confirmada
  // (um projecto anterior traz 60 e 50 sem confirmação: fica por confirmar)
  if (isObject(p.custom)) out.custom = normalizeCustomEnums(p.custom)
  if (isObject(p.payloadTuning)) out.payloadTuning = p.payloadTuning
  if (p.params) out.params = p.params
  out.battery = {
    aircraftId: (p.drone ?? DEFAULT_SELECTION).aircraftId,
    batteryId: p.battery.batteryId ?? null,
    usefulMin: p.battery.usefulMin ?? null,
  }
  out.split = p.split
  if (MISSION_MODES.includes(p.missionMode)) out.missionMode = p.missionMode
  if (p.faceConfig) out.faceConfig = normalizeFaceConfig(p.faceConfig)
  if (p.orbitConfig) out.orbitConfig = normalizeOrbitConfig(p.orbitConfig)
  if (p.corridorConfig) out.corridorConfig = normalizeCorridorConfig(p.corridorConfig)
  if (p.circularConfig) out.circularConfig = normalizeCircularConfig(p.circularConfig)
  if (Array.isArray(p.inspectPoints)) {
    // um id que não seja inteiro é refeito
    const pts = p.inspectPoints
    let next = pts.reduce((mx, q) => (Number.isInteger(q.id) ? Math.max(mx, q.id + 1) : mx), 1)
    out.inspectPoints = pts.map((q) => (Number.isInteger(q.id) ? q : { ...q, id: next++ }))
    out.nextInspectId = next
  }
  if (p.anchor) out.anchor = normalizeAnchor(p.anchor)
  if (p.ring) out.ring = p.ring
  out.holes = p.holes ?? []
  if (p.cells?.length) out.cells = p.cells
  out.areaOrigin = p.areaOrigin === 'draw' || p.areaOrigin === 'anchor' ? p.areaOrigin : null
  if (Number.isInteger(p.partsLeftOut) && p.partsLeftOut > 0 && out.ring)
    out.partsLeftOut = p.partsLeftOut
  out.bases = p.bases
  out.blockBase = normalizeBlockBase(p.blockBase, p.bases)
  const baseLayout = readLayout(p.blockBaseLayout, Object.keys(out.blockBase))
  if (baseLayout) {
    // num corte por linhas ficam as que faltam na disposição, contadas (manualFor):
    // gravado antes de o relevo chegar, tinha voos a menos
    const cellMode = p.split.mode === 'tiles' || p.split.mode === 'battery'
    const st = { ...baseLayout, map: out.blockBase }
    const { map, lost: _lost, ...layout } = cellMode ? dropUnknown(st) : st
    out.blockBase = map
    out.blockBaseLayout = layout
  }
  out.disabledTiles = new Set(
    (Array.isArray(p.disabledTiles) ? p.disabledTiles : []).filter(
      (i) => Number.isInteger(i) && i >= 0,
    ),
  )
  const tilesLayout = readLayout(p.disabledTilesLayout, out.disabledTiles)
  if (tilesLayout) {
    const { disabled, ...layout } = dropUnknown({ ...tilesLayout, disabled: out.disabledTiles })
    out.disabledTiles = disabled
    out.disabledTilesLayout = layout
  }
  if (p.confirmChoices === true && (tilesLayout || baseLayout)) out.confirmChoices = true
  if (p.divisionNote) out.divisionNote = p.divisionNote
  if (p.terrainFollow) out.terrainFollow = p.terrainFollow
  out.modeMemory = p.modeMemory
  if (p.overlapMemory) out.overlapMemory = p.overlapMemory
  if (isObject(p.gcpConfig)) out.gcpConfig = normalizeGcpConfig(p.gcpConfig)
  out.obstacleHeightM = normalizeObstacleM(p.obstacleHeightM)
  out.demFile = normalizeDemFile(p.demFile)
  const flownMarks = normalizeFlownMarks(p.flownMarks)
  if (flownMarks) out.flownMarks = flownMarks
  out.safety = normalizeSafety(p.safety)
  // sem o campo, a versão que o Pilot 2 escreve na aeronave (#152)
  out.wpmlVersion = normalizeWpmlVersion(
    p.wpmlVersion ?? AIRCRAFT[out.drone?.aircraftId]?.wpmlReference,
  )
  if (typeof p.wpmlChosen === 'boolean') out.wpmlChosen = p.wpmlChosen
  const checklist = readFieldLog(p.checklist)
  if (checklist) out.checklist = checklist
  if (!oldCells) return out
  out.oldCells = { ...oldCells, note: p.divisionNote ?? null }
  return settleDivision(out, checklist)
}

/**
 * Configuração dos GCP: `enabled`, `count` (null = automático) e `manual`,
 * os alvos arrastados no mapa pelo id do GCP (só os pontos válidos).
 */
function normalizeGcpConfig(g) {
  const out = {
    enabled: g.enabled === true,
    count: Number.isInteger(g.count) && g.count > 0 ? g.count : null,
  }
  // só quando o ficheiro o traz (os anteriores ao campo abrem com a omissão)
  if (isObject(g.manual)) {
    const manual = {}
    for (const [k, v] of Object.entries(g.manual)) {
      if (/^[A-Za-z0-9_-]{1,20}$/.test(k) && isPoint(v)) manual[k] = [v[0], v[1]]
    }
    out.manual = manual
  }
  return out
}

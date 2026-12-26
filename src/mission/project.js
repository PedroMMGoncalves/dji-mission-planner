/**
 * Ficheiro de projecto (e gravação automática): o que se guarda e como se
 * lê um projecto guardado — de hoje ou de uma versão antiga. Lógica pura;
 * o App.jsx só distribui o resultado pelo estado.
 *
 * v1: droneId (perfil único) · v2: drone {aircraftId, payloadId}, e a duração
 * de bateria passou de `split.batteryMin` para `batteryByCombo`. Desde o
 * equipamento (Configuração), a missão guarda `battery` {batteryId,
 * usefulMin}: o tempo útil por voo, já com a reserva de aterragem, e a
 * reserva `split.reservePct` fica a 0. Um projecto sem `battery` é anterior:
 * abre com o tempo útil equivalente (legacyUsefulMin), para os blocos não
 * mudarem.
 *
 * Bases múltiplas: `bases` [{id, label, point, radiusM}] e as atribuições
 * manuais `blockBase` {idDoBloco: idDaBase}. A base única antiga
 * (`basePoint`) abre como base A. As atribuições e as células desactivadas
 * gravam-se com a disposição de blocos em que foram feitas (`blockBaseLayout`
 * e `disabledTilesLayout`, splitChoices.js, #192); sem ela, ou com ela
 * estragada, refaz-se a de então quando se sabe qual era (withChoiceLayouts) e,
 * quando não, valem para a primeira com que o projecto abre e pede-se ao
 * operador que as confirme (choicesToConfirm). A resposta grava-se
 * (`confirmChoices`: true por confirmar, false respondido), e não se deduz outra
 * vez da falta da disposição. O mosaico de quadrados passou a
 * buildSquareMosaic (`split.mosaic` 2): as células desactivadas de um
 * projecto anterior são traduzidas para o mosaico novo (mosaicLegacy.js),
 * e as orientações: num mosaico manual mantém-se a guardada, na divisão por
 * bateria os quadrados passam a seguir as faixas.
 *
 * Acções de segurança (`safety`, src/mission/safety.js): fim da missão e
 * sinal perdido, as mesmas em todos os modos. Um projecto sem elas abre com
 * as omissões (regressar à base; interromper e regressar).
 *
 * Versão do WPML (`wpmlVersion`): o namespace dos dois ficheiros do KMZ, de
 * todos os modos (WPML_VERSIONS, src/utils/exporters.js). Um projecto sem
 * ela, ou com uma que não é da lista, abre com a 1.0.2.
 */
import { KIND_PARAMS } from './modeMemory.js'
import { slackPctOf } from './batteryBlocks.js'
import { NO_LAYOUT, dropUnknown, layoutToSave } from './splitChoices.js'
import {
  AIRCRAFT,
  DEFAULT_SELECTION,
  PAYLOADS,
  isGeophysical,
  batteryMinFor,
  migrateDroneSelection,
  normalizeCustomEnums,
} from '../data/drones.js'
import { EQUIPMENT_LIMITS, legacyUsefulMin } from './equipment.js'
import { normalizeFaceConfig } from '../utils/faceMode.js'
import { normalizeOrbitConfig } from '../utils/orbit.js'
import { normalizeCorridorConfig } from '../utils/corridor.js'
import { normalizeCircularConfig } from '../utils/circular.js'
import { legacyBases, normalizeBases, normalizeBlockBase } from './bases.js'
import { normalizeObstacleM } from './viewshedPlan.js'
import { normalizeSafety } from './safety.js'
import { DEFAULT_ANCHOR, DEFAULT_PARAMS } from './defaults.js'
import { anchorArea } from '../utils/geo.js'
import { DEFAULT_WPML_VERSION, WPML_VERSIONS, safeFileStem } from '../utils/exporters.js'

export const PROJECT_VERSION = 2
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
  'bases',
  'blockBase',
  'blockBaseLayout',
  'disabledTiles',
  'disabledTilesLayout',
  'confirmChoices',
  'terrainFollow',
  'modeMemory',
  'gcpConfig',
  'obstacleHeightM',
  'safety',
  'wpmlVersion',
  'demFile',
]
/** Esquema JSON (draft 2020-12) do ficheiro v2, servido com a aplicação: public/schema/. */
export const PROJECT_SCHEMA_URL =
  'https://pedrommgoncalves.github.io/dji-mission-planner/schema/project-v2.schema.json'
export const PROJECT_STORAGE_KEY = 'dji-mission-planner:project:v1'
export const MISSION_MODES = ['area', 'face', 'orbit', 'corridor', 'circular']
/**
 * Geração da divisão em células a que se referem os índices das células
 * desactivadas e as atribuições a bases: 2 = quadrados (buildSquareMosaic,
 * src/mission/squareMosaic.js); 3 = os mesmos na «Quadrícula» e, na
 * «Bateria», blocos rectangulares quando dão menos voos
 * (src/mission/batteryBlocks.js, #174). Um projecto gravado na «Bateria» com
 * a 2 fica na 2, com os quadrados que tinha, até o operador pedir a nova.
 */
export const MOSAIC_VERSION = 3
const SQUARES_VERSION = 2
/**
 * O mosaico anterior à marca: só enquanto as células desactivadas esperam por
 * uma divisão em células, para o ficheiro gravado entretanto o continuar a dizer.
 */
const OLD_GRID_VERSION = 1

/** O maior «Lado máx. (VLOS)» que o painel aceita (m): acima dele, só um ficheiro mexido à mão. */
export const MAX_SIDE_M = 5000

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
    bases,
    blockBase,
    blockBaseLayout,
    disabledTiles,
    disabledTilesLayout,
    confirmChoices,
    terrainFollow,
    modeMemory,
    gcpConfig,
    obstacleHeightM,
    demFile,
    safety,
    wpmlVersion,
  } = state
  const tilesLayout = layoutToSave(disabledTilesLayout, disabledTiles ?? [])
  const tilesPending = [...(disabledTiles ?? [])].length > 0 && !tilesLayout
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
      ? { batteryId: battery.batteryId ?? null, usefulMin: battery.usefulMin }
      : undefined,
    inspectPoints,
    missionMode,
    faceConfig,
    corridorConfig,
    orbitConfig,
    circularConfig,
    params,
    // os índices das células desactivadas são do mosaico desta geração
    split: split ? { ...split, mosaic: mosaicToSave(split.mosaic, tilesPending) } : split,
    anchor,
    ring,
    holes,
    // as células de uma área importada em partes («Usar todas as partes como
    // células»): sem elas o projecto reabria só com a maior parte (M3-C3).
    // Com a área vinda da âncora as células regeneram-se dela e não se gravam
    cells: areaOrigin !== 'anchor' && Array.isArray(cells) && cells.length ? cells : undefined,
    areaOrigin,
    bases: (bases ?? []).map((b) => ({
      id: b.id,
      label: b.label,
      point: b.point,
      radiusM: b.radiusM ?? null,
    })),
    blockBase: { ...(blockBase ?? {}) },
    // os blocos a que os números acima se referem (#192)
    blockBaseLayout: layoutToSave(blockBaseLayout, Object.keys(blockBase ?? {})),
    disabledTiles: [...(disabledTiles ?? [])],
    disabledTilesLayout: tilesLayout,
    // o operador ainda as tem de confirmar (true), ou já não há o que perguntar
    confirmChoices: hasChoices && typeof confirmChoices === 'boolean' ? confirmChoices : undefined,
    terrainFollow,
    // o que a Geofísica (ou os outros modos) tinha ao sair-se dela (#145)
    modeMemory: modeMemory ?? undefined,
    gcpConfig,
    // bacias de visão: vegetação e obstáculos a somar a um MDT (m)
    obstacleHeightM: normalizeObstacleM(obstacleHeightM),
    // fim da missão e sinal perdido (WPML missionConfig)
    safety: normalizeSafety(safety),
    // o namespace WPML dos dois ficheiros do KMZ
    wpmlVersion: normalizeWpmlVersion(wpmlVersion),
    // o ficheiro de relevo não vai no projecto: só o nome e se é MDT ou
    // MDS, para a escolha voltar quando o mesmo ficheiro for reimportado
    demFile: normalizeDemFile(demFile) ?? undefined,
  }
}

/** A geração do mosaico a gravar; a antiga só com células à espera dela. */
function mosaicToSave(mosaic, pending) {
  if (mosaic === OLD_GRID_VERSION) return pending ? OLD_GRID_VERSION : SQUARES_VERSION
  return mosaic === SQUARES_VERSION ? SQUARES_VERSION : MOSAIC_VERSION
}

/**
 * A memória do outro lado (src/mission/modeMemory.js), ou null.
 * @param {any} v
 * @returns {import('./modeMemory.js').KindMemory|null}
 */
function normalizeModeMemory(v) {
  if (!isObject(v) || !isObject(v.drone) || !isObject(v.params)) return null
  const drone = migrateDroneSelection(v.drone)
  if (drone.payloadId !== v.drone.payloadId) return null
  const params = normalizeParams(v.params)
  const modes = ['none', 'area', 'lines', 'blocks', 'battery', 'tiles']
  const tol = Number(v.terrainFollow?.tolerance)
  return {
    drone,
    params: Object.fromEntries(KIND_PARAMS.filter((k) => k in params).map((k) => [k, params[k]])),
    splitMode: modes.includes(v.splitMode) ? v.splitMode : 'none',
    terrainFollow: {
      enabled: v.terrainFollow?.enabled === true,
      tolerance: tol >= 1 ? Math.min(20, tol) : 5,
    },
    // a bateria desse lado, com o tempo útil posto à mão (null segue o equipamento)
    ...(isObject(v.battery)
      ? {
          battery: {
            aircraftId: drone.aircraftId,
            batteryId:
              typeof v.battery.batteryId === 'string' && v.battery.batteryId.trim()
                ? v.battery.batteryId.trim()
                : null,
            usefulMin: clampUseful(v.battery.usefulMin),
          },
        }
      : {}),
    areaRing:
      Array.isArray(v.areaRing) &&
      v.areaRing.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))
        ? v.areaRing
        : null,
  }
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
 * Lê um projecto guardado (v1 ou v2). Devolve null se não for um projecto;
 * senão um objecto só com os campos presentes e já normalizados, pronto a
 * ser distribuído pelo estado. Campos:
 *  - drone: selecção migrada (v1 droneId → v2), ou ausente
 *  - battery: {aircraftId, batteryId, usefulMin} — sempre presente; ver
 *    readMissionBattery (migração dos projectos anteriores ao equipamento)
 *  - split: sem o batteryMin antigo e sempre com reservePct 0 (a reserva
 *    vive no tempo útil)
 *  - inspectPoints: só os pontos com coordenadas; nextInspectId para o contador
 *  - disabledTiles: Set; ring só quando é array
 *  - bases: lista normalizada (a `basePoint` antiga passa a base A);
 *    blockBase: só atribuições a bases existentes
 *  - blockBaseLayout, disabledTilesLayout: a disposição de blocos das escolhas,
 *    só quando se lê (normalizeLayout); sem disposição ainda, a de cada divisão
 *    em células a que se podem referir (`by`). Os números que a disposição não
 *    tem saem das escolhas, contados em `missing` (dropUnknown)
 *  - confirmChoices: true por confirmar, false respondido, ausente nos
 *    projectos que não o perguntavam (choicesToConfirm)
 *  - choicesInDoubt: true quando as escolhas de uma divisão em células vêm sem a
 *    disposição e sem se dizer de que mosaico são (split.mosaic)
 *  - split.maxSide: até MAX_SIDE_M
 *  - split.tileOrientationAuto: os projectos anteriores ao campo ficam com a
 *    orientação guardada num mosaico manual e seguem as faixas na divisão
 *    por bateria (que não tinha orientação na interface)
 *  - obstacleHeightM: vegetação e obstáculos das bacias de visão, 0-60 m
 *  - demFile: nome e tipo (MDT/MDS) do ficheiro de relevo importado, ou null
 *    (0 nos projectos anteriores)
 *  - safety: acções de segurança, sempre presente (as omissões nos
 *    projectos anteriores)
 *  - wpmlVersion: o namespace WPML, sempre presente (1.0.2 nos projectos
 *    anteriores e num valor fora da lista)
 *  - legacyMosaic: {disabled: Set, basePoint} quando um projecto anterior ao
 *    mosaico novo tinha células desactivadas; disabledTiles fica vazio até a
 *    geometria as traduzir (legacyDisabledForMosaic)
 */
export function normalizeProject(p) {
  if (!p || (p.version !== 1 && p.version !== 2)) return null
  // Geometria validada à entrada (M3-C5): um anel, um buraco, uma célula ou
  // um centro com coordenadas que não são números deixavam a página em
  // branco — e, vindos do localStorage, em todos os arranques. Um ficheiro
  // assim é recusado (null), não aberto a meio
  const ring = p.ring == null ? null : Array.isArray(p.ring) ? p.ring : undefined
  if (ring === undefined || (ring && !validRing(ring))) return null
  const holes = Array.isArray(p.holes) ? p.holes : []
  if (!holes.every((h) => validRing(h))) return null
  const cells = Array.isArray(p.cells) ? p.cells : null
  if (cells && !cells.every((c) => validRing(c))) return null
  const out = {}
  if (typeof p.missionName === 'string') out.missionName = p.missionName.trim().slice(0, 200)
  if (p.drone || p.droneId) out.drone = migrateDroneSelection(p.drone ?? p.droneId)
  // os enums do sensor próprio: só inteiros, e a escolha só quando confirmada
  // (um projecto anterior traz 60 e 50 sem confirmação: fica por confirmar)
  if (isObject(p.custom)) out.custom = normalizeCustomEnums(p.custom)
  if (isObject(p.payloadTuning)) out.payloadTuning = p.payloadTuning
  if (isObject(p.params)) out.params = normalizeParams(p.params)
  const { batteryMin: _v1BatteryMin, ...restSplit } = isObject(p.split) ? p.split : {}
  out.battery = readMissionBattery(p, out.drone ?? DEFAULT_SELECTION)
  // a reserva já está no tempo útil: os consumidores (blocos, lado do
  // quadrado, preflight, resumo) recebem reservePct 0 e não a aplicam outra vez
  out.split = { ...restSplit, reservePct: 0 }
  if ('slackPct' in restSplit) out.split.slackPct = slackPctOf(restSplit)
  // o cálculo dos blocos cresce com o tecto: sem limite, a página não respondia
  if (restSplit.maxSide > MAX_SIDE_M) out.split.maxSide = MAX_SIDE_M
  if (typeof restSplit.tileOrientationAuto !== 'boolean')
    out.split.tileOrientationAuto = restSplit.mode !== 'tiles'
  if (MISSION_MODES.includes(p.missionMode)) out.missionMode = p.missionMode
  if (p.faceConfig) out.faceConfig = normalizeFaceConfig(p.faceConfig)
  if (p.orbitConfig) out.orbitConfig = normalizeOrbitConfig(p.orbitConfig)
  if (p.corridorConfig) out.corridorConfig = normalizeCorridorConfig(p.corridorConfig)
  if (p.circularConfig) out.circularConfig = normalizeCircularConfig(p.circularConfig)
  // projectos guardados antes do marcador `enabled`: a missão circular existia
  // se o projecto foi guardado no separador circular
  if (out.circularConfig && p.circularConfig.enabled === undefined && p.missionMode === 'circular')
    out.circularConfig.enabled = true
  if (Array.isArray(p.inspectPoints)) {
    // só pontos com coordenadas; um id que não seja inteiro é refeito
    const pts = p.inspectPoints.filter((q) => isObject(q) && isPoint(q.point))
    let next = pts.reduce((mx, q) => (Number.isInteger(q.id) ? Math.max(mx, q.id + 1) : mx), 1)
    out.inspectPoints = pts.map((q) => (Number.isInteger(q.id) ? q : { ...q, id: next++ }))
    out.nextInspectId = next
  }
  if (isObject(p.anchor)) out.anchor = normalizeAnchor(p.anchor)
  if (ring) out.ring = ring
  out.holes = holes
  if (cells && cells.length) out.cells = cells
  out.areaOrigin = p.areaOrigin === 'draw' || p.areaOrigin === 'anchor' ? p.areaOrigin : null
  if (typeof p.appVersion === 'string' && /^\d+\.\d+\.\d+/.test(p.appVersion))
    out.appVersion = p.appVersion
  out.bases = Array.isArray(p.bases) ? normalizeBases(p.bases) : legacyBases(p.basePoint)
  out.blockBase = normalizeBlockBase(p.blockBase, out.bases)
  const cellMode = restSplit.mode === 'tiles' || restSplit.mode === 'battery'
  const layoutOf = (v, ids) => {
    const layout = normalizeLayout(v, ids)
    // já nessa divisão, as células são as dela
    return (cellMode && layout?.by?.[restSplit.mode]) || layout
  }
  const baseLayout = layoutOf(p.blockBaseLayout, Object.keys(out.blockBase))
  if (baseLayout) {
    // num corte por linhas ficam as que faltam na disposição, contadas (manualFor):
    // gravado antes de o relevo chegar, tinha voos a menos
    const st = { ...baseLayout, map: out.blockBase }
    const { map, lost: _lost, ...layout } = cellMode ? dropUnknown(st) : st
    out.blockBase = map
    out.blockBaseLayout = layout
  }
  const disabled = new Set(
    (Array.isArray(p.disabledTiles) ? p.disabledTiles : []).filter(
      (i) => Number.isInteger(i) && i >= 0,
    ),
  )
  const known = restSplit.mosaic === MOSAIC_VERSION || restSplit.mosaic === SQUARES_VERSION
  const legacyMosaic = !known && cellMode && disabled.size > 0
  if (legacyMosaic) {
    out.legacyMosaic = {
      disabled,
      basePoint: Array.isArray(p.basePoint) ? p.basePoint : null,
      tileOrientation: Number.isFinite(restSplit.tileOrientation) ? restSplit.tileOrientation : 0,
    }
    out.disabledTiles = new Set()
  } else {
    out.disabledTiles = disabled
    const tilesLayout = layoutOf(p.disabledTilesLayout, disabled)
    if (tilesLayout) {
      const { disabled: kept, ...layout } = dropUnknown({ ...tilesLayout, disabled })
      out.disabledTiles = kept
      out.disabledTilesLayout = layout
    }
  }
  const someBases = Object.keys(out.blockBase).length > 0
  // a resposta era para a disposição que vinha com ela: se se estragou, já não vale
  const spoiled =
    (someBases && p.blockBaseLayout != null && !out.blockBaseLayout) ||
    (disabled.size > 0 && p.disabledTilesLayout != null && !out.disabledTilesLayout)
  if (typeof p.confirmChoices === 'boolean' && (disabled.size > 0 || someBases) && !spoiled)
    out.confirmChoices = p.confirmChoices
  if (!known && cellMode && (disabled.size > 0 || (someBases && !out.blockBaseLayout)))
    out.choicesInDoubt = true
  // a divisão por bateria de um projecto anterior aos blocos rectangulares fica
  // com os quadrados, também quando se gravou noutra divisão com escolhas feitas
  // neles; nas células da «Quadrícula» nada muda com a versão
  const fromSquares =
    restSplit.mode === 'battery' ||
    p.modeMemory?.splitMode === 'battery' ||
    (!cellMode && disabled.size > 0) ||
    (!cellMode && !hasFlights(restSplit.mode) && Object.keys(out.blockBase).length > 0)
  out.split.mosaic =
    restSplit.mosaic === MOSAIC_VERSION || !fromSquares
      ? MOSAIC_VERSION
      : !known && !cellMode && disabled.size > 0 && !out.disabledTilesLayout
        ? OLD_GRID_VERSION
        : SQUARES_VERSION
  if (isObject(p.terrainFollow)) out.terrainFollow = p.terrainFollow
  out.modeMemory = normalizeModeMemory(p.modeMemory)
  // o magnetómetro só se voa na área: um projecto antigo que o traga noutro
  // modo abre na Geofísica, em vez de mostrar outro sensor na lista (#145)
  if (out.missionMode && isGeophysical(PAYLOADS[out.drone?.payloadId])) out.missionMode = 'area'
  if (isObject(p.gcpConfig)) out.gcpConfig = normalizeGcpConfig(p.gcpConfig)
  out.obstacleHeightM = normalizeObstacleM(p.obstacleHeightM)
  out.demFile = normalizeDemFile(p.demFile)
  out.safety = normalizeSafety(p.safety)
  // sem o campo, a versão que o Pilot 2 escreve na aeronave (#152)
  out.wpmlVersion = normalizeWpmlVersion(
    p.wpmlVersion ?? AIRCRAFT[out.drone?.aircraftId]?.wpmlReference,
  )
  return out
}

/**
 * A disposição de blocos lida de um ficheiro, ou null: a chave, o contorno da
 * área e as células das escolhas (`ids`), cada uma com o seu contorno; ou, por
 * escolher ainda, a de cada divisão em células (`by`). Com qualquer parte
 * estragada, ou sem célula nenhuma das escolhidas, não se aproveita nada. Se
 * faltarem só algumas, ficam as outras (dropUnknown diz as que faltam). As linhas dos voos (#202) são à
 * parte: sem elas, ou com elas estragadas, comparam-se os contornos.
 * @param {any} v
 * @param {Iterable<string|number>} ids
 * @returns {import('./splitChoices.js').ChoiceLayout|null}
 */
function normalizeLayout(v, ids) {
  const want = [...ids].map(String)
  if (want.length === 0 || !isObject(v)) return null
  if (v.key === undefined && isObject(v.by)) {
    const by = ['tiles', 'battery']
      .map((m) => [m, isObject(v.by[m]) && !v.by[m].by ? normalizeLayout(v.by[m], ids) : null])
      .filter(([, l]) => l)
    return by.length ? { ...NO_LAYOUT, by: Object.fromEntries(by) } : null
  }
  if (typeof v.key !== 'string' || !v.key || !validRing(v.ring) || !Array.isArray(v.cells))
    return null
  // (um voo de uma só linha tem por contorno um segmento)
  const ok = (c) =>
    isObject(c) &&
    Number.isInteger(c.id) &&
    c.id >= 0 &&
    Array.isArray(c.ring) &&
    c.ring.length >= 2 &&
    c.ring.every(isPoint)
  if (!v.cells.every(ok)) return null
  const have = new Set(v.cells.map((c) => String(c.id)))
  if (have.size !== v.cells.length || !want.some((id) => have.has(id))) return null
  const withLines = v.cells.every(
    (c) =>
      Array.isArray(c.lines) &&
      c.lines.length > 0 &&
      c.lines.every((l) => Array.isArray(l) && l.length === 2 && l.every(isPoint)),
  )
  const linesOf = ({ lines, nadirFrom }) => ({
    lines,
    ...(Number.isInteger(nadirFrom) && nadirFrom >= 0 ? { nadirFrom } : {}),
  })
  return {
    key: v.key,
    ring: v.ring,
    cells: v.cells.map((c) => ({ id: c.id, ring: c.ring, ...(withLines ? linesOf(c) : {}) })),
  }
}

/** Um modo que parte as linhas em voos, sem células. */
const hasFlights = (mode) => mode === 'lines' || mode === 'area' || mode === 'blocks'

function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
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
  for (const k of ['length', 'width']) if (positive(a[k])) out[k] = a[k]
  if (typeof a.orientation === 'number' && Number.isFinite(a.orientation))
    out.orientation = ((a.orientation % 360) + 360) % 360
  if (a.shape === 'rect' || a.shape === 'square') out.shape = a.shape
  for (const k of ['cols', 'rows']) if (Number.isInteger(a[k]) && a[k] >= 1) out[k] = a[k]
  return out
}

/**
 * Parâmetros de voo lidos de um ficheiro: só as chaves que existem na
 * omissão, cada uma com o tipo da omissão (números finitos, booleanos,
 * texto); o resto fica de fora e o App preenche com DEFAULT_PARAMS.
 */
export function normalizeParams(params) {
  const out = {}
  if (!isObject(params)) return out
  for (const [k, def] of Object.entries(DEFAULT_PARAMS)) {
    const v = params[k]
    if (v === undefined) continue
    if (typeof def === 'number') {
      if (typeof v === 'number' && Number.isFinite(v)) out[k] = v
    } else if (typeof def === 'boolean') {
      if (typeof v === 'boolean') out[k] = v
    } else if (typeof v === typeof def) out[k] = v
  }
  return out
}

/** Número finito positivo, ou null. */
function positive(v) {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null
}

/** Tempo útil limitado ao intervalo do equipamento (1-120 min), ou null. */
function clampUseful(v) {
  const n = positive(v)
  if (n === null) return null
  const { min, max } = EQUIPMENT_LIMITS.usefulMin
  return Math.min(max, Math.max(min, n))
}

/**
 * Bateria da missão guardada no projecto, já com a reserva incorporada:
 *  - com `battery` (projectos de hoje): o tipo e o tempo útil guardados. Uma
 *    reserva > 0 ao lado (ficheiro editado à mão) entra no tempo útil, para
 *    não ficar escondida;
 *  - sem `battery` (projectos anteriores ao equipamento): a duração NOMINAL
 *    (split.batteryMin do v1, o override de batteryByCombo da combinação, ou
 *    a da aeronave no catálogo) com a reserva split.reservePct (30 % quando
 *    falta) passa a tempo útil por legacyUsefulMin — os blocos ficam como
 *    estavam (ao meio minuto). O tipo fica por escolher (a bateria por
 *    omissão do equipamento).
 * @param {any} p projecto lido
 * @param {{aircraftId: string, payloadId: string}} drone selecção já migrada
 * @returns {{aircraftId: string, batteryId: string|null, usefulMin: number|null}}
 */
function readMissionBattery(p, drone) {
  const reserve = isObject(p.split) ? positive(p.split.reservePct) : null
  if (isObject(p.battery)) {
    const id = typeof p.battery.batteryId === 'string' ? p.battery.batteryId.trim() : ''
    let usefulMin = clampUseful(p.battery.usefulMin)
    if (usefulMin !== null && reserve !== null)
      usefulMin = clampUseful(legacyUsefulMin(usefulMin, reserve))
    return { aircraftId: drone.aircraftId, batteryId: id || null, usefulMin }
  }
  const aircraft = AIRCRAFT[drone.aircraftId] ?? AIRCRAFT[DEFAULT_SELECTION.aircraftId]
  const nominal =
    positive(isObject(p.split) ? p.split.batteryMin : null) ??
    batteryMinFor(aircraft, drone.payloadId, isObject(p.batteryByCombo) ? p.batteryByCombo : {})
  const legacyReserve =
    isObject(p.split) && Number.isFinite(p.split.reservePct) ? p.split.reservePct : 30
  return {
    aircraftId: drone.aircraftId,
    batteryId: null,
    usefulMin: clampUseful(legacyUsefulMin(nominal, legacyReserve)),
  }
}

/** As escolhas gravadas só com o número da célula ou do voo, sem a sua divisão. */
const withoutLayout = (n) => ({
  tiles: (n?.disabledTiles?.size ?? 0) > 0 && !n.disabledTilesLayout?.key,
  manual: Object.keys(n?.blockBase ?? {}).length > 0 && !n.blockBaseLayout?.key,
})

/**
 * As escolhas do projecto que o operador tem de confirmar: os blocos desligados
 * (`tiles`) e as bases à mão (`manual`). Num ficheiro que já traz a resposta
 * (`confirmChoices`) é ela que vale. Nos outros, são as que se gravaram só com o
 * número, antes de guardarem a divisão (#192), quando não se sabe ao certo a que
 * blocos se referem:
 * - numa divisão sem células, ou nos blocos rectangulares: os voos podem ter
 *   mudado desde então (#201), e as células desligadas tanto podem ser da
 *   «Quadrícula» como da «Bateria»;
 * - nos quadrados, que se refazem (withChoiceLayouts): se não se refizeram, se um
 *   dos números não existe neles, ou se não se sabe com que conta se fizeram
 *   (`choicesInDoubt`).
 * @param {any} n projecto normalizado (normalizeProject)
 * @param {any} [opened] o mesmo, depois de withChoiceLayouts
 * @returns {{tiles: boolean, manual: boolean}}
 */
export function doubtfulChoices(n, opened = null) {
  if (!n) return { tiles: false, manual: false }
  if (typeof n.confirmChoices === 'boolean')
    return { tiles: n.confirmChoices, manual: n.confirmChoices }
  const bare = withoutLayout(n)
  const tiles = bare.tiles || Boolean(n.legacyMosaic) || n.disabledTilesLayout?.missing > 0
  // as bases de uma grelha referem-se às células dela, que vêm no projecto
  const manual = (bare.manual && !hasGrid(n)) || n.blockBaseLayout?.missing > 0
  const mode = n.split?.mode
  const squares = mode === 'tiles' || (mode === 'battery' && n.split.mosaic !== MOSAIC_VERSION)
  if (!squares || n.choicesInDoubt || opened?.choicesInDoubt) return { tiles, manual }
  const still = withoutLayout(opened)
  return {
    tiles: tiles && (still.tiles || !bare.tiles),
    manual: manual && (still.manual || !bare.manual),
  }
}

/** Há escolhas a confirmar (doubtfulChoices)? */
export function choicesToConfirm(n, opened = null) {
  const { tiles, manual } = doubtfulChoices(n, opened)
  return tiles || manual
}

/** As células da área vêm no projecto: partes importadas ou a grelha da âncora. */
function hasGrid(n) {
  if (n.cells?.length) return true
  if (n.areaOrigin !== 'anchor') return false
  return Boolean(anchorArea({ ...DEFAULT_ANCHOR, ...(n.anchor ?? {}) })?.cells?.length)
}

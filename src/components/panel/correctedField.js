// Um valor corrigido do projecto que se abriu, como o cartão 1 o diz: com o nome
// que o campo tem na interface. Lógica pura.
import { PAYLOADS, payloadLabel } from '../../data/drones.js'
import { followsEquipment } from '../../mission/projectMigration.js'

/**
 * O texto da interface de cada campo, por parte do ficheiro (`self`: a parte
 * inteira); os que não estão aqui dizem-se pelo nome no ficheiro.
 * @type {Record<string, Record<string, string>>}
 */
export const FIELD_NAMES = {
  drone: {
    self: 'ap.title',
    aircraftId: 'cards.aircraft',
    payloadId: 'cp.drone.payload',
    payloadPositionIndex: 'cp.drone.position',
  },
  droneId: {
    self: 'ap.title',
  },
  missionMode: {
    self: 'mode.nav',
  },
  wpmlVersion: {
    self: 'safety.wpmlVersion',
  },
  wpmlChosen: {
    self: 'safety.wpmlVersion',
  },
  params: {
    self: 'cards.flight',
    altitude: 'cards.correctedAltitude',
    speed: 'cp.flight.speed',
    frontOverlap: 'cp.flight.frontOverlap',
    sideOverlap: 'cp.flight.sideOverlap',
    angle: 'cards.lineAzimuth',
    bufferPct: 'cp.buffer.title',
    triggerMode: 'cp.flight.triggerBy',
    spacingMode: 'cp.flight.manualSpacing',
    manualSpacing: 'cp.flight.lineDistance',
    intervalMode: 'cp.flight.manualInterval',
    manualIntervalM: 'cp.flight.intervalValue',
    manualIntervalS: 'cp.flight.intervalValue',
    crosshatch: 'cp.orientation.crosshatch',
    includeNadir: 'cp.orientation.includeNadir',
    gimbalPitch: 'cp.flight.gimbalPitch',
    smartOblique: 'cp.orientation.smartOblique',
    smartObliquePitch: 'cp.orientation.smartObliquePitch',
    overshoot: 'cp.flight.overshoot',
    tieLine: 'cp.orientation.tieLine',
    waypointStops: 'cp.flight.stops',
    headingMode: 'cp.flight.headingMode',
    headingDeg: 'cp.flight.headingDeg',
    magCutS: 'cp.mag.cut',
    magLineChangeS: 'cp.mag.lineChange',
    magOverheadMin: 'cp.mag.overhead',
    magGroundMin: 'cp.mag.ground',
    magObjective: 'cp.mag.objective',
    magMinSourceM: 'cp.mag.minSource',
    magStrikeOn: 'cp.mag.strike',
    magStrikeDeg: 'cp.mag.strikeDeg',
    magControlEvery: 'cp.mag.controlEvery',
    magCornerControl: 'cp.mag.cornerControl',
    magOverlapLines: 'cp.mag.overlapLines',
    magReciprocal: 'cp.mag.reciprocal',
    magMargin: 'cp.mag.margin',
    magMarginM: 'cp.mag.marginM',
    magCalibration: 'cp.mag.cal',
    magCalPlaced: 'bases.calPoint',
  },
  split: {
    self: 'cards.split',
    mode: 'cards.split',
    blockShape: 'cp.split.blockShape',
    blockLengthAuto: 'cp.split.blockLengthAuto',
    blockLengthM: 'cp.split.blockLength',
    maxAreaHa: 'cp.split.maxAreaPerBlock',
    maxSide: 'cp.split.maxSide',
    slackPct: 'cp.split.slackPct',
    noFlyZones: 'cp.zones.nofly',
    noFlyMarginM: 'cp.zones.margin',
    outsideZones: 'cp.zones.title',
    zoneNumbers: 'cp.zones.title',
    cutZones: 'cp.zones.title',
    fixedFlights: 'cp.split.fixed',
    keptCells: 'cards.split',
    tileSize: 'cp.split.tileSideLabel',
    tileOrientation: 'cp.split.meshOrientation',
    tileOrientationAuto: 'cp.split.orientationAuto',
  },
  battery: {
    self: 'cp.split.batteryType',
    batteryId: 'cp.split.batteryType',
    usefulMin: 'cp.split.usefulMin',
  },
  terrainFollow: {
    self: 'cp.terrain.follow',
    enabled: 'cp.terrain.follow',
    tolerance: 'cp.terrain.tolerance',
  },
  anchor: {
    self: 'cards.anchorShape',
    shape: 'cards.anchorShape',
    length: 'cp.area.length',
    width: 'cp.area.width',
    orientation: 'cp.area.orientation',
    cols: 'cp.area.cols',
    rows: 'cp.area.rows',
  },
  holes: {
    self: 'cp.zones.title',
  },
  cells: {
    self: 'cards.cells',
  },
  bases: {
    self: 'bases.title',
  },
  basePoint: {
    self: 'bases.title',
  },
  blockBase: {
    self: 'cards.correctedBlockBases',
  },
  inspectPoints: {
    self: 'cards.extras.inspect',
  },
  modeMemory: {
    self: 'cards.correctedMemory',
  },
  custom: {
    self: 'cards.sensor',
    mode: 'cards.sensorKind',
    sensorWidth: 'cp.drone.sensorWidth',
    sensorHeight: 'cp.drone.sensorHeight',
    focalLength: 'cp.drone.focalLength',
    imageWidth: 'cp.drone.imageWidth',
    fov: 'cp.drone.fov',
    droneEnumValue: 'cp.drone.declaredAircraft',
    payloadEnumValue: 'cp.drone.declaredCamera',
    enumsConfirmed: 'cp.drone.declares',
  },
  faceConfig: {
    self: 'mode.face',
    heightM: 'fp.params.height',
    standoffM: 'fp.params.standoff',
    verticalOverlapPct: 'fp.params.vOverlap',
    horizontalOverlapPct: 'fp.params.hOverlap',
    minClearanceM: 'fp.params.minClearance',
    speedMS: 'fp.params.speed',
    gimbalPitch: 'fp.params.gimbal',
    hoverS: 'fp.params.hover',
  },
  orbitConfig: {
    self: 'mode.orbit',
    radiusM: 'op.geom.radius',
    levelCount: 'op.geom.levels',
    levelStartM: 'op.geom.firstLevel',
    levelStepM: 'op.geom.step',
    horizontalOverlapPct: 'op.geom.overlap',
    speedMS: 'op.geom.speed',
  },
  corridorConfig: {
    self: 'mode.corridor',
    bufferM: 'co.params.buffer',
    altitude: 'co.params.altitude',
    frontOverlap: 'co.params.frontOverlap',
    sideOverlap: 'co.params.sideOverlap',
    speedMS: 'co.params.speed',
  },
  circularConfig: {
    self: 'mode.circular',
    radiusM: 'ci.params.radius',
    overlapPct: 'ci.params.overlap',
    gimbalPitch: 'ci.params.pitch',
    speedMS: 'ci.params.speed',
    altitude: 'ci.params.altitude',
    frontOverlap: 'ci.params.frontOverlap',
  },
  gcpConfig: {
    self: 'cards.extras.gcp',
    enabled: 'cp.gcp.plan',
    count: 'cp.gcp.count',
  },
  safety: {
    self: 'safety.title',
    finishAction: 'safety.finish',
    exitOnRCLost: 'safety.rcLost',
    executeRCLostAction: 'safety.rcLostAction',
    takeOffSecurityHeightM: 'safety.takeoffHeight',
    rthHeightM: 'safety.rthHeight',
  },
}

/**
 * Os de cada elemento de uma lista: uma base, um ponto, a afinação de um payload.
 * @type {Record<string, Record<string, string>>}
 */
export const ITEM_NAMES = {
  bases: {
    label: 'cards.correctedBaseName',
    radiusM: 'bases.radius',
  },
  inspectPoints: {
    heightM: 'cp.inspect.height',
    heading: 'cp.inspect.heading',
    gimbalPitch: 'cp.inspect.pitch',
    photo: 'cp.inspect.photo',
  },
  payloadTuning: {
    lensMm: 'cp.drone.lens',
    effectiveFov: 'cp.drone.effectiveFov',
    rateKhz: 'cp.acq.rate',
    returns: 'cp.acq.returns',
    scanMode: 'cp.acq.scan',
    photoSize: 'cp.acq.photo',
    imuCalibration: 'cp.acq.imu',
  },
}

/** A chave do texto de um campo, ou null. */
const keyOf = (table, part, name) =>
  Object.hasOwn(table, part) && Object.hasOwn(table[part], name) ? table[part][name] : null

/** O elemento de uma lista, pelo seu número ou id no ficheiro. */
function itemName(list, id, t) {
  if (list === 'bases') return t('cards.correctedBase', { n: Number(id) + 1 })
  if (list === 'inspectPoints') return t('cards.correctedInspect', { n: Number(id) + 1 })
  if (list === 'blockBase') return t('cards.correctedBlockBase', { n: id })
  if (list === 'payloadTuning' && Object.hasOwn(PAYLOADS, id)) return payloadLabel(PAYLOADS[id], t)
  return null
}

/**
 * O nome do campo na interface, ou null.
 * @param {string} field o caminho no ficheiro
 * @param {(key: string, vars?: Record<string, any>) => string} t
 * @returns {string|null}
 */
function fieldName(field, t) {
  const [part, id = 'self', ...rest] = field.split('.')
  if (part === 'modeMemory' && id !== 'self') {
    const own = [id, ...rest].join('.')
    const name = fieldName(own === 'splitMode' ? 'split.mode' : own, t)
    return name && `${t('cards.correctedMemory')} · ${name}`
  }
  if (part === 'overlapMemory') return t('cards.correctedOverlaps')
  if (part === 'gcpConfig' && rest.length) return t('cards.correctedGcp', { id: rest.join('.') })
  const own = keyOf(FIELD_NAMES, part, id)
  if (own) {
    // «Comprimento» sozinho não diz de quê
    const of = (part === 'anchor' && id !== 'shape') || part.endsWith('Config')
    return of && id !== 'self' && part !== 'gcpConfig'
      ? `${t(FIELD_NAMES[part].self)} · ${t(own)}`
      : t(own)
  }
  const item = itemName(part, id, t)
  if (!item || !rest.length) return item
  const sub = keyOf(ITEM_NAMES, part, rest.join('.'))
  return sub && `${item} · ${t(sub)}`
}

/** Um valor lido do ficheiro, curto e tal como lá está. */
const shown = (v) => (typeof v === 'string' ? `«${v}»` : JSON.stringify(v)).slice(0, 40)

/** Os campos que, a null, ficam no valor que a aplicação calcula. */
const AUTOMATIC = /^(gcpConfig\.count|safety\.rthHeightM)$/

/**
 * O que dizer de um valor corrigido.
 * @param {import('../../mission/projectMigration.js').CorrectedField} c
 * @param {(key: string, vars?: Record<string, any>) => string} t
 * @returns {{name: string|null, change: string|null}} `name` null: o campo não tem nome
 *   na interface; `change` null: o nome já diz tudo
 */
export function correctedField({ field, from, to }, t) {
  if (field === 'areaOrigin') return { name: t('cards.correctedDrawn'), change: null }
  const left = () => {
    if (to !== null) return shown(to)
    if (followsEquipment(field)) return t('cards.correctedEquipment')
    return AUTOMATIC.test(field) ? t('cards.correctedAuto') : t('cards.correctedRemoved')
  }
  return { name: fieldName(field, t), change: `${shown(from)} → ${left()}` }
}

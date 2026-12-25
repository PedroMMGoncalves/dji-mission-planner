/**
 * Equipamento (Configuração > Equipamento): definições operacionais por
 * aeronave que não mudam de missão para missão — alcance visual (VLOS),
 * tipos de bateria com o tempo de voo ÚTIL de cada conjunto, quantos
 * conjuntos a equipa tem — e os valores por omissão da zona de descolagem.
 * Guardado no browser (localStorage), à parte do projecto. Lógica pura: a
 * interface só lê e escreve o objecto devolvido por normalizeEquipment.
 *
 * Tempo útil: minutos de voo por conjunto de baterias JÁ descontada a
 * reserva com que o operador aterra (15-20 %). Não há reserva aplicada por
 * cima — ao contrário do modelo antigo (batteryByCombo com a duração
 * NOMINAL e split.reservePct à parte), que legacyUsefulMin converte.
 *
 * Os enums WPML continuam em src/data/drones.js; aqui só entram os ids de
 * AIRCRAFT. Uma aeronave acrescentada ao catálogo recebe valores por omissão
 * razoáveis (ver defaultAircraftEquipment) sem tocar neste ficheiro.
 */
import { AIRCRAFT } from '../data/drones.js'
import { AppError } from '../utils/appError.js'

export const EQUIPMENT_KEY = 'dji-mission-planner:equipment'
export const EQUIPMENT_VERSION = 1
/** Marcador do ficheiro exportado (equipmentToJson / equipmentFromJson). */
export const EQUIPMENT_KIND = 'dji-mission-planner/equipment'

/**
 * @typedef {object} Battery
 * @property {string} id         identificador único dentro da aeronave
 * @property {string} label      nome mostrado (ex.: "TB60")
 * @property {number} usefulMin  minutos úteis por conjunto (já sem a reserva de aterragem)
 * @property {number|null} count conjuntos que a equipa tem; null = desconhecido
 * @property {number|null} [recharged] conjuntos recarregados num dia, para mais um voo cada;
 *   0 = não se recarrega no campo, null = desconhecido (e então não se diz nada sobre dias)
 * @property {boolean} estimated true quando o tempo é estimado, sem dados de campo
 */

/**
 * @typedef {object} AircraftEquipment
 * @property {number} vlosM            distância a que o operador mantém a aeronave à vista (m)
 * @property {Battery[]} batteries     pelo menos uma
 * @property {string} defaultBatteryId id de uma das baterias
 */

/**
 * @typedef {object} Equipment
 * @property {number} version
 * @property {number} zoneRadiusM     raio da zona de descolagem (m)
 * @property {number} zoneMaxReliefM  desnível máximo aceite na zona de descolagem (m)
 * @property {number} maxFlightsPerBase máximo de voos (blocos) por base na proposta de bases; 0 = sem limite
 * @property {number} eyeHeightM      altura dos olhos do operador acima do chão na base (m), para as bacias de visão
 * @property {number} antennaHeightM  altura da antena do comando acima do chão na base (m), para o rádio (zona de Fresnel)
 * @property {Object<string, AircraftEquipment>} aircraft  chaves = ids de AIRCRAFT
 */

/**
 * @typedef {object} StorageLike
 * @property {(key: string) => (string|null)} getItem
 * @property {(key: string, value: string) => void} setItem
 */

const LIMITS = {
  vlosM: { min: 50, max: 5000 },
  usefulMin: { min: 1, max: 120 },
  count: { min: 0, max: 999 },
  recharged: { min: 0, max: 999 },
  zoneRadiusM: { min: 0, max: 500 },
  zoneMaxReliefM: { min: 1, max: 100 },
  maxFlightsPerBase: { min: 0, max: 50 },
  eyeHeightM: { min: 1, max: 5 },
  antennaHeightM: { min: 1, max: 5 },
}

const DEFAULT_ZONE_RADIUS_M = 100
const DEFAULT_ZONE_MAX_RELIEF_M = 10
/** Sem limite de voos por base na proposta de bases. */
const DEFAULT_MAX_FLIGHTS_PER_BASE = 0
/** Altura dos olhos do operador de pé (a mesma de DEFAULT_EYE_HEIGHT_M em viewshed.js). */
const DEFAULT_EYE_HEIGHT_M = 1.7
/** Antena do comando nas mãos do operador (a mesma de DEFAULT_ANTENNA_HEIGHT_M em viewshed.js). */
const DEFAULT_ANTENNA_HEIGHT_M = 1.5
const GENERIC_VLOS_M = 500
/** Fracção da duração nominal (DJI) tomada como útil quando não há dados de campo. */
const GENERIC_USEFUL_FRACTION = 0.6

/**
 * Valores conhecidos por aeronave. M300 RTK: tempos medidos no campo pela
 * equipa (TB60 25 min, TB65 28 min úteis). Os restantes ainda não têm dados
 * de campo: são estimativas, marcadas `estimated: true`.
 * O M300 abre na TB60 — a mais curta das duas, logo a mais conservadora.
 * @type {Object<string, {vlosM: number, batteries: Battery[], defaultBatteryId: string}>}
 */
const PRESETS = {
  M300RTK: {
    vlosM: 1000,
    batteries: [
      { id: 'TB60', label: 'TB60', usefulMin: 25, count: null, recharged: null, estimated: false },
      { id: 'TB65', label: 'TB65', usefulMin: 28, count: null, recharged: null, estimated: false },
    ],
    defaultBatteryId: 'TB60',
  },
  // TB100: 59 min máximos na folha da DJI (53 em estacionário), medidos com
  // uma H30T; o tempo útil é uma estimativa até haver voos com cada payload
  M400: {
    vlosM: 1000,
    batteries: [
      { id: 'TB100', label: 'TB100', usefulMin: 35, count: null, recharged: null, estimated: true },
    ],
    defaultBatteryId: 'TB100',
  },
  M3E: {
    vlosM: 500,
    batteries: [
      {
        id: 'padrao',
        label: 'Bateria padrão',
        usefulMin: 30,
        count: null,
        recharged: null,
        estimated: true,
      },
    ],
    defaultBatteryId: 'padrao',
  },
  M4T: {
    vlosM: 500,
    batteries: [
      {
        id: 'padrao',
        label: 'Bateria padrão',
        usefulMin: 32,
        count: null,
        recharged: null,
        estimated: true,
      },
    ],
    defaultBatteryId: 'padrao',
  },
  CUSTOM: {
    vlosM: 500,
    batteries: [
      {
        id: 'padrao',
        label: 'Bateria padrão',
        usefulMin: 18,
        count: null,
        recharged: null,
        estimated: true,
      },
    ],
    defaultBatteryId: 'padrao',
  },
}

/** Número finito a partir de um número ou de texto numérico; senão null. */
function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}

/** Limita v a [min, max]; fallback quando v não é um número. */
function clampNum(v, { min, max }, fallback) {
  const n = toNumber(v)
  if (n === null) return fallback
  return Math.min(max, Math.max(min, n))
}

const roundHalf = (x) => Math.round(x * 2) / 2

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

/** Texto aparado, ou '' quando não é texto. */
function cleanText(v) {
  return typeof v === 'string' ? v.trim() : ''
}

/**
 * Equipamento por omissão de uma aeronave: o preset quando existe, senão
 * valores genéricos derivados do catálogo (útil = 60 % da duração nominal,
 * estimado; VLOS 500 m). Devolve sempre cópias novas.
 * @param {{id: string, batteryMin?: number}} aircraft
 * @returns {AircraftEquipment}
 */
export function defaultAircraftEquipment(aircraft) {
  const preset = PRESETS[aircraft?.id]
  if (preset) {
    return {
      vlosM: preset.vlosM,
      batteries: preset.batteries.map((b) => ({ ...b })),
      defaultBatteryId: preset.defaultBatteryId,
    }
  }
  const nominal = toNumber(aircraft?.batteryMin)
  const useful = nominal && nominal > 0 ? Math.round(nominal * GENERIC_USEFUL_FRACTION) : 15
  return {
    vlosM: GENERIC_VLOS_M,
    batteries: [
      {
        id: 'padrao',
        label: 'Bateria padrão',
        usefulMin: clampNum(useful, LIMITS.usefulMin, 15),
        count: null,
        recharged: null,
        estimated: true,
      },
    ],
    defaultBatteryId: 'padrao',
  }
}

/**
 * Equipamento por omissão: todas as aeronaves do catálogo AIRCRAFT.
 * @returns {Equipment}
 */
export function defaultEquipment() {
  /** @type {Object<string, AircraftEquipment>} */
  const aircraft = {}
  for (const a of Object.values(AIRCRAFT)) aircraft[a.id] = defaultAircraftEquipment(a)
  return {
    version: EQUIPMENT_VERSION,
    zoneRadiusM: DEFAULT_ZONE_RADIUS_M,
    zoneMaxReliefM: DEFAULT_ZONE_MAX_RELIEF_M,
    maxFlightsPerBase: DEFAULT_MAX_FLIGHTS_PER_BASE,
    eyeHeightM: DEFAULT_EYE_HEIGHT_M,
    antennaHeightM: DEFAULT_ANTENNA_HEIGHT_M,
    aircraft,
  }
}

/** count e recharged: null (desconhecido) ou inteiro 0-999. */
function normalizeCount(v) {
  const n = toNumber(v)
  if (n === null) return null
  return Math.round(Math.min(LIMITS.count.max, Math.max(LIMITS.count.min, n)))
}

/**
 * Lista de baterias de uma aeronave. Entradas que não são objectos são
 * descartadas; ids repetidos ganham sufixo (-2, -3, ...); campos em falta
 * vêm da bateria por omissão com o mesmo id (ou da primeira por omissão).
 * Lista vazia ou inválida → as baterias por omissão.
 * @param {any} raw
 * @param {Battery[]} defaults
 * @returns {Battery[]}
 */
function normalizeBatteries(raw, defaults) {
  if (!Array.isArray(raw)) return defaults.map((b) => ({ ...b }))
  /** @type {Battery[]} */
  const out = []
  const used = new Set()
  raw.forEach((b, i) => {
    if (!isPlainObject(b)) return
    const baseId = cleanText(b.id) || cleanText(b.label) || `bateria-${i + 1}`
    let id = baseId
    for (let k = 2; used.has(id); k++) id = `${baseId}-${k}`
    used.add(id)
    const ref = defaults.find((d) => d.id === baseId) ?? defaults[0]
    const useful = clampNum(b.usefulMin, LIMITS.usefulMin, ref.usefulMin)
    out.push({
      id,
      label: cleanText(b.label) || (ref.id === baseId ? ref.label : baseId),
      usefulMin: Math.round(useful * 10) / 10,
      count: normalizeCount(b.count),
      // um equipamento gravado antes deste campo fica com ele por preencher
      recharged: normalizeCount(b.recharged),
      estimated:
        typeof b.estimated === 'boolean' ? b.estimated : ref.id === baseId ? ref.estimated : false,
    })
  })
  return out.length ? out : defaults.map((b) => ({ ...b }))
}

/**
 * @param {any} raw
 * @param {AircraftEquipment} def
 * @returns {AircraftEquipment}
 */
function normalizeAircraftEquipment(raw, def) {
  if (!isPlainObject(raw)) return def
  const batteries = normalizeBatteries(raw.batteries, def.batteries)
  const wanted = cleanText(raw.defaultBatteryId)
  const defaultBatteryId = batteries.some((b) => b.id === wanted)
    ? wanted
    : batteries.some((b) => b.id === def.defaultBatteryId)
      ? def.defaultBatteryId
      : batteries[0].id
  return {
    vlosM: Math.round(clampNum(raw.vlosM, LIMITS.vlosM, def.vlosM)),
    batteries,
    defaultBatteryId,
  }
}

/**
 * Devolve sempre um equipamento válido a partir de qualquer valor (guardado,
 * importado ou lixo): preenche aeronaves e campos em falta com os valores
 * por omissão, descarta aeronaves que já não estão no catálogo, limita os
 * números (vlosM 50-5000, usefulMin 1-120, count e recharged null ou inteiro 0-999,
 * zoneRadiusM 0-500, zoneMaxReliefM 1-100, maxFlightsPerBase inteiro 0-50, eyeHeightM e antennaHeightM 1-5
 * à décima), garante ids de bateria únicos,
 * nomes aparados e não vazios e defaultBatteryId válido. Nunca lança.
 * @param {any} raw
 * @returns {Equipment}
 */
export function normalizeEquipment(raw) {
  const def = defaultEquipment()
  if (!isPlainObject(raw)) return def
  const rawAircraft = isPlainObject(raw.aircraft) ? raw.aircraft : {}
  /** @type {Object<string, AircraftEquipment>} */
  const aircraft = {}
  for (const id of Object.keys(def.aircraft)) {
    aircraft[id] = normalizeAircraftEquipment(
      Object.prototype.hasOwnProperty.call(rawAircraft, id) ? rawAircraft[id] : null,
      def.aircraft[id],
    )
  }
  return {
    version: EQUIPMENT_VERSION,
    zoneRadiusM: clampNum(raw.zoneRadiusM, LIMITS.zoneRadiusM, def.zoneRadiusM),
    zoneMaxReliefM: clampNum(raw.zoneMaxReliefM, LIMITS.zoneMaxReliefM, def.zoneMaxReliefM),
    maxFlightsPerBase: Math.round(
      clampNum(raw.maxFlightsPerBase, LIMITS.maxFlightsPerBase, def.maxFlightsPerBase),
    ),
    eyeHeightM: Math.round(clampNum(raw.eyeHeightM, LIMITS.eyeHeightM, def.eyeHeightM) * 10) / 10,
    antennaHeightM:
      Math.round(clampNum(raw.antennaHeightM, LIMITS.antennaHeightM, def.antennaHeightM) * 10) / 10,
    aircraft,
  }
}

/**
 * Lê o equipamento guardado no browser. `storage` pode faltar ou lançar
 * (modo privado, cookies bloqueados): nesse caso, ou com conteúdo
 * corrompido, devolve os valores por omissão.
 * @param {StorageLike|null|undefined} storage
 * @returns {Equipment}
 */
export function loadEquipment(storage) {
  try {
    const text = storage?.getItem(EQUIPMENT_KEY)
    if (!text) return defaultEquipment()
    return normalizeEquipment(JSON.parse(text))
  } catch {
    return defaultEquipment()
  }
}

/**
 * Guarda o equipamento (normalizado) no browser. Devolve true se gravou,
 * false se o storage falta ou recusou (quota, modo privado).
 * @param {StorageLike|null|undefined} storage
 * @param {any} eq
 * @returns {boolean}
 */
export function saveEquipment(storage, eq) {
  if (!storage) return false
  try {
    storage.setItem(EQUIPMENT_KEY, JSON.stringify(normalizeEquipment(eq)))
    return true
  } catch {
    return false
  }
}

/**
 * Texto JSON (indentado) para exportar o equipamento para um ficheiro e o
 * levar para outro computador; leva o marcador `kind`.
 * @param {any} eq
 * @returns {string}
 */
export function equipmentToJson(eq) {
  return JSON.stringify({ kind: EQUIPMENT_KIND, ...normalizeEquipment(eq) }, null, 2)
}

/**
 * O rótulo de uma bateria no ecrã: a «Bateria padrão» de cada aeronave
 * (a estimada, de origem) traduz-se; as do operador ficam como ele as chamou.
 * @param {{id?: string, label?: string}|null|undefined} b
 * @param {(key: string) => string} t
 */
export function batteryLabel(b, t) {
  if (!b) return ''
  if (b.id === 'padrao' && (!b.label || b.label === 'Bateria padrão'))
    return t('set.defaultBattery')
  return b.label || b.id || ''
}

/**
 * Lê um ficheiro exportado por equipmentToJson. Lança um Error com
 * mensagem em português quando o texto não é JSON ou não é um ficheiro de
 * equipamento (`kind` errado ou ausente); senão devolve-o normalizado.
 * @param {string} text
 * @returns {Equipment}
 */
export function equipmentFromJson(text) {
  let data
  try {
    data = JSON.parse(String(text))
  } catch {
    throw new AppError('equipment.not-json', {})
  }
  if (!isPlainObject(data) || data.kind !== EQUIPMENT_KIND) {
    throw new AppError('equipment.wrong-kind', { kind: EQUIPMENT_KIND })
  }
  return normalizeEquipment(data)
}

/**
 * Equipamento de uma aeronave, com recurso aos valores por omissão quando
 * `eq` não a tem (ou não está normalizado). Ids fora do catálogo usam os
 * valores genéricos.
 * @param {Equipment|null|undefined} eq
 * @param {string} aircraftId
 * @returns {AircraftEquipment}
 */
export function aircraftEquipmentFor(eq, aircraftId) {
  const a = eq?.aircraft?.[aircraftId]
  if (a && Array.isArray(a.batteries) && a.batteries.length) return a
  return defaultAircraftEquipment(AIRCRAFT[aircraftId] ?? { id: aircraftId })
}

/**
 * Bateria de uma aeronave: a pedida, ou a bateria por omissão quando o id
 * falta ou já não existe (ou a primeira, se defaultBatteryId estiver errado).
 * @param {Equipment|null|undefined} eq
 * @param {string} aircraftId
 * @param {string|null} [batteryId]
 * @returns {Battery}
 */
export function batteryFor(eq, aircraftId, batteryId) {
  const a = aircraftEquipmentFor(eq, aircraftId)
  return (
    (batteryId != null && a.batteries.find((b) => b.id === batteryId)) ||
    a.batteries.find((b) => b.id === a.defaultBatteryId) ||
    a.batteries[0]
  )
}

/**
 * Minutos úteis por conjunto de baterias (já sem a reserva de aterragem).
 * @param {Equipment|null|undefined} eq
 * @param {string} aircraftId
 * @param {string|null} [batteryId]
 * @returns {number}
 */
export function usefulMinFor(eq, aircraftId, batteryId) {
  return batteryFor(eq, aircraftId, batteryId).usefulMin
}

/**
 * Alcance visual (VLOS) da aeronave, em metros.
 * @param {Equipment|null|undefined} eq
 * @param {string} aircraftId
 * @returns {number}
 */
export function vlosFor(eq, aircraftId) {
  return aircraftEquipmentFor(eq, aircraftId).vlosM
}

/**
 * Migração de projectos antigos: converte a duração NOMINAL guardada em
 * `batteryByCombo` ("<aeronave>:<payload>" → minutos) e a reserva
 * `split.reservePct` (por omissão 30 %) em minutos úteis:
 * nominal × (1 − reserva/100), arredondado ao meio minuto. A reserva é
 * limitada a 0-95 %, como em usableBatteryMin (preflight.js).
 * Ex.: 55 min com 30 % → 38.5 min. Devolve null se a duração não for válida.
 * @param {number} nominalMin
 * @param {number} [reservePct=30]
 * @returns {number|null}
 */
export function legacyUsefulMin(nominalMin, reservePct = 30) {
  const nominal = toNumber(nominalMin)
  if (nominal === null || nominal <= 0) return null
  const reserve = toNumber(reservePct) ?? 30
  const useful = nominal * (1 - Math.min(95, Math.max(0, reserve)) / 100)
  return roundHalf(useful)
}

/**
 * @typedef {object} SetsCheck
 * @property {number} flights
 * @property {number|null} sets conjuntos da equipa
 * @property {boolean} short
 * @property {number|null} [recharged]
 * @property {number} [capacity] voos por dia (dayCapacity)
 * @property {number|null} [days]
 */

/**
 * Quantos voos cabem num dia com um tipo de bateria (#177): os conjuntos que se
 * levam mais os que se recarregam nesse dia. null enquanto um dos dois números
 * não estiver na Configuração.
 * @param {Pick<Battery, 'count'|'recharged'>|null|undefined} battery
 * @returns {number|null}
 */
export function dayCapacity(battery) {
  const { count, recharged } = battery ?? {}
  if (count == null || recharged == null) return null
  // sem conjuntos não há o que recarregar
  return count > 0 ? count + recharged : 0
}

/**
 * Voos de uma missão contra os conjuntos de baterias da equipa, para o
 * aviso "a missão precisa de 9 voos, tem 6 conjuntos". `sets` é null quando
 * a contagem é desconhecida (e então `short` é false).
 * Contam os conjuntos da bateria da missão e os dos outros tipos da aeronave
 * com o mesmo tempo útil ou mais (missionSets): um voo cortado para 25 min
 * faz-se com um conjunto de 28, e o contrário não.
 * Com os conjuntos recarregados por dia também conhecidos, a régua é a
 * capacidade do dia: `short` quer dizer «não cabe num dia», e vêm
 * `recharged`, `capacity` e `days` (null quando nenhum voo cabe).
 * @param {Equipment|null|undefined} eq
 * @param {string} aircraftId
 * @param {string|null|undefined} batteryId
 * @param {number} flights
 * @returns {SetsCheck}
 */
export function flightsVsSets(eq, aircraftId, batteryId, flights) {
  const n = toNumber(flights)
  const f = n === null ? 0 : Math.max(0, Math.ceil(n))
  const battery = missionSets(eq, aircraftId, batteryId)
  const sets = battery.count ?? null
  const capacity = dayCapacity(battery)
  if (capacity === null) return { flights: f, sets, short: sets !== null && f > sets }
  return {
    flights: f,
    sets,
    short: f > capacity,
    recharged: battery.recharged ?? null,
    capacity,
    days: capacity > 0 ? Math.max(1, Math.ceil(f / capacity)) : null,
  }
}

/**
 * Os conjuntos com que a missão se pode voar: os da sua bateria e os dos
 * outros tipos da aeronave com o mesmo tempo útil ou mais, somados. Um tipo
 * sem contagem não entra; os recarregados de outro tipo só contam com os da
 * bateria da missão escritos (sem eles não há capacidade do dia).
 * @param {Equipment|null|undefined} eq
 * @param {string} aircraftId
 * @param {string|null|undefined} batteryId
 * @returns {{count: number|null, recharged: number|null}}
 */
export function missionSets(eq, aircraftId, batteryId) {
  const own = batteryFor(eq, aircraftId, batteryId)
  const others = aircraftEquipmentFor(eq, aircraftId).batteries.filter(
    (b) => b !== own && b.count != null && b.usefulMin >= own.usefulMin,
  )
  const known = [...(own.count != null ? [own] : []), ...others]
  if (!known.length) return { count: null, recharged: own.recharged ?? null }
  return {
    count: known.reduce((sum, b) => sum + b.count, 0),
    recharged:
      own.recharged == null
        ? null
        : // sem conjuntos de um tipo não há o que recarregar dele
          known.reduce((sum, b) => sum + (b.count > 0 ? (b.recharged ?? 0) : 0), 0),
  }
}

/* ------------------------------------------------------------------ */
/* Edição (janela Configuração)                                        */
/* ------------------------------------------------------------------ */

/** Limites dos campos numéricos, para a interface validar enquanto se escreve. */
export const EQUIPMENT_LIMITS = LIMITS

/**
 * Cópia do equipamento com a aeronave `aircraftId` substituída por
 * `fn(actual)`. Não normaliza: um nome a meio de ser escrito (com espaço no
 * fim, ou vazio) fica como está; quem grava normaliza (saveEquipment).
 * @param {Equipment} eq
 * @param {string} aircraftId
 * @param {(a: AircraftEquipment) => AircraftEquipment} fn
 * @returns {Equipment}
 */
function withAircraft(eq, aircraftId, fn) {
  const a = aircraftEquipmentFor(eq, aircraftId)
  return { ...eq, aircraft: { ...eq.aircraft, [aircraftId]: fn(a) } }
}

/**
 * Altera campos de uma aeronave (ex.: { vlosM: 800 }).
 * @param {Equipment} eq
 * @param {string} aircraftId
 * @param {Partial<AircraftEquipment>} patch
 * @returns {Equipment}
 */
export function updateAircraftEquipment(eq, aircraftId, patch) {
  return withAircraft(eq, aircraftId, (a) => ({ ...a, ...patch }))
}

/**
 * Altera campos de uma bateria. O id não muda (é a referência guardada nas
 * missões); um id desconhecido devolve o equipamento sem alterações.
 * @param {Equipment} eq
 * @param {string} aircraftId
 * @param {string} batteryId
 * @param {Partial<Battery>} patch
 * @returns {Equipment}
 */
export function updateBattery(eq, aircraftId, batteryId, patch) {
  const { id: _ignored, ...rest } = patch ?? {}
  return withAircraft(eq, aircraftId, (a) => ({
    ...a,
    batteries: a.batteries.map((b) => (b.id === batteryId ? { ...b, ...rest } : b)),
  }))
}

/**
 * Acrescenta um tipo de bateria com um id novo (bateria-2, bateria-3, ...)
 * e o tempo útil da bateria por omissão como ponto de partida. Valores
 * introduzidos pelo operador não são estimativas: `estimated: false`.
 * @param {Equipment} eq
 * @param {string} aircraftId
 * @param {string} label nome inicial (vem da interface, na língua activa)
 * @returns {{equipment: Equipment, batteryId: string}}
 */
export function addBattery(eq, aircraftId, label) {
  const a = aircraftEquipmentFor(eq, aircraftId)
  const used = new Set(a.batteries.map((b) => b.id))
  let n = a.batteries.length + 1
  while (used.has(`bateria-${n}`)) n++
  const id = `bateria-${n}`
  const ref = batteryFor(eq, aircraftId, null)
  const battery = {
    id,
    label: cleanText(label) || id,
    usefulMin: ref.usefulMin,
    count: null,
    recharged: null,
    estimated: false,
  }
  return {
    equipment: withAircraft(eq, aircraftId, (x) => ({
      ...x,
      batteries: [...x.batteries, battery],
    })),
    batteryId: id,
  }
}

/**
 * Retira um tipo de bateria; a última nunca sai (devolve o equipamento sem
 * alterações). Retirada a bateria por omissão, passa a sê-lo a primeira.
 * @param {Equipment} eq
 * @param {string} aircraftId
 * @param {string} batteryId
 * @returns {Equipment}
 */
export function removeBattery(eq, aircraftId, batteryId) {
  const a = aircraftEquipmentFor(eq, aircraftId)
  const batteries = a.batteries.filter((b) => b.id !== batteryId)
  if (batteries.length === 0 || batteries.length === a.batteries.length) return eq
  const defaultBatteryId = batteries.some((b) => b.id === a.defaultBatteryId)
    ? a.defaultBatteryId
    : batteries[0].id
  return withAircraft(eq, aircraftId, (x) => ({ ...x, batteries, defaultBatteryId }))
}

/**
 * Escolhe a bateria por omissão da aeronave (a que as missões novas usam).
 * Um id desconhecido devolve o equipamento sem alterações.
 * @param {Equipment} eq
 * @param {string} aircraftId
 * @param {string} batteryId
 * @returns {Equipment}
 */
export function setDefaultBattery(eq, aircraftId, batteryId) {
  const a = aircraftEquipmentFor(eq, aircraftId)
  if (!a.batteries.some((b) => b.id === batteryId)) return eq
  return withAircraft(eq, aircraftId, (x) => ({ ...x, defaultBatteryId: batteryId }))
}

/* ------------------------------------------------------------------ */
/* Bateria da missão                                                   */
/* ------------------------------------------------------------------ */

/**
 * @typedef {object} MissionBatteryChoice
 * @property {string|null} aircraftId aeronave em que a escolha foi feita
 * @property {string|null} batteryId  tipo de bateria; null = a por omissão
 * @property {number|null} usefulMin  tempo útil por voo acertado para o dia; null = o da bateria
 */

/**
 * Bateria e tempo útil por voo de uma missão. A escolha só vale para a
 * aeronave em que foi feita: trocada a aeronave, a missão passa à bateria
 * por omissão da nova, com o tempo útil dela. `overridden` diz se o tempo
 * útil foi acertado à mão (e difere do da bateria).
 * @param {Equipment|null|undefined} eq
 * @param {string} aircraftId
 * @param {MissionBatteryChoice|null|undefined} choice
 * @returns {{battery: Battery, usefulMin: number, overridden: boolean}}
 */
export function resolveMissionBattery(eq, aircraftId, choice) {
  const own = choice && choice.aircraftId === aircraftId ? choice : null
  const battery = batteryFor(eq, aircraftId, own?.batteryId ?? null)
  const n = toNumber(own?.usefulMin)
  const usefulMin =
    n === null ? battery.usefulMin : clampNum(n, LIMITS.usefulMin, battery.usefulMin)
  return { battery, usefulMin, overridden: usefulMin !== battery.usefulMin }
}

/**
 * Escolha de bateria lida de um projecto: um tempo útil igual ao da bateria
 * no equipamento deste browser passa a null (segue a bateria se ela for
 * reconfigurada); diferente, fica como acerto da missão.
 * @param {Equipment|null|undefined} eq
 * @param {MissionBatteryChoice} choice
 * @returns {MissionBatteryChoice}
 */
export function followBatteryIfEqual(eq, choice) {
  if (!choice?.aircraftId) return choice
  const { battery, usefulMin } = resolveMissionBattery(eq, choice.aircraftId, choice)
  return {
    aircraftId: choice.aircraftId,
    batteryId: choice.batteryId ?? null,
    usefulMin: usefulMin === battery.usefulMin ? null : usefulMin,
  }
}

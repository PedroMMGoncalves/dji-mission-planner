/**
 * O bloco voado, no registo de voos da checklist (#191). O rótulo do voo
 * (A-1) muda quando se desliga um bloco, se muda uma base ou se refaz a
 * divisão, e um bloco nunca voado herdava o «feito» do rótulo. Por isso a
 * linha de um voo feito guarda também o bloco que se voou (`bloco`, fora das
 * colunas da tabela) e o feito procura-se pelo bloco:
 *
 *  - Linha com «Hora fim» e bloco: o voo do plano que é o MESMO bloco — a
 *    área comum é pelo menos 98 % da área de cada um dos dois. Um bloco
 *    refeito que o voado só cobre em parte, ou que é só uma parte do voado,
 *    fica por fazer. Um voo de uma só linha não tem área: compara-se o traço.
 *  - E a MESMA missão: a direcção e o comprimento das linhas, o espaçamento,
 *    a altura, o sensor e a aquisição de um LiDAR que a tenha (taxa, retornos,
 *    varrimento). A mesma área a outra altura é outro voo. O que uma
 *    linha antiga não gravou não se compara: as células conhecem-se só pela
 *    área e os voos por linhas pela área e pelas linhas.
 *  - Linha com «Hora fim» e só o rótulo (registos antigos): em dúvida; não
 *    conta como feito enquanto o operador não a confirmar (confirmByLabel).
 *  - Linha sem «Hora fim»: uma linha do plano, que segue o rótulo.
 *
 * Cada voo é de um modo (`missao.modo`; sem ele, da Área): a Área, o corredor, a órbita, a
 * face e o circular partilham o registo, e os voos de um nunca contam nem se perdem com o
 * plano de outro. Uma linha do plano de outro modo, ainda sem bloco, di-lo em `modo`.
 *
 * O bloco gravado vale enquanto a coluna «#» for a de quando se gravou
 * (`voo`): com outro rótulo escrito à mão, a linha passa a ser só o rótulo.
 * Lógica pura.
 */
import * as turf from '@turf/turf'
import { lensOf, lidarAcquisition } from '../data/drones.js'
import { metersPerDegLonSafe, M_PER_DEG_LAT } from '../utils/units.js'
import { blockRing } from './baseLayout.js'
import {
  SAME_BLOCK_MIN_FRACTION,
  SAME_BEARING_DEG,
  SAME_LENGTH_FRACTION,
  LINE_WIDTH_M,
} from './limits/division.js'

export { SAME_BLOCK_MIN_FRACTION } from './limits/division.js'

/**
 * @typedef {object} FlownBlock
 * @property {number} id id do bloco no plano em que se voou
 * @property {string} voo rótulo do voo quando se gravou
 * @property {number[][]} contorno [[lon, lat], ...], aberto
 * @property {number[][][]} [buracos]
 * @property {boolean} [celula] o contorno é o de uma célula, não o da rota
 * @property {{rumo: number, m: number, nadir: boolean, rumos?: number[][]}} [linhas]
 *   a direcção (0–180°) da linha mais comprida, o comprimento de todas e, por
 *   direcção, [rumo, m]; as células gravadas antes não as têm
 * @property {FlownMission} [missao] falta nos registos anteriores
 */
/**
 * @typedef {{altura: number|null, espaco: number|null, sensor: string|null,
 *   aquisicao?: string, modo?: string, rota?: number, planta?: number, figura?: number}} FlownMission
 *   a altura de voo e o espaçamento das linhas (m), o sensor e, num LiDAR com modos
 *   de aquisição (a L3), os que se voaram; fora da Área, o modo e o comprimento da rota (m),
 *   com as subidas e descidas (`rota`) e em planta (`planta`, que falta nos registos anteriores);
 *   num voo só com a figura de calibração, a altura dela
 */
/** @typedef {{blockId: number, label: string, bloco: FlownBlock}} PlanFlight */

/** Um objecto num registo estragado não é texto (e pode nem se converter). */
const text = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '')
/** O rótulo (coluna «#») de uma linha do registo, aparado. */
export const rowLabel = (row) => text(row?.n)
/** A «Hora fim» de uma linha, aparada: vazia, o voo não está feito. */
export const rowEnd = (row) => text(row?.fim)
/** As chaves de uma linha que não são colunas da tabela. */
const HIDDEN = new Set(['_id', 'bloco', 'modo'])
/** O modo de uma linha: o do bloco voado ou do plano de onde veio; por omissão, a Área. */
export const rowMode = (row) => row?.modo || row?.bloco?.missao?.modo || 'area'
/** O modo dos voos de um plano (planFlights). */
const flightMode = (f) => f?.bloco?.missao?.modo ?? 'area'
export const planMode = (flights) => flightMode(flights?.[0])
/** Uma linha com alguma coisa escrita nas colunas. */
export const rowFilled = (row) =>
  Object.entries(row ?? {}).some(([k, v]) => !HIDDEN.has(k) && text(v) !== '')

const isPoint = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])
/** 7 casas (1 cm), que chegam e poupam o armazenamento do browser. */
const rounded = (ring) =>
  (ring ?? []).filter(isPoint).map((p) => [Number(p[0].toFixed(7)), Number(p[1].toFixed(7))])

const tenth = (v) => Math.round(v * 10) / 10
/** O ângulo (0–90°) entre duas direcções. */
function turnBetween(a, b) {
  const turn = Math.abs(a - b) % 180
  return Math.min(turn, 180 - turn)
}

/**
 * Direcção (0–180°) da linha mais comprida, o comprimento de todas (m) e o de
 * cada direcção: na dupla grelha de um quadrado as duas empatam, e a mais
 * comprida podia ser ora uma ora outra.
 */
function linesOf(block) {
  /** @type {number[][]} */
  const rumos = []
  let best = 0
  let rumo = 0
  let m = 0
  for (const l of block?.lines ?? []) {
    const a = l?.[0]
    const b = l?.[l.length - 1]
    if (!isPoint(a) || !isPoint(b)) continue
    const dx = (b[0] - a[0]) * metersPerDegLonSafe(a[1])
    const dy = (b[1] - a[1]) * M_PER_DEG_LAT
    const d = Math.hypot(dx, dy)
    if (!(d > 0)) continue
    m += d
    const dir = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 180
    const same = rumos.find((g) => turnBetween(g[0], dir) <= SAME_BEARING_DEG)
    if (same) same[1] += d
    else rumos.push([dir, d])
    if (d <= best) continue
    best = d
    rumo = dir
  }
  return {
    rumo: tenth(rumo),
    m: Math.round(m),
    nadir: block?.nadirLineLocal === 0,
    rumos: rumos.map(([r, d]) => [tenth(r), Math.round(d)]),
  }
}

/**
 * O sensor de um voo, como o registo o guarda: distingue dois sensores personalizados, e a
 * lente, que é outra pegada; a de fábrica fica como nos registos de sempre.
 * @param {{payloadId?: string, sensor?: any, payload?: any, tuning?: any}} o
 * @returns {string|null}
 */
export function flownSensor({ payloadId, sensor, payload, tuning }) {
  if (payloadId === 'CUSTOM') return `CUSTOM ${JSON.stringify(sensor)}`
  const lens = lensOf(payload, tuning)
  return lens && lens !== payload.focalLength ? `${payloadId} ${lens} mm` : (payloadId ?? null)
}

/**
 * A missão em que um bloco se voa, que ele não sabe.
 * @param {{altitudeM?: number, spacingM?: number, payloadId?: string, sensor?: any,
 *   payload?: any, tuning?: any}} mission `sensor` (resolveSensor) distingue dois
 *   sensores personalizados; `payload` e `tuning` (payloadTuning) dão a aquisição
 * @returns {FlownMission}
 */
export function flownMissionOf({ altitudeM, spacingM, payloadId, sensor, payload, tuning }) {
  const num = (v, k) => (Number.isFinite(v) ? Math.round(v * k) / k : null)
  const acq = lidarAcquisition(payload, tuning)
  return {
    altura: num(altitudeM, 10),
    espaco: num(spacingM, 100),
    sensor: flownSensor({ payloadId, sensor, payload, tuning }),
    ...(acq
      ? {
          aquisicao: [
            `${acq.rateKhz} kHz`,
            acq.returns,
            acq.scanMode,
            acq.photoSize,
            acq.imuCalibration ? 'IMU' : '-',
          ].join(' '),
        }
      : {}),
  }
}

/**
 * Os blocos com a missão em que se voam: o registo guarda-a com o bloco (flownBlock).
 * @param {any[]|null|undefined} blocks
 * @param {Parameters<typeof flownMissionOf>[0] & {figureM?: number}} mission `figureM`: a
 *   altura da figura de calibração, com o seguimento de terreno (voa-se à maior das duas,
 *   calibrationFor; sem ele, à do levantamento)
 * @returns {any[]|null}
 */
export function withFlownMission(blocks, mission) {
  if (!blocks) return null
  const flownMission = flownMissionOf(mission)
  const { altitudeM, figureM } = mission
  const figura = Math.max(Number(altitudeM) || 0, Number(figureM) || 0)
  return blocks.map((b) => ({
    ...b,
    flownMission: b.calibrationOnly && figura > 0 ? { ...flownMission, figura } : flownMission,
  }))
}

/**
 * O que o registo guarda de um bloco do plano.
 * @param {any} block bloco (planBlocks), com a missão (withFlownMission)
 * @param {string} label rótulo do voo
 * @returns {FlownBlock}
 */
export function flownBlock(block, label) {
  const cell = rounded(block?.cellRing)
  const isCell = cell.length >= 3
  const holes = isCell ? (block.cellHoles ?? []).map(rounded).filter((h) => h.length >= 3) : []
  return {
    id: block?.id,
    voo: label,
    contorno: isCell ? cell : rounded(blockRing(block)),
    ...(holes.length ? { buracos: holes } : {}),
    ...(isCell ? { celula: true } : {}),
    // uma célula sem linhas conhecidas compara-se só pela área
    ...(isCell && !block.lines?.length ? {} : { linhas: linesOf(block) }),
    ...(block?.flownMission ? { missao: block.flownMission } : {}),
  }
}

/**
 * Os voos do plano, cada um com o rótulo e o bloco a gravar no registo.
 * @param {any[]|null|undefined} blocks
 * @param {Record<string, {flightLabel?: string}>|null} [byBlock] layoutBlocks: byBlock
 * @returns {PlanFlight[]}
 */
export function planFlights(blocks, byBlock = null) {
  return (Array.isArray(blocks) ? blocks : []).map((b, i) => {
    const label = byBlock?.[b.id]?.flightLabel || String(b.id ?? i + 1)
    return { blockId: b.id, label, bloco: flownBlock(b, label) }
  })
}

const closed = (ring) => {
  const [a, b] = [ring[0], ring[ring.length - 1]]
  return a[0] === b[0] && a[1] === b[1] ? ring : [...ring, a]
}
/** @type {WeakMap<object, any>} o polígono de cada bloco: calcula-se uma vez */
const shapes = new WeakMap()
/** O polígono de um bloco gravado, ou o traço de uma só linha; null se não o tem. */
export function flownShape(bloco) {
  if (!shapes.has(bloco)) shapes.set(bloco, makeShape(bloco))
  return shapes.get(bloco)
}
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isNumberOrNull = (v) => v === null || Number.isFinite(v)
const isLines = (l) =>
  isObject(l) &&
  Number.isFinite(l.rumo) &&
  Number.isFinite(l.m) &&
  typeof l.nadir === 'boolean' &&
  (l.rumos === undefined || (Array.isArray(l.rumos) && l.rumos.every(isPoint)))
const isMission = (m) =>
  isObject(m) &&
  isNumberOrNull(m.altura) &&
  isNumberOrNull(m.espaco) &&
  (m.sensor === null || typeof m.sensor === 'string') &&
  (m.aquisicao === undefined || typeof m.aquisicao === 'string') &&
  (m.modo === undefined || typeof m.modo === 'string') &&
  (m.rota === undefined || Number.isFinite(m.rota)) &&
  (m.planta === undefined || Number.isFinite(m.planta)) &&
  (m.figura === undefined || Number.isFinite(m.figura))
/**
 * O bloco tem a forma que o registo grava? Um campo pode faltar (os registos
 * anteriores), mas não ter outra coisa: o registo lê-se a cada desenho do
 * painel e da checklist, e uma linha estragada não os pode deitar abaixo.
 */
const isFlownBlock = (b) =>
  isObject(b) &&
  (b.id === undefined || Number.isFinite(b.id)) &&
  Array.isArray(b.contorno) &&
  b.contorno.every(isPoint) &&
  (b.buracos === undefined ||
    (Array.isArray(b.buracos) &&
      b.buracos.every((h) => Array.isArray(h) && h.length >= 3 && h.every(isPoint)))) &&
  (b.celula === undefined || typeof b.celula === 'boolean') &&
  (b.linhas === undefined || isLines(b.linhas)) &&
  (b.missao === undefined || isMission(b.missao))

function makeShape(bloco) {
  if (!isFlownBlock(bloco)) return null
  try {
    const ring = bloco.contorno
    const line = longestSpan(ring)
    if (!line) return null
    if (ring.length < 3) return { line }
    const poly = turf.polygon([ring, ...(bloco.buracos ?? [])].map(closed))
    const area = turf.area(poly)
    // o arredondamento dá uma área mínima ao invólucro de uma só linha
    return area < LINE_WIDTH_M * line.m ? { line } : { poly, area, box: turf.bbox(poly) }
  } catch {
    return null // um registo corrompido: não é bloco nenhum
  }
}

/** De `p` a `q`, em metros (na latitude de `lat`, a mesma para tudo o que se compara). */
const metres = (p, q, lat = p[1]) => [
  (q[0] - p[0]) * metersPerDegLonSafe(lat),
  (q[1] - p[1]) * M_PER_DEG_LAT,
]
/** Os dois pontos mais afastados de um anel: os extremos de uma só linha. */
function longestSpan(ring) {
  let best = null
  for (const [i, p] of ring.entries())
    for (const q of ring.slice(i + 1)) {
      const m = Math.hypot(...metres(p, q))
      if (m > (best?.m ?? 0)) best = { p, q, m }
    }
  return best
}

const within = (a, b) => Math.abs(a - b) <= SAME_LENGTH_FRACTION * Math.max(a, b)

/** O mesmo comprimento em cada direcção, com a tolerância do total. */
function sameDirections(a, b, total) {
  const covers = (x, y) =>
    x.every(([rumo, m]) => {
      const twin = y.find((g) => turnBetween(g[0], rumo) <= SAME_BEARING_DEG)
      return Math.abs(m - (twin?.[1] ?? 0)) <= SAME_LENGTH_FRACTION * total
    })
  return covers(a, b) && covers(b, a)
}

/** As linhas dos dois voos são as mesmas? */
function sameLines(a, b) {
  const isCell = (x) => Boolean(x.celula) || !x.linhas
  if (isCell(a) !== isCell(b)) return false
  const [la, lb] = [a.linhas, b.linhas]
  if (!la || !lb) return true // uma célula gravada sem as linhas: só a área
  if (!within(la.m, lb.m) || Boolean(la.nadir) !== Boolean(lb.nadir)) return false
  return Array.isArray(la.rumos) && Array.isArray(lb.rumos)
    ? sameDirections(la.rumos, lb.rumos, Math.max(la.m, lb.m))
    : turnBetween(la.rumo, lb.rumo) <= SAME_BEARING_DEG
}

/** O mesmo modo, altura, espaçamento, sensor e aquisição? O que um dos dois não sabe não conta. */
function sameMission(a, b) {
  const known = (k) => a?.[k] != null && b?.[k] != null
  // a figura de calibração sozinha não leva linhas do levantamento: só a altura dela conta
  const lines = known('figura')
    ? a.figura === b.figura
    : (!known('altura') || a.altura === b.altura) &&
      (!known('espaco') || within(a.espaco, b.espaco))
  return (
    lines &&
    (a?.modo ?? 'area') === (b?.modo ?? 'area') &&
    // em planta, a rota é a mesma com outro relevo; sem ela nos dois, a de sempre
    (known('planta') ? within(a.planta, b.planta) : !known('rota') || within(a.rota, b.rota)) &&
    (!known('sensor') || a.sensor === b.sensor) &&
    (!known('aquisicao') || a.aquisicao === b.aquisicao)
  )
}

/** O mesmo traço: os extremos de um sobre a linha do outro, e 98 % em comum. */
function sameTrace(a, b) {
  const lat = a.p[1]
  const [ux, uy] = metres(a.p, a.q, lat).map((v) => v / a.m)
  const ends = [b.p, b.q].map((e) => {
    const [x, y] = metres(a.p, e, lat)
    return { along: x * ux + y * uy, across: Math.abs(x * uy - y * ux) }
  })
  if (ends.some((e) => e.across > LINE_WIDTH_M)) return false
  const [from, to] = ends.map((e) => e.along).sort((x, y) => x - y)
  const common = Math.min(a.m, to) - Math.max(0, from)
  return common >= SAME_BLOCK_MIN_FRACTION * Math.max(a.m, b.m)
}

function sameShape(a, b) {
  if (a.line || b.line) return Boolean(a.line && b.line) && sameTrace(a.line, b.line)
  const min = SAME_BLOCK_MIN_FRACTION * Math.max(a.area, b.area)
  if (Math.min(a.area, b.area) < min) return false
  // a parte comum cabe na parte comum das caixas: afasta os blocos vizinhos
  const w = Math.min(a.box[2], b.box[2]) - Math.max(a.box[0], b.box[0])
  const h = Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1])
  const boxM2 = w * metersPerDegLonSafe(a.box[1]) * h * M_PER_DEG_LAT
  if (w <= 0 || h <= 0 || boxM2 < min * 0.99) return false
  try {
    const x = turf.intersect(turf.featureCollection([a.poly, b.poly]))
    return Boolean(x) && turf.area(x) >= min
  } catch {
    return false
  }
}

/** O bloco de uma linha, quando ainda vale (o «#» não mudou desde que se gravou). */
export const rowBlock = (row) =>
  row?.bloco && typeof row.bloco === 'object' && text(row.bloco.voo) === rowLabel(row)
    ? row.bloco
    : null

/**
 * O registo contra os voos do plano.
 * @param {any[]|null|undefined} rows o registo de voos
 * @param {PlanFlight[]|null|undefined} flights
 * @returns {{done: Set<string>, flightOf: Map<any, PlanFlight>, unmatched: any[],
 *   labelOnly: any[]}} só as linhas do modo do plano; `done`: os rótulos ACTUAIS dos voos feitos; `flightOf`:
 *   o voo de cada linha feita; `unmatched`: linhas feitas sem voo no plano;
 *   `labelOnly`: linhas feitas só com o rótulo de um voo do plano por fazer
 */
export function matchFlightLog(rows, flights) {
  const plan = (flights ?? []).map((f) => ({ f, shape: flownShape(f.bloco) }))
  const modes = new Set(plan.length ? plan.map((p) => flightMode(p.f)) : ['area'])
  const flown = (Array.isArray(rows) ? rows : []).filter(
    (r) => rowLabel(r) && rowEnd(r) && modes.has(rowMode(r)),
  )
  /** @type {Map<any, PlanFlight>} */
  const flightOf = new Map()
  const done = new Set()
  for (const r of flown) {
    const bloco = rowBlock(r)
    const shape = bloco && flownShape(bloco)
    if (!shape) continue
    const same = plan.filter(
      (p) =>
        p.shape &&
        sameMission(bloco.missao, p.f.bloco.missao) &&
        sameLines(bloco, p.f.bloco) &&
        sameShape(shape, p.shape),
    )
    // dois voos iguais em tudo: só o id os distingue
    const hit = same.length > 1 ? same.find((p) => p.f.blockId === bloco.id) : same[0]
    if (!hit) continue
    flightOf.set(r, hit.f)
    done.add(hit.f.label)
  }
  const open = new Set(plan.map((p) => p.f.label).filter((l) => !done.has(l)))
  const unmatched = []
  const labelOnly = []
  for (const r of flown) {
    if (flightOf.has(r)) continue
    if (!rowBlock(r) && open.has(rowLabel(r))) labelOnly.push(r)
    else unmatched.push(r)
  }
  return { done, flightOf, unmatched, labelOnly }
}

/**
 * A linha com o bloco do voo que hoje tem o seu rótulo; sem esse voo no
 * plano, ou numa linha de outro modo, a mesma linha.
 * @param {any} row
 * @param {PlanFlight[]} flights
 */
export function stampRow(row, flights) {
  const own = !(row?.modo || row?.bloco) || rowMode(row) === planMode(flights)
  const f = own && flights.find((x) => x.label === rowLabel(row))
  return f ? { ...row, bloco: f.bloco } : row
}

/**
 * Confirmar os registos antigos: as linhas feitas só com o rótulo de um voo
 * do plano por fazer ficam com o bloco desse voo. As horas não mudam.
 * @param {any[]|null|undefined} rows
 * @param {PlanFlight[]} flights
 * @returns {any[]}
 */
export function confirmByLabel(rows, flights) {
  const list = Array.isArray(rows) ? rows : []
  const doubt = new Set(matchFlightLog(list, flights).labelOnly)
  return doubt.size ? list.map((r) => (doubt.has(r) ? stampRow(r, flights) : r)) : list
}

/**
 * Uma linha por fazer (a hora apagada) volta a ser uma linha do plano, com o
 * rótulo que o seu bloco tem agora: com o antigo passava a ser a linha de
 * outro bloco. O bloco gravado fica, sem efeito até haver outra hora.
 * @param {any} row a linha ainda com a hora
 * @param {PlanFlight|undefined} flight o voo dela (matchFlightLog: flightOf)
 */
export function clearedRow(row, flight) {
  return {
    ...row,
    fim: '',
    ...(flight && flight.label !== rowLabel(row)
      ? { n: flight.label, bloco: { ...row.bloco, voo: flight.label } }
      : {}),
  }
}

/**
 * O bloco gravado numa linha por fazer (a hora apagou-se) não é o do voo que
 * hoje tem o rótulo dela: é a linha de um voo de outro plano.
 * @param {any} row
 * @param {PlanFlight[]} flights
 */
export function staleBlock(row, flights) {
  if (rowEnd(row) || !rowBlock(row)) return false
  const asFlown = { ...row, fim: '—' }
  return matchFlightLog([asFlown], flights).flightOf.get(asFlown)?.label !== rowLabel(row)
}

/**
 * Uma célula do registo escrita à mão na checklist. A hora escrita numa
 * linha por fazer grava o bloco do voo com esse rótulo, salvo se a linha é a
 * de um voo de outro plano (staleBlock); corrigir uma hora na
 * mesma visita à célula (`before`: a linha quando se entrou nela) mantém o
 * bloco, mesmo que o rótulo já seja de outro voo.
 * @param {any} row
 * @param {string} key
 * @param {string} value
 * @param {PlanFlight[]} flights
 * @param {any} [before]
 */
export function editedRow(row, key, value, flights, before = row) {
  const next = { ...row, [key]: value }
  if (key !== 'fim' || !text(value) || rowEnd(row) || rowEnd(before)) return next
  if (staleBlock(row, flights)) return next
  const { bloco: _old, ...bare } = next
  return stampRow(bare, flights)
}

/**
 * Ao sair de uma célula: um rótulo novo numa linha feita grava o bloco do
 * voo com esse rótulo (não a meio da escrita: «A-1» a caminho de «A-12»); uma
 * hora apagada devolve a linha ao plano (clearedRow).
 * @param {any} row
 * @param {string} key
 * @param {PlanFlight[]} flights
 * @param {any} before a linha quando se entrou na célula
 */
export function leftRow(row, key, flights, before) {
  if (key === 'n' && rowEnd(row) && rowLabel(row) !== rowLabel(before) && !rowBlock(row))
    return stampRow(row, flights)
  if (key === 'fim' && !rowEnd(row) && rowEnd(before))
    return clearedRow(row, matchFlightLog([before], flights).flightOf.get(before))
  return row
}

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
 *    fica por fazer. Num voo por linhas (sem célula) contam também a
 *    direcção e o comprimento das linhas: os voos das duas grelhas da dupla
 *    grelha têm o mesmo contorno.
 *  - Linha com «Hora fim» e só o rótulo (registos antigos): em dúvida; não
 *    conta como feito enquanto o operador não a confirmar (confirmByLabel).
 *  - Linha sem «Hora fim»: uma linha do plano, que segue o rótulo.
 *
 * O bloco gravado vale enquanto a coluna «#» for a de quando se gravou
 * (`voo`): com outro rótulo escrito à mão, a linha passa a ser só o rótulo.
 * Lógica pura.
 */
import * as turf from '@turf/turf'
import { metersPerDegLonSafe, M_PER_DEG_LAT } from '../utils/units.js'
import { blockRing } from './baseLayout.js'

/** Parte comum mínima, da área de cada um, para dois blocos serem o mesmo. */
export const SAME_BLOCK_MIN_FRACTION = 0.98
/** Num voo por linhas: diferença máxima da direcção (°) e do comprimento. */
const SAME_BEARING_DEG = 5
const SAME_LENGTH_FRACTION = 0.02

/**
 * @typedef {object} FlownBlock
 * @property {number} id id do bloco no plano em que se voou
 * @property {string} voo rótulo do voo quando se gravou
 * @property {number[][]} contorno [[lon, lat], ...], aberto
 * @property {number[][][]} [buracos]
 * @property {{rumo: number, m: number, nadir: boolean}} [linhas] num voo por
 *   linhas: a direcção (0–180°) e o comprimento delas
 */
/** @typedef {{blockId: number, label: string, bloco: FlownBlock}} PlanFlight */

const text = (v) => String(v ?? '').trim()
/** O rótulo (coluna «#») de uma linha do registo, aparado. */
export const rowLabel = (row) => text(row?.n)
/** A «Hora fim» de uma linha, aparada: vazia, o voo não está feito. */
export const rowEnd = (row) => text(row?.fim)
/** As chaves de uma linha que não são colunas da tabela. */
const HIDDEN = new Set(['_id', 'bloco'])
/** Uma linha com alguma coisa escrita nas colunas. */
export const rowFilled = (row) =>
  Object.entries(row ?? {}).some(([k, v]) => !HIDDEN.has(k) && text(v) !== '')

const isPoint = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])
/** 7 casas (1 cm), que chegam e poupam o armazenamento do browser. */
const rounded = (ring) =>
  (ring ?? []).filter(isPoint).map((p) => [Number(p[0].toFixed(7)), Number(p[1].toFixed(7))])

/** Direcção (0–180°) da linha mais comprida e o comprimento de todas (m). */
function linesOf(block) {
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
    m += d
    if (d <= best) continue
    best = d
    rumo = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 180
  }
  return { rumo: Math.round(rumo * 10) / 10, m: Math.round(m), nadir: block?.nadirLineLocal === 0 }
}

/**
 * O que o registo guarda de um bloco do plano.
 * @param {any} block bloco (planBlocks)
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
    ...(isCell ? {} : { linhas: linesOf(block) }),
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
/** O polígono de um bloco gravado, com a área e a caixa; null se não o tem. */
function shapeOf(bloco) {
  if (!shapes.has(bloco)) shapes.set(bloco, makeShape(bloco))
  return shapes.get(bloco)
}
function makeShape(bloco) {
  try {
    const ring = (bloco?.contorno ?? []).filter(isPoint)
    if (ring.length < 3) return null
    const poly = turf.polygon([ring, ...(bloco.buracos ?? [])].map(closed))
    const area = turf.area(poly)
    return area > 0 ? { poly, area, box: turf.bbox(poly) } : null
  } catch {
    return null // um registo corrompido: não é bloco nenhum
  }
}

/** As linhas de dois voos por linhas são as mesmas (ou são os dois células)? */
function sameLines(a, b) {
  if (!a || !b) return !a && !b
  const turn = Math.abs(a.rumo - b.rumo) % 180
  return (
    Math.min(turn, 180 - turn) <= SAME_BEARING_DEG &&
    Math.abs(a.m - b.m) <= SAME_LENGTH_FRACTION * Math.max(a.m, b.m) &&
    Boolean(a.nadir) === Boolean(b.nadir)
  )
}

function sameShape(a, b) {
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
 *   labelOnly: any[]}} `done`: os rótulos ACTUAIS dos voos feitos; `flightOf`:
 *   o voo de cada linha feita; `unmatched`: linhas feitas sem voo no plano;
 *   `labelOnly`: linhas feitas só com o rótulo de um voo do plano por fazer
 */
export function matchFlightLog(rows, flights) {
  const plan = (flights ?? []).map((f) => ({ f, shape: shapeOf(f.bloco) }))
  const flown = (Array.isArray(rows) ? rows : []).filter((r) => rowLabel(r) && rowEnd(r))
  /** @type {Map<any, PlanFlight>} */
  const flightOf = new Map()
  const done = new Set()
  for (const r of flown) {
    const bloco = rowBlock(r)
    const shape = bloco && shapeOf(bloco)
    if (!shape) continue
    const same = plan.filter(
      (p) => p.shape && sameLines(bloco.linhas, p.f.bloco.linhas) && sameShape(shape, p.shape),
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
 * plano, a mesma linha.
 * @param {any} row
 * @param {PlanFlight[]} flights
 */
export function stampRow(row, flights) {
  const f = flights.find((x) => x.label === rowLabel(row))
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
 * Uma célula do registo escrita à mão na checklist. A hora escrita numa
 * linha por fazer grava o bloco do voo com esse rótulo; corrigir uma hora na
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

/**
 * As escolhas do operador na divisão em blocos — a base atribuída à mão e as
 * células desligadas — com a disposição de blocos em que foram feitas (#192).
 *
 * Uma escolha guarda-se sempre na disposição em que o operador a fez:
 * `key` (blockLayoutKey), as células `{id, ring}` (num corte por linhas também
 * com as linhas, #202) e o contorno da área. A da
 * divisão de agora calcula-se a partir dela, numa só passagem por sobreposição
 * (cellCarryOver.js), e nunca a substitui: o corte por linhas depende do
 * relevo, que ao abrir um projecto ou ao recarregar-se falta por momentos, e
 * passar de disposição em disposição somava o erro de cada passagem. Só uma
 * escolha nova muda a disposição guardada.
 *
 * `key` null: escolhas sem disposição, que valem tal e qual para a divisão de
 * agora (planMissionFromProject com um projecto feito em memória). Um ficheiro
 * que as traga assim perde-as ao abrir (projectMigration.js).
 * `confirm`: as escolhas vieram de um projecto que não dizia a que blocos se
 * referem, e o operador ainda as tem de confirmar. Lógica pura.
 */
import { carryDisabled, carryOverCells, ringAreaM2, sameArea, shiftCell } from './cellCarryOver.js'
import { GAP_TEXT_MIN_M2 } from './limits/division.js'
import { isObject, isPoint, validRing } from './projectFields.js'

/**
 * @typedef {object} ChoiceLayout
 * @property {string|null} key a disposição (blockLayoutKey)
 * @property {Array<import('./cellCarryOver.js').Cell>|null} cells
 * @property {number[][]|null} ring o contorno da área
 * @property {number} [missing] o que se escolheu em blocos que essa disposição não
 *   tem (dropUnknown): m² desligados, ou o número de bases à mão
 */

/** @typedef {{backM2: number, takenM2: number}} OffGap */

/** Sem disposição: valem as de agora. */
export const NO_LAYOUT = Object.freeze({
  key: /** @type {string|null} */ (null),
  cells: null,
  ring: null,
})

/**
 * As escolhas sem as dos blocos que a disposição não tem (um número a mais num
 * ficheiro): essas não se referem a nada, e o que falta diz-se com o resto do que
 * não passou. De uma célula que não existe não se sabe a área: conta a média das outras.
 * @template {{cells: any[]|null, disabled?: Set<number>, map?: Record<string, string>,
 *   lost?: number, missing?: number}} T
 * @param {T} st
 * @returns {T & {lost?: number, missing?: number}}
 */
export function dropUnknown(st) {
  if (!st.cells?.length) return st
  const have = new Set(st.cells.map((c) => String(c.id)))
  if (st.disabled) {
    const disabled = new Set([...st.disabled].filter((i) => have.has(String(i))))
    const n = st.disabled.size - disabled.size
    if (n === 0) return st
    const meanM2 = st.cells.reduce((s, c) => s + ringAreaM2(c.ring), 0) / st.cells.length
    return { ...st, disabled, missing: (st.missing ?? 0) + n * meanM2 }
  }
  const all = Object.entries(st.map ?? {})
  const kept = all.filter(([id]) => have.has(id))
  const n = all.length - kept.length
  if (n === 0) return st
  return {
    ...st,
    map: Object.fromEntries(kept),
    lost: (st.lost ?? 0) + n,
    missing: (st.missing ?? 0) + n,
  }
}

/**
 * A disposição guardada a acompanhar a área, que se edita passo a passo: o
 * contorno passa a ser o de agora e, com a área deslocada inteira, as células
 * vão com ela. As células não se refazem. Devolve a mesma se não há nada a
 * mudar e null se a área foi substituída por outra (nada passa).
 * @template {ChoiceLayout} T
 * @param {T} layout
 * @param {number[][]|null} ring o contorno de agora, válido
 * @returns {T|null}
 */
export function followArea(layout, ring) {
  if (layout.key === null || !ring || layout.ring === ring) return layout
  const area = sameArea(layout.ring, ring)
  if (!area.same) return null
  const moved = area.shift.some((d) => d !== 0)
  return {
    ...layout,
    ring,
    cells: moved ? (layout.cells ?? []).map((c) => shiftCell(c, area.shift)) : layout.cells,
  }
}

/**
 * As atribuições manuais na divisão de agora, e quantas não passaram.
 * @param {ChoiceLayout & {map: Record<string, string>, lost?: number, seen?: string|null}} st
 *   `lost`: as que já se tinham perdido quando a escolha foi feita; `seen`: a
 *   disposição em que o aviso foi dispensado
 * @param {ChoiceLayout} now sem `key`, não há blocos
 * @returns {{map: Record<string, string>, lost: number}}
 */
export function manualFor(st, now) {
  if (st.key === null) return { map: st.map ?? {}, lost: st.lost ?? 0 }
  if (st.key === now.key) {
    const map = st.map ?? {}
    const { lost } = dropUnknown({ cells: st.cells, map, lost: st.lost ?? 0 })
    return { map, lost: st.seen === now.key ? 0 : lost }
  }
  if (!now.key) return { map: {}, lost: st.lost ?? 0 }
  const res = carryOverCells({
    oldRing: st.ring,
    newRing: now.ring,
    oldCells: st.cells,
    newCells: now.cells,
    manual: st.map,
  })
  return { map: res.manual, lost: st.seen === now.key ? 0 : res.lost + (st.missing ?? 0) }
}

/**
 * As células desligadas na divisão de agora, e o que da escolha não passou
 * inteiro (`gap`, em m²: o que volta a ser voado e o que deixa de o ser).
 * @param {ChoiceLayout & {disabled: Set<number>, gap?: OffGap|null, seen?: string|null}} st
 *   `gap`: o que ficou de uma área substituída; `seen`: a disposição em que o
 *   aviso foi dispensado
 * @param {ChoiceLayout} now sem `key`, não há mosaico e ficam as guardadas
 * @returns {{disabled: Set<number>, gap: OffGap|null}}
 */
export function disabledFor(st, now) {
  if (!now.key) return { disabled: st.disabled, gap: null }
  const missing = st.missing ?? 0
  if (st.key === null || st.key === now.key) {
    const gap = st.gap ?? (missing > 0 ? { backM2: missing, takenM2: 0 } : null)
    return { disabled: st.disabled, gap }
  }
  const { disabled, backM2, takenM2, whole } = carryDisabled({
    oldRing: st.ring,
    newRing: now.ring,
    oldCells: st.cells,
    newCells: now.cells,
    disabled: st.disabled,
  })
  const quiet = (whole && !missing) || st.seen === now.key
  return { disabled, gap: quiet ? null : { backM2: backM2 + missing, takenM2 } }
}

/**
 * O que da escolha das células não passou para a divisão nova, em ha, como o
 * cartão da divisão o diz. Quem decide se há o que dizer é `disabledFor`: aqui
 * uma área pequena ganha uma casa decimal, em vez de se calar.
 * @param {OffGap} gap
 * @returns {{back: string, taken: string, kind: 'both'|'back'|'taken'}}
 */
export function gapText({ backM2, takenM2 }) {
  // (menos de 50 m² só se diz se não houver mais nada)
  const least = Math.min(GAP_TEXT_MIN_M2, Math.max(backM2, takenM2))
  const [b, k] = [backM2 >= least, takenM2 >= least]
  const ha = (m2) => (m2 >= 500 ? (m2 / 1e4).toFixed(1) : Math.max(0.01, m2 / 1e4).toFixed(2))
  return {
    back: b ? ha(backM2) : '0.0',
    taken: k ? ha(takenM2) : '0.0',
    kind: b && k ? 'both' : b ? 'back' : 'taken',
  }
}

/**
 * Porque é que a divisão em células não dá voo nenhum, ou null (#194): sem
 * isto o plano caía na área inteira, num só voo, e saía sem bloqueio. O código
 * é o erro do plano e o do bloqueio do preflight.
 * @param {{gridCells?: any[]|null, mosaic?: {error?: string, count?: number}|null,
 *   cells?: any[]|null}} s `mosaic`: o resultado do mosaico, null sem ele;
 *   `cells`: as células activas
 * @returns {{error: 'cells-too-many'|'cells-failed'|'cells-all-off', count?: number}|null}
 */
export function cellSplitError({ gridCells = null, mosaic = null, cells = null }) {
  if (gridCells || !mosaic) return null
  if (mosaic.error === 'too-many-cells') return { error: 'cells-too-many', count: mosaic.count }
  if (mosaic.error) return { error: 'cells-failed' }
  return cells?.length ? null : { error: 'cells-all-off' }
}

/**
 * A disposição a gravar com as escolhas: a chave, o contorno e só as células
 * escolhidas (`ids`). undefined sem escolhas, ou com escolhas de que não se sabe
 * a disposição.
 * @param {ChoiceLayout|null|undefined} layout
 * @param {Iterable<string|number>} ids
 */
export function layoutToSave(layout, ids) {
  const want = new Set([...ids].map(String))
  if (!layout?.key || !layout.ring || !layout.cells || want.size === 0) return undefined
  const cells = layout.cells.filter((c) => want.has(String(c.id)))
  if (cells.length === 0) return undefined
  return {
    key: layout.key,
    ring: layout.ring,
    cells: cells.map((c) => ({
      id: c.id,
      ring: c.ring,
      ...(c.lines ? { lines: c.lines } : {}),
      ...(c.lines && c.nadirFrom != null ? { nadirFrom: c.nadirFrom } : {}),
    })),
  }
}

/**
 * A disposição de blocos lida de um ficheiro, ou null: a chave, o contorno da
 * área e as células das escolhas (`ids`), cada uma com o seu contorno. Com
 * qualquer parte estragada, ou sem célula nenhuma das escolhidas, não se
 * aproveita nada. Se faltarem só algumas, ficam as outras (dropUnknown diz as
 * que faltam). As linhas dos voos (#202) são à parte: sem elas, ou com elas
 * estragadas, comparam-se os contornos.
 * @param {any} v
 * @param {Iterable<string|number>} ids
 * @returns {ChoiceLayout|null}
 */
export function readLayout(v, ids) {
  const want = [...ids].map(String)
  if (want.length === 0 || !isObject(v)) return null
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

/** As escolhas trazem a disposição a que se referem, inteira? */
export const hasLayout = (v, ids) => readLayout(v, ids) !== null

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
 * `key` null: escolhas de um projecto sem disposição gravada; valem para a
 * primeira que aparecer. Lógica pura.
 */
import { carryDisabled, carryOverCells, sameArea, shiftCell } from './cellCarryOver.js'

/**
 * @typedef {object} ChoiceLayout
 * @property {string|null} key a disposição (blockLayoutKey)
 * @property {Array<import('./cellCarryOver.js').Cell>|null} cells
 * @property {number[][]|null} ring o contorno da área
 */

/** @typedef {{backM2: number, takenM2: number}} OffGap */

/** Sem disposição: vale a primeira que aparecer. */
export const NO_LAYOUT = Object.freeze({
  key: /** @type {string|null} */ (null),
  cells: null,
  ring: null,
})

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
  if (st.key === null || st.key === now.key) return { map: st.map ?? {}, lost: st.lost ?? 0 }
  if (!now.key) return { map: {}, lost: st.lost ?? 0 }
  const res = carryOverCells({
    oldRing: st.ring,
    newRing: now.ring,
    oldCells: st.cells,
    newCells: now.cells,
    manual: st.map,
  })
  return { map: res.manual, lost: st.seen === now.key ? 0 : res.lost }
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
  if (st.key === null || st.key === now.key) return { disabled: st.disabled, gap: st.gap ?? null }
  const { disabled, backM2, takenM2, whole } = carryDisabled({
    oldRing: st.ring,
    newRing: now.ring,
    oldCells: st.cells,
    newCells: now.cells,
    disabled: st.disabled,
  })
  return { disabled, gap: whole || st.seen === now.key ? null : { backM2, takenM2 } }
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
 * escolhidas (`ids`). undefined sem escolhas, ou com escolhas que ainda não
 * têm disposição.
 * @param {ChoiceLayout|null|undefined} layout
 * @param {Iterable<string|number>} ids
 */
export function layoutToSave(layout, ids) {
  const want = new Set([...ids].map(String))
  if (!layout?.key || !layout.ring || !layout.cells || want.size === 0) return undefined
  const cells = layout.cells.filter((c) => want.has(String(c.id)))
  if (cells.length < want.size) return undefined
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

/**
 * As escolhas do operador na divisão em blocos — a base atribuída à mão e as
 * células desligadas — com a disposição de blocos em que foram feitas (#192).
 *
 * Uma escolha guarda-se sempre na disposição em que o operador a fez:
 * `key` (blockLayoutKey), as células `{id, ring}` e o contorno da área. A da
 * divisão de agora calcula-se a partir dela, numa só passagem por sobreposição
 * (cellCarryOver.js), e nunca a substitui: o corte por linhas depende do
 * relevo, que ao abrir um projecto ou ao recarregar-se falta por momentos, e
 * passar de disposição em disposição somava o erro de cada passagem. Só uma
 * escolha nova muda a disposição guardada.
 *
 * `key` null: escolhas de um projecto sem disposição gravada; valem para a
 * primeira que aparecer. Lógica pura.
 */
import { carryOverCells, sameArea, shiftRing } from './cellCarryOver.js'

/**
 * @typedef {object} ChoiceLayout
 * @property {string|null} key a disposição (blockLayoutKey)
 * @property {Array<{id: number, ring: number[][]}>|null} cells
 * @property {number[][]|null} ring o contorno da área
 */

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
    cells: moved
      ? (layout.cells ?? []).map((c) => ({ ...c, ring: shiftRing(c.ring, area.shift) }))
      : layout.cells,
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
 * As células desligadas na divisão de agora.
 * @param {ChoiceLayout & {disabled: Set<number>}} st
 * @param {ChoiceLayout} now sem `key`, não há mosaico e ficam as guardadas
 * @returns {Set<number>}
 */
export function disabledFor(st, now) {
  if (!now.key || st.key === null || st.key === now.key) return st.disabled
  return carryOverCells({
    oldRing: st.ring,
    newRing: now.ring,
    oldCells: st.cells,
    newCells: now.cells,
    disabled: st.disabled,
  }).disabled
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
    cells: cells.map((c) => ({ id: c.id, ring: c.ring })),
  }
}

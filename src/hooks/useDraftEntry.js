/**
 * O estado das medidas de um desenho por acabar (#274): o cursor, a distância e
 * o azimute escritos, o campo activo e os ângulos de 45°. Fica num objecto à parte
 * do estado do React: o cursor muda a cada movimento do rato, e só o rótulo do
 * mapa e a barra das medidas (DrawMeasureBar) o seguem; a aplicação não se refaz.
 *
 * O teclado: algarismos, vírgula e ponto escrevem no campo activo, o Tab passa ao
 * outro, o Enter põe o vértice (ou conclui, sem nada escrito) e o Backspace apaga
 * primeiro o que se escreveu. O resto (tirar o último vértice, Ctrl+Z, Esc) é de
 * useMapInteractions, onde já estava.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  DRAFT_SHAPES,
  NO_ENTRY,
  azimuthText,
  canPlace,
  eraseTyped,
  hasTyped,
  nextVertex,
  setTyped,
  typedValue,
} from '../mission/drawMeasure.js'
import { DRAFT_SIDE_MAX_M } from '../mission/limits/interface.js'

/**
 * @typedef {object} DraftState
 * @property {{closed: boolean, min: number}|null} shape o desenho em curso; null sem ele
 * @property {number[][]} vertices
 * @property {number[]|null} cursor [lon, lat]; null com o rato fora do mapa
 * @property {{d: string, a: string}} typed
 * @property {import('../mission/drawMeasure.js').EntryField} field
 * @property {boolean} shift a tecla Shift em baixo
 * @property {boolean} snapOn os ângulos de 45° ligados na barra
 * @property {{key: string, vars?: Record<string, any>, fix?: boolean}|null} notice
 *   o que se anuncia; com `fix`, o que falta ou não serve, também à vista
 */

/** @type {DraftState} */
const EMPTY = {
  shape: null,
  vertices: [],
  cursor: null,
  ...NO_ENTRY,
  shift: false,
  snapOn: false,
  notice: null,
}

/** O vértice seguinte do estado, ou null (mission/drawMeasure.js, nextVertex). */
export const nextOf = (/** @type {DraftState} */ s) =>
  nextVertex({ ...s, snap: s.shift || s.snapOn })

function createStore() {
  let state = EMPTY
  const listeners = new Set()
  return {
    get: () => state,
    set: (/** @type {Partial<DraftState>} */ patch) => {
      state = { ...state, ...patch }
      for (const fn of listeners) fn()
    },
    subscribe: (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
}

/** O que falta, ou não serve, para pôr o vértice. */
function missing(s) {
  if (Number.isNaN(typedValue('d', s.typed.d)))
    return { key: 'draw.badDistance', vars: { max: DRAFT_SIDE_MAX_M / 1000 }, fix: true }
  if (Number.isNaN(typedValue('a', s.typed.a))) return { key: 'draw.badAzimuth', fix: true }
  if (nextOf(s) || (!hasTyped(s) && s.cursor)) return { key: 'draw.tooShort', fix: true }
  if (!hasTyped(s)) return { key: 'draw.needBoth', fix: true }
  if (s.typed.d === '') return { key: 'draw.needDistance', fix: true }
  return { key: 'draw.needDirection', fix: true }
}

const FORM = 'input, select, textarea, [contenteditable="true"]'
/** Uma tecla que não é do desenho: num campo, num menu ou com uma janela aberta. */
const elsewhere = (el) =>
  Boolean(
    el?.closest?.(`${FORM}, [role="dialog"], [role="menu"]`) ||
    document.querySelector('[aria-modal="true"]'),
  )
const mapElement = () =>
  /** @type {HTMLElement|null} */ (document.querySelector('.leaflet-container'))
/** O teclado volta ao mapa, sem rolar a página. */
export const focusMap = () => mapElement()?.focus({ preventScroll: true })

/**
 * @param {object} args
 * @param {string} args.mode modo de interacção (as formas com medidas: DRAFT_SHAPES)
 * @param {number[][]} args.draftVertices
 * @param {(update: (d: number[][]) => number[][]) => void} args.setDraftVertices
 * @param {() => void} args.onFinish concluir o desenho
 */
export function useDraftEntry({ mode, draftVertices, setDraftVertices, onFinish }) {
  const [store] = useState(createStore)
  const shape = DRAFT_SHAPES[mode] ?? null

  // cada desenho começa do princípio; um vértice a mais ou a menos leva o que
  // estava escrito, que era do lado anterior
  useEffect(() => {
    store.set({ ...EMPTY, vertices: store.get().vertices, shape })
  }, [store, shape])
  useEffect(() => {
    const s = store.get()
    const n = draftVertices.length
    const notice = n < s.vertices.length ? { key: 'draw.removed', vars: { n } } : s.notice
    store.set({ vertices: draftVertices, ...NO_ENTRY, notice })
  }, [store, draftVertices])

  /** Onde fica um clique em `lonlat`; null se não põe vértice nenhum. */
  const resolveClick = useCallback(
    (lonlat) => {
      const s = store.get()
      if (!s.shape) return lonlat
      const at = { ...s, cursor: lonlat }
      const next = nextOf(at)
      if (!canPlace(next)) {
        store.set({ notice: missing(at) })
        return null
      }
      // o rato ainda não se mexeu dali (e num toque não há rato): sem direcção
      store.set({ cursor: null, notice: placed(s, next) })
      return next.point
    },
    [store],
  )

  /** Põe o vértice do que está escrito; false (com o que falta) se não dá. */
  const place = useCallback(() => {
    const s = store.get()
    const next = nextOf(s)
    if (!hasTyped(s) || !canPlace(next)) {
      store.set({ notice: hasTyped(s) ? missing(s) : { key: 'draw.needBoth', fix: true } })
      return false
    }
    store.set({ ...NO_ENTRY, notice: placed(s, next) })
    setDraftVertices((d) => [...d, next.point])
    return true
  }, [store, setDraftVertices])

  /** Conclui, ou diz quantos vértices faltam. */
  const finish = useCallback(() => {
    const s = store.get()
    if (s.shape && s.vertices.length < s.shape.min)
      store.set({ notice: { key: 'draw.needVertices', vars: { n: s.shape.min }, fix: true } })
    else {
      focusMap()
      onFinish()
    }
  }, [store, onFinish])

  /** Escreve num campo (a barra). */
  const type = useCallback(
    (field, text) => store.set({ ...setTyped(store.get(), field, text), notice: null }),
    [store],
  )

  useEffect(() => {
    if (!shape) return
    // na captura, antes do Leaflet: para ele o «6» é «afastar»
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (e.key === 'Shift') store.set({ shift: true })
      const s = store.get()
      const target = /** @type {HTMLElement} */ (e.target)
      if (!s.vertices.length || e.ctrlKey || e.metaKey || e.altKey || elsewhere(target)) return
      const onMap = target === document.body || target === mapElement()
      if (/^[\d.,]$/.test(e.key)) {
        // o Enter que vem a seguir é do desenho, e não do botão com o foco
        if (!onMap) focusMap()
        type(s.field, s.typed[s.field] + e.key)
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        const entry = eraseTyped(s)
        if (!entry) return
        store.set({ ...entry, notice: null })
      } else if (e.key === 'Tab' && !e.shiftKey && onMap) {
        store.set({ field: s.field === 'd' ? 'a' : 'd', notice: null })
      } else if (e.key === 'Enter' && onMap) {
        // a tecla que ficou em baixo punha o vértice e concluía logo a seguir
        if (!e.repeat) (hasTyped(s) ? place : finish)()
      } else return
      e.preventDefault()
      e.stopPropagation()
    }
    const onKeyUp = (/** @type {KeyboardEvent} */ e) => {
      if (e.key === 'Shift') store.set({ shift: false })
    }
    const onBlur = () => store.set({ shift: false })
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('keyup', onKeyUp, true)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('keyup', onKeyUp, true)
      window.removeEventListener('blur', onBlur)
    }
  }, [shape, store, type, place, finish])

  return useMemo(
    () => ({ store, resolveClick, place, finish, type }),
    [store, resolveClick, place, finish, type],
  )
}

/** O aviso de um vértice posto, com as medidas do lado. */
function placed(s, next) {
  const n = s.vertices.length + 1
  return next.m == null
    ? { key: 'draw.placedFirst' }
    : { key: 'draw.placed', vars: { n, m: next.m.toFixed(1), deg: azimuthText(next.deg) } }
}

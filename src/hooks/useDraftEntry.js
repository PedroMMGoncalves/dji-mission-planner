/**
 * O estado das medidas de um desenho por acabar (#274): o cursor, a distância e
 * o azimute escritos, o campo activo e os ângulos de 45°. Fica num objecto à parte
 * do estado do React: o cursor muda a cada movimento do rato, e só o rótulo do
 * mapa e a barra das medidas (DrawMeasureBar) o seguem; a aplicação não se refaz.
 *
 * O teclado: algarismos, vírgula e ponto escrevem no campo activo, o Tab passa ao
 * outro, o Enter põe o vértice (ou conclui, sem nada escrito) e o Backspace apaga
 * primeiro o que se escreveu. Num círculo o que se escreve é o raio, que é o do
 * campo do cartão: há um só valor. Num rectângulo, posta a linha de base, é a
 * profundidade, e o clique ou o Enter conclui (rectFromBaseline.js). O resto (tirar o último vértice, Ctrl+Z, Esc) é de
 * useMapInteractions, onde já estava.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  NO_ENTRY,
  azimuthText,
  canPlace,
  draftShapeOf,
  eraseTyped,
  hasTyped,
  nextVertex,
  sideOf,
  setTyped,
  typedRadius,
  typedValue,
} from '../mission/drawMeasure.js'
import { pullOf, pulledRing } from '../mission/rectFromBaseline.js'
import { linkProblem } from '../mission/coordinates.js'
import { DRAFT_SIDE_MAX_M } from '../mission/limits/interface.js'
import { RECT_MIN_SIDE_M } from '../mission/limits/precision.js'
import { ZONE_RADIUS_LIMITS_M } from '../mission/limits/zones.js'

/**
 * @typedef {object} DraftState
 * @property {import('../mission/drawMeasure.js').DraftShape|null} shape null sem desenho
 * @property {number[][]} vertices
 * @property {number[]|null} cursor [lon, lat]; null com o rato fora do mapa
 * @property {{d: string, a: string}} typed
 * @property {import('../mission/drawMeasure.js').EntryField} field
 * @property {number} radiusM o raio do campo do cartão, num círculo
 * @property {number} widthM a largura da faixa
 * @property {boolean} shift a tecla Shift em baixo
 * @property {boolean} snapOn os ângulos de 45° ligados na barra
 * @property {boolean} alt a tecla Alt em baixo: não se prende a vértices nem a lados
 * @property {boolean} catchOn a prisão a vértices e lados ligada na barra
 * @property {((at: number[]) => import('../mission/vertexSnap.js').SnapHit|null)|null} catchAt
 *   o vértice ou o lado do mapa mais perto de um ponto (MapView); null sem mapa
 * @property {1|-1} side o lado da linha de base em que o cursor esteve por último
 * @property {boolean} collapsed a barra das medidas recolhida; vale até se fechar a página
 * @property {{key: string, vars?: Record<string, any>, fix?: boolean}|null} notice
 *   o que se anuncia; com `fix`, o que falta ou não serve, também à vista
 */

/** @type {DraftState} */
const EMPTY = {
  shape: null,
  vertices: [],
  cursor: null,
  ...NO_ENTRY,
  radiusM: 0,
  widthM: 0,
  shift: false,
  snapOn: false,
  alt: false,
  catchOn: true,
  catchAt: null,
  side: 1,
  collapsed: false,
  notice: null,
}

/** O vértice ou o lado a que um ponto se prende, se a prisão está ligada. */
export const catchOf = (/** @type {DraftState} */ s, at = s.cursor) =>
  at && s.catchOn && !s.alt && s.catchAt ? s.catchAt(at) : null

/** Se já só falta a profundidade do rectângulo. */
export const pulling = (/** @type {DraftState} */ s) =>
  Boolean(s.shape?.rect) && s.vertices.length === 2

/** O vértice seguinte do estado, ou null (mission/drawMeasure.js, nextVertex). */
export const nextOf = (/** @type {DraftState} */ s) =>
  pulling(s) ? null : nextVertex({ ...s, snap: s.shift || s.snapOn, hit: catchOf(s) })

/** A profundidade de agora e o rectângulo que ela dá; null se não há. */
export function rectOf(/** @type {DraftState} */ s) {
  const pull = pulling(s) ? pullOf({ ...s, hit: catchOf(s) }) : null
  if (!pull) return null
  const depthM = pull.side * pull.m
  return { ...pull, depthM, ...pulledRing(s.vertices[0], s.vertices[1], depthM) }
}

function createStore() {
  let state = EMPTY
  const listeners = new Set()
  return {
    get: () => state,
    set: (/** @type {Partial<DraftState>} */ patch) => {
      state = { ...state, ...patch }
      // o lado do rato fica, para quando ele sai do mapa a caminho da barra
      if (pulling(state) && state.cursor)
        state.side = pullOf({ ...state, typed: NO_ENTRY.typed })?.side ?? state.side
      for (const fn of listeners) fn()
    },
    subscribe: (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
}

/** O que falta, ou não serve, para pôr o vértice (ou para concluir o rectângulo). */
function missing(s) {
  if (pulling(s) && !hasTyped(s)) return { key: 'draw.needDepth', fix: true }
  if (s.shape.circle) {
    const [min, max] = ZONE_RADIUS_LIMITS_M
    return hasTyped(s)
      ? { key: 'draw.badRadius', vars: { min, max }, fix: true }
      : { key: 'draw.needRadius', fix: true }
  }
  if (Number.isNaN(typedValue('d', s.typed.d)))
    return { key: 'draw.badDistance', vars: { max: DRAFT_SIDE_MAX_M / 1000 }, fix: true }
  if (Number.isNaN(typedValue('a', s.typed.a))) return { key: 'draw.badAzimuth', fix: true }
  if (nextOf(s) || (!hasTyped(s) && s.cursor)) return { key: 'draw.tooShort', fix: true }
  if (!hasTyped(s)) return { key: 'draw.needBoth', fix: true }
  if (s.typed.d === '') return { key: 'draw.needDistance', fix: true }
  return { key: 'draw.needDirection', fix: true }
}

const smallRect = { key: 'draw.smallRect', vars: { min: RECT_MIN_SIDE_M }, fix: true }
/** Uma linha de base mais curta do que o lado mínimo de um rectângulo. */
const shortBase = (s, m) => Boolean(s.shape?.rect) && s.vertices.length === 1 && m < RECT_MIN_SIDE_M
/** O que impede o vértice `next`, ou null. */
function blocked(s, next) {
  if (!canPlace(next)) return missing(s)
  return shortBase(s, next.m) ? smallRect : null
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
 * @param {string} args.mode modo de interacção (as formas com medidas: draftShapeOf)
 * @param {{shape: string, radiusM: number, widthM: number}|null} args.zone a zona que se
 *   está a desenhar; null se não é uma zona
 * @param {(radiusM: number) => void} args.setRadius muda o raio do campo do cartão
 * @param {(radiusM: number) => void} args.finishCircle cria o círculo com esse raio
 * @param {(depthM: number) => void} args.finishRect cria o rectângulo com essa profundidade,
 *   positiva à direita da linha de base
 * @param {number[][]} args.draftVertices
 * @param {(update: (d: number[][]) => number[][]) => void} args.setDraftVertices
 * @param {() => void} args.onFinish concluir o desenho
 */
export function useDraftEntry({
  mode,
  zone,
  draftVertices,
  setDraftVertices,
  setRadius,
  finishCircle,
  finishRect,
  onFinish,
}) {
  const [store] = useState(createStore)
  const shape = draftShapeOf(mode, zone?.shape)
  const { radiusM = 0, widthM = 0 } = zone ?? {}

  // as acções mudam a cada render: por aqui, o que se devolve fica sempre o mesmo
  // e o mapa não refaz as medidas por isso
  const actions = useRef({ setRadius, finishCircle, finishRect, onFinish })
  useEffect(() => {
    actions.current = { setRadius, finishCircle, finishRect, onFinish }
  })
  // o raio que o campo tinha antes de se escrever: volta se se apagar tudo
  const fieldRadius = useRef(0)

  // cada desenho começa do princípio; um vértice a mais ou a menos leva o que
  // estava escrito, que era do lado anterior
  useEffect(() => {
    const { vertices, radiusM, widthM, catchOn, catchAt, collapsed } = store.get()
    store.set({ ...EMPTY, vertices, radiusM, widthM, catchOn, catchAt, collapsed, shape })
  }, [store, shape])
  useEffect(() => {
    const s = store.get()
    const n = draftVertices.length
    const notice = n < s.vertices.length ? { key: 'draw.removed', vars: { n } } : s.notice
    store.set({ vertices: draftVertices, ...NO_ENTRY, side: 1, notice })
  }, [store, draftVertices])

  useEffect(() => {
    // mudado no cartão, o raio que estava escrito no mapa deixa de valer
    const stale = shape?.circle && typedRadius(store.get().typed.d) !== radiusM
    store.set({ radiusM, widthM, ...(stale ? NO_ENTRY : {}) })
  }, [store, shape, radiusM, widthM])

  /** Muda o que está escrito; num círculo, também o raio do cartão. */
  const write = useCallback(
    (entry) => {
      const s = store.get()
      store.set({ ...entry, notice: null })
      if (!s.shape?.circle) return
      if (!hasTyped(s)) fieldRadius.current = s.radiusM
      const r = typedRadius(entry.typed.d) ?? fieldRadius.current
      if (r > 0) actions.current.setRadius(r)
    },
    [store],
  )

  /** Cria o círculo com o raio escrito, ou diz os limites dele. */
  const circleFromTyped = useCallback(() => {
    const s = store.get()
    const r = typedRadius(s.typed.d)
    if (r > 0) actions.current.finishCircle(r)
    else store.set({ notice: missing(s) })
  }, [store])

  /** Conclui o rectângulo com a profundidade de `s`, ou diz o que falta. */
  const finishPull = useCallback(
    (s) => {
      const rect = rectOf(s)
      const notice = !rect ? missing(s) : rect.m < RECT_MIN_SIDE_M ? smallRect : null
      if (notice) {
        store.set({ notice })
        return
      }
      focusMap()
      actions.current.finishRect(rect.depthM)
    },
    [store],
  )

  /** Onde fica um clique em `lonlat`; null se não põe vértice nenhum. */
  const resolveClick = useCallback(
    (lonlat) => {
      const s = store.get()
      if (!s.shape) return lonlat
      if (s.shape.circle) {
        // o segundo clique dá o raio, a não ser que ele esteja escrito
        if (!hasTyped(s)) {
          const centre = s.vertices.length ? lonlat : nextOf({ ...s, cursor: lonlat }).point
          store.set({ cursor: null, notice: { key: 'draw.placedCentre' } })
          return centre
        }
        circleFromTyped()
        return null
      }
      const at = { ...s, cursor: lonlat }
      if (pulling(s)) {
        finishPull(at)
        return null
      }
      const next = nextOf(at)
      const problem = blocked(at, next)
      if (problem) {
        store.set({ notice: problem })
        return null
      }
      // o rato ainda não se mexeu dali (e num toque não há rato): sem direcção
      store.set({ cursor: null, notice: placed(s, next) })
      return next.point
    },
    [store, circleFromTyped, finishPull],
  )

  /** Põe o vértice do que está escrito; false (com o que falta) se não dá. */
  const place = useCallback(() => {
    const s = store.get()
    if (s.shape?.circle) {
      circleFromTyped()
      return false
    }
    if (pulling(s)) {
      finishPull(s)
      return false
    }
    const next = nextOf(s)
    const problem = hasTyped(s) ? blocked(s, next) : { key: 'draw.needBoth', fix: true }
    if (problem) {
      store.set({ notice: problem })
      return false
    }
    store.set({ ...NO_ENTRY, notice: placed(s, next) })
    setDraftVertices((d) => [...d, next.point])
    return true
  }, [store, setDraftVertices, circleFromTyped, finishPull])

  /**
   * Põe o vértice seguinte (ou o primeiro) num ponto escrito em coordenadas.
   * Devolve o que o impede (mission/coordinates.js, linkProblem; 'short', uma linha de
   * base curta de mais), ou null.
   */
  const placeAt = useCallback(
    (point) => {
      const s = store.get()
      const last = s.vertices[s.vertices.length - 1]
      const problem = last ? linkProblem(point, [last]) : null
      if (problem) return problem
      const side = last ? sideOf(last, point) : { m: null, deg: null }
      if (last && shortBase(s, side.m)) return 'short'
      const notice = s.shape?.circle ? { key: 'draw.placedCentre' } : placed(s, side)
      store.set({ ...NO_ENTRY, notice })
      setDraftVertices((d) => [...d, point])
      return null
    },
    [store, setDraftVertices],
  )

  /** Conclui, ou diz quantos vértices faltam. */
  const finish = useCallback(() => {
    const s = store.get()
    if (s.shape?.circle) store.set({ notice: missing(s) })
    else if (pulling(s)) finishPull(s)
    else if (s.shape && s.vertices.length < s.shape.min)
      store.set({ notice: { key: 'draw.needVertices', vars: { n: s.shape.min }, fix: true } })
    else {
      focusMap()
      actions.current.onFinish()
    }
  }, [store, finishPull])

  /** O rectângulo passa para o outro lado da linha de base, até o rato voltar ao mapa. */
  const flip = useCallback(() => {
    const { side } = store.get()
    store.set({ cursor: null, side: side > 0 ? -1 : 1, notice: null })
  }, [store])

  /** Escreve num campo (a barra). */
  const type = useCallback(
    (field, text) => write(setTyped(store.get(), field, text)),
    [store, write],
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
        write(entry)
      } else if (e.key === 'Tab' && !e.shiftKey && onMap && !shape.circle && !pulling(s)) {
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
  }, [shape, store, write, type, place, finish])

  return useMemo(
    () => ({ store, resolveClick, place, placeAt, finish, flip, type }),
    [store, resolveClick, place, placeAt, finish, flip, type],
  )
}

/** O aviso de um vértice posto, com as medidas do lado. */
function placed(s, next) {
  const n = s.vertices.length + 1
  if (next.m == null) return { key: 'draw.placedFirst' }
  const vars = { n, m: next.m.toFixed(1), deg: azimuthText(next.deg) }
  return { key: s.shape?.rect ? 'draw.placedBaseline' : 'draw.placed', vars }
}

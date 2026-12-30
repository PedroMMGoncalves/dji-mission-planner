// Modo área, a geometria: o histórico de edição (Ctrl+Z e Ctrl+Y). O estado e as
// referências ficam em useAreaGeometry; aqui o que cada passo guarda e repõe.
import { HISTORY_MAX } from '../../mission/limits/interface.js'
import { editText } from '../../mission/undoText.js'
import { splitPatch } from '../../mission/plannedSplit.js'
import { mapOwnsKey } from '../keyLayers.js'
import { fieldOwnsUndo } from './typedField.js'

/**
 * O passo de «Repor tudo» (useProjectReset) sai do histórico: desfazê-lo
 * apagava o que se fez depois. É sempre o mais antigo.
 * @param {any[]} stack
 */
export function dropUndoAll(stack) {
  if (stack[0]?.undoAll) stack.shift()
}

/**
 * O passo do topo fica fechado: a alteração seguinte, também com a mesma chave, é outro.
 * @param {any[]} stack
 */
export function closeTop(stack) {
  const top = stack[stack.length - 1]
  if (top) top.coalesce = null
}

/**
 * Os campos de `now` que ainda têm o valor que lhes foi dado (`given`) voltam ao
 * de antes (`before`); os que se mudaram entretanto ficam como estão. Um campo
 * que não existia antes sai.
 * @template {Record<string, any>} T
 * @param {T} now
 * @param {Record<string, any>} before
 * @param {Record<string, any>} given
 * @returns {T}
 */
export function undoFields(now, before, given) {
  const out = /** @type {Record<string, any>} */ ({ ...now })
  for (const k of Object.keys(given)) {
    if (!sameValue(now[k], given[k])) continue
    if (before[k] === undefined) delete out[k]
    else out[k] = before[k]
  }
  return /** @type {T} */ (out)
}
/**
 * O contrário: os campos que desfazer mudou de `was` para `after` voltam a `was`; os
 * que se mudaram depois ficam como estão.
 * @template {Record<string, any>} T
 * @param {T} now
 * @param {Record<string, any>} was
 * @param {Record<string, any>} after
 * @returns {T}
 */
export function redoFields(now, was, after) {
  // um campo que desfazer tirou também conta
  const gone = Object.fromEntries(Object.keys(was).map((k) => [k, undefined]))
  return undoFields(now, was, { ...gone, ...after })
}
export const sameValue = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)

/**
 * Um passo do historico e a AREA INTEIRA e nao so o anel: mover a area
 * desloca tambem os buracos, as celulas e a ancora, e repor so o anel
 * deixava-os desalinhados. Uma area com origem na ancora e reposta pela
 * ancora — o efeito da ancora regenera rectangulo, celulas e buracos —, as
 * outras pela geometria guardada. Leva tambem as celulas desactivadas com
 * a disposicao a que se referem e o estado de fora (`history`: bases e
 * atribuicoes manuais), para um Ctrl+Z desfazer a ultima edicao de
 * qualquer tipo, pela ordem em que foram feitas.
 *
 * `coalesce`: uma sequencia de alteracoes com a mesma chave seguidas (o
 * raio de uma base escrito tecla a tecla) e um so passo — o instantaneo
 * e o de antes da primeira. `imported`: veio de um ficheiro, para o Ctrl+Z nao dizer que
 * se desenhou. `dropsKept`: a area sai, e com ela as celulas de antes (withKept).
 * @param {{
 *   coalesce: any,
 *   dropsKept?: boolean,
 *   imported?: 'area'|'zones'|'parts'|null,
 *   editHistoryRef: {current: any[]},
 *   ringSnapshotRef: any,
 *   holesSnapshotRef: any,
 *   cellsSnapshotRef: any,
 *   anchorSnapshotRef: any,
 *   tileSelSnapshotRef: any,
 *   calSnapshotRef: any,
 *   originSnapshotRef: any,
 *   historyRef: any,
 *   setSettingsStep: Function,
 * }} o
 */
export function pushStep({
  coalesce,
  imported = null,
  dropsKept = false,
  editHistoryRef,
  ringSnapshotRef,
  holesSnapshotRef,
  cellsSnapshotRef,
  anchorSnapshotRef,
  tileSelSnapshotRef,
  calSnapshotRef,
  originSnapshotRef,
  historyRef,
  setSettingsStep,
}) {
  const stack = editHistoryRef.current
  const top = stack[stack.length - 1]
  if (typeof coalesce === 'string' && top?.coalesce === coalesce) return
  dropUndoAll(stack)
  stack.push({
    ring: ringSnapshotRef.current,
    holes: holesSnapshotRef.current,
    gridCells: cellsSnapshotRef.current,
    anchorCenter: anchorSnapshotRef.current.center,
    // um desenho novo pode mudar também a forma e o lado da âncora
    newArea: coalesce === 'desenho' ? anchorSnapshotRef.current : null,
    tileSel: tileSelSnapshotRef.current,
    cal: calSnapshotRef.current,
    ...originSnapshotRef.current,
    // o que a importação de uma missão mudou fora daqui (onImportedMission)
    undoMission: null,
    extra: historyRef.current?.capture ? historyRef.current.capture() : null,
    coalesce: typeof coalesce === 'string' ? coalesce : null,
    imported,
    dropsKept,
  })
  if (stack.length > HISTORY_MAX) stack.shift()
  setSettingsStep((s) => (s?.top ? { ...s, top: false } : s))
}

/**
 * Uma configuração aplicada de uma vez (um modelo de missão, #163): muda os
 * campos da divisão em `patch` e fica um só passo do histórico, que repõe
 * esses campos, salvo os que se mudaram depois (undoFields; os outros, como a
 * margem às zonas e a folga por voo, ficam como estiverem) e chama `undoRest` para o que o App guarda
 * (o que ela devolver refá-lo). As células
 * desactivadas passam para o mosaico novo por sobreposição, como em
 * qualquer mudança da divisão. Devolve a marca do passo (settingsStep).
 * Com `patch` null (um modelo da Face, da Órbita, do Corredor ou do
 * Circular, #168) a divisão fica de fora, ao aplicar e ao desfazer.
 * `what`: o que é, para o Ctrl+Z o dizer (undoText.js).
 * @param {{
 *   patch: any,
 *   undoRest: Function,
 *   what?: import('../../mission/undoText.js').EditText|null,
 *   pushHistory: Function,
 *   editHistoryRef: {current: any[]},
 *   split: any,
 *   setSplit: Function,
 *   setSettingsStep: Function,
 * }} o
 */
export function applySettingsStep({
  patch: asked,
  undoRest,
  what = null,
  pushHistory,
  editHistoryRef,
  split,
  setSplit,
  setSettingsStep,
}) {
  pushHistory()
  const patch = asked && splitPatch(split, asked)
  const token = {}
  const top = editHistoryRef.current[editHistoryRef.current.length - 1]
  const before = Object.fromEntries(Object.keys(patch ?? {}).map((k) => [k, split[k]]))
  top.settings = token
  top.what = what
  top.undoMission = () => {
    // escolhida outra divisão depois, as células de antes não voltam com esta
    const mode = patch?.mode ?? split.mode
    if (patch)
      setSplit((s) => {
        const out = undoFields(s, before, patch)
        return s.mode === mode ? out : { ...out, keptCells: s.keptCells }
      })
    const redoRest = undoRest()
    return () => {
      if (patch) setSplit((s) => undoFields(s, patch, before))
      redoRest?.()
    }
  }
  if (patch) setSplit((s) => ({ ...s, ...patch }))
  setSettingsStep({ token, top: true })
  return token
}

/** O que um estado guardado tem na divisão: as zonas (marcas, de fora, números, cortadas) e os voos fixos. */
const zonesOf = ({ noFlyZones, outsideZones = [], zoneNumbers = null, cutZones = [], ...o }) => ({
  noFlyZones,
  outsideZones,
  zoneNumbers,
  cutZones,
  // (um projecto sem voos fixos fica sem o campo)
  fixedFlights: o.fixedFlights,
})

/**
 * As células de antes (`keptCells`) saem com a área de que eram (`dropsKept`): só esse passo
 * as repõe, e só se a divisão ainda for a que era (`keptMode`). Os outros não lhes tocam.
 * @param {any} s a divisão @param {any} step @param {true|undefined} on
 */
const withKept = (s, step, on) =>
  step.dropsKept && step.keptMode === s.mode ? { ...s, keptCells: on } : s

/**
 * Desfaz o último passo do histórico, e guarda-o para o Ctrl+Y com o estado de agora
 * (`capture`). «Repor tudo» não se refaz: tem a sua pergunta.
 * @param {{
 *   editHistoryRef: {current: any[]},
 *   redoRef: {current: any[]},
 *   capture: () => any,
 *   setSettingsStep: Function,
 *   setMode: Function,
 *   setAnchor: Function,
 *   setRing: Function,
 *   setHoles: Function,
 *   setGridCells: Function,
 *   setAreaOrigin: Function,
 *   setImportParts: Function,
 *   setSplit: Function,
 *   setTileSel: Function,
 *   setParams: Function,
 *   historyRef: any,
 * }} o
 * @returns {import('../../mission/undoText.js').EditText|null} o que se desfez
 */
export function undoStep({
  editHistoryRef,
  redoRef,
  capture,
  setSettingsStep,
  setMode,
  setAnchor,
  setRing,
  setHoles,
  setGridCells,
  setAreaOrigin,
  setImportParts,
  setSplit,
  setTileSel,
  setParams,
  historyRef,
}) {
  // o projecto inteiro reposto: desfazer traz tudo, e o histórico de antes
  const whole = editHistoryRef.current[editHistoryRef.current.length - 1]?.undoAll
  if (whole) {
    whole()
    return null
  }
  const prev = editHistoryRef.current.pop()
  if (!prev) return null
  const after = capture()
  // senão as setas, dadas outra vez, juntavam-se ao passo que ficou à vista
  closeTop(editHistoryRef.current)
  const next = editHistoryRef.current[editHistoryRef.current.length - 1]
  setSettingsStep((s) =>
    !s || prev.settings === s.token ? null : { ...s, top: next?.settings === s.token },
  )
  if (prev.newArea) {
    setMode('idle')
    setAnchor(prev.newArea)
  }
  if (prev.newArea?.center) {
    // a âncora de antes regenera a área
  } else if (prev.anchorCenter) {
    // a ancora regenera o anel: nao o repor aqui (mudaria duas vezes); a
    // mesma ancora nao se repoe, para nao refazer o anel sem necessidade
    // (e a orientação, só no passo que rodou a área: useAreaTransform)
    setAnchor((a) =>
      a.center === prev.anchorCenter && prev.anchorTurn == null
        ? a
        : { ...a, center: prev.anchorCenter, orientation: prev.anchorTurn ?? a.orientation },
    )
  } else {
    setAnchor((a) => (a.center ? { ...a, center: null } : a))
    setRing(prev.ring)
    setHoles(prev.holes ?? [])
    setGridCells(prev.gridCells ?? null)
  }
  setAreaOrigin(prev.areaOrigin)
  setImportParts(prev.importParts)
  setSplit((s) => withKept({ ...s, ...zonesOf(prev) }, prev, true))
  // o que se mudou fora daqui: desfazê-lo devolve como se refaz
  const redoMission = prev.undoMission?.()
  redoRef.current.push({ step: prev, after, redoMission })
  // as celulas desactivadas voltam com a disposicao a que se referem: se o
  // mosaico de agora for outro, passam para ele por sobreposicao
  setTileSel(prev.tileSel)
  if (prev.cal) setParams?.((p) => ({ ...p, ...prev.cal }))
  if (prev.extra != null) historyRef.current?.restore?.(prev.extra)
  return editText(prev, after)
}

/**
 * Refaz o último passo desfeito: a geometria volta ao estado de antes de se desfazer, e
 * o passo ao histórico.
 * @param {{
 *   editHistoryRef: {current: any[]},
 *   redoRef: {current: any[]},
 *   setSettingsStep: Function,
 *   setMode: Function,
 *   setAnchor: Function,
 *   setRing: Function,
 *   setHoles: Function,
 *   setGridCells: Function,
 *   setAreaOrigin: Function,
 *   setImportParts: Function,
 *   setSplit: Function,
 *   setTileSel: Function,
 *   setParams: Function,
 *   historyRef: any,
 * }} o
 * @returns {import('../../mission/undoText.js').EditText|null} o que se refez
 */
export function redoStep({
  editHistoryRef,
  redoRef,
  setSettingsStep,
  setMode,
  setAnchor,
  setRing,
  setHoles,
  setGridCells,
  setAreaOrigin,
  setImportParts,
  setSplit,
  setTileSel,
  setParams,
  historyRef,
}) {
  const last = redoRef.current.pop()
  if (!last) return null
  const { step, after, redoMission } = last
  // a alteração seguinte é outro passo, também com a mesma chave
  editHistoryRef.current.push({ ...step, coalesce: null })
  setSettingsStep((s) =>
    step.settings ? { token: step.settings, top: true } : s?.top ? { ...s, top: false } : s,
  )
  if (step.newArea) setMode('idle')
  // com o centro posto, a âncora regenera o anel e as células
  setAnchor((a) => (sameValue(a, after.anchor) ? a : after.anchor))
  if (!after.anchor.center) {
    setRing(after.ring)
    setHoles(after.holes ?? [])
    setGridCells(after.gridCells ?? null)
  }
  setAreaOrigin(after.areaOrigin)
  setImportParts(after.importParts)
  setSplit((s) => withKept({ ...s, ...zonesOf(after) }, step, undefined))
  redoMission?.()
  setTileSel(after.tileSel)
  if (after.cal) setParams?.((p) => ({ ...p, ...after.cal }))
  if (after.extra != null) historyRef.current?.restore?.(after.extra)
  return editText(step, after)
}

/**
 * O teclado do Ctrl+Z, e do Ctrl+Y ou Ctrl+Shift+Z; devolve a limpeza do efeito. A meio da
 * escrita num campo são as do campo (typedField.js). `dropTool`: com uma forma por pôr no
 * mapa, o que o Ctrl+Z faz em vez de desfazer.
 * @param {{
 *   drawing: boolean,
 *   dropTool?: (() => void)|null,
 *   editHistoryRef: {current: any[]},
 *   undoEdit: Function,
 *   redoEdit: Function,
 * }} o
 */
export function listenUndoKey({ drawing, dropTool = null, editHistoryRef, undoEdit, redoEdit }) {
  if (drawing) return
  const onKey = (e) => {
    const key = e.key.toLowerCase()
    if (!(e.ctrlKey || e.metaKey) || e.altKey || (key !== 'z' && key !== 'y')) return
    if (fieldOwnsUndo(e.target)) return
    // uma forma por pôr é um desenho; as edições também se fazem nas gavetas e no preflight
    if (!mapOwnsKey(e, { beside: !dropTool, field: true })) return
    // sem nada a desfazer também: o do browser ia ao último campo de texto e,
    // mudado entretanto pela aplicação («Repor tudo»), escrevia-lhe por cima
    e.preventDefault()
    if (dropTool) {
      if (key === 'z' && !e.shiftKey) dropTool()
    } else if (key === 'y' || e.shiftKey) redoEdit()
    else if (editHistoryRef.current.length > 0) undoEdit()
  }
  window.addEventListener('keydown', onKey)
  return () => window.removeEventListener('keydown', onKey)
}

// Modo área, a geometria: as zonas de exclusão desenhadas no mapa (#274) e a
// edição por vértices, da área e das zonas. As contas estão em mission/zones.js.
import { useCallback, useMemo, useState } from 'react'
import { finishDraft } from '../../mission/draft.js'
import {
  ZONE_MIN_POINTS,
  distanceM,
  drawInside,
  editProblem,
  fitZone,
  madeNote,
  makeZones,
  marksAfterAdd,
  marksAfterDelete,
  numbered,
  offsetPoint,
  outsideProblems,
  placeZone,
  withMark,
  zoneLeftOut,
} from '../../mission/zones.js'
import { cutOf, keptCuts, wholeZone } from '../../mission/cutZones.js'
import { validateRing } from '../../utils/geo.js'
import { linkProblem, previousOf } from '../../mission/coordinates.js'
import { AREA_MIN_M2, AREA_MIN_WIDTH_M, SAME_POINT_M } from '../../mission/limits/geometry.js'
import { noFlyIndices } from '../../mission/noFly.js'
import { releaseZones, zoneNames, zonePlace } from '../../mission/outsideZones.js'
import {
  ZONE_RADIUS_DEFAULT_M,
  ZONE_RADIUS_LIMITS_M,
  ZONE_WIDTH_DEFAULT_M,
} from '../../mission/limits/zones.js'
import {
  addNumbers,
  dropNumber,
  nextNumbers,
  numberIn,
  numbersJoined,
  numbersOut,
  savedNumbers,
  zoneNumbersOf,
} from '../../mission/zoneNumbers.js'
import { useZoneImport } from './useZoneImport.js'

/**
 * Um vértice da área (`zone` null) ou da zona `zone`: os buracos e, a seguir, as de
 * fora (outsideZones.js). Com o ponto em que estava:
 * se a geometria mudou por outro lado (Ctrl+Z, outra área), a selecção cai.
 * @typedef {{zone: number|null, index: number, point: number[]}} VertexSel
 */

/**
 * O que se diz por cima do mapa: `code` é a chave em `cp.zones.note.*`. Vale
 * enquanto se desenha a zona (`draw`) ou fora do desenho, e com as mesmas zonas:
 * o Ctrl+Z de uma zona leva o aviso dela. `draft`: o desenho recusado, até se mexer nele.
 * @typedef {{items: {code: string, vars?: Record<string, any>}[], error: boolean,
 *   draw: boolean, count: number, draft?: number[][]|null}} ZoneNote
 */

/** Se o vértice `index` está em cima do anterior ou do seguinte. */
const crowded = (ring, index) =>
  linkProblem(ring[index], [previousOf(ring, index), ring[(index + 1) % ring.length]]) === 'same'
const samePoint = (a, b) => Boolean(a && b) && a[0] === b[0] && a[1] === b[1]
const clamp = (v, [lo, hi] = ZONE_RADIUS_LIMITS_M) => Math.min(hi, Math.max(lo, v))

/**
 * @param {{
 *   ring: number[][]|null, holes: number[][][], outside: number[][][],
 *   gridCells: number[][][]|null, marks: number[]|undefined, areaValid: boolean, areaOrigin: string|null,
 *   mode: string, setMode: Function,
 *   draftVertices: number[][], setDraftVertices: Function,
 *   setRing: Function, setHoles: Function,
 *   zoneNumbers: import('../../mission/zoneNumbers.js').ZoneNumbers|null|undefined,
 *   cutZones: import('../../mission/cutZones.js').CutZone[]|undefined,
 *   setMarks: (marks: number[], outside: number[][][]|undefined,
 *     numbers: import('../../mission/zoneNumbers.js').ZoneNumbers|null,
 *     cuts: import('../../mission/cutZones.js').CutZone[]) => void,
 *   pushHistory: (coalesce?: string|null, imported?: 'zones'|null) => void, closeStep: () => void,
 *   releaseAnchor: () => void, guard: any, onEdit: (kind: 'vertex') => void,
 * }} o `guard`: a pergunta antes de pôr voos feitos por voar (useFlownGuard)
 */
export function useZones({
  ring,
  holes,
  outside,
  gridCells,
  marks,
  zoneNumbers,
  cutZones,
  areaValid,
  areaOrigin,
  mode,
  setMode,
  draftVertices,
  setDraftVertices,
  setRing,
  setHoles,
  setMarks,
  pushHistory,
  closeStep,
  releaseAnchor,
  guard,
  onEdit,
}) {
  // o desenho em curso no modo 'draw' é de uma zona (`on`) ou da área
  const [tool, setTool] = useState({
    on: false,
    shape: 'polygon',
    radiusM: ZONE_RADIUS_DEFAULT_M,
    widthM: ZONE_WIDTH_DEFAULT_M,
  })
  const [note, setNote] = useState(/** @type {ZoneNote|null} */ (null))
  const [picked, setPicked] = useState(/** @type {VertexSel|null} */ (null))
  // uma edição recusada, ou cancelada, deixa o marcador onde o largaram: muda, para
  // o mapa o repor
  const [refused, setRefused] = useState(0)
  const putBack = useCallback(() => setRefused((n) => n + 1), [])

  const drawingZone = mode === 'draw' && tool.on
  const all = useMemo(() => [...holes, ...outside], [holes, outside])
  // o número de cada uma, que não muda com as outras
  const numbers = useMemo(
    () => zoneNumbersOf(zoneNumbers, holes.length, outside.length),
    [zoneNumbers, holes, outside],
  )
  const names = useMemo(() => [...numbers.inside, ...numbers.outside], [numbers])
  // as que o contorno cortou, com a forma inteira
  const cuts = useMemo(() => keptCuts(cutZones, numbers.inside), [cutZones, numbers])
  const isOutside = (zone) => zone >= holes.length
  const ringOf = (zone) => (zone == null ? ring : all[zone])
  const selectedVertex =
    mode === 'idle' && picked && samePoint(ringOf(picked.zone)?.[picked.index], picked.point)
      ? picked
      : null

  const noteNow =
    note?.count === all.length &&
    note.draw === drawingZone &&
    (!note.draft || note.draft === draftVertices)
      ? note
      : null
  const refuse = (code, vars, draft = null) => {
    const items = [{ code, vars }]
    setNote({ items, error: true, draw: drawingZone, count: all.length, draft })
    putBack()
  }

  /**
   * Faz uma mudança: a mesma que se deu à pergunta, para a conta ser a do que acontece.
   * @param {import('../../mission/flownLoss.js').AreaChange} change
   */
  const put = ({ ring: outline, holes: inside, noFlyZones, outsideZones, ...more }) => {
    if (outline) setRing(outline)
    if (inside) setHoles(inside)
    if (!noFlyZones && !outsideZones) return
    const now = more.zoneNumbers ?? numbers
    const left = keptCuts(more.cutZones ?? cuts, now.inside)
    setMarks(noFlyZones ?? marks ?? [], outsideZones, savedNumbers(now), left)
  }

  /* ------------------------------ desenhar ------------------------------ */
  /** «Desenhar zona»; outra vez, com o desenho a meio, cancela-o. */
  const startZone = () => {
    setDraftVertices([])
    setNote(null)
    if (drawingZone) {
      setMode('idle')
      return
    }
    if (!ring) return
    if (!areaValid) {
      setMode('idle')
      refuse('bad-area')
      return
    }
    setTool((z) => ({ ...z, on: true }))
    setMode('draw')
  }
  /** O desenho seguinte é o da área (startDraw). */
  const drawArea = useCallback(() => {
    setTool((z) => (z.on ? { ...z, on: false } : z))
    setNote(null)
  }, [])
  const setZoneShape = (shape) => {
    setTool((z) => ({ ...z, shape }))
    setDraftVertices([])
    setNote(null)
  }
  const setZoneSize = (patch) => setTool((z) => ({ ...z, ...patch }))

  /** Conclui a zona; `radiusM`, o do segundo clique ou o do campo acabado de escrever. */
  const finishZone = ({ radiusM = tool.radiusM } = {}) => {
    const { shape, widthM } = tool
    const made = makeZones({
      shape,
      points: draftVertices,
      radiusM,
      widthM,
      ring,
      cells: gridCells,
      holes: all,
    })
    if ('error' in made) {
      // o desenho fica, para se acertar (sem o vértice a mais do duplo clique)
      setDraftVertices(finishDraft(draftVertices, 1).clean)
      refuse(made.error.code, { n: made.error.n })
      return
    }
    const { rings, outside: beyond = [], inset } = made
    // um círculo ou uma faixa são em geral um obstáculo; um polígono, uma parte
    // que não interessa levantar
    const noFly = shape !== 'polygon'
    const said = beyond.length
      ? { code: 'made-outside', vars: { zones: `Z${numbers.last + 1}` } }
      : madeNote(noFly, nextNumbers(numbers, rings.length))
    const items = [said, ...(inset ? [{ code: 'inset' }] : [])]
    // cancelada, o desenho fica por acabar, sem o vértice a mais do duplo clique
    const cancel = () => setDraftVertices(finishDraft(draftVertices, 1).clean)
    addZones(rings, noFly, { items, error: false }, { beyond, cancel })
  }

  /**
   * Acrescenta zonas já verificadas, com a mesma marca, num só passo do Ctrl+Z;
   * `beyond`: as de fora da área; `then`: o que se segue, se entrarem.
   * @param {number[][][]} rings
   * @param {boolean} noFly
   * @param {{items: ZoneNote['items'], error: boolean}} said
   * `made`: as que o contorno cortou (importZones).
   * @param {{beyond?: number[][][], cuts?: {from: number, count: number, ring: number[][]}[],
   *   imported?: boolean, then?: () => void, cancel?: () => void}} [o]
   */
  const addZones = (
    rings,
    noFly,
    { items, error },
    { beyond = [], cuts: made = [], imported = false, then, cancel } = {},
  ) => {
    const count = all.length + rings.length + beyond.length
    // uma área da âncora não tem buracos: fica como desenhada (correctAnchor)
    const drawn = rings.length > 0 && areaOrigin === 'anchor' ? [{ code: 'as-drawn' }] : []
    const say = () => {
      setNote({ items: [...items, ...drawn], error, draw: false, count })
      then?.()
    }
    if (rings.length + beyond.length === 0) {
      say()
      return
    }
    const change = {
      ...(rings.length > 0 ? { holes: [...holes, ...rings] } : {}),
      noFlyZones: marksAfterAdd(marks, holes, rings.length, noFly),
      ...(beyond.length > 0 ? { outsideZones: [...outside, ...beyond] } : {}),
      zoneNumbers: addNumbers(numbers, rings.length, beyond.length),
      ...(made.length > 0
        ? {
            cutZones: [
              ...cuts,
              ...made.map(({ from, count: n, ring: r }) => ({
                zones: nextNumbers(numbers, rings.length).slice(from, from + n),
                ring: r,
              })),
            ],
          }
        : {}),
    }
    const go = () => {
      say()
      pushHistory(null, imported ? 'zones' : null)
      put(change)
      if (rings.length > 0) releaseAnchor()
      setMode('idle')
      setDraftVertices([])
    }
    guard.ask(change, go, { cancel })
  }
  const zoneImport = useZoneImport({
    ring,
    holes,
    outside,
    numbers,
    gridCells,
    addZones,
    refuse,
    areaValid,
  })

  /** O raio escrito no campo, aplicado já (Enter). */
  const finishCircle = (typed) => {
    if (!(typed > 0)) return
    const radiusM = clamp(typed)
    setZoneSize({ radiusM })
    finishZone({ radiusM })
  }

  /** O clique no mapa ao desenhar uma zona. */
  const zoneClick = (lonlat) => {
    setNote(null)
    if (tool.shape !== 'circle' || draftVertices.length === 0) {
      setDraftVertices((d) => [...d, lonlat])
      return
    }
    const radiusM = distanceM(draftVertices[0], lonlat)
    // o segundo clique de um duplo clique no centro não é um raio
    if (radiusM >= ZONE_RADIUS_LIMITS_M[0]) finishZone({ radiusM })
  }
  const canFinishZone = draftVertices.length >= ZONE_MIN_POINTS[tool.shape]

  /* ------------------------------- editar ------------------------------- */
  const setZoneNoFly = (index, noFly) => {
    if (isOutside(index)) {
      if (!noFly) surveyOutside(index)
      return
    }
    const cut = noFly ? cutOf(cuts, names[index]) : null
    if (cut?.ring) {
      restoreZone(index, { zones: cut.zones, ring: cut.ring })
      return
    }
    const change = { noFlyZones: withMark(marks, holes, index, noFly) }
    const n = names[index]
    guard.ask(change, () => {
      pushHistory()
      put(change)
      // a mensagem de antes podia dizer a marca contrária
      setNote({
        items: [cut ? { code: 'cut-unknown', vars: { n } } : madeNote(noFly, [n])],
        error: Boolean(cut),
        draw: false,
        count: all.length,
      })
    })
  }
  /**
   * Um pedaço de uma zona que o contorno cortou, a «não sobrevoar»: volta a zona inteira, no
   * lugar de todos os seus pedaços. O obstáculo é o que se desenhou, e não o que dele cabe
   * na área.
   * @param {number} index
   * @param {{zones: number[], ring: number[][]}} cut
   */
  const restoreZone = (index, cut) => {
    const pieces = holes.map((_, i) => i).filter((i) => cut.zones.includes(names[i]))
    const whole = wholeZone(
      cut.ring,
      pieces.map((i) => holes[i]),
    )
    const others = numbered(all, -1, names).filter((z) => !cut.zones.includes(z.n))
    const made = placeZone(whole, { ring, cells: gridCells, others }, { inset: false })
    if ('error' in made) {
      refuse(made.error.code, { n: made.error.n })
      return
    }
    const { rings, outside: beyond = [] } = made
    const own = names[index]
    const kept = holes.filter((_, i) => !pieces.includes(i))
    const keptMarks = noFlyIndices({ noFlyZones: marks }, holes)
      .filter((i) => !pieces.includes(i))
      .map((i) => kept.indexOf(holes[i]))
    const change = {
      holes: [...kept, ...rings],
      noFlyZones: marksAfterAdd(keptMarks, kept, rings.length, true),
      outsideZones: [...outside, ...beyond],
      zoneNumbers: numbersJoined(numbers, pieces, own, beyond.length > 0),
    }
    const joined = cut.zones.filter((n) => n !== own)
    guard.ask(change, () => {
      pushHistory()
      put(change)
      releaseAnchor()
      setPicked(null)
      setNote({
        items: [
          { code: 'whole-again', vars: { zones: `Z${own}` } },
          ...(joined.length ? [{ code: 'whole-merged', vars: { zones: zoneNames(joined) } }] : []),
        ],
        error: false,
        draw: false,
        count: all.length - joined.length,
      })
    })
  }
  /** Uma zona de fora a «não levantar»: fica um buraco, com o que dela está na área. */
  const surveyOutside = (index) => {
    const others = numbered(all, index, names)
    const fit = fitZone(all[index], { ring, cells: gridCells, others })
    if ('error' in fit) {
      refuse(fit.error.code, { n: fit.error.n })
      return
    }
    const zoneNumbers = numberIn(numbers, index, fit.rings.length)
    const made = zoneNumbers.inside.slice(holes.length)
    const change = {
      holes: [...holes, ...fit.rings],
      noFlyZones: marksAfterAdd(marks, holes, fit.rings.length, false),
      outsideZones: outside.filter((_, i) => i !== index - holes.length),
      zoneNumbers,
      ...(fit.clipped ? { cutZones: [...cuts, { zones: made, ring: all[index] }] } : {}),
    }
    guard.ask(change, () => {
      pushHistory()
      put(change)
      releaseAnchor()
      setPicked(null)
      setNote({
        items: [madeNote(false, made), ...(fit.clipped ? [{ code: 'clipped' }] : [])],
        error: false,
        draw: false,
        count: all.length - 1 + fit.rings.length,
      })
    })
  }
  const deleteZone = (index) => {
    const change = {
      ...(isOutside(index)
        ? { outsideZones: outside.filter((_, i) => i !== index - holes.length) }
        : {
            holes: holes.filter((_, i) => i !== index),
            noFlyZones: marksAfterDelete(marks, holes, index),
          }),
      zoneNumbers: dropNumber(numbers, index),
    }
    guard.ask(change, () => {
      pushHistory()
      put(change)
      setPicked(null)
      setNote(null)
    })
  }

  // o rectângulo e o quadrado ficam no modo de pôr o centro: mexer num vértice
  // acaba-o, senão o clique seguinte no mapa refazia a forma por cima
  const leaveAnchor = () => {
    if (mode === 'anchor') setMode('idle')
  }
  const selectVertex = (sel) => {
    if (sel) leaveAnchor()
    closeStep() // mexer noutro vértice é outro passo do Ctrl+Z
    setNote(null)
    setPicked(sel ? { ...sel, point: ringOf(sel.zone)?.[sel.index] } : null)
  }

  /** A área sem tamanho para se levantar (areaSize.js); `draft`: a do desenho por acabar. */
  const refuseSmall = (draft = null) =>
    refuse('small-area', { minM2: AREA_MIN_M2, minWidthM: AREA_MIN_WIDTH_M }, draft)

  /** O contorno `edited`: as «não sobrevoar» que deixa de conter passam para fora. */
  const newOutline = (edited) => {
    const freed = releaseZones({ ring: edited, cells: gridCells, holes, marks, outside })
    const left = zoneLeftOut(ring, edited, freed.holes)
    if (left >= 0)
      return { error: { code: 'left-out', n: names[holes.indexOf(freed.holes[left])] } }
    if (!freed.moved.length) return { change: { ring: edited }, next: edited }
    const now = freed.moved.map((i) => names[i]).sort((a, b) => a - b)
    return {
      change: {
        ring: edited,
        holes: freed.holes,
        noFlyZones: freed.marks,
        outsideZones: freed.outside,
        zoneNumbers: numbersOut(numbers, freed.moved),
      },
      next: edited,
      items: [{ code: 'now-outside', vars: { zones: zoneNames(now) } }],
    }
  }
  /** A zona `zone` com o anel `edited`, mexido no vértice `index`. */
  const newZone = (zone, edited, index) => {
    const others = numbered(all, zone, names)
    const ctx = { ring, cells: gridCells, others }
    const beyond = isOutside(zone)
    const marked = !beyond && noFlyIndices({ noFlyZones: marks }, holes).includes(zone)
    const place = (free) => {
      // o vértice encostado ao contorno ou a outra zona recua para dentro da sua
      const at = free ? { ring: null, others } : ctx
      const { ring: r, moved } =
        index == null ? { ring: edited, moved: false } : drawInside(edited, at, index)
      const problem = editProblem(all[zone], r, ctx, free ? outsideProblems : undefined)
      return { ring: r, moved, problem }
    }
    let made = place(beyond)
    // uma «não sobrevoar» que sai da área passa para fora, inteira
    const leaves = marked && ['outside', 'partly'].includes(made.problem?.code)
    if (leaves) made = place(true)
    if (made.problem) return { error: made.problem }
    const next = made.ring
    const items = made.moved ? [{ code: 'inset' }] : []
    const swap = (list, k) => list.map((z, i) => (i === k ? next : z))
    if (beyond) return { change: { outsideZones: swap(outside, zone - holes.length) }, next, items }
    if (!leaves) return { change: { holes: swap(holes, zone) }, next, items }
    return {
      change: {
        holes: holes.filter((_, i) => i !== zone),
        noFlyZones: marksAfterDelete(marks, holes, zone),
        outsideZones: [...outside, next],
        zoneNumbers: numbersOut(numbers, [zone]),
      },
      next,
      items: [{ code: 'now-outside', vars: { zones: `Z${names[zone]}` } }, ...items],
      at: all.length - 1,
    }
  }

  /** Aplica um anel novo à área ou a uma zona, se puder ser; `index` fica seleccionado. */
  const applyRing = (zone, edited, index, coalesce = null) => {
    // a mesma regra das coordenadas escritas: nunca em cima do vértice do lado
    if (index != null && crowded(edited, index)) {
      const now = ringOf(zone)
      // um que já lá estava (um círculo pequeno, um projecto antigo) pode mexer-se
      if (edited.length !== now.length || !crowded(now, index)) {
        refuse('same-point', { m: SAME_POINT_M })
        return
      }
    }
    // uma que já não o tinha (um projecto antigo) corrige-se vértice a vértice
    if (zone == null && validateRing(edited).small && !validateRing(ring).small) {
      refuseSmall()
      return
    }
    const made = zone == null ? newOutline(edited) : newZone(zone, edited, index)
    if ('error' in made) {
      refuse(made.error.code, { n: made.error.n })
      return
    }
    // `at`: a zona fica noutro número da lista, se passou para fora
    const { change, next, items = [], at = zone } = made
    const go = () => {
      pushHistory(coalesce)
      put(change)
      setNote(items.length ? { items, error: false, draw: false, count: all.length } : null)
      setPicked(index == null ? null : { zone: at, index, point: next[index] })
      // uma zona de fora não é da área: a âncora continua a fazê-la
      if (change.ring || change.holes) releaseAnchor()
      leaveAnchor()
      if (index != null) onEdit('vertex')
    }
    guard.ask(change, go, { run: coalesce, cancel: putBack })
  }

  // cada zona da lista do painel, com o sítio em que está
  const places = useMemo(
    () => (ring && areaValid ? all.map((z) => zonePlace(z, ring, gridCells)) : null),
    [ring, areaValid, all, gridCells],
  )

  const moveVertex = (zone, index, lonlat, coalesce = null) => {
    const now = ringOf(zone)
    if (!now) return
    applyRing(
      zone,
      now.map((v, i) => (i === index ? lonlat : v)),
      index,
      coalesce,
    )
  }
  const insertVertex = (zone, index, lonlat) => {
    const now = ringOf(zone)
    if (!now) return
    applyRing(zone, [...now.slice(0, index), lonlat, ...now.slice(index)], index)
  }
  const deleteVertex = (zone, index) => {
    const now = ringOf(zone)
    if (!now) return
    if (now.length <= 3) {
      refuse('min-vertices')
      return
    }
    applyRing(
      zone,
      now.filter((_, i) => i !== index),
      null,
    )
  }
  /** As setas: o vértice seleccionado `east` e `north` metros. */
  const nudgeVertex = (east, north) => {
    if (!selectedVertex) return
    const { zone, index, point } = selectedVertex
    // setas seguidas no mesmo vértice são um só passo do Ctrl+Z
    const step = `vertice:${zone ?? 'area'}:${index}`
    moveVertex(zone, index, offsetPoint([point[0], point[1]], east, north), step)
  }
  const deleteSelectedVertex = () => {
    if (selectedVertex) deleteVertex(selectedVertex.zone, selectedVertex.index)
  }

  // o anel de que se copiam as coordenadas: o do vértice seleccionado, ou a área
  const focusZone = selectedVertex?.zone ?? null
  return {
    focusRing: {
      zone: focusZone,
      ring: ringOf(focusZone),
      n: focusZone == null ? null : names[focusZone],
    },
    zoneNumbers: names,
    drawingZone,
    zoneTool: tool,
    setZoneTool: setTool,
    startZone,
    drawArea,
    setZoneShape,
    setZoneSize,
    finishZone,
    finishCircle,
    zoneClick,
    canFinishZone,
    zoneImport,
    zoneRings: all,
    zonePlaces: places,
    setZoneNoFly,
    deleteZone,
    zoneNote: noteNow,
    refuseSmall,
    dismissZoneNote: () => setNote(null),
    selectedVertex,
    selectVertex,
    moveVertex,
    insertVertex,
    deleteVertex,
    nudgeVertex,
    deleteSelectedVertex,
    refusedEdits: refused,
    putBack,
  }
}

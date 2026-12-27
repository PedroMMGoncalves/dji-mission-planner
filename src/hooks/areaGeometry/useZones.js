// Modo área, a geometria: as zonas de exclusão desenhadas no mapa (#274) e a
// edição por vértices, da área e das zonas. As contas estão em mission/zones.js.
import { useCallback, useState } from 'react'
import { finishDraft } from '../../mission/draft.js'
import {
  ZONE_MIN_POINTS,
  distanceM,
  drawInside,
  editProblem,
  madeNote,
  makeZones,
  marksAfterAdd,
  marksAfterDelete,
  numbered,
  offsetPoint,
  withMark,
  zoneLeftOut,
} from '../../mission/zones.js'
import {
  ZONE_RADIUS_DEFAULT_M,
  ZONE_RADIUS_LIMITS_M,
  ZONE_WIDTH_DEFAULT_M,
} from '../../mission/limits/zones.js'
import { useZoneImport } from './useZoneImport.js'

/**
 * Um vértice da área (`zone` null) ou da zona `zone`. Com o ponto em que estava:
 * se a geometria mudou por outro lado (Ctrl+Z, outra área), a selecção cai.
 * @typedef {{zone: number|null, index: number, point: number[]}} VertexSel
 */

/**
 * O que se diz por cima do mapa: `code` é a chave em `cp.zones.note.*`. Vale
 * enquanto se desenha a zona (`draw`) ou fora do desenho, e com as mesmas zonas:
 * o Ctrl+Z de uma zona leva o aviso dela.
 * @typedef {{items: {code: string, vars?: Record<string, any>}[], error: boolean,
 *   draw: boolean, count: number}} ZoneNote
 */

const samePoint = (a, b) => Boolean(a && b) && a[0] === b[0] && a[1] === b[1]
const clamp = (v, [lo, hi] = ZONE_RADIUS_LIMITS_M) => Math.min(hi, Math.max(lo, v))

/**
 * @param {{
 *   ring: number[][]|null, holes: number[][][], gridCells: number[][][]|null,
 *   marks: number[]|undefined, areaValid: boolean, areaOrigin: string|null,
 *   mode: string, setMode: Function,
 *   draftVertices: number[][], setDraftVertices: Function,
 *   setRing: Function, setHoles: Function, setMarks: (marks: number[]) => void,
 *   pushHistory: (coalesce?: string|null) => void, closeStep: () => void,
 *   releaseAnchor: () => void, guard: any,
 * }} o `guard`: a pergunta antes de pôr voos feitos por voar (useFlownGuard)
 */
export function useZones({
  ring,
  holes,
  gridCells,
  marks,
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
  const ringOf = (zone) => (zone == null ? ring : holes[zone])
  const selectedVertex =
    mode === 'idle' && picked && samePoint(ringOf(picked.zone)?.[picked.index], picked.point)
      ? picked
      : null

  const noteNow = note?.count === holes.length && note.draw === drawingZone ? note : null
  const refuse = (code, vars) => {
    setNote({ items: [{ code, vars }], error: true, draw: mode === 'draw', count: holes.length })
    putBack()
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
      holes,
    })
    if ('error' in made) {
      // o desenho fica, para se acertar (sem o vértice a mais do duplo clique)
      setDraftVertices(finishDraft(draftVertices, 1).clean)
      refuse(made.error.code, { n: made.error.n })
      return
    }
    const { rings, clipped, inset } = made
    // um círculo ou uma faixa são em geral um obstáculo; um polígono, uma parte
    // que não interessa levantar
    const noFly = shape !== 'polygon'
    addZones(
      rings,
      noFly,
      {
        items: [
          madeNote(noFly, holes.length, rings.length),
          ...(clipped ? [{ code: 'clipped' }] : []),
          ...(inset ? [{ code: 'inset' }] : []),
        ],
        error: false,
      },
      // cancelada, o desenho fica por acabar, sem o vértice a mais do duplo clique
      { cancel: () => setDraftVertices(finishDraft(draftVertices, 1).clean) },
    )
  }

  /**
   * Acrescenta zonas já verificadas, com a mesma marca, num só passo do Ctrl+Z;
   * `then`: o que se segue, se entrarem.
   * @param {number[][][]} rings
   * @param {boolean} noFly
   * @param {{items: ZoneNote['items'], error: boolean}} said
   * @param {{then?: () => void, cancel?: () => void}} [o]
   */
  const addZones = (rings, noFly, { items, error }, { then, cancel } = {}) => {
    const count = holes.length + rings.length
    // uma área da âncora não tem buracos: fica como desenhada (correctAnchor)
    const drawn = rings.length > 0 && areaOrigin === 'anchor' ? [{ code: 'as-drawn' }] : []
    const say = () => {
      setNote({ items: [...items, ...drawn], error, draw: false, count })
      then?.()
    }
    if (rings.length === 0) {
      say()
      return
    }
    const next = [...holes, ...rings]
    const noFlyZones = marksAfterAdd(marks, holes, rings.length, noFly)
    const go = () => {
      say()
      pushHistory()
      setHoles(next)
      setMarks(noFlyZones)
      releaseAnchor()
      setMode('idle')
      setDraftVertices([])
    }
    guard.ask({ holes: next, noFlyZones }, go, { cancel })
  }
  const zoneImport = useZoneImport({ ring, holes, gridCells, addZones, refuse, areaValid })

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
    const noFlyZones = withMark(marks, holes, index, noFly)
    guard.ask({ noFlyZones }, () => {
      pushHistory()
      setMarks(noFlyZones)
    })
  }
  const deleteZone = (index) => {
    const next = holes.filter((_, i) => i !== index)
    const noFlyZones = marksAfterDelete(marks, holes, index)
    guard.ask({ holes: next, noFlyZones }, () => {
      pushHistory()
      setHoles(next)
      setMarks(noFlyZones)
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

  /** Aplica um anel novo à área ou a uma zona, se puder ser; `index` fica seleccionado. */
  const applyRing = (zone, edited, index, coalesce = null) => {
    let next = edited
    let inset = false
    if (zone == null) {
      const left = zoneLeftOut(ring, next, holes)
      if (left >= 0) {
        refuse('left-out', { n: left + 1 })
        return
      }
    } else {
      const ctx = { ring, cells: gridCells, others: numbered(holes, zone) }
      // o vértice encostado ao contorno ou a outra zona recua para dentro da sua
      if (index != null) ({ ring: next, moved: inset } = drawInside(edited, ctx, index))
      const problem = editProblem(holes[zone], next, ctx)
      if (problem) {
        refuse(problem.code, { n: problem.n })
        return
      }
    }
    const change =
      zone == null ? { ring: next } : { holes: holes.map((h, i) => (i === zone ? next : h)) }
    const go = () => {
      pushHistory(coalesce)
      if (change.ring) setRing(change.ring)
      else setHoles(change.holes)
      setNote(
        inset
          ? { items: [{ code: 'inset' }], error: false, draw: false, count: holes.length }
          : null,
      )
      setPicked(index == null ? null : { zone, index, point: next[index] })
      releaseAnchor()
      leaveAnchor()
    }
    guard.ask(change, go, { run: coalesce, cancel: putBack })
  }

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
    focusRing: { zone: focusZone, ring: ringOf(focusZone) },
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
    setZoneNoFly,
    deleteZone,
    zoneNote: noteNow,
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

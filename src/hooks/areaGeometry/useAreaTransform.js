// Modo área, a geometria: mover e rodar a área inteira, e alinhar as linhas de voo
// com um lado dela (#274). As contas estão em mission/areaTransform.js.
import { useCallback, useMemo, useState } from 'react'
import { turnOf, wrapAngle } from '../../mission/angles.js'
import {
  areaPivot,
  areaSide,
  lineAngleFor,
  moveShape,
  mover,
  sideInto,
} from '../../mission/areaTransform.js'
import { offsetPoint } from '../../mission/zones.js'

/**
 * Mover e rodar. Uma área vinda da âncora muda-se pela âncora, que a regenera com
 * as células; nos outros casos transforma-se a geometria toda. As escolhas por
 * bloco (bases e células desligadas) seguem a regra de qualquer mudança da área
 * (splitChoices.js), e um voo feito deixa de o estar quando o seu bloco já não está
 * onde se voou (flownBlock.js).
 * @param {{
 *   ring: number[][]|null, holes: number[][][], gridCells: number[][][]|null,
 *   importParts: any[]|null, anchor: Record<string, any>,
 *   setRing: Function, setHoles: Function, setGridCells: Function,
 *   setImportParts: Function, setAnchor: Function,
 *   moveCuts: (move: (p: number[]) => number[]) => void,
 *   pushHistory: (coalesce?: string|null) => void, editHistoryRef: {current: any[]},
 *   guard: any, putBack: () => void, onEdit: (kind: 'move'|'turn') => void,
 * }} o `guard`: a pergunta antes de pôr voos feitos por voar (useFlownGuard); com
 *   «Cancelar», `putBack` põe a pega onde estava; `moveCuts`: leva a forma inteira das
 *   zonas cortadas (cutZones.js)
 */
export function useAreaTransform({
  ring,
  holes,
  gridCells,
  importParts,
  anchor,
  setRing,
  setHoles,
  setGridCells,
  setImportParts,
  setAnchor,
  moveCuts,
  pushHistory,
  editHistoryRef,
  guard,
  putBack,
  onEdit,
}) {
  const apply = (move, coalesce, kind) => {
    const next = moveShape({ ring, holes, gridCells, importParts }, move)
    const change = { ring: next.ring, holes: next.holes, gridCells: next.gridCells }
    const go = () => {
      pushHistory(coalesce)
      setRing(next.ring)
      setHoles(next.holes)
      setGridCells(next.gridCells)
      setImportParts(next.importParts)
      moveCuts(move)
      onEdit(kind)
    }
    guard.ask(change, go, { run: coalesce, cancel: putBack })
  }

  /** Desloca a área: `to`, a função que dá o centro novo a partir do de agora. */
  const moveTo = (to, coalesce) => {
    if (anchor.center) {
      const next = { ...anchor, center: to(anchor.center) }
      const go = () => {
        pushHistory(coalesce)
        setAnchor(next)
        onEdit('move')
      }
      guard.ask({ anchor: next }, go, { run: coalesce, cancel: putBack })
    } else if (ring?.length) {
      const pivot = areaPivot(ring)
      apply(mover({ pivot, to: to(pivot) }), coalesce, 'move')
    }
  }
  /** O arrasto da pega, em graus: o centro anda isso, e a forma não muda. */
  const handleAreaMove = ([dLon, dLat]) => {
    if (!Number.isFinite(dLon) || !Number.isFinite(dLat)) return
    if (dLon === 0 && dLat === 0) return
    moveTo(([lon, lat]) => [lon + dLon, lat + dLat], null)
  }
  /** As setas, com o foco na pega: seguidas, são um só passo do Ctrl+Z. */
  const nudgeArea = (east, north) => moveTo((c) => offsetPoint(c, east, north), 'area:mover')

  /**
   * Roda a área `deg` graus, no sentido dos ponteiros do relógio, à volta do centro.
   * O ângulo das linhas não muda: é um parâmetro do voo.
   */
  const rotateArea = (deg, coalesce = null) => {
    if (!Number.isFinite(deg) || turnOf(deg) === 0) return
    if (anchor.center) {
      const orientation = wrapAngle(Math.round((anchor.orientation + deg) * 100) / 100)
      const next = { ...anchor, orientation }
      const go = () => {
        pushHistory(coalesce)
        // o passo repõe só o centro da âncora: a orientação fica também nele
        const top = editHistoryRef.current[editHistoryRef.current.length - 1]
        top.anchorTurn ??= anchor.orientation
        setAnchor(next)
        onEdit('turn')
      }
      guard.ask({ anchor: next }, go, { run: coalesce, cancel: putBack })
    } else if (ring?.length) {
      const pivot = areaPivot(ring)
      apply(mover({ pivot, deg }), coalesce, 'turn')
    }
  }
  const turnArea = (deg) => rotateArea(deg, 'area:rodar')

  return { handleAreaMove, nudgeArea, rotateArea, turnArea }
}

const same = (p, q) => p[0] === q[0] && p[1] === q[1]

/**
 * O lado da área com que as linhas se alinham: o que se escolheu no mapa ou na
 * lista, ou o que chega ao vértice seleccionado, que é o da caixa dele (VertexBox).
 * @param {{
 *   ring: number[][]|null, selectedVertex: {zone: number|null, index: number}|null,
 *   selectVertex: (sel: null) => void, angle: number|undefined, setParams?: Function,
 *   pushHistory: (coalesce?: string|null) => void, editHistoryRef: {current: any[]},
 *   guard: any,
 * }} o
 */
export function useSideAlign({
  ring,
  selectedVertex,
  selectVertex,
  angle,
  setParams,
  pushHistory,
  editHistoryRef,
  guard,
}) {
  // com os dois extremos: se o contorno mudou, a escolha cai
  const [picked, setPicked] = useState(
    /** @type {{index: number, a: number[], b: number[], listed: boolean}|null} */ (null),
  )
  const sides = useMemo(() => (ring ?? []).map((_, i) => areaSide(ring, i)), [ring])
  const ofVertex =
    selectedVertex?.zone === null
      ? (sides[sideInto(selectedVertex.index, sides.length)] ?? null)
      : null
  // um vértice escolhido, também de uma zona, larga o lado: no mapa há uma escolha só
  if (picked && selectedVertex) setPicked(null)
  const at = picked && !selectedVertex ? sides[picked.index] : null
  const chosen = at && same(at.a, picked.a) && same(at.b, picked.b) ? at : null

  /**
   * @param {number|null} index
   * @param {{listed?: boolean}} [o] `listed`: escolhido na lista do cartão, que tem os
   *   seus botões: a barra do mapa não se abre, que ficava lá depois de os usar
   */
  const pickSide = (index, { listed = false } = {}) => {
    if (selectedVertex) selectVertex(null)
    const s = index == null ? null : sides[index]
    setPicked(s ? { index: s.index, a: s.a, b: s.b, listed } : null)
  }

  const side = ofVertex ?? chosen
  const angles = useMemo(
    () =>
      side && {
        parallel: lineAngleFor(side.deg, 'parallel'),
        perpendicular: lineAngleFor(side.deg, 'perpendicular'),
      },
    [side],
  )
  /** As linhas paralelas ou perpendiculares ao lado; o Ctrl+Z repõe o ângulo. */
  const alignLines = useCallback(
    (/** @type {'parallel'|'perpendicular'} */ kind) => {
      if (!angles || angles[kind] === angle) return
      const given = angles[kind]
      const go = () => {
        pushHistory()
        const step = editHistoryRef.current[editHistoryRef.current.length - 1]
        step.what = { code: 'field', vars: { label: 'cp.orientation.title' } }
        step.undoMission = () => {
          // mudado entretanto à mão, fica como está
          setParams?.((p) => (p.angle === given ? { ...p, angle } : p))
          return () => setParams?.((p) => (p.angle === angle ? { ...p, angle: given } : p))
        }
        setParams?.((p) => ({ ...p, angle: given }))
      }
      guard.ask({ params: { angle: given } }, go, { what: 'field', label: 'cp.orientation.title' })
    },
    [angles, angle, pushHistory, editHistoryRef, setParams, guard],
  )
  /** A escolha premida: o ângulo de agora é o que ela daria (uma linha não tem sentido). */
  const isAligned = (kind) => Boolean(angles) && angle % 180 === angles[kind]

  return {
    sides,
    side,
    // escolhido no mapa (a barra dele), e não na lista nem por haver um vértice seleccionado
    picked: picked?.listed ? null : chosen,
    pickSide,
    alignLines,
    isAligned,
  }
}

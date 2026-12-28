/**
 * A pergunta antes de aceitar um ficheiro que não parece certo (mission/importCheck.js), e o
 * que fazer às bases e às zonas de fora que ficavam a quilómetros da área nova. Tem a
 * pergunta e as bases; a geometria e as linhas (useAreaGeometry, useLineImport) passam-lhe o
 * que leram.
 */
import { useCallback, useMemo, useState } from 'react'
import { removeBase } from '../mission/bases.js'
import { importDoubts, leftBehind, swapLonLat } from '../mission/importCheck.js'

/** @typedef {{bases: string[], zones: number[]}} Left ids das bases e índices das zonas de fora */
/**
 * @typedef {{doubts: import('../mission/importCheck.js').Doubt[], left: {bases: string[], zones: number[]},
 *   line: boolean, answer: (what: 'yes'|'swap'|'remove'|null) => void}} ImportQuestion
 *   `left`: as letras das bases e os números das zonas, como se mostram
 */
/** @typedef {(swap: boolean, drop: Left) => void} Apply `swap`: com a latitude e a longitude trocadas */

/** @type {Left} */
const NOTHING = { bases: [], zones: [] }

/** Sem quem pergunte, aceita-se. */
export const NO_IMPORT_CHECK = {
  ask: (/** @type {number[][]} */ _coords, /** @type {any} */ _was, /** @type {Apply} */ go) =>
    go(false, NOTHING),
  withoutBases: (/** @type {string[]} */ _ids) => ({}),
  dropBases: (/** @type {string[]} */ _ids) => {},
}

/** @param {{basesState: any}} o */
export function useImportCheck({ basesState }) {
  const { bases, setBases, blockBaseState, setBlockBaseState, setSelectedBaseId } = basesState
  const [question, setQuestion] = useState(/** @type {ImportQuestion|null} */ (null))

  /**
   * Chama `go` já, se nada levanta dúvida; senão depois da resposta, ou nunca.
   * `was`: a área e as zonas de fora do mapa, com os números delas; `line`: é uma linha.
   */
  const ask = useCallback(
    (
      /** @type {number[][]} */ coords,
      /** @type {{ring?: number[][]|null, zones?: number[][][], numbers?: number[], line?: boolean}} */ was,
      /** @type {Apply} */ go,
    ) => {
      const { ring = null, zones = [], numbers = [], line = false } = was
      const step = (/** @type {boolean} */ swap, /** @type {boolean} */ sure) => {
        const at = swap ? swapLonLat(coords) : coords
        const doubts = sure ? [] : importDoubts(at, { ring, bases, line })
        const left = line ? NOTHING : leftBehind(at, { bases, zones })
        const leaves = left.bases.length + left.zones.length > 0
        if (doubts.length === 0 && !leaves) {
          go(swap, NOTHING)
          return
        }
        const swapped = doubts.some((d) => d.kind === 'swapped')
        setQuestion({
          doubts,
          line,
          // o que fazer ao que fica longe pergunta-se com o sítio já certo
          left: swapped
            ? { bases: [], zones: [] }
            : {
                bases: bases.filter((b) => left.bases.includes(b.id)).map((b) => b.label),
                zones: left.zones.map((i) => numbers[i] ?? i + 1),
              },
          answer: (what) => {
            setQuestion(null)
            if (!what) return
            if (what === 'swap') step(true, false)
            else if (swapped && leaves) step(swap, true)
            else go(swap, what === 'remove' ? left : NOTHING)
          },
        })
      }
      step(false, false)
    },
    [bases],
  )

  /** As bases e as atribuições sem as `ids`, para a conta dos voos feitos que se perdem. */
  const without = useCallback(
    (/** @type {string[]} */ ids) =>
      ids.reduce(
        (s, id) => {
          const r = removeBase(s.bases, s.map, id)
          return { bases: r.bases, map: r.blockBase }
        },
        { bases, map: blockBaseState.map },
      ),
    [bases, blockBaseState],
  )
  const withoutBases = useCallback(
    (/** @type {string[]} */ ids) => {
      if (ids.length === 0) return {}
      const { bases: kept, map } = without(ids)
      return { bases: kept, blockBaseState: { ...blockBaseState, map } }
    },
    [without, blockBaseState],
  )
  /** Tira-as; o passo do Ctrl+Z é de quem chama. */
  const dropBases = useCallback(
    (/** @type {string[]} */ ids) => {
      if (ids.length === 0) return
      const { bases: kept, map } = without(ids)
      setBases(kept)
      setBlockBaseState((/** @type {any} */ st) => ({ ...st, map }))
      setSelectedBaseId((/** @type {any} */ sel) => (ids.includes(sel) ? null : sel))
    },
    [without, setBases, setBlockBaseState, setSelectedBaseId],
  )

  const check = useMemo(() => ({ ask, withoutBases, dropBases }), [ask, withoutBases, dropBases])
  return { check, question }
}

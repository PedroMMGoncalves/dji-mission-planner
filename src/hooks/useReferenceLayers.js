/**
 * As camadas de referência (#280): ler o ficheiro, mostrar, esconder e tirar. Vivem
 * só enquanto a página está aberta: um cadastro inteiro não cabe no projecto, que se
 * grava a cada alteração, e nenhum cálculo depende delas.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { REFERENCE_VERTICES_LIMIT } from '../mission/limits/imports.js'
import { boxOf, chunksOf, vertexCount } from '../mission/referenceLayer.js'
import { AppError, errorInfo } from '../utils/appError.js'
import { skippedNote } from '../utils/archive.js'
import { crsNote, crsOfCode } from '../utils/crs.js'
import { parseReferenceFile, reprojectShapes } from '../utils/importReference.js'

/**
 * @typedef {object} ReferenceLayer
 * @property {string} id
 * @property {string} name o do ficheiro
 * @property {number[][][]} lines
 * @property {number[][]} points
 * @property {number} count vértices e pontos
 * @property {import('../mission/referenceLayer.js').Chunk[]} chunks para a prisão
 * @property {import('../mission/referenceLayer.js').Box} box
 * @property {boolean} visible
 * @property {ReturnType<typeof crsNote>} [note] o erro da conversão, se é de metros
 * @property {ReturnType<typeof skippedNote>} [skipped] o que o ZIP trazia e não se leu
 */

/** Os erros da leitura de uma área que aqui se dizem de outra maneira. */
const ERRORS = {
  'import.line-mission': 'import.reference-mission',
  'import.zip-missions': 'import.reference-mission',
}

/**
 * A lista com o ficheiro lido: um com o mesmo nome fica no lugar do que lá estava. O
 * limite é o de todas juntas, também as escondidas.
 * @param {ReferenceLayer[]} layers
 * @param {string} name
 * @param {import('../mission/referenceLayer.js').ReferenceShapes} shapes
 * @param {string} id
 * @param {import('../utils/crs.js').FileCrs|null} [crs]
 * @param {string[]} [left] os ficheiros de um ZIP que não se leram
 * @returns {ReferenceLayer[]}
 */
export function withLayer(layers, name, shapes, id, crs = null, left = []) {
  const others = layers.filter((l) => l.name !== name)
  const used = others.reduce((n, l) => n + l.count, 0)
  const count = vertexCount(shapes)
  if (used + count > REFERENCE_VERTICES_LIMIT)
    throw new AppError(used ? 'import.reference-vertices-all' : 'import.reference-vertices', {
      n: count,
      used,
      max: REFERENCE_VERTICES_LIMIT,
    })
  const chunks = chunksOf(shapes)
  const box = boxOf(chunks.flatMap((c) => [c.box.slice(0, 2), c.box.slice(2)]))
  const note = crsNote(crs)
  const skipped = skippedNote(left)
  return [...others, { id, name, ...shapes, count, chunks, box, visible: true, note, skipped }]
}

export function useReferenceLayers() {
  const [layers, setLayers] = useState(/** @type {ReferenceLayer[]} */ ([]))
  // a lista no fim de uma leitura, que pode já não ser a do começo
  const now = useRef(layers)
  useEffect(() => {
    now.current = layers
  }, [layers])
  // um ficheiro lido à espera do sistema de coordenadas
  const [pending, setPending] = useState(/** @type {any} */ (null))
  const [error, setError] = useState(/** @type {any} */ (null))
  const [reading, setReading] = useState(false)
  // o que o mapa vai enquadrar; `key` muda a cada pedido
  const [fit, setFit] = useState(/** @type {{key: number, box: any, asked: boolean}|null} */ (null))
  const seq = useRef(0)
  // a leitura mais recente: uma anterior que acabe depois, ou cancelada, não conta
  const turn = useRef(0)

  const cancel = useCallback(() => {
    turn.current += 1
    setPending(null)
    setError(null)
    setReading(false)
  }, [])

  const fail = (err) => {
    const info = errorInfo(err)
    setError(
      info.code
        ? { ...info, code: ERRORS[info.code] ?? info.code }
        : { ...info, code: 'import.read-failed', params: { d: info.message } },
    )
  }
  const show = (box, asked = true) => {
    seq.current += 1
    setFit({ key: seq.current, box, asked })
  }
  const add = (name, shapes, crs = null, skipped = []) => {
    seq.current += 1
    const next = withLayer(now.current, name, shapes, `reference-${seq.current}`, crs, skipped)
    setLayers(next)
    show(next[next.length - 1].box, false)
  }

  const read = async (/** @type {File|undefined} */ file) => {
    if (!file) return
    cancel()
    const mine = turn.current
    setReading(true)
    try {
      const { shapes, needsCrs, crsHint, crs, skipped } = await parseReferenceFile(file)
      if (turn.current !== mine) return
      if (needsCrs) setPending({ filename: file.name, shapes, crsHint, skipped })
      else add(file.name, shapes, crs, skipped)
    } catch (err) {
      if (turn.current === mine) fail(err)
    } finally {
      if (turn.current === mine) setReading(false)
    }
  }

  /** O sistema escolhido para o ficheiro à espera; se não serve, fica a pergunta. */
  const chooseCrs = (code) => {
    setError(null)
    try {
      const crs = crsOfCode(Number(code.replace('EPSG:', '')))
      add(pending.filename, reprojectShapes(pending.shapes, code), crs, pending.skipped)
      setPending(null)
    } catch (err) {
      fail(err)
    }
  }

  const toggle = (id) =>
    setLayers((all) => all.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)))
  const remove = (id) => {
    setError(null)
    setLayers((all) => all.filter((l) => l.id !== id))
  }
  // o que se vê é o que prende
  const visible = useMemo(() => layers.filter((l) => l.visible), [layers])

  return {
    layers,
    visible,
    pending,
    error,
    reading,
    fit,
    read,
    chooseCrs,
    cancel,
    toggle,
    remove,
    show,
    setLayers,
  }
}

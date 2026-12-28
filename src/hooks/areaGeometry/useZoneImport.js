// Modo área, a geometria: importar zonas de exclusão para a área que já existe
// (#274). O ficheiro lê-se como o da área; o que cada polígono dá está em
// mission/zoneImport.js.
import { useCallback, useRef, useState } from 'react'
import { importNote, importZones } from '../../mission/zoneImport.js'
import { errorInfo } from '../../utils/appError.js'
import { CRS_OPTIONS, parseAreaFile, reprojectParts } from '../../utils/importArea.js'

/** Os erros da leitura de uma área que aqui se dizem de outra maneira. */
const ZONE_ERRORS = {
  'import.no-polygon': 'import.zones-no-polygon',
  'import.no-polygon-lines': 'import.zones-no-polygon',
  'import.line-mission': 'import.zones-mission',
  'import.zip-missions': 'import.zones-mission',
  'import.unsupported-format': 'import.line-format',
}

/**
 * @typedef {object} ZoneFile um ficheiro lido, à espera de se confirmar
 * @property {string} filename
 * @property {any[]} parts
 * @property {number} lines
 * @property {number} points
 * @property {boolean} needsCrs
 * @property {string|null} crsHint
 * @property {import('../../utils/crs.js').FileCrs|null} crs o do ficheiro, já aplicado
 * @property {string[]} [skipped] os ficheiros de um ZIP que não se leram
 */

/** As notas da importação que dizem o que o ficheiro trazia e não entrou. */
const LEFT_OUT = ['outside', 'overlap', 'covers', 'bad', 'far', 'ignored'].map((k) => `import-${k}`)

/**
 * @param {{ring: number[][]|null, holes: number[][][], outside: number[][][],
 *   numbers: import('../../mission/zoneNumbers.js').ZoneNumbers,
 *   gridCells: number[][][]|null, addZones: Function, refuse: Function, areaValid: boolean}} o
 */
export function useZoneImport({
  ring,
  holes,
  outside,
  numbers,
  gridCells,
  addZones,
  refuse,
  areaValid,
}) {
  const [file, setFile] = useState(/** @type {ZoneFile|null} */ (null))
  const [error, setError] = useState(/** @type {any} */ (null))
  // o que ficou de fora do último ficheiro: a mensagem do mapa sai, e isto fica no cartão
  const [left, setLeft] = useState(/** @type {{code: string, vars?: any}[]} */ ([]))
  // a leitura mais recente: uma anterior que acabe depois, ou cancelada, não conta
  const turn = useRef(0)

  const cancel = useCallback(() => {
    turn.current += 1
    setFile(null)
    setError(null)
  }, [])

  const read = async (/** @type {File|undefined} */ f) => {
    if (!f) return
    cancel()
    setLeft([])
    const mine = turn.current
    try {
      const read = await parseAreaFile(f)
      const { parts, lines, points, needsCrs = false, crsHint = null, crs = null, skipped } = read
      if (turn.current === mine)
        setFile({ filename: f.name, parts, lines, points, needsCrs, crsHint, crs, skipped })
    } catch (err) {
      if (turn.current !== mine) return
      const info = errorInfo(err)
      setError(
        info.code
          ? { ...info, code: ZONE_ERRORS[info.code] ?? info.code }
          : { ...info, code: 'import.read-failed', params: { d: info.message } },
      )
    }
  }

  /** Acrescenta as zonas do ficheiro: `noFly` é a escolha do operador para todas. */
  const add = ({ noFly, crs }) => {
    if (!file || !ring) return
    if (!areaValid) {
      refuse('bad-area')
      return
    }
    let { parts } = file
    if (file.needsCrs) {
      try {
        parts = reprojectParts(parts, CRS_OPTIONS.find((c) => c.code === crs)?.def)
        if (!parts.every((p) => p.ring.flat().every(Number.isFinite))) throw new Error(crs)
      } catch {
        setError({ code: 'import.crs-failed', params: {} })
        return
      }
    }
    const all = [...holes, ...outside]
    const res = importZones(parts, { ring, cells: gridCells, holes: all, noFly })
    const { lines, points } = file
    const note = importNote(res, { noFly, last: numbers.last, lines, points })
    addZones(res.rings, noFly, note, {
      beyond: res.beyond,
      cuts: res.cuts,
      imported: true,
      then: () => {
        cancel()
        setLeft(note.items.filter((i) => LEFT_OUT.includes(i.code)))
      },
    })
  }

  return {
    file: ring ? file : null,
    error: ring ? error : null,
    left: ring ? left : [],
    dismissLeft: () => setLeft([]),
    read,
    add,
    cancel,
  }
}

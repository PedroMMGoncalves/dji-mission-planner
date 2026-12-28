// Modo área, a geometria: importação de ficheiros de área e de missões WPML.
import { CRS_OPTIONS, crsNote, crsOfCode } from '../../utils/crs.js'
import { parseAreaFile, reprojectParts, simplifyRingIfNeeded } from '../../utils/importArea.js'
import { skippedNote } from '../../utils/archive.js'
import { parseWpmlKmz } from '../../utils/importWpml.js'
import { AppError, errorInfo } from '../../utils/appError.js'
import { validateRing } from '../../utils/geo.js'
import { fileKind } from '../../utils/fileKind.js'
import { isFlat } from '../../mission/importCheck.js'
import { AREA_MIN_M2, AREA_MIN_WIDTH_M } from '../../mission/limits/geometry.js'

/** Recusa uma área sem tamanho para se levantar: a de antes fica. */
function checkSize(ring) {
  // o contorno que se vai usar: num com 100 000 vértices, procurar cruzamentos levava 20 s
  if (!ring || validateRing(simplifyRingIfNeeded(ring)).small)
    throw new AppError('import.small-area', { minM2: AREA_MIN_M2, minWidthM: AREA_MIN_WIDTH_M })
}

/**
 * O que o operador tem de saber do ficheiro importado, cada coisa com a sua frase
 * (`imp.*`, e `cp.area.import*`); null sem nada a dizer.
 * @param {{discardedParts?: number, holes?: any[], crs?: any, flat?: number, simplified?: any,
 *   skipped?: string[]}} read
 */
export function importNotes({
  discardedParts = 0,
  holes = [],
  crs = null,
  flat = 0,
  simplified = null,
  skipped = [],
}) {
  const notes = [
    // O import escolhe o maior polígono de um MultiPolygon e deitava os outros
    // fora em silêncio — o operador ficava a planear uma parte da área
    // convencido de que tinha a área toda.
    discardedParts > 0
      ? { key: 'cp.area.importDiscarded', vars: { n: discardedParts } }
      : holes.length > 0
        ? { key: 'cp.area.importHoles', vars: { n: holes.length } }
        : null,
    flat > 0 ? { key: 'imp.flat', vars: { n: flat } } : null,
    simplified
      ? {
          key: 'imp.simplified',
          vars: { ...simplified, m: Math.max(0.1, simplified.m).toFixed(1) },
        }
      : null,
    crsNote(crs),
    skippedNote(skipped),
  ].filter(Boolean)
  return notes.length ? notes : null
}

/**
 * O que foi lido (em WGS84) sem os polígonos que não têm área, e quantos eram; um erro se
 * não sobra nenhum: importavam-se com um visto e ficava uma área que não se via.
 */
function withArea(parts) {
  const solid = parts
    .filter((p) => !isFlat(p.ring))
    .map((p) => ({ ...p, holes: p.holes.filter((h) => !isFlat(h)) }))
  checkSize(solid[0]?.ring)
  return {
    parts: solid,
    ring: solid[0].ring,
    holes: solid[0].holes,
    discardedParts: solid.length - 1,
    flat: parts.length - solid.length,
  }
}

/**
 * Lê um ficheiro de área ou uma missão WPML e aplica-o.
 * @param {{
 *   file: any,
 *   setImportError: Function,
 *   setImportWarning: Function,
 *   applyImportedRing: Function,
 *   onImportedMission: any,
 *   importedChange: any,
 *   editHistoryRef: {current: any[]},
 *   setImportState: Function,
 * }} o
 */
export async function importAreaFile({
  file,
  setImportError,
  setImportWarning,
  applyImportedRing,
  onImportedMission,
  importedChange,
  editHistoryRef,
  setImportState,
}) {
  if (!file) return
  setImportError(null)
  setImportWarning(null)
  try {
    // Reimportar uma missão WPML existente: reconstrói a área a partir
    // dos waypoints e recupera altitude/velocidade/nome
    const kind = await fileKind(file)
    if (kind === 'kmz' || kind === 'zip') {
      // sem missão lá dentro, é um KMZ do Google Earth: lê-se como um KML
      const res = await parseWpmlKmz(file).catch((err) => {
        if (err?.code === 'wpml.not-mission' || kind === 'zip') return null
        throw err
      })
      if (res) {
        const then = () => {
          const undo = onImportedMission?.({
            name: res.name,
            altitude: res.altitude,
            speed: res.speed,
          })
          const top = editHistoryRef.current[editHistoryRef.current.length - 1]
          if (top && typeof undo === 'function') top.undoMission = undo
          setImportWarning([{ key: 'imp.mission', vars: {} }])
        }
        checkSize(res.ring)
        applyImportedRing({ ring: res.ring }, then, importedChange?.(res))
        return
      }
    }
    const result = await parseAreaFile(file)
    if (result.needsCrs) {
      setImportState({
        parts: result.parts,
        filename: file.name,
        discardedParts: result.discardedParts,
        crsHint: result.crsHint ?? null,
        skipped: result.skipped,
      })
    } else {
      const read = { crs: result.crs, skipped: result.skipped, ...withArea(result.parts) }
      applyImportedRing(read, (simplified) =>
        setImportWarning(importNotes({ ...read, simplified })),
      )
    }
  } catch (err) {
    // com código e variáveis, para o painel traduzir (M3-C11/U18)
    const info = errorInfo(err)
    setImportError(
      info.code ? info : { ...info, code: 'import.read-failed', params: { d: info.message } },
    )
    setImportState(null)
  }
}

/**
 * Aplica o ficheiro à espera de sistema de coordenadas, com o que o operador escolheu.
 * @param {{
 *   code: any,
 *   importState: any,
 *   applyImportedRing: Function,
 *   setImportWarning: Function,
 *   setImportError: Function,
 *   setImportState: Function,
 * }} o
 */
export function importWithCrs({
  code,
  importState,
  applyImportedRing,
  setImportWarning,
  setImportError,
  setImportState,
}) {
  if (!importState) return
  const crs = CRS_OPTIONS.find((c) => c.code === code)
  if (!crs) return
  try {
    const read = {
      crs: crsOfCode(Number(code.replace('EPSG:', ''))),
      skipped: importState.skipped,
      ...withArea(reprojectParts(importState.parts, crs.def)),
    }
    applyImportedRing(read, (simplified) => setImportWarning(importNotes({ ...read, simplified })))
  } catch (err) {
    const info = errorInfo(err)
    if (info.code) {
      setImportError(info)
      setImportState(null)
      return
    }
    setImportError({
      code: 'import.crs-failed',
      params: {},
      message: 'Falha na conversão de coordenadas',
    })
    setImportState(null)
  }
}

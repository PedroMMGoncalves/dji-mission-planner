// Modo área, a geometria: importação de ficheiros de área e de missões WPML.
import { parseAreaFile, reprojectParts, CRS_OPTIONS } from '../../utils/importArea.js'
import { parseWpmlKmz } from '../../utils/importWpml.js'
import { AppError, errorInfo } from '../../utils/appError.js'
import { validateRing } from '../../utils/geo.js'
import { AREA_MIN_M2, AREA_MIN_WIDTH_M } from '../../mission/limits/geometry.js'

/** Recusa uma área sem tamanho para se levantar: a de antes fica. */
function checkSize(ring) {
  if (validateRing(ring).small)
    throw new AppError('import.small-area', { minM2: AREA_MIN_M2, minWidthM: AREA_MIN_WIDTH_M })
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
 *   t: Function,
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
  t,
}) {
  if (!file) return
  setImportError(null)
  setImportWarning(null)
  try {
    // Reimportar uma missão WPML existente: reconstrói a área a partir
    // dos waypoints e recupera altitude/velocidade/nome
    if (file.name.toLowerCase().endsWith('.kmz')) {
      // sem missão lá dentro, é um KMZ do Google Earth: lê-se como um KML
      const res = await parseWpmlKmz(file).catch((err) => {
        if (err?.code === 'wpml.not-mission') return null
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
        }
        checkSize(res.ring)
        applyImportedRing(res.ring, [], null, then, importedChange?.(res))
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
      })
    } else {
      checkSize(result.ring)
      applyImportedRing(result.ring, result.holes, result.parts, () => {
        // O import escolhe o maior polígono de um MultiPolygon e deitava os
        // outros fora em silêncio — o operador ficava a planear uma parte
        // da área convencido de que tinha a área toda.
        if (result.discardedParts > 0) {
          setImportWarning(t('cp.area.importDiscarded', { n: result.discardedParts }))
        } else if (result.holes?.length > 0) {
          setImportWarning(t('cp.area.importHoles', { n: result.holes.length }))
        }
      })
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
 *   t: Function,
 *   setImportError: Function,
 *   setImportState: Function,
 * }} o
 */
export function importWithCrs({
  code,
  importState,
  applyImportedRing,
  setImportWarning,
  t,
  setImportError,
  setImportState,
}) {
  if (!importState) return
  const crs = CRS_OPTIONS.find((c) => c.code === code)
  if (!crs) return
  try {
    const parts = reprojectParts(importState.parts, crs.def)
    checkSize(parts[0].ring)
    applyImportedRing(parts[0].ring, parts[0].holes, parts, () => {
      if (importState.discardedParts > 0) {
        setImportWarning(t('cp.area.importDiscarded', { n: importState.discardedParts }))
      }
    })
  } catch (err) {
    const info = errorInfo(err)
    setImportError(
      info.code
        ? info
        : {
            code: 'import.crs-failed',
            params: {},
            message: 'Falha na conversão de coordenadas',
          },
    )
    setImportState(null)
  }
}

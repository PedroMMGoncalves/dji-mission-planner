// Modo área, a geometria: abrir a de um projecto.
import { NO_LAYOUT } from '../../mission/splitChoices.js'
import { DEFAULT_ANCHOR, DEFAULT_SPLIT } from '../../mission/defaults.js'

/**
 * Reposição da geometria a partir de um projecto normalizado
 * (mission/project.js). Um projecto aberto substitui a SESSÃO INTEIRA
 * (M3-C1): o anel, os buracos, as células, as partes importadas, os avisos
 * e o histórico de desfazer partem do ficheiro ou do nada — antes só o anel
 * era posto `if (n.ring)`, e com a grelha da âncora aberta o KMZ saía com a
 * geometria da sessão anterior e o nome do projecto novo.
 * @param {{
 *   n: any,
 *   setMode: Function,
 *   setDraftVertices: Function,
 *   editHistoryRef: {current: any[]},
 *   setSettingsStep: Function,
 *   setImportState: Function,
 *   setImportError: Function,
 *   setImportWarning: Function,
 *   setImportParts: Function,
 *   setSplit: Function,
 *   setAnchor: Function,
 *   setRing: Function,
 *   setHoles: Function,
 *   setGridCells: Function,
 *   setAreaOrigin: Function,
 *   setTileSel: Function,
 * }} o
 */
export function openProjectGeometry({
  n,
  setMode,
  setDraftVertices,
  editHistoryRef,
  setSettingsStep,
  setImportState,
  setImportError,
  setImportWarning,
  setImportParts,
  setSplit,
  setAnchor,
  setRing,
  setHoles,
  setGridCells,
  setAreaOrigin,
  setTileSel,
}) {
  setMode('idle')
  setDraftVertices([])
  editHistoryRef.current = []
  setSettingsStep(null)
  setImportState(null)
  setImportError(null)
  setImportWarning(null)
  setImportParts(n.partsLeftOut ? { leftOut: n.partsLeftOut } : null)
  setSplit({ ...DEFAULT_SPLIT, ...(n.split ?? {}) })
  // a âncora só manda numa área que veio dela (M3-C2): noutra origem o
  // centro fica nulo e vale o anel gravado, que o operador pode ter editado
  const fromAnchor = n.areaOrigin === 'anchor'
  const anchorNext = { ...DEFAULT_ANCHOR, ...(n.anchor ?? {}) }
  if (!fromAnchor) anchorNext.center = null
  setAnchor(anchorNext)
  setRing(n.ring ?? null)
  setHoles(Array.isArray(n.holes) ? n.holes : [])
  // as células gravadas (partes de uma importação); as da âncora
  // regeneram-se do centro gravado
  setGridCells(!fromAnchor && Array.isArray(n.cells) && n.cells.length ? n.cells : null)
  setAreaOrigin(n.areaOrigin ?? null)
  // as células desactivadas com o mosaico em que foram escolhidas
  setTileSel({
    ...(n.disabledTilesLayout ?? NO_LAYOUT),
    disabled: n.disabledTiles ?? new Set(),
    gap: null,
    seen: null,
    confirm: Boolean(n.confirmChoices),
  })
}

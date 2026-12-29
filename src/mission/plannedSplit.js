/**
 * A divisão com que se planeia, a partir da que o operador escolheu. Com um sensor de
 * levantamento por linhas (o magnetómetro), «Bateria» divide como «Blocos», com a forma e
 * o comprimento automáticos: em quadrados cada voo só levava as suas linhas, e nada o
 * ligava aos outros para acertar o nível. O projecto guarda sempre a escolhida.
 *
 * Traduz-se só aqui: o painel (useAreaGeometry, `splitUsed`) e planFromProject.js.
 * Lógica pura.
 */

/**
 * @template {Record<string, any>} T
 * @param {T} split a escolhida
 * @param {{lineSurvey: boolean, gridCells: any[]|null|undefined}} o numa grelha importada
 *   os voos são as células dela
 * @returns {T} a mesma, se é com ela que se planeia
 */
export function plannedSplit(split, { lineSurvey, gridCells }) {
  if (split.mode !== 'battery' || !lineSurvey || gridCells || split.keptCells) return split
  return { ...split, mode: 'blocks', blockShape: 'rect', blockLengthAuto: true, maxSideAuto: true }
}

/**
 * «Blocos» divide como «Bateria», com o que está escolhido no projecto? Só com a forma, o
 * comprimento e o lado máximo automáticos, e sem os quadrados de antes.
 * @param {Record<string, any>} split a escolhida
 * @param {{lineSurvey: boolean, gridCells: any[]|null|undefined}} o
 * @returns {boolean}
 */
export function blocksAsBattery(split, o) {
  return (
    plannedSplit({ ...split, mode: 'battery' }, o).mode === 'blocks' &&
    split.blockShape !== 'square' &&
    split.blockLengthAuto !== false &&
    split.maxSideAuto !== false
  )
}

/**
 * O que muda na divisão com `patch`: outra divisão deixa de ter os quadrados de antes
 * (`keptCells`, settleDivision), salvo se `patch` disser que os tem.
 * @param {Record<string, any>} split a de agora
 * @param {Record<string, any>} patch
 * @returns {Record<string, any>}
 */
export function splitPatch(split, patch) {
  const other = patch.mode !== undefined && patch.mode !== split.mode
  if (!other || !split.keptCells || 'keptCells' in patch) return patch
  return { ...patch, keptCells: undefined }
}

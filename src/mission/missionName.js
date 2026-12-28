/** O tamanho do nome da missão, o mesmo no campo, no projecto e na chave da checklist. */

/** [caracteres] O nome mais comprido. */
export const MISSION_NAME_MAX = 200

/** O nome cortado no máximo, sem partir ao meio um carácter de duas unidades. */
export const limitName = (/** @type {string} */ name) =>
  name.length > MISSION_NAME_MAX
    ? name.slice(0, MISSION_NAME_MAX).replace(/[\uD800-\uDBFF]$/, '')
    : name

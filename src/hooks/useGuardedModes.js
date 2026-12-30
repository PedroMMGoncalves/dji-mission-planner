/**
 * O corredor, a face, a órbita e o circular como os painéis e o mapa os mudam: os parâmetros
 * de cada um passam pela pergunta de useGuardedSettings, como os da área. Desenhar, importar
 * e limpar uma linha pergunta-o o hook dela.
 */

/** @typedef {Record<string, any>} Fields */

/**
 * Os modos com configuração sua, com os setters que perguntam; `null` fica como está.
 * @param {{edit: (group: string, value: any, how?: any) => void, corridor: any, face: any,
 *   orbit: any, circular: any, putBack?: () => void}} o `putBack`: volta a pôr no mapa o que se
 *   arrastou, quando se cancela
 */
export function useGuardedModes({ edit, corridor, face, orbit, circular, putBack }) {
  /** Por onde um setter do modo faz a mudança: com a pergunta, e `then` a seguir. */
  const through =
    (/** @type {string} */ group, /** @type {Fields} */ how = {}) =>
    (/** @type {any} */ value, /** @type {(() => void)|undefined} */ then) =>
      edit(group, value, { ...how, then })
  const poi = { what: 'poi' }
  return {
    corridor: corridor && {
      ...corridor,
      setCorridorParam: (/** @type {string|Fields} */ key, /** @type {any} */ value) =>
        corridor.setCorridorParam(key, value, through('corridor')),
    },
    face: face && {
      ...face,
      setFaceParam: (/** @type {string|Fields} */ key, /** @type {any} */ value) =>
        face.setFaceParam(key, value, through('face')),
    },
    orbit: orbit && {
      ...orbit,
      setOrbitParam: (/** @type {string|Fields} */ key, /** @type {any} */ value) =>
        orbit.setOrbitParam(key, value, through('orbit')),
      setRadiusFromGsd: (/** @type {number} */ gsd) =>
        orbit.setRadiusFromGsd(gsd, through('orbit')),
      setOrbitPoi: (/** @type {number[]|null} */ p) => orbit.setOrbitPoi(p, through('orbit', poi)),
      clearOrbitPoi: () => orbit.setOrbitPoi(null, through('orbit', poi)),
      handleOrbitPoiDrag: (/** @type {number[]} */ p) =>
        orbit.setOrbitPoi(p, through('orbit', { ...poi, cancel: putBack })),
    },
    circular: circular && {
      ...circular,
      setCircularParam: (/** @type {string|Fields} */ key, /** @type {any} */ value) =>
        circular.setCircularParam(key, value, through('circular')),
    },
  }
}

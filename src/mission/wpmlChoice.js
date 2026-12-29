/**
 * A versão do WPML da missão e quem a decidiu. Por escolher, segue a aeronave: a que o
 * Pilot 2 escreve nela (a 1.0.6 no Matrice 400, #152), também ao abrir um projecto, e o
 * preflight diz de que versão se mudou. Escolhida pelo piloto, fica com qualquer
 * aeronave. Num projecto anterior à marca, com outra versão que não a da aeronave, não
 * se sabe: fica como está, com o aviso. Escolher a da própria aeronave é voltar a
 * segui-la.
 *
 * @typedef {{version: string, chosen: boolean|null, from: string|null}} WpmlChoice
 *   `chosen`: null quando o projecto não o diz; `from`: a versão que lá estava antes de
 *   a aplicação a ajustar sozinha
 */
import { AIRCRAFT } from '../data/drones.js'
import { DEFAULT_WPML_VERSION } from '../utils/exporters.js'

/** A versão que o Pilot 2 escreve na aeronave. */
export const usualWpml = (/** @type {string|undefined} */ aircraftId) =>
  AIRCRAFT[aircraftId ?? '']?.wpmlReference ?? DEFAULT_WPML_VERSION

/** @type {Readonly<WpmlChoice>} */
export const NEW_WPML = Object.freeze({ version: DEFAULT_WPML_VERSION, chosen: false, from: null })

/**
 * O piloto escolheu a versão.
 * @param {string} version
 * @param {string} aircraftId
 * @returns {WpmlChoice}
 */
export const pickWpml = (version, aircraftId) => ({
  version,
  chosen: version !== usualWpml(aircraftId),
  from: null,
})

/**
 * A versão com outra aeronave.
 * @param {WpmlChoice} now
 * @param {string} aircraftId a nova
 * @returns {WpmlChoice}
 */
export function followWpml(now, aircraftId) {
  const version = usualWpml(aircraftId)
  if (now.chosen === null) return now.version === version ? { ...now, chosen: false } : now
  if (now.chosen || now.version === version) return now
  // de volta à versão de onde se partiu, não há mudança a dizer
  const from = now.from ?? now.version
  return { version, chosen: false, from: from === version ? null : from }
}

/**
 * A versão de um projecto que se abre.
 * @param {string|null|undefined} version
 * @param {boolean|null|undefined} chosen a marca gravada, se a traz
 * @param {string|undefined} aircraftId
 * @returns {WpmlChoice}
 */
export function openWpml(version, chosen, aircraftId) {
  const usual = usualWpml(aircraftId)
  const own = version ?? usual
  if (chosen === true) return { version: own, chosen, from: null }
  if (own === usual) return { version: own, chosen: false, from: null }
  return chosen === false
    ? { version: usual, chosen, from: own }
    : { version: own, chosen: null, from: null }
}

/**
 * Ângulos num círculo: 270° e −90° são o mesmo, e um campo que os leva ao limite roda para
 * onde ninguém pediu (270° parava em 180°). O que se escreve dá a volta, e o campo mostra o
 * valor com que ficou. A inclinação do gimbal e o FOV não são destes: têm um fim.
 */

/** As contas em vírgula flutuante não chegam ao campo (400,1 é 40,1). */
const clean = (/** @type {number} */ deg) => Math.round(deg * 1e6) / 1e6

/**
 * O mesmo ângulo entre 0 e `period` (exclusive).
 * @param {number} deg
 * @param {number} [period] 180 numa direcção sem sentido (a malha, as linhas de um círculo)
 */
export const wrapAngle = (deg, period = 360) => clean(((deg % period) + period) % period) % period

/**
 * A mesma rotação entre −180° (exclusive) e 180°.
 * @param {number} deg
 */
export const turnOf = (deg) => {
  const d = wrapAngle(deg)
  return d > 180 ? clean(d - 360) : d
}

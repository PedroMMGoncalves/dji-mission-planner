/**
 * O contorno das zonas a não sobrevoar visto de um voo: entre os dois lados de
 * uma zona, o que fica dentro do que o voo já ocupa, para não o levar para fora
 * do seu bloco.
 */
import { convexHull } from './baseLayout.js'

/** @typedef {(p: number[], q: number[], within?: number[][]|null) => number[][]} LinkVia */

/**
 * O contorno (detourFor) das ligações de um voo com estas linhas.
 * @param {LinkVia|null} linkVia
 * @param {number[][][]} lines
 * @returns {((p: number[], q: number[]) => number[][])|null}
 */
export function flightVia(linkVia, lines) {
  if (typeof linkVia !== 'function') return null
  const within = convexHull(lines.flat())
  return (p, q) => linkVia(p, q, within)
}

/**
 * Os pontos por onde as ligações de um voo contornam as zonas.
 * @param {LinkVia|null} linkVia
 * @param {number[][][]} lines pela ordem de voo
 * @returns {number[][]}
 */
export function detourPoints(linkVia, lines) {
  const via = flightVia(linkVia, lines)
  if (!via) return []
  return lines.slice(1).flatMap((l, i) => via(lines[i][lines[i].length - 1], l[0]))
}

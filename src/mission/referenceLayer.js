/**
 * Camadas de referência (#280): ficheiros que só se vêem no mapa e a que o cursor se
 * prende (cadastro, caminhos, linhas de um voo anterior). Nunca são área nem zona:
 * não entram no plano, no projecto gravado nem nas exportações. Lógica pura.
 */
import { REFERENCE_CHUNK_VERTICES } from './limits/imports.js'

/**
 * @typedef {{lines: number[][][], points: number[][]}} ReferenceShapes linhas abertas
 *   (um contorno repete o primeiro vértice no fim) e pontos, em [lon, lat]
 * @typedef {[number, number, number, number]} Box oeste, sul, este, norte
 * @typedef {{path: number[][], box: Box}} Chunk
 */

/** @returns {Box} */
export function boxOf(path) {
  /** @type {Box} */
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of path) {
    if (x < box[0]) box[0] = x
    if (y < box[1]) box[1] = y
    if (x > box[2]) box[2] = x
    if (y > box[3]) box[3] = y
  }
  return box
}

/** Quantos vértices tem: o que se compara com o limite. Um ponto conta um. */
export const vertexCount = ({ lines, points }) =>
  lines.reduce((n, line) => n + line.length, points.length)

/**
 * As linhas em troços com a caixa de cada um; o vértice onde uma se parte está nos dois.
 * @param {ReferenceShapes} shapes
 * @returns {Chunk[]}
 */
export function chunksOf({ lines, points }) {
  const out = []
  const add = (path) => out.push({ path, box: boxOf(path) })
  for (const line of lines)
    for (let i = 0; i < line.length - 1; i += REFERENCE_CHUNK_VERTICES)
      add(line.slice(i, i + REFERENCE_CHUNK_VERTICES + 1))
  for (const p of points) add([p])
  return out
}

/** Folga da caixa à volta do cursor: a escala do mapa muda com a latitude. */
const BOX_SLACK = 1.25

/**
 * Os troços das camadas que podem ficar a `tolPx` do cursor, para o `snapTo`: com
 * dezenas de milhares de vértices, projectá-los todos a cada movimento prendia o rato.
 * @param {Array<{chunks: Chunk[]}>} layers
 * @param {number[]} at
 * @param {{project: (p: number[]) => {x: number, y: number}, tolPx: number}} o
 * @returns {number[][][]}
 */
export function nearbyLines(layers, at, { project, tolPx }) {
  if (!layers.length) return []
  const [lon, lat] = at
  const c = project(at)
  const reach = BOX_SLACK * tolPx
  const dx = reach / Math.abs(project([lon + 1, lat]).x - c.x)
  const dy = reach / Math.abs(project([lon, lat + 1]).y - c.y)
  const out = []
  for (const { chunks } of layers)
    for (const { path, box } of chunks)
      if (box[0] <= lon + dx && box[2] >= lon - dx && box[1] <= lat + dy && box[3] >= lat - dy)
        out.push(path)
  return out
}

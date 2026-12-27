/**
 * Zonas de exclusão importadas para uma área que já existe (#274): cada polígono do
 * ficheiro passa a zona, pelas regras das desenhadas (zones.js). O que sai da área
 * corta-se por ela, o que está fora fica de fora, e o que toca noutra zona é
 * recusado; tudo contado, para o mapa o dizer.
 *
 * Lógica pura, sem React. Os anéis são abertos, [[lon, lat], ...].
 */
import * as turf from '@turf/turf'
import { ringToPolygon } from '../utils/geo.js'
import { simplifyRingIfNeeded } from '../utils/importArea.js'
import { finishDraft } from './draft.js'
import { distanceM, drawInside, fitZone } from './zones.js'

/**
 * Um contorno com vértices a mais, simplificado e alargado do que a simplificação
 * lhe tirou: a zona nunca fica mais pequena do que no ficheiro (uma a não
 * sobrevoar deixava a rota passar-lhe pela borda).
 * @param {number[][]} ring
 */
export function coveringRing(ring) {
  const simple = simplifyRingIfNeeded(ring)
  if (simple === ring) return ring
  const poly = ringToPolygon(simple)
  const edge = turf.lineString([...simple, simple[0]])
  let out = 0
  for (const p of ring)
    if (!turf.booleanPointInPolygon(p, poly))
      out = Math.max(out, distanceM(p, turf.nearestPointOnLine(edge, p).geometry.coordinates))
  if (out === 0) return simple
  // nos cantos, o arco em dois passos fica a cos(22,5°) da distância pedida
  const wide = turf.buffer(poly, (out * 1.01) / Math.cos(Math.PI / 8), {
    units: 'meters',
    steps: 2,
  })
  return /** @type {number[][]} */ (wide.geometry.coordinates[0].slice(0, -1))
}

const meet = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]
const boxOf = (ring) => turf.bbox(ringToPolygon(ring))

/** O que cada recusa conta (fitZone). @type {Record<string, 'outside'|'overlap'|'covers'>} */
const COUNTED = { outside: 'outside', overlap: 'overlap', covers: 'covers' }

/**
 * @typedef {object} ZoneImport
 * @property {number[][][]} rings as zonas a acrescentar, pela ordem
 * @property {number} clipped polígonos cortados pelo contorno da área
 * @property {number} inset com vértices encostados ao contorno ou a outra zona, que recuaram
 * @property {number} filled com um buraco dentro: a zona fica inteira, sem ele
 * @property {number} outside todos fora da área
 * @property {number} overlap recusados por tocarem noutra zona
 * @property {number} covers recusados por cobrirem a área toda
 * @property {number} bad recusados por se cruzarem ou não terem área
 */

/**
 * Os polígonos de um ficheiro contra a área e as zonas que ela já tem. Contam
 * também uns contra os outros: dos que se tocam, fica o primeiro.
 * @param {Array<{ring: number[][], holes?: number[][][]}>} parts em WGS84
 * @param {{ring: number[][], cells?: number[][][]|null, holes: number[][][]}} area
 * @returns {ZoneImport}
 */
export function importZones(parts, { ring, cells = null, holes }) {
  /** @type {ZoneImport} */
  const out = {
    rings: [],
    clipped: 0,
    inset: 0,
    filled: 0,
    outside: 0,
    overlap: 0,
    covers: 0,
    bad: 0,
  }
  const areaBoxes = [ring, ...(cells ?? [])].map(boxOf)
  const taken = holes.map((h, i) => ({ n: i + 1, ring: h, box: boxOf(h) }))
  for (const part of parts) {
    const { ok, clean } = finishDraft(part.ring, 3)
    if (!ok) {
      out.bad += 1
      continue
    }
    const box = boxOf(clean)
    if (!areaBoxes.some((b) => meet(b, box))) {
      out.outside += 1
      continue
    }
    const drawn = coveringRing(clean)
    const others = taken.filter((o) => meet(o.box, box))
    // os vértices encostados ao contorno ou a outra zona recuam, como num polígono desenhado
    const inside = drawInside(drawn, { ring, cells, others })
    const made = fitZone(inside.ring, { ring, cells, others })
    if ('error' in made) {
      out[COUNTED[made.error.code] ?? 'bad'] += 1
      continue
    }
    for (const r of made.rings) {
      out.rings.push(r)
      taken.push({ n: taken.length + 1, ring: r, box: boxOf(r) })
    }
    if (made.clipped) out.clipped += 1
    if (inside.moved) out.inset += 1
    if (part.holes?.length) out.filled += 1
  }
  return out
}

/**
 * O que se diz depois de importar (`cp.zones.note.*`), e se é um erro: nenhuma zona
 * acrescentada, ou alguma recusada que o operador conta ter.
 * @param {ZoneImport} res
 * @param {{noFly: boolean, before: number, lines: number, points: number}} o `before`:
 *   as zonas que já havia; `lines` e `points`, os do ficheiro
 */
export function importNote(res, { noFly, before, lines, points }) {
  const n = res.rings.length
  const zones = n === 1 ? `Z${before + 1}` : `Z${before + 1}–Z${before + n}`
  const items = [
    n > 0
      ? { code: noFly ? 'imported-nofly' : 'imported-survey', vars: { zones } }
      : { code: 'import-none' },
    ...['clipped', 'inset', 'filled', 'outside', 'overlap', 'covers', 'bad']
      .filter((k) => res[k] > 0)
      .map((k) => ({ code: `import-${k}`, vars: { n: res[k] } })),
    ...(lines + points > 0 ? [{ code: 'import-ignored', vars: { lines, points } }] : []),
  ]
  return { items, error: n === 0 || res.overlap + res.covers + res.bad > 0 }
}

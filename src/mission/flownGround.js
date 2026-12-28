/**
 * O chão já voado, qualquer que seja o plano de agora: uma mudança que refaz a divisão
 * tira os voos feitos do plano, mas não do terreno. O registo guarda o bloco de cada um
 * (flownBlock.js), e daí sai o que o mapa mostra e que voos novos lhe ficam por cima.
 * Os que o plano ainda tem já se vêem como feitos, e ficam de fora. Lógica pura.
 */
import * as turf from '@turf/turf'
import { flownShape, rowBlock, rowLabel } from './flownBlock.js'
import { FLOWN_PART_FRACTION, SAME_BLOCK_MIN_FRACTION } from './limits/division.js'

/**
 * @typedef {{label: string, end: string, ring: number[][], holes: number[][][],
 *   shape: any, heightM: number|null}} FlownGround um voo feito que o plano já não tem;
 *   `ring`: o contorno do que se voou; `shape`: flownShape
 * @typedef {{blockId: number, fraction: number, whole: boolean, labels: string[]}} FlownUnder
 *   `fraction`: a parte da área do voo novo que já se voou
 */

/**
 * @param {any[]|null|undefined} unmatched as linhas feitas sem voo no plano (matchFlightLog)
 * @returns {FlownGround[]} pela ordem do registo
 */
export function flownGround(unmatched) {
  const seen = new Set()
  const out = []
  for (const row of unmatched ?? []) {
    const bloco = rowBlock(row)
    const shape = bloco && flownShape(bloco)
    if (!shape) continue
    // o mesmo bloco em duas linhas conta uma vez
    const key = JSON.stringify([bloco.contorno, bloco.missao ?? null])
    if (seen.has(key)) continue
    seen.add(key)
    out.push({
      label: rowLabel(row),
      end: String(row.fim).trim(),
      ring: bloco.contorno,
      holes: bloco.buracos ?? [],
      shape,
      heightM: bloco.missao?.altura ?? null,
    })
  }
  return out
}

const apart = (a, b) => a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3]

/** A parte comum de dois polígonos; null sem ela, ou se a conta falhar. */
function common(a, b) {
  try {
    return turf.intersect(turf.featureCollection([a, b]))
  } catch {
    return null
  }
}

/** A área da reunião de vários polígonos. */
function unionM2(polys) {
  if (polys.length === 1) return turf.area(polys[0])
  try {
    return turf.area(/** @type {any} */ (turf.union(turf.featureCollection(polys))))
  } catch {
    return Math.max(...polys.map((p) => turf.area(p)))
  }
}

/**
 * Os voos por fazer que ficam, no todo ou em parte, em cima de chão já voado.
 * @param {FlownGround[]} ground
 * @param {import('./flownBlock.js').PlanFlight[]} plan
 * @param {{done?: Set<string>, skip?: Set<number>}} [o] `done`: os rótulos dos feitos;
 *   `skip`: blocos que não levantam a área (o voo de calibração)
 * @returns {Map<number, FlownUnder>} pelo bloco
 */
export function overFlown(ground, plan, { done = new Set(), skip = new Set() } = {}) {
  const flown = ground.filter((g) => g.shape.poly)
  /** @type {Map<number, FlownUnder>} */
  const out = new Map()
  if (flown.length === 0) return out
  for (const f of plan) {
    if (done.has(f.label) || skip.has(f.blockId)) continue
    const s = flownShape(f.bloco)
    if (!s?.poly) continue
    const hits = flown
      .filter((g) => !apart(g.shape.box, s.box))
      .map((g) => ({ g, part: common(g.shape.poly, s.poly) }))
      .filter((h) => h.part)
    if (hits.length === 0) continue
    const fraction = Math.min(1, unionM2(hits.map((h) => h.part)) / s.area)
    if (fraction < FLOWN_PART_FRACTION) continue
    const worth = hits.filter((h) => turf.area(h.part) / s.area >= FLOWN_PART_FRACTION)
    out.set(f.blockId, {
      blockId: f.blockId,
      fraction,
      whole: fraction >= SAME_BLOCK_MIN_FRACTION,
      labels: [...new Set(worth.map((h) => h.g.label))],
    })
  }
  return out
}

/**
 * As zonas de exclusão para o relatório da missão (#279): cada uma com o seu número, o
 * tipo, onde está e a área, e o que o trânsito de cada voo faz por causa delas. Os mesmos
 * dados do painel e do mapa (useZones, noFlyPlan, withTransits). Lógica pura.
 */
import * as turf from '@turf/turf'

/**
 * @typedef {{n: number, noFly: boolean, place: 'inside'|'across'|'outside', awayM: number,
 *   ha: number, ring: number[][], outer: number[][]|null}} ReportZone
 */

/**
 * @param {object} o
 * @param {number[][][]} o.rings os buracos e, a seguir, as de fora
 * @param {number[]} o.numbers
 * @param {Array<{place?: 'inside'|'across'|'outside', awayM?: number}>|null} [o.places] null com
 *   o contorno inválido (useZones)
 * @param {any} [o.noFly] noFlyPlan
 * @param {any[]|null} [o.transits] TransitReport de cada voo
 * @param {(id: any) => string} [o.labelOf] o rótulo do voo
 * @returns {{zones: ReportZone[], marginM: number|null, lost: any[], lostHa: number,
 *   detours: string[], problems: string[], noBase: boolean,
 *   paths: Array<{id: any, points: number[][]}>}|null} null sem zonas
 */
export function reportZones({
  rings,
  numbers,
  places = null,
  noFly = null,
  transits = null,
  labelOf = String,
}) {
  if (!rings?.length) return null
  const zones = rings
    .map((ring, i) => ({
      n: numbers?.[i] ?? i + 1,
      noFly: Boolean(noFly?.indices?.includes(i)),
      place: places?.[i]?.place ?? 'inside',
      awayM: places?.[i]?.awayM ?? 0,
      ha: turf.area(turf.polygon([[...ring, ring[0]]])) / 10000,
      ring,
      outer: noFly?.zones?.find((z) => z.index === i)?.outer ?? null,
    }))
    .sort((a, b) => a.n - b.n)
  const known = (transits ?? []).filter(Boolean)
  const bends = known.filter((r) => r.way || r.back)
  const name = (r) => (r.id == null ? '' : labelOf(r.id))
  return {
    zones,
    marginM: noFly?.marginM ?? null,
    lost: noFly?.lost ?? [],
    lostHa: noFly?.lostHa ?? 0,
    detours: bends.map(name),
    problems: known.filter((r) => r.problem && r.problem !== 'no-base').map(name),
    noBase: known.some((r) => r.problem === 'no-base'),
    paths: bends.flatMap((r) =>
      [r.way, r.back].filter(Boolean).map((points) => ({ id: r.id, points })),
    ),
  }
}

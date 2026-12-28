// Relatório da missão: os voos pela ordem de voo, com a ficha da base de cada um.
import { flightOwnS } from '../../mission/opsSummary.js'
import { flightColorOf, flightLabelOf, LINE_COLOR } from './mapCanvas.js'

/**
 * Os voos pela ordem de voo, cada um com a ficha da sua base (baseFieldSheets)
 * e os números do bloco (área, tempo, `routeM`, a distância que o KMZ voa, e
 * `linesM`, só as linhas): com blocos, um por bloco; sem eles, o da rota única
 * com base (a ficha «single»), se houver.
 */
export function flightRows({ blocks, byBlock, sheets, stats }) {
  const sheetOf = new Map()
  for (const s of sheets) for (const f of s.flights ?? []) sheetOf.set(f.blockId, { sheet: s, f })
  if (Array.isArray(blocks) && blocks.length > 0) {
    return [...blocks]
      .sort((a, b) => (byBlock?.[a.id]?.flight ?? a.id) - (byBlock?.[b.id]?.flight ?? b.id))
      .map((b, i) => {
        const hit = sheetOf.get(b.id) ?? null
        const flightS = hit ? hit.f.flightS : flightOwnS(b)
        const transitS = hit ? hit.f.transitS : (byBlock?.[b.id]?.transitS ?? 0)
        return {
          key: String(b.id ?? i),
          label: flightLabelOf(byBlock, b.id ?? i + 1),
          color: flightColorOf(byBlock, b.id, i),
          areaHa: b.areaHa,
          routeM: b.routeM ?? b.lengthM,
          linesM: b.lengthM,
          flightS,
          transitS,
          totalS: flightS + transitS,
          sheet: hit?.sheet ?? null,
          f: hit?.f ?? null,
        }
      })
  }
  const single = sheets.length === 1 && sheets[0].flights?.length === 1 ? sheets[0] : null
  if (!single) return []
  const f = single.flights[0]
  return [
    {
      key: 'single',
      label: f.flightLabel,
      color: single.color ?? LINE_COLOR,
      areaHa: stats?.areaHa,
      routeM: stats?.pathLengthM,
      linesM: stats?.totalLineLengthM,
      flightS: f.flightS,
      transitS: f.transitS,
      totalS: f.totalS,
      sheet: single,
      f,
    },
  ]
}

/** A vista da base de um voo sem nada a dizer além de «100 % visível», do ponto da base. */
export const cleanView = (v) =>
  v != null && v.visiblePct === 100 && !v.eye && !(v.hidden > 0) && !(v.radioOnly > 0)

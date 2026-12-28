/**
 * Resumo operacional para o painel de estatísticas: quantos voos, de
 * quantas bases, quantos conjuntos de baterias, o voo mais longo contra o
 * tempo útil de uma bateria e o tempo total de voo com os trânsitos. É o que
 * decide se a divisão aguenta no campo; o preflight tem os avisos completos,
 * isto só os põe à vista de relance. Lógica pura.
 */
import { OPS_NEAR_FRAC } from './limits/preflight.js'

export { OPS_NEAR_FRAC } from './limits/preflight.js'

/**
 * @param {object} o
 * @param {Array<{id: number|string, timeS?: number, transitS?: number, selfTransitS?: number,
 *   overheadS?: number}>|null} [o.blocks]
 *   voos da divisão (null ou vazio: a missão é um só voo)
 * @param {Record<string, {flightLabel?: string, transitS?: number}>|null} [o.byBlock]
 *   disposição por bases (baseLayout.byBlock): rótulo e trânsito de cada voo
 * @param {number|null} [o.singleTimeS] tempo de voo da missão sem divisão
 * @param {number|null} [o.singleTransitS] trânsito ida e volta da missão sem divisão
 * @param {number|null} [o.singleOverheadS] tempo fixo de descolagem e aterragem da missão
 *   sem divisão (modelo de tempo medido); nos voos da divisão vem em cada bloco
 * @param {number|null} [o.groundS] tempo no chão por voo, só para o total
 * @param {number|null} [o.usefulMin] tempo útil de uma bateria (min)
 * @param {number} [o.bases] número de bases de onde se descola
 * @param {string|null} [o.base] a base do único voo, com várias marcadas
 * @param {import('./equipment.js').SetsCheck|{sets: number|null, short: boolean}|null} [o.sets]
 *   flightsVsSets
 * @returns {null | {flights: number, bases: number, base: string|null, sets: number|null, short: boolean,
 *   needed: number, setsCheck: any,
 *   longest: {label: string|null, timeS: number, routeS: number, transitS: number}, totalS: number,
 *   flownS: number, groundPerFlightS: number, transit: 'bases'|'estimated'|'none', offRoute: boolean,
 *   usefulS: number|null, longestFrac: number|null, level: 'ok'|'near'|'over'}}
 * `totalS` é o «Tempo total» de todos os sítios (métricas, cartão 7, dia e relatório);
 * `flownS`, o mesmo sem o tempo no chão: a soma dos voos das tabelas. `transit` e
 * `offRoute` dizem o que entrou nele, para o rótulo (totalTimeNote, src/i18n/sets.js).
 */
/**
 * O tempo de um voo sem o trânsito (s): as linhas e o tempo fixo de
 * descolagem e aterragem do modelo medido (`overheadS`, magnetómetro e
 * calibração da L3). É o que as fichas, o registo, o relatório e o KML
 * mostram, para não darem menos do que o preflight (#144).
 * @param {{timeS?: number, overheadS?: number}|null|undefined} b
 */
export function flightOwnS(b) {
  return (Number.isFinite(b?.timeS) ? b.timeS : 0) + (b?.overheadS > 0 ? b.overheadS : 0)
}

/**
 * As baterias de uma lista de voos: a rota que passa do tempo útil pede mais do que uma, como
 * no resumo do projecto (aggregatePlans).
 * @param {Array<{timeS?: number|null, transitS?: number|null}>} flights
 * @param {number|null|undefined} usefulMin
 */
export const batteriesFor = (flights, usefulMin) =>
  flights.reduce((n, { timeS, transitS }) => {
    const s = (Number.isFinite(timeS) ? timeS : 0) + (transitS > 0 ? transitS : 0)
    return n + (usefulMin > 0 ? Math.max(1, Math.ceil(s / (usefulMin * 60))) : 1)
  }, 0)

export function opsSummary({
  blocks = null,
  byBlock = null,
  singleTimeS = null,
  singleTransitS = null,
  singleOverheadS = null,
  groundS = null,
  usefulMin = null,
  bases = 0,
  base = null,
  sets = null,
}) {
  const flights = []
  if (Array.isArray(blocks) && blocks.length > 0) {
    for (const b of blocks) {
      const info = byBlock?.[String(b.id)] ?? byBlock?.[b.id] ?? null
      // o trânsito da base do voo; sem bases, o estimado na divisão (#94)
      const transit = Number.isFinite(info?.transitS)
        ? info.transitS
        : Number.isFinite(b.selfTransitS)
          ? b.selfTransitS
          : Number.isFinite(b.transitS)
            ? b.transitS
            : 0
      const own = Number.isFinite(b.timeS) ? b.timeS : 0
      const fixed = Number.isFinite(b.overheadS) ? b.overheadS : 0
      flights.push({
        label: info?.flightLabel ?? null,
        timeS: own + transit + fixed,
        routeS: own,
        transitS: transit,
      })
    }
  } else if (Number.isFinite(singleTimeS)) {
    flights.push({
      label: null,
      timeS:
        singleTimeS +
        (Number.isFinite(singleTransitS) ? singleTransitS : 0) +
        (Number.isFinite(singleOverheadS) ? singleOverheadS : 0),
      routeS: singleTimeS,
      transitS: Number.isFinite(singleTransitS) ? singleTransitS : 0,
    })
  }
  if (flights.length === 0) return null
  const longest = flights.reduce((m, f) => (f.timeS > m.timeS ? f : m))
  // o tempo no chão de cada voo (a gravação do sensor antes de descolar)
  // conta para o dia de campo, não para a bateria (#94)
  const groundPerFlightS = Number.isFinite(groundS) && groundS > 0 ? groundS : 0
  const flownS = flights.reduce((s, f) => s + f.timeS, 0)
  const totalS = flownS + groundPerFlightS * flights.length
  const withTransit = flights.some((f) => f.transitS > 0)
  const usefulS = Number.isFinite(usefulMin) && usefulMin > 0 ? usefulMin * 60 : null
  const longestFrac = usefulS ? longest.timeS / usefulS : null
  const level =
    longestFrac == null
      ? 'ok'
      : longestFrac > 1
        ? 'over'
        : longestFrac > OPS_NEAR_FRAC
          ? 'near'
          : 'ok'
  return {
    flights: flights.length,
    bases: Math.max(0, bases | 0),
    base,
    sets: sets?.sets ?? null,
    short: Boolean(sets?.short),
    // os conjuntos que a missão pede (uma rota acima do tempo útil pede vários)
    needed: /** @type {any} */ (sets)?.flights ?? flights.length,
    // o mesmo aviso, inteiro: com a capacidade do dia, quando se conhece (#177)
    setsCheck: sets,
    longest,
    totalS,
    flownS,
    groundPerFlightS,
    transit: !withTransit ? 'none' : bases > 0 ? 'bases' : 'estimated',
    offRoute: flights.some((f) => f.timeS - f.routeS - f.transitS >= 1),
    usefulS,
    longestFrac,
    level,
  }
}

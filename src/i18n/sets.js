/**
 * Os textos dos conjuntos de baterias (flightsVsSets, src/mission/equipment.js)
 * num só sítio, para o painel, a operação do dia, as fichas e o relatório
 * dizerem o mesmo: com os conjuntos recarregados por dia na Configuração, a
 * régua é o que cabe num dia (#177); sem eles, os conjuntos da equipa, como
 * antes. Lógica pura; os componentes só chamam.
 */
import { tCount } from './format.js'

/** «, 8 recarregados por dia», a seguir aos conjuntos da equipa; '' sem recarga. */
export function rechargedText(t, check) {
  const r = check?.recharged ?? 0
  return r > 0 ? tCount(t, 'sets.recharged', r, { r }) : ''
}

/** A conta em dias só se diz com a capacidade do dia conhecida. */
const byDay = (check) => check?.days > 0

/** A frase inteira quando os voos não chegam ('' quando chegam). */
export function shortText(t, check, battery) {
  if (!check?.short) return ''
  return t(byDay(check) ? 'sets.shortDays' : 'sets.short', { ...check, battery })
}

/** O mesmo em poucas palavras, ao lado dos números. */
export function shortHint(t, check) {
  if (!check?.short) return ''
  return byDay(check) ? t('sets.shortDaysHint', check) : t('bases.sheet.setsShort')
}

/** A linha por cima das fichas: os voos contra os conjuntos, e os dias se for mais do que um. */
export function sheetsDayText(t, day) {
  const vars = { flights: day.flights, sets: day.flights, team: day.sets, days: day.days }
  if (day.sets == null) return tCount(t, 'bases.sheet.dayUnknown', day.flights, vars)
  return `${
    day.days > 1 ? t('bases.sheet.days', vars) : tCount(t, 'bases.sheet.day', day.flights, vars)
  }${rechargedText(t, day)}`
}

/** «16 voos, de A-1 a B-16»: os voos de um dia (splitIntoDays), que são seguidos. */
export function dayFlightsText(t, day) {
  const n = day.labels.length
  return tCount(t, 'days.flights', n, { n, a: day.labels[0], b: day.labels[n - 1] })
}

/**
 * O que conta o «Tempo total» (opsSummary), sempre com as mesmas palavras: as
 * deslocações das bases, as estimadas sem base, ou nenhumas, e o tempo no chão.
 * @param {(key: string, vars?: Record<string, any>) => string} t
 * @param {{transit?: string, groundPerFlightS?: number, offRoute?: boolean}|null|undefined} ops
 */
export function totalTimeNote(t, ops) {
  if (!ops?.transit) return ''
  const way = t(
    ops.transit === 'none' && ops.offRoute ? 'time.offRoute' : `time.transit.${ops.transit}`,
  )
  const min = Math.round((ops.groundPerFlightS ?? 0) / 6) / 10
  return min > 0 ? t('time.withGround', { way, min }) : way
}

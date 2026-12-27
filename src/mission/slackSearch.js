/**
 * A procura da folga por voo (split.slackPct) com que todos os voos da
 * «Bateria» cabem no tempo útil. A mesma na divisão, que a aplica sozinha com
 * poucas tentativas (areaPipeline/batteryDivision.js, #228), e no botão do
 * preflight, que procura mais (blockSlack, batteryPlan.js).
 *
 * Mais folga não é sempre melhor: os blocos mudam de forma, e uma folga pode
 * servir entre duas que não servem (#201). Sobe-se pelo que falta ao pior voo; se
 * isso não chegar, da maior para a mais pequena. Encontrada uma, procura-se abaixo
 * dela outra com menos voos ou, com os mesmos, mais pequena. Lógica pura.
 */
import {
  HOPELESS_AT_MAX,
  HOPELESS_NOW,
  MAX_SLACK_PCT,
  SLACK_CLIMB,
  SLACK_CLIMB_FLIGHTS_MAX,
} from './limits/battery.js'

/**
 * @template {{flights: number, worstFrac: number}} T
 * @param {object} o
 * @param {number} o.from a folga de agora (%), que não chega
 * @param {T} o.now a divisão com ela
 * @param {(pct: number) => T|null} o.at a divisão com outra folga; null sem plano
 * @param {(tried: T) => boolean} o.fits a divisão serve
 * @param {number} o.triesMax folgas até haver uma que sirva
 * @param {number} o.tries e à procura de menos voos, depois de haver uma
 * @param {number} o.flightsMax voos planeados ao todo (a subir, SLACK_CLIMB_FLIGHTS_MAX)
 * @returns {{pct: number, tried: T}|null} null quando nenhuma serve
 */
export function slackSearch({ from, now, at, fits, triesMax, tries, flightsMax }) {
  if (now.worstFrac > HOPELESS_NOW) return null
  /** @type {{pct: number, tried: T}|null} */
  let best = null
  const failed = new Set([from])
  const done = new Set([from])
  let planned = now.flights
  const attempt = (pct) => {
    const tried = at(pct)
    planned += tried?.flights ?? 0
    done.add(pct)
    if (!tried || !fits(tried)) failed.add(pct)
    else if (
      !best ||
      tried.flights < best.tried.flights ||
      (tried.flights === best.tried.flights && pct < best.pct)
    )
      best = { pct, tried }
    return tried
  }
  const more = (max) => done.size < max && planned < flightsMax
  let over = now.worstFrac
  let pct = from
  for (let i = 0; i < Math.min(SLACK_CLIMB, triesMax - 1) && !best; i++) {
    if (planned >= SLACK_CLIMB_FLIGHTS_MAX) break
    pct = Math.max(pct + 1, Math.ceil((100 + pct) * over - 100))
    if (pct > MAX_SLACK_PCT) break
    const tried = attempt(pct)
    if (!tried) break
    over = tried.worstFrac
  }
  for (let p = MAX_SLACK_PCT; p > from && !best && more(triesMax); p--) {
    if (done.has(p)) continue
    const tried = attempt(p)
    if (p === MAX_SLACK_PCT && !(tried && tried.worstFrac <= HOPELESS_AT_MAX)) return null
  }
  if (!best) return null
  let hi = best.pct
  let lo = Math.max(...[...failed].filter((p) => p < hi))
  while (hi - lo > 1 && more(tries)) {
    const mid = (hi + lo) >> 1
    attempt(mid)
    if (failed.has(mid)) lo = mid
    else hi = mid
  }
  for (let p = best.pct - 1; p > from && more(tries); p--) if (!done.has(p)) attempt(p)
  return best
}

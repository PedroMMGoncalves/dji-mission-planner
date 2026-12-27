/**
 * A procura da divisão em que todos os voos da «Bateria» cabem no tempo útil. A
 * mesma na divisão, que a aplica sozinha com poucas tentativas
 * (areaPipeline/batteryDivision.js, #228), e no botão do preflight, que procura mais
 * (blockSlack, batteryPlan.js).
 *
 * Primeiro com mais folga por voo (slackSearch). Onde quem limita os blocos é o
 * alcance visual, a folga não os muda, e baixa-se o lado máximo (sideSearch, #262).
 *
 * Cada divisão custa décimas de segundo, e a procura corre a cada alteração da
 * missão. O que os voos já feitos dizem (divisionNeeds) poupa as que não podem
 * servir e as que davam os mesmos blocos. O tecto de tempo é sobre uma estimativa e
 * não sobre o relógio: o mesmo projecto tem de dar os mesmos blocos em qualquer
 * computador. Lógica pura.
 */
import {
  DIVISION_COST_MARGIN,
  DIVISION_COST_MS,
  HOPELESS_AT_MAX,
  HOPELESS_NOW,
  MAX_SLACK_PCT,
  SIDE_FIRST,
  SIDE_LEAST_FRAC,
  SIDE_NEXT,
  SIDE_SPARE_PCT,
  SIDE_TRIES,
  SLACK_CLIMB,
  SLACK_CLIMB_FLIGHTS_MAX,
  SLACK_LIKELY_PCT,
  SLACK_NEED_FACTOR,
  SLACK_NEED_MAX_PCT,
  SLACK_STRIDE,
} from './limits/battery.js'
import { MIN_SIDE_CAP_M, SIDE_STEP_M } from './limits/division.js'
import { CORNER_TRANSIT_FACTOR } from './baseLayout.js'
import { flightBatteryS } from './batteryUse.js'

/**
 * O que os voos de uma divisão dizem do que lhes falta.
 * @typedef {object} DivisionNeeds
 * @property {number} sizeM o lado maior dos blocos
 * @property {number} workLeft do pior voo, a parte do trabalho que cabe com a sua
 *   deslocação (1: cabe todo; 0 ou menos: só a deslocação já enche a bateria)
 * @property {number} needPct a folga que se estima precisa (%)
 * @property {number} actsPct a folga a partir da qual os blocos mudam (%): abaixo dela
 *   cabem todos nesse tempo, com a base num canto
 * @property {boolean} full blocos rectangulares, cheios até ao tempo útil: a estimativa
 *   da folga é justa; nos quadrados é por excesso
 * @property {number} costMs quanto se estima que custa outra divisão destas
 */

/**
 * @param {{blocks: any[], byBlock: Record<string, any>, usableS: number, speed: number,
 *   zoneRadiusM: number, mosaic: any, sideM: number, ring: number[][],
 *   holes?: number[][][]|null, bufferPct?: number}} o `sideM`: o lado dos quadrados
 * @returns {DivisionNeeds}
 */
export function divisionNeeds({
  blocks,
  byBlock,
  usableS,
  speed,
  zoneRadiusM,
  mosaic,
  sideM,
  ring,
  holes = null,
  bufferPct = 0,
}) {
  const sizeM =
    mosaic.shape === 'rect'
      ? Math.max(...mosaic.cells.map((c) => Math.max(c.alongM, c.acrossM)))
      : sideM
  // a deslocação com que a divisão conta: de uma base num canto do bloco
  const cornerS = (2 * zoneRadiusM + CORNER_TRANSIT_FACTOR * sizeM) / speed
  let workLeft = 1
  let needPct = 0
  let points = 0
  for (const b of blocks) {
    points += b.waypoints.length
    const transitS = byBlock[b.id].transitS
    const workS = flightBatteryS(b, { transitS: 0 })
    const leftS = usableS - transitS
    if (workS <= leftS) continue
    const left = leftS / workS
    workLeft = Math.min(workLeft, left)
    const plannedS = leftS + cornerS * Math.sqrt(Math.max(0, left))
    needPct = Math.max(needPct, plannedS > 0 ? 100 * (usableS / plannedS - 1) : Infinity)
  }
  const longest = mosaic.timesS ? Math.max(...mosaic.timesS) : usableS
  const vertices = [ring, ...(holes ?? [])].reduce((n, r) => n + r.length, 0)
  return {
    full: mosaic.shape === 'rect',
    sizeM,
    workLeft,
    needPct,
    actsPct: 100 * (usableS / longest - 1),
    costMs:
      DIVISION_COST_MS * Math.sqrt(points * vertices) * (bufferPct > 0 ? DIVISION_COST_MARGIN : 1),
  }
}

/** @typedef {{flights: number, worstFrac: number} & Partial<DivisionNeeds>} Tried */

/**
 * A folga por voo (split.slackPct) com que todos cabem.
 *
 * Mais folga não é sempre melhor: os blocos mudam de forma, e uma folga pode
 * servir entre duas que não servem (#201). Sobe-se pela que se estima precisa; se
 * isso não chegar, da maior para a mais pequena. Encontrada uma, procura-se abaixo
 * dela outra com menos voos ou, com os mesmos, mais pequena.
 * @template {Tried} T
 * @param {object} o
 * @param {number} o.from a folga de agora (%), que não chega
 * @param {T} o.now a divisão com ela
 * @param {(pct: number) => T|null} o.at a divisão com outra folga; null sem plano
 * @param {(tried: T) => boolean} o.fits a divisão serve
 * @param {number} o.triesMax folgas até haver uma que sirva
 * @param {number} o.tries e à procura de menos voos, depois de haver uma
 * @param {number} o.flightsMax voos planeados ao todo (a subir, SLACK_CLIMB_FLIGHTS_MAX)
 * @param {number} [o.costMax] tempo estimado das divisões ao todo (ms)
 * @param {number} [o.needMax] folga estimada acima da qual não se procura, com blocos cheios
 * @param {boolean} [o.descend] se a maior folga não servir por pouco, experimentar as abaixo
 * @returns {{pct: number, tried: T}|null} null quando nenhuma serve
 */
export function slackSearch({
  from,
  now,
  at,
  fits,
  triesMax,
  tries,
  flightsMax,
  costMax = Infinity,
  needMax = SLACK_NEED_MAX_PCT,
  descend = true,
}) {
  const most = now.full ? needMax : SLACK_NEED_MAX_PCT
  if (now.worstFrac > HOPELESS_NOW || now.needPct > most) return null
  /** @type {{pct: number, tried: T}|null} */
  let best = null
  const failed = new Set()
  const done = new Set()
  /** @type {T|null} */
  let atMost = null
  // o que se sabe de uma folga vale para as seguintes até à que muda os blocos
  const learn = (pct, tried, good) => {
    for (let p = pct; p === pct || (p <= MAX_SLACK_PCT && p < (tried?.actsPct ?? 0)); p++) {
      done.add(p)
      if (!good) failed.add(p)
      if (p === MAX_SLACK_PCT) atMost = tried
    }
  }
  learn(from, now, false)
  let count = 1
  let planned = now.flights
  let spent = 0
  const attempt = (pct) => {
    const tried = at(pct)
    count += 1
    planned += tried?.flights ?? 0
    spent += tried?.costMs ?? now.costMs ?? 0
    const good = Boolean(tried && fits(tried))
    learn(pct, tried, good)
    if (
      good &&
      (!best ||
        tried.flights < best.tried.flights ||
        (tried.flights === best.tried.flights && pct < best.pct))
    )
      best = { pct, tried }
    return tried
  }
  // precisando de pouca folga há quase sempre uma que sirva: até a achar, não conta o
  // tempo, e os voos contam-se pelo limite mais largo
  const likely = now.needPct <= SLACK_LIKELY_PCT
  const inTime = () => spent === 0 || (likely && !best) || spent + (now.costMs ?? 0) <= costMax
  const more = (max) =>
    count < max && planned < (likely && !best ? SLACK_CLIMB_FLIGHTS_MAX : flightsMax) && inTime()
  let over = now.worstFrac
  let pct = from
  let need = now.needPct ?? 0
  // (a última tentativa fica para a folga maior)
  for (let i = 0; i < Math.min(SLACK_CLIMB, triesMax - 2) && !best; i++) {
    if (planned >= SLACK_CLIMB_FLIGHTS_MAX || !inTime()) break
    const least = Math.max((100 + pct) * over - 100, SLACK_NEED_FACTOR * need)
    // com poucas tentativas, sobe-se a passos largos
    const asked = descend || i === 0 ? least : Math.max(least, SLACK_STRIDE * pct)
    pct = Math.max(pct + 1, Math.ceil(i === 0 ? Math.min(asked, MAX_SLACK_PCT) : asked))
    while (done.has(pct)) pct += 1
    if (pct > MAX_SLACK_PCT) break
    const tried = attempt(pct)
    if (!tried) break
    over = tried.worstFrac
    need = tried.needPct ?? 0
  }
  const hopeless = () =>
    failed.has(MAX_SLACK_PCT) && !(descend && atMost?.worstFrac <= HOPELESS_AT_MAX)
  for (let p = MAX_SLACK_PCT; p > from && !best && !hopeless() && more(triesMax); p--)
    if (!done.has(p)) attempt(p)
  if (!best) return null
  const below = (hi) => Math.max(...[...failed].filter((p) => p < hi))
  let hi = best.pct
  let lo = below(hi)
  while (hi - lo > 1 && more(tries)) {
    const mid = (hi + lo) >> 1
    attempt(mid)
    if (!failed.has(mid)) hi = mid
    lo = below(hi)
  }
  for (let p = best.pct - 1; p > from && more(tries); p--) if (!done.has(p)) attempt(p)
  return best
}

/**
 * O lado máximo dos blocos com que todos os voos cabem (#262). Parte do que os voos
 * de agora pedem — o trabalho de um bloco vai com o quadrado do lado — e desce até
 * servir; encontrado um, experimenta-se a meio do anterior, que pode dar menos voos.
 * @template {Tried} T
 * @param {{now: T, at: (sideM: number) => T|null, fits: (tried: T) => boolean,
 *   triesMax: number, costMax?: number, workMin?: number}} o `triesMax`: divisões ao
 *   todo; `workMin`: a parte do trabalho do pior voo que tem de caber para se procurar
 * @returns {{sideM: number, tried: T}|null} null quando nenhum serve
 */
export function sideSearch({ now, at, fits, triesMax, costMax = Infinity, workMin = 0 }) {
  if (now.worstFrac > HOPELESS_NOW || !(now.workLeft > 0 && now.workLeft >= workMin)) return null
  const down = (m) => Math.floor(m / SIDE_STEP_M) * SIDE_STEP_M
  const least = Math.max(MIN_SIDE_CAP_M, SIDE_LEAST_FRAC * now.sizeM)
  let failed = now.sizeM
  let side = down(SIDE_FIRST * Math.sqrt(now.workLeft) * now.sizeM)
  let planned = now.flights
  /** @type {{sideM: number, tried: T}|null} */
  let best = null
  for (let n = 0; n < triesMax && side >= least; n++) {
    if (n > 0 && (planned >= SLACK_CLIMB_FLIGHTS_MAX || (n + 1) * now.costMs > costMax)) break
    const tried = at(side)
    planned += tried?.flights ?? 0
    const good = tried && fits(tried)
    if (good && (!best || tried.flights <= best.tried.flights)) best = { sideM: side, tried }
    if (!good) failed = side
    if (best) {
      const mid = down((best.sideM + failed) / 2)
      if (mid <= best.sideM) break
      side = mid
    } else side = down(SIDE_NEXT * side)
  }
  return best
}

/**
 * A folga ou, onde ela não muda os blocos, o lado máximo com que todos os voos cabem.
 * @template {Tried} T
 * @param {{from: number, now: T, at: (o: {pct: number, sideM: number|null}) => T|null,
 *   fits: (tried: T) => boolean, limits: {triesMax: number, tries: number,
 *   flightsMax: number, costMax: number, needMax?: number, descend?: boolean,
 *   workMin?: number}}} o
 * @returns {{pct: number, sideM: number|null, tried: T}|null}
 */
export function fitSearch({ from, now, at, fits, limits }) {
  // a divisão com a maior folga experimentada: se aos blocos dela ainda sobra tempo com
  // uma base ao pé, quem os limita é o alcance
  let most = { pct: from, tried: now }
  const slack = slackSearch({
    from,
    now,
    at: (pct) => {
      const tried = at({ pct, sideM: null })
      if (tried && pct > most.pct) most = { pct, tried }
      return tried
    },
    fits,
    ...limits,
  })
  if (slack) return { ...slack, sideM: null }
  if (!(most.tried.actsPct >= SIDE_SPARE_PCT)) return null
  const side = sideSearch({
    now,
    at: (sideM) => at({ pct: from, sideM }),
    fits,
    triesMax: SIDE_TRIES,
    costMax: limits.costMax,
    workMin: limits.workMin,
  })
  return side && { pct: from, ...side }
}

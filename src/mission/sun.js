/**
 * A janela de sol (#187): as horas de um dia em que o sol está acima de uma
 * altura mínima, para a fotogrametria ter poucas sombras. Contas próprias, com
 * a posição do Sol da fórmula de baixa precisão do Astronomical Almanac (erro
 * abaixo de 0,02° até 2050), sem refracção: com o sol a 20° ou mais não chega
 * a 0,05°. Lógica pura; as horas são instantes (ms UTC), e quem mostra é que
 * as escreve na hora local.
 */

const RAD = Math.PI / 180
const DAY_MS = 86400000
const J2000_MS = Date.UTC(2000, 0, 1, 12)
/** Ângulo horário que a Terra roda por milissegundo (graus). */
const DEG_PER_MS = 360 / DAY_MS

/** Alturas mínimas que se podem escolher (graus). */
export const SUN_LIMITS = [20, 30, 40, 50]
export const DEFAULT_SUN_LIMIT = 30
/** Sem sol à altura pedida, mostram-se as horas a menos disto da maior do dia. */
export const NEAR_MAX_DEG = 5

const wrap180 = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180

/** Declinação do Sol e equação do tempo, em graus, num instante. */
function sunAt(ms) {
  const n = (ms - J2000_MS) / DAY_MS
  const meanLon = 280.46 + 0.9856474 * n
  const g = (357.528 + 0.9856003 * n) * RAD
  const lon = (meanLon + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD
  const tilt = (23.439 - 0.0000004 * n) * RAD
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(lon), Math.cos(lon)) / RAD
  return {
    decl: Math.asin(Math.sin(tilt) * Math.sin(lon)),
    eqTime: wrap180(meanLon - ra),
  }
}

/**
 * Altura do Sol (graus) num instante e num ponto [lon, lat].
 * @param {number} ms
 * @param {number[]} point
 */
export function sunElevation(ms, point) {
  const [lon, lat] = point
  const { decl, eqTime } = sunAt(ms)
  // às 12 h UTC o Sol médio está sobre Greenwich
  const hour = ((ms - J2000_MS) * DEG_PER_MS + lon + eqTime) * RAD
  const s = Math.sin(lat * RAD) * Math.sin(decl)
  const c = Math.cos(lat * RAD) * Math.cos(decl)
  return Math.asin(Math.max(-1, Math.min(1, s + c * Math.cos(hour)))) / RAD
}

/**
 * @typedef {{maxDeg: number, noonMs: number, startMs: number|null, endMs: number|null,
 *   limitDeg: number, reached: boolean, hours: number}} SunWindow
 *   `reached`: o sol chega à altura pedida; senão, `limitDeg` é a que se usou,
 *   NEAR_MAX_DEG abaixo da maior do dia. Sem início nem fim: nunca nasce, ou
 *   está sempre acima
 */

/**
 * A janela de sol de um dia. `noonGuessMs` é um instante perto do meio-dia desse
 * dia no local (as 12 h da hora local servem).
 * @param {number} noonGuessMs
 * @param {number[]} point [lon, lat]
 * @param {number} [minDeg]
 * @returns {SunWindow|null}
 */
export function sunWindow(noonGuessMs, point, minDeg = DEFAULT_SUN_LIMIT) {
  if (!Number.isFinite(noonGuessMs) || !point?.every(Number.isFinite)) return null
  // a passagem do Sol pelo meridiano mais próxima
  let noonMs = noonGuessMs
  for (let i = 0; i < 3; i++) {
    const hour = wrap180((noonMs - J2000_MS) * DEG_PER_MS + point[0] + sunAt(noonMs).eqTime)
    noonMs -= hour / DEG_PER_MS
  }
  const maxDeg = sunElevation(noonMs, point)
  const reached = maxDeg >= minDeg
  const limitDeg = reached ? minDeg : maxDeg - NEAR_MAX_DEG
  const none = { maxDeg, noonMs, startMs: null, endMs: null, limitDeg, reached, hours: 0 }
  if (maxDeg <= 0) return none
  // de cada lado do meio-dia a altura só desce: procura-se por bissecção
  const cross = (side) => {
    let high = 0
    let low = DAY_MS / 2
    if (sunElevation(noonMs + side * low, point) >= limitDeg) return null
    for (let i = 0; i < 30; i++) {
      const mid = (high + low) / 2
      if (sunElevation(noonMs + side * mid, point) >= limitDeg) high = mid
      else low = mid
    }
    return noonMs + side * high
  }
  const startMs = cross(-1)
  const endMs = cross(1)
  if (startMs == null || endMs == null) return { ...none, hours: 24 }
  return { ...none, startMs, endMs, hours: (endMs - startMs) / 3600000 }
}

/** Comprimento da sombra por metro de altura, com o Sol a `deg` graus. */
export const shadowPerMetre = (deg) => (deg > 0 ? 1 / Math.tan(deg * RAD) : Infinity)

/** As 12 h locais de uma data «AAAA-MM-DD», ou null se não é uma data. */
export function localNoon(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '')
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)
  return d.getMonth() === Number(m[2]) - 1 ? d.getTime() : null
}

/** A data local de um instante, «AAAA-MM-DD». */
export function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Peças comuns do perfil de elevação: eixos, formatos e a largura do desenho. */
import { useEffect, useRef, useState } from 'react'

/** A faixa da altura pedida. */
export const BAND = '#22c55e'

/** Passo "redondo" (1/2/2.5/5 × 10ⁿ) para ~`target` divisões. */
function niceStep(range, target) {
  const raw = Math.max(1e-6, range) / Math.max(1, target)
  const mag = 10 ** Math.floor(Math.log10(raw))
  const norm = raw / mag
  const mult = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10
  return mult * mag
}

/** Valores dos ticks dentro de [min, max]. */
export function axisTicks(min, max, target) {
  const step = niceStep(max - min, target)
  const first = Math.ceil(min / step - 1e-9)
  const last = Math.floor(max / step + 1e-9)
  const out = []
  for (let k = first; k <= last && out.length < 40; k++) out.push(k * step)
  return out
}

export const fmtM = (v, dec = 0) => `${v >= 0 ? '' : '−'}${Math.abs(v).toFixed(dec)} m`

/** Distância na unidade do eixo (m até 2 km, km acima disso). */
export function fmtDist(m, totalM) {
  if (totalM >= 2000) return `${(m / 1000).toFixed(2)} km`
  return `${Math.round(m)} m`
}

/**
 * A largura de um elemento em píxeis: o desenho faz-se à medida do ecrã, e o texto dos eixos
 * lê-se também num telemóvel.
 * @param {number} initial até se medir
 * @returns {[{current: HTMLDivElement|null}, number]}
 */
export function useWidth(initial) {
  const ref = useRef(/** @type {HTMLDivElement|null} */ (null))
  const [width, setWidth] = useState(initial)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const measure = () => {
      if (el.clientWidth > 0) setWidth(el.clientWidth)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const o = new ResizeObserver(measure)
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return [ref, width]
}

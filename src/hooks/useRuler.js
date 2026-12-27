/**
 * A régua do mapa (#274): dois cliques medem uma distância e um azimute, sem mexer no
 * projecto. A medida fica à vista, também com outra ferramenta, até à seguinte ou ao Esc.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { sideOf } from '../mission/drawMeasure.js'
import { SAME_POINT_M } from '../mission/limits/geometry.js'

/** @typedef {{a: number[]|null, b: number[]|null}} Measured */
/** @type {Measured} */
const NOTHING = { a: null, b: null }

/** A medida depois de um clique: o primeiro ponto de outra, ou o segundo desta. */
export function rulerClick({ a, b }, point) {
  if (!a || b) return { a: point, b: null }
  // o segundo clique de um duplo clique não mede nada
  return sideOf(a, point).m < SAME_POINT_M ? { a, b } : { a, b: point }
}

/** @param {{mode: string, setMode: (mode: string) => void}} o */
export function useRuler({ mode, setMode }) {
  const [measured, setMeasured] = useState(NOTHING)
  const active = mode === 'ruler'
  const click = useCallback((point) => setMeasured((m) => rulerClick(m, point)), [])
  const clear = useCallback(() => setMeasured(NOTHING), [])
  /** Liga a régua; outra vez, desliga-a e limpa a medida. */
  const toggle = useCallback(() => {
    if (active) clear()
    setMode(active ? 'idle' : 'ruler')
  }, [active, clear, setMode])

  // o Esc limpa a medida; sem medida nenhuma, sai da régua. A meio de outra
  // ferramenta o Esc é dela
  const some = measured.a != null
  useEffect(() => {
    if (!active && !(some && mode === 'idle')) return
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const el = /** @type {HTMLElement} */ (e.target)
      if (el?.closest?.('input, select, textarea, [role="menu"]')) return
      if (document.querySelector('[data-testid^="drawer-"]:not([hidden]), [aria-modal="true"]'))
        return
      if (some) clear()
      else setMode('idle')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, some, mode, clear, setMode])

  return useMemo(
    () => ({ active, ...measured, click, clear, toggle }),
    [active, measured, click, clear, toggle],
  )
}

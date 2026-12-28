import { useEffect, useRef, useState } from 'react'
import { useEditGesture } from './ui/editGesture.js'

/**
 * Um cursor (range). Cada passo aplica-se logo; com voos marcados feitos espera-se por
 * largar o rato ou a tecla, e só então se pergunta (editGesture.js). `onChange` recebe
 * se foi com o teclado: setas seguidas são uma só sequência.
 * @param {{value: number, onChange: (v: number, keys: boolean) => void, min: number,
 *   max: number, step?: number, label: string, className?: string}} props
 */
export function RangeInput({ value, onChange, min, max, step = 1, label, className }) {
  const fields = useEditGesture()
  const ref = useRef(/** @type {HTMLInputElement|null} */ (null))
  const [draft, setDraft] = useState(/** @type {number|null} */ (null))
  // o valor à espera de se largar, e se é o teclado que o muda
  const waiting = useRef(/** @type {number|null} */ (null))
  const keys = useRef(false)
  const hold = (/** @type {number} */ v) => {
    const held = fields.hold(() => onChange(v, keys.current))
    waiting.current = held ? v : null
    setDraft(waiting.current)
  }
  const release = () => {
    const v = waiting.current
    waiting.current = null
    if (v == null) return
    setDraft(null)
    if (v !== value) fields.commit(ref.current, () => onChange(v, keys.current))
  }
  const releaseRef = useRef(release)
  useEffect(() => {
    releaseRef.current = release
  })
  // o «change» do browser, que o React não distingue do «input»: ao largar o rato, e a
  // cada passo do teclado (esse espera pela tecla)
  useEffect(() => {
    const el = ref.current
    const onDone = () => {
      if (!keys.current) releaseRef.current()
    }
    el?.addEventListener('change', onDone)
    return () => el?.removeEventListener('change', onDone)
  }, [])
  return (
    <input
      ref={ref}
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={draft ?? value}
      onChange={(e) => hold(Number(e.target.value))}
      onKeyDown={(e) => {
        if (e.key !== 'Tab') keys.current = true
      }}
      onKeyUp={() => {
        release()
        keys.current = false
      }}
      onBlur={() => {
        release()
        keys.current = false
      }}
      className={className}
    />
  )
}

import { useEffect, useRef, useState } from 'react'
import { useEditGesture } from './ui/editGesture.js'

/** Quanto se espera por outro toque nas setas, antes de as dar por acabadas (ms). */
export const KEYS_PAUSE_MS = 600

/**
 * Um cursor (range). Cada passo aplica-se logo; com voos marcados feitos espera-se pelo fim
 * do gesto, e só então se pergunta, uma vez e com o valor final (editGesture.js): largar o
 * rato, ou deixar as setas quietas (também Enter, ou sair do cursor). O Esc e o Ctrl+Z,
 * antes disso, voltam ao valor aplicado. `onChange` recebe se foi com o teclado: setas seguidas são uma só sequência.
 * @param {{value: number, onChange: (v: number, keys: boolean) => void, min: number,
 *   max: number, step?: number, label: string, className?: string,
 *   onPending?: (v: number|null) => void}} props `onPending`: o valor à espera de se
 *   aplicar, a cada passo; null quando se aplicou ou cancelou
 */
export function RangeInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  label,
  className,
  onPending = null,
}) {
  const fields = useEditGesture()
  const ref = useRef(/** @type {HTMLInputElement|null} */ (null))
  const [draft, setDraft] = useState(/** @type {number|null} */ (null))
  // o valor à espera do fim do gesto, e se é o teclado que o muda
  const waiting = useRef(/** @type {number|null} */ (null))
  const keys = useRef(false)
  const pause = useRef(/** @type {ReturnType<typeof setTimeout>|undefined} */ (undefined))
  const show = (/** @type {number|null} */ v) => {
    setDraft(v)
    onPending?.(v)
  }
  const hold = (/** @type {number} */ v) => {
    const held = fields.hold(() => onChange(v, keys.current))
    waiting.current = held ? v : null
    if (held || draft != null) show(waiting.current)
  }
  const release = () => {
    clearTimeout(pause.current)
    const v = waiting.current
    const byKeys = keys.current
    waiting.current = null
    if (v == null) return
    // com a pergunta aberta o cursor fica onde se largou; a resposta aplica-o ou repõe-no
    if (v === value) show(null)
    else
      fields.commit(
        ref.current,
        () => onChange(v, byKeys),
        () => show(null),
      )
  }
  const releaseRef = useRef(release)
  useEffect(() => {
    releaseRef.current = release
  })
  // o «change» do browser, que o React não distingue do «input»: ao largar o rato, e a
  // cada passo do teclado (esse espera que as setas parem)
  useEffect(() => {
    const el = ref.current
    const onDone = () => {
      if (!keys.current) releaseRef.current()
    }
    el?.addEventListener('change', onDone)
    return () => {
      clearTimeout(pause.current)
      el?.removeEventListener('change', onDone)
    }
  }, [])
  const endKeys = () => {
    releaseRef.current()
    keys.current = false
  }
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
      onPointerDown={() => {
        clearTimeout(pause.current)
        keys.current = false
      }}
      onKeyDown={(e) => {
        if (e.key === 'Tab') return
        clearTimeout(pause.current)
        // o Esc e o Ctrl+Z a meio do gesto largam o que está à espera, e mais nada
        const undo = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'
        if (waiting.current != null && (undo || e.key === 'Escape')) {
          e.stopPropagation()
          e.preventDefault()
          waiting.current = null
          show(null)
          return
        }
        keys.current = true
        if (e.key === 'Enter') endKeys()
      }}
      onKeyUp={() => {
        clearTimeout(pause.current)
        if (waiting.current == null) keys.current = false
        else pause.current = setTimeout(endKeys, KEYS_PAUSE_MS)
      }}
      onBlur={endKeys}
      className={className}
    />
  )
}

import { useEffect, useRef, useState } from 'react'
import { useEditGesture } from './ui/editGesture.js'

const INPUT_CLASS =
  'rounded-sm border border-slate-700 bg-slate-900 px-2 py-1 text-right text-sm text-slate-100 focus:border-sky-500 focus:outline-hidden'

/**
 * Campo numérico com rascunho: o que se escreve só chega ao estado quando o
 * operador acaba (ao sair do campo, com Enter, ou 400 ms depois da última
 * tecla se o número já estiver dentro dos limites) e é então levado a
 * [min, max]. Levar cada tecla ao limite estragava a escrita: num campo com
 * mínimo 20, o «1» de «150» passava logo a 20 e o campo acabava em 205; e um
 * «2.» por acabar (vazio para o browser) não pode apagar o valor.
 * Com voos marcados feitos, um campo que os pode mudar espera sempre pelo fim: a
 * pergunta é uma só, e com o número inteiro (ui/editGesture.js, #279).
 * `allowEmpty`: o campo vazio devolve null (p. ex. «automática»).
 *
 * `holdBelow`: a meio da escrita, um número abaixo deste espera pelo fim do
 * campo (o «1» de «150» num espaçamento dava milhares de linhas, #146).
 *
 * `wrap`: o que se escreve não vai ao limite, dá a volta (um ângulo, mission/angles.js);
 * `min` e `max` são só a volta em que o campo o mostra, e as setas passam por cima deles.
 *
 * `aria-describedby` passa ao campo (a dica de um Field, ui/Field.jsx).
 *
 * @param {{value: any, onChange: (v: any) => void, min?: number, max?: number,
 *   step?: number, wrap?: (n: number) => number, holdBelow?: number, wide?: boolean, testId?: string, label?: string,
 *   allowEmpty?: boolean, placeholder?: string, className?: string, disabled?: boolean,
 *   'aria-describedby'?: string, ref?: import('react').Ref<HTMLInputElement>}} props
 */
export default function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  wrap,
  holdBelow,
  wide = false,
  testId,
  label,
  allowEmpty = false,
  placeholder,
  className,
  disabled = false,
  'aria-describedby': describedBy,
  ref,
}) {
  const [draft, setDraft] = useState(/** @type {string | null} */ (null))
  const timer = useRef(/** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined))
  const inRange = (n) => (!Number.isFinite(min) || n >= min) && (!Number.isFinite(max) || n <= max)
  const fields = useEditGesture()
  /** O que o texto muda no estado, ou null se nada. */
  const changeOf = (raw) => {
    if (raw === '' || raw == null) return allowEmpty && value != null ? () => onChange(null) : null
    const n = Number(raw)
    if (!Number.isFinite(n)) return null
    let v = wrap ? wrap(n) : n
    if (!wrap && Number.isFinite(min)) v = Math.max(min, v)
    if (!wrap && Number.isFinite(max)) v = Math.min(max, v)
    return v !== value ? () => onChange(v) : null
  }
  /** A meio da escrita: o rascunho fica se a mudança tiver de esperar pelo fim. */
  const applyNow = (raw) => {
    const change = changeOf(raw)
    if (!change || !fields.hold(change)) setDraft(null)
  }
  /** Fim da escrita: aplica o rascunho, ou volta ao valor se ficou por acabar. */
  const finish = (el) => {
    if (draft == null) return
    if (el.validity?.badInput) {
      clearTimeout(timer.current)
      setDraft(null)
      return
    }
    clearTimeout(timer.current)
    setDraft(null)
    const change = changeOf(draft)
    if (change) fields.commit(el, change)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <input
      ref={ref}
      type="number"
      aria-label={label}
      aria-describedby={describedBy}
      data-testid={testId}
      placeholder={placeholder}
      disabled={disabled}
      onBlur={(e) => finish(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return
        // não chega à pergunta que isto pode abrir (AskDialog)
        e.preventDefault()
        finish(e.currentTarget)
      }}
      className={className ?? `${wide ? 'w-28' : 'w-20'} ${INPUT_CLASS}`}
      value={draft ?? value ?? ''}
      min={wrap ? undefined : min}
      max={wrap ? undefined : max}
      step={step}
      onChange={(e) => {
        const raw = e.target.value
        setDraft(raw)
        clearTimeout(timer.current)
        // a meio da escrita só se aplica um número já dentro dos limites;
        // o resto (vazio, por acabar, abaixo do mínimo) espera pelo fim
        const n = Number(raw)
        if (raw !== '' && Number.isFinite(n) && inRange(n) && !(n < holdBelow))
          timer.current = setTimeout(() => applyNow(raw), 400)
      }}
    />
  )
}

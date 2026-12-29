import { Children, cloneElement, isValidElement, useId } from 'react'
import { Help } from './Help.jsx'

/**
 * Campo do desenho: o rótulo por cima e a unidade dentro da caixa, à
 * direita do valor. A caixa é a do Field; o <input> lá dentro (um
 * NumberInput, um <input> ou um <select>) leva `fieldInput`, sem contorno
 * próprio, e a caixa mostra o foco:
 *
 *   <Field label="Altura AGL" unit="m">
 *     <NumberInput value={v} onChange={set} className={fieldInput} />
 *   </Field>
 *
 * `hint`, por baixo, fora do rótulo (não entra no nome do campo): é a
 * descrição do controlo (aria-describedby), o primeiro elemento lá dentro.
 * `help` é a explicação fixa, atrás de um «?» ao lado da caixa (ui/Help.jsx),
 * e também descrição do controlo; `helpAlign="top"` põe-no na linha do rótulo
 * (uma lista com opções compridas).
 */

/** Caixa do campo: contorno, fundo e o foco de quem está dentro dela. */
export const fieldBox =
  'flex h-10 min-w-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-field px-2.5 transition-colors focus-within:border-sky-400'

/** O controlo dentro da caixa: sem contorno, números alinhados, sem as setas do browser. */
export const fieldInput =
  'w-full min-w-0 flex-1 bg-transparent text-sm font-medium tabular-nums text-slate-100 outline-hidden placeholder:text-slate-500 disabled:opacity-40 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'

/**
 * @param {{label: any, unit?: any, hint?: any, help?: any, helpAlign?: 'end'|'top', className?: string, children?: any}} props
 */
export function Field({
  label,
  unit = null,
  hint = null,
  help = null,
  helpAlign = 'end',
  className = '',
  children = null,
}) {
  const hintId = useId()
  const helpId = useId()
  const describedBy = [hint && hintId, help && helpId].filter(Boolean)
  // a dica descreve o controlo: o primeiro elemento dentro da caixa
  const kids = Children.toArray(children)
  const at = describedBy.length ? kids.findIndex((c) => isValidElement(c)) : -1
  const control =
    at < 0
      ? children
      : kids.map((c, i) => {
          if (i !== at) return c
          const el = /** @type {import('react').ReactElement<any>} */ (c)
          const ids = [el.props['aria-describedby'], ...describedBy].filter(Boolean).join(' ')
          return cloneElement(el, { 'aria-describedby': ids })
        })
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <Help about={label} text={help} id={helpId} align={helpAlign}>
        <label className="flex min-w-0 flex-col gap-1.5 text-xs text-slate-400">
          {/* com o «?» na linha do rótulo, este não passa por baixo dele */}
          <span className={help && helpAlign === 'top' ? 'pr-[23px]' : undefined}>{label}</span>
          <span className={fieldBox}>
            {control}
            {unit != null && (
              <span className="flex-none text-[12.5px] font-normal text-slate-400">{unit}</span>
            )}
          </span>
        </label>
      </Help>
      {hint && (
        <p id={hintId} className="text-xs leading-snug text-slate-400">
          {hint}
        </p>
      )}
    </div>
  )
}

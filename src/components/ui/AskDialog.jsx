/**
 * Uma pergunta antes de se perder trabalho («Repor tudo», os voos marcados feitos):
 * abre com o foco em «Cancelar»; o Esc e um clique fora também cancelam. O teclado
 * fica com ela: as teclas do mapa e o Ctrl+Z não mexem no que está por baixo.
 *
 * Pode vir de um campo de outra janela (o tempo útil, na Configuração): a camada é acima da
 * de todas as que têm o que mudar (3000), senão abria-se por trás, com o teclado e sem se
 * ver. Só o aviso antes de usar (4000) fica por cima.
 */
import { useEffect, useRef } from 'react'
import { IconWarning } from '../Icons.jsx'
import { Button, buttonClass } from './Button.jsx'
import { BACKDROP, WINDOW, WindowHeader, useDialogFocus } from './Window.jsx'

const ICON = {
  danger: 'border-[#7A2530] bg-[#2B1215] text-red-300',
  warning: 'border-[#6B4E16] bg-[#2A1F0B] text-amber-300',
}

/**
 * @param {{id: string, title: any, tone?: 'danger'|'warning', width?: string,
 *   confirmLabel: string, cancelLabel: string, onConfirm: () => void,
 *   other?: {label: string, onClick: () => void, variant?: 'primary'|'secondary'}|null,
 *   onCancel: () => void, back?: HTMLElement|null, children: any}} props `id`: prefixo dos
 *   ids e dos `data-testid`; `back`: o campo a que o foco volta, se já saiu dele;
 *   `other`: outra resposta, entre as duas, a que não perde nada se `primary` (de origem)
 */
export function AskDialog({
  id,
  title,
  tone = 'danger',
  width = 'max-w-[520px]',
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  back = null,
  other = null,
  children,
}) {
  const boxRef = useRef(/** @type {HTMLDivElement|null} */ (null))
  const cancelRef = useRef(/** @type {HTMLButtonElement|null} */ (null))
  useDialogFocus(boxRef, cancelRef, back)
  useEffect(() => {
    // na captura, antes das gavetas, do mapa e da base seleccionada, que ficam por baixo
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      // o Tab dá a volta à janela (useDialogFocus)
      if (e.key === 'Tab') return
      e.stopPropagation()
      const key = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) e.preventDefault()
      // o Enter que ficou em baixo no campo não responde por si
      if (key === 'enter' && e.repeat) e.preventDefault()
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      onCancel()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onCancel])
  return (
    <div className={`${BACKDROP} z-3500 bg-[rgba(3,6,14,0.72)]`} onClick={onCancel}>
      <div
        ref={boxRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-body`}
        data-testid={`${id}-dialog`}
        tabIndex={-1}
        className={`${WINDOW} ${width} border-slate-700`}
        onClick={(e) => e.stopPropagation()}
      >
        <WindowHeader
          id={`${id}-title`}
          iconClass={`flex h-9 w-9 flex-none items-center justify-center rounded-[9px] border ${ICON[tone]}`}
          icon={<IconWarning className="h-[18px] w-[18px]" />}
          title={title}
        />
        <div id={`${id}-body`} className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 py-4">
          {children}
        </div>
        <div className="flex flex-none flex-wrap justify-end gap-2 border-t border-slate-800 px-5 py-3.5">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className={buttonClass('secondary', 'field')}
          >
            {cancelLabel}
          </button>
          {other && (
            <Button
              size="field"
              variant={other.variant ?? 'primary'}
              onClick={other.onClick}
              data-testid={`${id}-alt`}
            >
              {other.label}
            </Button>
          )}
          <Button
            variant="dangerSolid"
            size="field"
            onClick={onConfirm}
            data-testid={`${id}-confirm`}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

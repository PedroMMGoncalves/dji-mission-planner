/**
 * «Repor tudo» (#249): a pergunta antes de repor, com o que volta ao início e
 * o que fica, e o aviso de depois, com «Desfazer». A pergunta abre com o foco
 * em «Cancelar»; o Esc e um clique fora também cancelam.
 */
import { useEffect, useRef } from 'react'
import { hasChecklist } from '../hooks/useFlightLog.js'
import { useT } from '../i18n.jsx'
import { DEFAULT_MISSION_NAME } from '../mission/defaults.js'
import { IconCheck, IconReset, IconWarning } from './Icons.jsx'
import { Button, buttonClass } from './ui/Button.jsx'
import { BACKDROP, WINDOW, WindowHeader, useDialogFocus } from './ui/Window.jsx'

/** Uma das duas listas: o que se perde e o que fica. */
function List({ title, items, icon, titleClass }) {
  return (
    <section>
      <h3 className={`m-0 text-[13px] font-semibold ${titleClass}`}>{title}</h3>
      <ul className="m-0 mt-1.5 flex list-none flex-col gap-1 p-0">
        {items.map((text) => (
          <li key={text} className="flex gap-2 text-[13px] leading-normal text-slate-200">
            {icon}
            <span className="min-w-0">{text}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** @param {{missionName: string, onConfirm: () => void, onCancel: () => void}} props */
export default function ResetDialog({ missionName, onConfirm, onCancel }) {
  const t = useT()
  const boxRef = useRef(/** @type {HTMLDivElement|null} */ (null))
  const cancelRef = useRef(/** @type {HTMLButtonElement|null} */ (null))
  useDialogFocus(boxRef, cancelRef)
  useEffect(() => {
    // na captura, antes das gavetas e da base seleccionada, que ficam por baixo
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      onCancel()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onCancel])
  return (
    <div className={`${BACKDROP} z-3000 bg-[rgba(3,6,14,0.72)]`} onClick={onCancel}>
      <div
        ref={boxRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="reset-title"
        aria-describedby="reset-body"
        data-testid="reset-dialog"
        tabIndex={-1}
        className={`${WINDOW} max-w-[520px] border-slate-700`}
        onClick={(e) => e.stopPropagation()}
      >
        <WindowHeader
          id="reset-title"
          iconClass="flex h-9 w-9 flex-none items-center justify-center rounded-[9px] border border-[#7A2530] bg-[#2B1215] text-red-300"
          icon={<IconWarning className="h-[18px] w-[18px]" />}
          title={t('reset.ask')}
        />
        <div id="reset-body" className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 py-4">
          <List
            title={t('reset.clears')}
            titleClass="text-red-300"
            icon={<IconReset className="mt-0.5 h-4 w-4 text-red-300" />}
            items={[
              t('reset.clears.hardware'),
              t('reset.clears.area'),
              t('reset.clears.flight'),
              t('reset.clears.modes'),
              t('reset.clears.terrain'),
              // o projecto volta ao nome de origem: a checklist que esse nome já tinha
              // também sai, e diz-se
              missionName !== DEFAULT_MISSION_NAME && hasChecklist(DEFAULT_MISSION_NAME)
                ? t('reset.clears.logBoth', { name: DEFAULT_MISSION_NAME })
                : t('reset.clears.log'),
            ]}
          />
          <List
            title={t('reset.keeps')}
            titleClass="text-slate-100"
            icon={<IconCheck className="mt-0.5 h-4 w-4 text-emerald-300" />}
            items={[t('reset.keeps.settings'), t('reset.keeps.templates')]}
          />
          <p className="m-0 text-[13px] leading-normal text-slate-300">{t('reset.undoHint')}</p>
        </div>
        <div className="flex flex-none justify-end gap-2 border-t border-slate-800 px-5 py-3.5">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className={buttonClass('secondary', 'field')}
          >
            {t('reset.cancel')}
          </button>
          <Button
            variant="dangerSolid"
            size="field"
            onClick={onConfirm}
            data-testid="reset-confirm"
          >
            {t('reset.confirm')}
          </Button>
        </div>
      </div>
    </div>
  )
}

/**
 * O aviso por baixo do cabeçalho, em todos os separadores: fica até se fechar,
 * se desfazer ou se mudar alguma coisa no projecto, e com ele sai do Ctrl+Z.
 * @param {{shown: boolean, onUndo: () => void, onClose: () => void}} props
 */
export function ResetNotice({ shown, onUndo, onClose }) {
  const t = useT()
  // a zona existe sempre, para o leitor de ecrã dizer o aviso quando chega
  return (
    <div role="status">
      {shown && (
        <div
          data-testid="reset-notice"
          className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[#1D3A55] bg-[#0B1D2E] px-4 py-2 text-[13px] text-[#C9E6F7]"
        >
          <IconReset className="h-4 w-4 text-sky-300" />
          <span className="min-w-0 flex-1">{t('reset.done')}</span>
          <Button onClick={onUndo} aria-keyshortcuts="Control+Z" title="Ctrl+Z">
            {t('reset.undo')}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {t('reset.close')}
          </Button>
        </div>
      )}
    </div>
  )
}

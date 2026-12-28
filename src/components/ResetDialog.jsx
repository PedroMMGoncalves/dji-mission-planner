/**
 * «Repor tudo» (#249): a pergunta antes de repor, com o que volta ao início e
 * o que fica, e o aviso de depois, com «Desfazer».
 */
import { hasChecklist } from '../hooks/useFlightLog.js'
import { useT } from '../i18n.jsx'
import { DEFAULT_MISSION_NAME } from '../mission/defaults.js'
import { IconCheck, IconFolder, IconReset } from './Icons.jsx'
import { AskDialog } from './ui/AskDialog.jsx'
import { Button } from './ui/Button.jsx'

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
  return (
    <AskDialog
      id="reset"
      title={t('reset.ask')}
      confirmLabel={t('reset.confirm')}
      cancelLabel={t('reset.cancel')}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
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
    </AskDialog>
  )
}

/**
 * «Abrir projecto» por cima de trabalho que não está em nenhum ficheiro.
 * @param {{unsaved?: 'project'|'log', onAnswer: (answer: 'save'|'open'|null) => void}} props
 *   `unsaved`: o que não está em ficheiro, o projecto ou só a checklist e os voos feitos
 */
export function OpenDialog({ unsaved = 'project', onAnswer }) {
  const t = useT()
  return (
    <AskDialog
      id="open-project"
      tone="warning"
      width="max-w-[560px]"
      title={t('open.ask')}
      confirmLabel={t('open.confirm')}
      other={{ label: t('open.saveFirst'), onClick: () => onAnswer('save') }}
      cancelLabel={t('reset.cancel')}
      onConfirm={() => onAnswer('open')}
      onCancel={() => onAnswer(null)}
    >
      <p className="m-0 text-[13px] leading-normal text-slate-200">
        {t(unsaved === 'log' ? 'open.bodyLog' : 'open.body')}
      </p>
      <p className="m-0 text-[13px] leading-normal text-slate-300">{t('reset.undoHint')}</p>
    </AskDialog>
  )
}

/**
 * O aviso por baixo do cabeçalho, em todos os separadores: fica até se fechar,
 * se desfazer ou se mudar alguma coisa no projecto, e com ele sai do Ctrl+Z.
 * @param {{shown: boolean, opened: boolean, onUndo: () => void, onClose: () => void}} props
 */
export function ResetNotice({ shown, opened, onUndo, onClose }) {
  const t = useT()
  // a zona existe sempre, para o leitor de ecrã dizer o aviso quando chega
  return (
    <div role="status">
      {shown && (
        <div
          data-testid="reset-notice"
          className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[#1D3A55] bg-[#0B1D2E] px-4 py-2 text-[13px] text-[#C9E6F7]"
        >
          {opened ? (
            <IconFolder className="h-4 w-4 text-sky-300" />
          ) : (
            <IconReset className="h-4 w-4 text-sky-300" />
          )}
          <span className="min-w-0 flex-1">{t(opened ? 'open.done' : 'reset.done')}</span>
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

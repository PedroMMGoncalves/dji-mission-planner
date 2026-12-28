/**
 * A pergunta ao abrir um ficheiro de projecto cuja checklist, ou registo de
 * voos, diz coisas diferentes da que este browser tem para a mesma missão
 * (useFileChecklist): com qual ficar, ou não abrir.
 */
import { useT } from '../i18n.jsx'
import { tCount } from '../i18n/format.js'
import { AskDialog } from './ui/AskDialog.jsx'

/** @param {{question: import('../hooks/useFileChecklist.js').LogQuestion}} props */
export default function FieldLogDialog({ question }) {
  const t = useT()
  const { name, file, here, answer } = question
  const line = (which, side) => (
    <li key={which}>
      <b>{t(`fileLog.${which}`)}</b>:{' '}
      {tCount(t, 'fileLog.flights', side.flights, { n: side.flights })},{' '}
      {tCount(t, 'fileLog.items', side.items, { n: side.items })}
      {side.savedAt ? ` (${t('fileLog.savedAt', { date: side.savedAt })})` : ''}
    </li>
  )
  return (
    <AskDialog
      id="file-log"
      tone="warning"
      title={t('fileLog.title')}
      width="max-w-[600px]"
      confirmLabel={t('fileLog.useFile')}
      other={{ label: t('fileLog.useHere'), onClick: () => answer('here'), variant: 'secondary' }}
      cancelLabel={t('fileLog.cancel')}
      onConfirm={() => answer('file')}
      onCancel={() => answer(null)}
    >
      <p className="m-0 text-[14px] leading-normal text-slate-100">{t('fileLog.body', { name })}</p>
      <ul className="m-0 list-disc pl-5 text-[14px] leading-normal text-slate-100">
        {line('file', file)}
        {line('here', here)}
      </ul>
      <p className="m-0 text-[13px] leading-normal text-slate-300">{t('fileLog.hint')}</p>
    </AskDialog>
  )
}

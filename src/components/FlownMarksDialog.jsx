/**
 * A pergunta antes de uma mudança da geometria que ponha por voar voos marcados feitos
 * (#279, useFlownGuard): quantos estão feitos e quantos deixam de contar.
 */
import { useT } from '../i18n.jsx'
import { tCount } from '../i18n/format.js'
import { AskDialog } from './ui/AskDialog.jsx'

/**
 * @param {{question: {total: number, lost: number}, onAnswer: (yes: boolean) => void}} props
 */
export default function FlownMarksDialog({ question, onAnswer }) {
  const t = useT()
  const { total, lost } = question
  return (
    <AskDialog
      id="flown-marks"
      tone="warning"
      title={t('flownMarks.ask')}
      width="max-w-[460px]"
      confirmLabel={t('flownMarks.confirm')}
      cancelLabel={t('flownMarks.cancel')}
      onConfirm={() => onAnswer(true)}
      onCancel={() => onAnswer(false)}
    >
      <p className="m-0 text-[14px] leading-normal text-slate-100">
        {tCount(t, 'flownMarks.done', total, { n: total })}{' '}
        {tCount(t, 'flownMarks.loses', lost, { m: lost })} {t('flownMarks.continue')}
      </p>
      <p className="m-0 text-[13px] leading-normal text-slate-300">{t('flownMarks.hint')}</p>
    </AskDialog>
  )
}

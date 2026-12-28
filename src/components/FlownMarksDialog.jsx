/**
 * A pergunta antes de uma mudança que ponha por voar voos marcados feitos
 * (#279, useFlownGuard): quantos estão feitos e quantos deixam de contar. Com `what`, a
 * frase diz o que se está a mudar.
 */
import { useT } from '../i18n.jsx'
import { tCount } from '../i18n/format.js'
import { AskDialog } from './ui/AskDialog.jsx'

/**
 * @param {{question: import('../hooks/useFlownGuard.js').Question, onAnswer: (yes: boolean) => void}} props
 */
export default function FlownMarksDialog({ question, onAnswer }) {
  const t = useT()
  const { total, lost, what, label, from } = question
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
      back={from}
    >
      <p className="m-0 text-[14px] leading-normal text-slate-100">
        {what
          ? tCount(t, 'flownMarks.named', total, {
              what: t(`flownMarks.what.${what}`, { label: label ? t(label) : '' }),
              m: lost,
              n: total,
            })
          : `${tCount(t, 'flownMarks.done', total, { n: total })} ${tCount(t, 'flownMarks.loses', lost, { m: lost })}`}{' '}
        {t('flownMarks.continue')}
      </p>
      <p className="m-0 text-[13px] leading-normal text-slate-300">
        {t(what ? 'flownMarks.hintSettings' : 'flownMarks.hint')}
      </p>
    </AskDialog>
  )
}

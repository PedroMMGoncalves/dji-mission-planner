/** A pergunta antes de usar um MDT com cotas que não parecem certas (useTerrain). */
import { useT } from '../i18n.jsx'
import { demDoubtVars } from '../mission/demCheck.js'
import { AskDialog } from './ui/AskDialog.jsx'

/** @param {{question: {name: string, doubt: import('../mission/demCheck.js').DemDoubt, answer: (use: boolean) => void}}} props */
export default function DemCheckDialog({ question }) {
  const t = useT()
  const { name, doubt, answer } = question
  return (
    <AskDialog
      id="dem-check"
      tone="warning"
      title={t('imp.dem.title')}
      confirmLabel={t('imp.dem.use')}
      cancelLabel={t('imp.dem.cancel')}
      onConfirm={() => answer(true)}
      onCancel={() => answer(false)}
    >
      <p className="m-0 text-[14px] leading-normal text-slate-100">
        <strong className="wrap-anywhere">{name}</strong>:{' '}
        {t(`imp.dem.${doubt.kind}`, demDoubtVars(doubt))}
      </p>
      <p className="m-0 text-[14px] leading-normal text-slate-300">{t('imp.dem.hint')}</p>
    </AskDialog>
  )
}

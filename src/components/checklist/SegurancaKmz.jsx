// Checklist de campo: as acções de segurança escritas no KMZ.
import { useId } from 'react'
import { rthRangeLabel } from '../../mission/transitLegs.js'
import { IconShield } from '../Icons.jsx'
import { CARTAO, H2 } from './shared.jsx'
import { fmt, UI } from './textos.js'

/** As acções de segurança escritas no KMZ, em linhas «rótulo … valor». */
export default function SegurancaKmz({ safety, rthInfo, t, L }) {
  const tituloId = useId()
  const linhas = [
    { k: 'fim', label: t('safety.finish'), value: t(`safety.finish.${safety.finishAction}`) },
    // «Interromper a missão, depois RTH»: a acção com o nome curto (o do
    // desenho e da folha A4), numa linha; o nome inteiro fica no título
    safety.exitOnRCLost === 'executeLostAction'
      ? {
          k: 'sinal',
          label: t('safety.rcLost'),
          value: t('safety.checklistStop', {
            mode: t('safety.rcLost.executeLostAction'),
            action: t(`mp.safety.act.${safety.executeRCLostAction}`),
          }),
          title: t('safety.checklistStop', {
            mode: t('safety.rcLost.executeLostAction'),
            action: t(`safety.rcAction.${safety.executeRCLostAction}`),
          }),
        }
      : { k: 'sinal', label: t('safety.rcLost'), value: t('safety.rcLost.goContinue') },
    ...(rthInfo
      ? [
          {
            k: 'rth',
            testId: 'checklist-rth',
            label: t('bases.sheet.rth'),
            value: fmt(L(UI.rthValue), { rth: rthRangeLabel(rthInfo) }),
          },
          { k: 'subida', label: t('bases.a4.takeoff'), value: `${rthInfo.takeoffM} m` },
        ]
      : []),
  ]
  return (
    <section
      data-testid="checklist-safety"
      aria-labelledby={tituloId}
      className={`${CARTAO} px-[18px] py-4`}
    >
      <div className="flex items-center gap-2.5">
        <IconShield className="h-[18px] w-[18px] text-sky-300" />
        <h2 id={tituloId} className={H2}>
          {t('safety.checklist')}
        </h2>
      </div>
      <dl className="m-0 mt-2.5 text-[13px]">
        {linhas.map((l, i) => (
          <div
            key={l.k}
            data-testid={l.testId}
            className={`flex min-h-[36px] items-center justify-between gap-3 py-1.5 ${
              i ? 'border-t border-raised' : ''
            }`}
          >
            <dt className="flex-none whitespace-nowrap text-slate-300">{l.label}</dt>
            <dd title={l.title} className="m-0 text-right tabular-nums">
              {l.value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="m-0 mt-2 text-xs leading-normal text-slate-400">{t('safety.checklistHint')}</p>
    </section>
  )
}

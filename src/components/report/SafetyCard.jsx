// Relatório da missão: a segurança escrita no KMZ.
import { IconInfo, IconShield } from '../Icons.jsx'
import { DASH, lowerFirst } from './format.js'
import { Card } from './shared.jsx'
import { UI } from './texts.js'

/**
 * As acções de segurança e as alturas.
 * @param {{
 *   L: (v: any, vars?: any) => string,
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   s: any,
 *   rthInfo: any,
 *   rthRange: any,
 *   withBases: boolean,
 *   onlyTarget?: boolean,
 *   nFlights: number,
 * }} props
 */
export default function SafetyCard({
  L,
  t,
  s,
  rthInfo,
  rthRange,
  withBases,
  onlyTarget = false,
  nFlights,
}) {
  return (
    <Card
      id="rep-seguranca"
      title={L(UI.safetyTitle)}
      icon={<IconShield className="h-[17px] w-[17px] text-sky-300" />}
    >
      <dl className="m-0">
        {[
          [t('safety.finish'), t(`safety.finish.${s.finishAction}`)],
          [
            t('safety.rcLost'),
            s.exitOnRCLost === 'executeLostAction'
              ? t('safety.checklistStop', {
                  mode: t('safety.rcLost.executeLostAction'),
                  action: lowerFirst(t(`safety.rcAction.${s.executeRCLostAction}`)),
                })
              : t('safety.rcLost.goContinue'),
          ],
          [
            t('safety.rthHeight'),
            rthInfo
              ? rthInfo.rthManual
                ? L(UI.rthFixed, { range: rthRange })
                : L(withBases && nFlights > 1 ? UI.rthAutoTable : UI.rthAuto, {
                    range: rthRange,
                  })
              : DASH,
          ],
          [L(UI.sTakeoff), rthInfo ? L(UI.takeoffValue, { m: rthInfo.takeoffM }) : DASH],
          [
            L(UI.sHeights),
            L(onlyTarget ? UI.heightsTarget : withBases ? UI.heightsBases : UI.heightsTakeoff),
          ],
        ].map(([k, v]) => (
          <div
            key={k}
            className="rep-kv2 grid grid-cols-1 items-baseline gap-x-4 gap-y-0.5 border-t border-raised py-2.5 text-[13px] leading-[1.45] sm:grid-cols-[180px_minmax(0,1fr)]"
          >
            <dt className="text-slate-300">{k}</dt>
            <dd className="m-0 tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="rep-box m-0 mt-3 flex gap-2.5 rounded-[9px] border border-[#1E2E4A] bg-[#0F1A2E] px-3 py-2.5 text-[12.5px] leading-normal text-slate-200">
        <IconInfo className="mt-0.5 h-4 w-4 flex-none text-blue-300" />
        <span>{t('safety.checklistHint')}</span>
      </p>
    </Card>
  )
}

// Cartão 5 do painel da área: bases e segurança.
import BasesPanel, { ViewshedBox } from '../BasesPanel.jsx'
import { RthLine, SafetyActions, SubSection, WpmlVersionField } from '../Cards.jsx'
import { IconShield } from '../Icons.jsx'
import { buttonClass } from '../ui/Button.jsx'
import { Section } from '../ui/Section.jsx'

/**
 * Cartão 5 do painel: as bases (marcar, tirar, a lista) e as acções de segurança.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   sec: Function,
 *   basesSummary: string,
 *   basesStatus: any,
 *   mode: string,
 *   onStartBase: (...args: any[]) => any,
 *   onRemoveBase: (...args: any[]) => any,
 *   hasBase: boolean,
 *   basesPanel: any,
 *   onShowPreflight: (...args: any[]) => any,
 *   viewshed: any,
 *   safetySummary: string,
 *   boxes: any,
 *   safety: any,
 *   setSafety: (...args: any[]) => any,
 *   rthInfo: any,
 *   wpmlVersion: any,
 *   setWpmlVersion: (...args: any[]) => any,
 * }} props
 */
export default function BasesCard({
  t,
  sec,
  basesSummary,
  basesStatus,
  mode,
  onStartBase,
  onRemoveBase,
  hasBase,
  basesPanel,
  onShowPreflight,
  viewshed,
  safetySummary,
  boxes,
  safety,
  setSafety,
  rthInfo,
  wpmlVersion,
  setWpmlVersion,
}) {
  return (
    <Section
      n={5}
      title={t('cards.bases')}
      summary={basesSummary}
      summaryOpen
      status={basesStatus}
      testId="card-bases"
      {...sec('bases')}
    >
      {(() => {
        // a mesma acção, com o mesmo nome, da barra sobre o mapa: o rótulo
        // curto, e o nome e a dica completos
        const markRemove = (
          <>
            <button
              type="button"
              onClick={onStartBase}
              aria-pressed={mode === 'base'}
              aria-label={t('cp.area.markBase')}
              title={t('cp.area.markBase')}
              className={`${buttonClass('secondary', 'field')} px-2! ${
                mode === 'base' ? 'border-sky-400/40! bg-sky-400/15 text-sky-300' : ''
              }`}
            >
              {t('cp.area.markBaseShort')}
            </button>
            <button
              type="button"
              onClick={onRemoveBase}
              disabled={!hasBase}
              aria-label={t('cp.area.removeBase')}
              title={t('cp.area.removeBase')}
              className={`${buttonClass('secondary', 'field')} px-2!`}
            >
              {t('cp.area.removeBaseShort')}
            </button>
          </>
        )
        const hint =
          mode === 'base' ? (
            <p className="-mt-1 text-xs leading-relaxed text-slate-400">{t('cp.area.baseHint')}</p>
          ) : null
        return basesPanel ? (
          <BasesPanel
            {...basesPanel}
            part="list"
            actions={markRemove}
            actionsNote={hint}
            onShowPreflight={onShowPreflight}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1.5">{markRemove}</div>
            {hint}
          </>
        )
      })()}
      {/* as bacias de visão, sozinhas na gaveta, vieram para a secção */}
      {viewshed && basesPanel?.rows.length > 0 && basesPanel?.hasBlocks && (
        <ViewshedBox {...viewshed} />
      )}
      <SubSection
        icon={<IconShield className="h-[17px] w-[17px] flex-none text-sky-300" />}
        title={t('safety.title')}
        summary={safetySummary}
        open={boxes.isOpen('seguranca')}
        onToggle={() => boxes.toggle('seguranca')}
      >
        <SafetyActions safety={safety} onChange={setSafety} />
        <RthLine info={rthInfo} />
        {/* o namespace WPML do KMZ, por missão como as acções de segurança */}
        {setWpmlVersion && <WpmlVersionField value={wpmlVersion} onChange={setWpmlVersion} />}
      </SubSection>
    </Section>
  )
}

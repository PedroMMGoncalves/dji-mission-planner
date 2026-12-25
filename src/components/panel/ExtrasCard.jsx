// Cartão 6 do painel da área: extras (os GCP e os pontos de inspecção).
import { IconChevronRight, IconRings, IconTarget } from '../Icons.jsx'
import { Section } from '../ui/Section.jsx'

/**
 * Botão dos Extras que abre a gaveta numa das suas partes (os GCP, os pontos
 * de inspecção): o nome, o estado à direita e a seta.
 */
function ExtrasButton({ icon, label, value, expanded, onToggle, testId }) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-expanded={expanded}
      aria-controls="drawer-extras"
      onClick={onToggle}
      className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-lg border px-2.5 text-left text-[13px] font-medium transition-colors ${
        expanded
          ? 'border-[#2C4A68] bg-[#0F2438] text-sky-100'
          : 'border-slate-800 bg-sunken text-slate-100 hover:bg-raised'
      }`}
    >
      {icon}
      <span className="min-w-0 flex-1">{label}</span>
      <span className="text-xs font-normal text-slate-400">{value}</span>
      <IconChevronRight className="h-3.5 w-3.5 flex-none text-slate-400" />
    </button>
  )
}

/**
 * Cartão 6 do painel: os botões que abrem a gaveta dos extras numa das suas partes.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   sec: Function,
 *   extrasSummary: any,
 *   gcpConfig: any,
 *   gcpCount: any,
 *   gcpShown: any,
 *   inspectPoints: any,
 *   d: any,
 *   mode: string,
 * }} props
 */
export default function ExtrasCard({
  t,
  sec,
  extrasSummary,
  gcpConfig,
  gcpCount,
  gcpShown,
  inspectPoints,
  d,
  mode,
}) {
  return (
    <Section
      n={6}
      title={t('cards.extras')}
      summary={extrasSummary}
      summaryOpen
      testId="card-extras"
      {...sec('extras')}
    >
      <div className="flex flex-col gap-1.5">
        {[
          {
            part: 'gcp',
            testId: 'card-more-extras',
            icon: <IconRings className="h-4 w-4 flex-none text-sky-300" />,
            label: t('cards.extras.gcp'),
            value: gcpConfig.enabled ? gcpCount : t('cards.extras.gcpOff'),
          },
          {
            part: 'inspect',
            testId: 'card-more-extras-inspect',
            icon: <IconTarget className="h-4 w-4 flex-none text-orange-300" />,
            label: t('cards.extras.inspect'),
            value: inspectPoints?.length ?? 0,
          },
        ]
          .filter((b) => b.part !== 'gcp' || gcpShown)
          .map(({ part, ...b }) => {
            const m = d.more('extras', part)
            return <ExtrasButton key={part} {...b} expanded={m.expanded} onToggle={m.onToggle} />
          })}
      </div>
      {mode === 'inspect' && (
        <p className="text-xs leading-relaxed text-orange-300">{t('cards.extras.inspecting')}</p>
      )}
    </Section>
  )
}

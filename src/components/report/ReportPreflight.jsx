// Relatório da missão: o preflight.
import { useT } from '../../i18n.jsx'
import { groupPreflight } from '../../mission/preflightGroups.js'
import { IconCheckCircle } from '../Icons.jsx'
import { PreflightGroup, PreflightItem } from '../PreflightBar.jsx'

/**
 * O preflight no relatório, com as peças da lista do cabeçalho (PreflightBar):
 * sem bloqueios a linha verde; os bloqueios, os avisos e as notas, por esta
 * ordem, e os do mesmo código juntos numa tabela (src/mission/preflightGroups.js),
 * com as mesmas frases, os mesmos títulos e as mesmas colunas.
 */
export default function ReportPreflight({ items, counts, baseColors }) {
  const t = useT()
  const sections = groupPreflight(items).filter((x) => x.count > 0)
  return (
    <div className="flex flex-col gap-2.5">
      {counts.block === 0 && (
        <p className="rep-box m-0 flex items-center gap-2.5 rounded-[10px] border border-[#1F5C47] bg-[#0D2A21] px-3 py-2.5 text-[13px] text-emerald-200">
          <IconCheckCircle className="h-[18px] w-[18px] flex-none text-emerald-400" />
          {t(counts.warn > 0 ? 'preflight.readyWarnings' : 'preflight.readyClean')}
        </p>
      )}
      {sections.map((sec) => (
        <section key={sec.level} aria-labelledby={`rep-pf-${sec.level}`}>
          <h3 id={`rep-pf-${sec.level}`} className="m-0 mb-2 flex items-baseline gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400">
              {t(`preflight.section.${sec.level}`)}
            </span>
            <span className="text-xs text-slate-400">{sec.count}</span>
          </h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {sec.entries.map((e, i) =>
              e.kind === 'group' ? (
                <PreflightGroup key={`g-${e.code}`} group={e} baseColors={baseColors} open />
              ) : (
                <PreflightItem
                  key={`${e.item.code}-${i}`}
                  item={e.item}
                  more={e.more}
                  tone={e.level}
                />
              ),
            )}
          </ul>
        </section>
      ))}
    </div>
  )
}

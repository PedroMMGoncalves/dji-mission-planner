// Checklist de campo: o separador de uma fase.
import { IconCheckCircle } from '../Icons.jsx'
import { CritPill } from './shared.jsx'
import { fmt, UI } from './textos.js'

/** O separador de uma fase: número, título, críticos, «N de M itens», a percentagem e a barra. */
export default function FaseTab({ ids, fase, n, c, sel, onSelect, onKeyDown, L }) {
  const pct = c.total ? Math.round((100 * c.feitos) / c.total) : 0
  const pend = c.crit - c.critFeitos
  return (
    <button
      type="button"
      role="tab"
      id={ids.tab}
      aria-selected={sel}
      aria-controls={ids.painel}
      aria-labelledby={ids.titulo}
      aria-describedby={ids.progresso}
      tabIndex={sel ? 0 : -1}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      data-testid={`chk-tab-${fase.id}`}
      className={`flex min-h-[92px] min-w-0 flex-col gap-2.5 rounded-[10px] border px-3.5 pb-3.5 pt-3 text-left text-slate-100 transition-colors ${
        sel ? 'border-[#2C4A68] bg-[#16223A]' : 'border-slate-800 bg-surface hover:bg-raised'
      }`}
    >
      <span className="flex w-full items-center gap-2.5">
        <span
          aria-hidden="true"
          className={`flex h-[26px] w-[26px] flex-none items-center justify-center rounded-full text-[12.5px] font-semibold ${
            sel ? 'bg-sky-400 text-[#06202E]' : 'bg-[#1A2742] text-slate-300'
          }`}
        >
          {n}
        </span>
        <span id={ids.titulo} className="min-w-0 flex-1 truncate text-[15px] font-semibold">
          {L(fase.titulo)}
        </span>
        {pend === 0 ? (
          <span className="inline-flex items-center gap-[5px] whitespace-nowrap text-xs font-medium text-emerald-300">
            <IconCheckCircle className="h-3.5 w-3.5 text-emerald-400" />
            {L(UI.tabCritOk)}
          </span>
        ) : (
          <CritPill small>
            {pend === 1 ? L(UI.tabCritOne) : fmt(L(UI.tabCrit), { n: pend })}
          </CritPill>
        )}
      </span>
      <span
        id={ids.progresso}
        className="flex w-full justify-between text-[12.5px] tabular-nums text-slate-300"
      >
        <span>
          {fmt(L(c.total === 1 ? UI.itemsOfOne : UI.itemsOf), { f: c.feitos, t: c.total })}
        </span>
        <span>{pct} %</span>
      </span>
      <span
        aria-hidden="true"
        className="block h-1.5 w-full overflow-hidden rounded-full bg-slate-800"
      >
        <span
          className={`block h-full rounded-full ${
            c.feitos === c.total ? 'bg-emerald-400' : 'bg-sky-400'
          }`}
          style={{ width: `${pct}%` }}
        />
      </span>
    </button>
  )
}

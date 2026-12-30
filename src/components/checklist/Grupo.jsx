// Checklist de campo: um grupo de itens, que abre e fecha.
import { IconChevronDown } from '../Icons.jsx'
import { chaveItem } from './estado.js'
import { IconCritical, Svg } from './icones.jsx'
import { CritPill } from './shared.jsx'
import { critText, fmt, UI } from './textos.js'

/** Um item: a caixa de 24 px, o texto e a nota, e «Crítico»; alvo de 52 px (com luvas). */
function ItemChecklist({ item, feito, onToggle, L }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={feito}
      onClick={onToggle}
      className="chk-item flex min-h-[52px] w-full items-start gap-3.5 px-4 pb-3 pt-[13px] text-left text-slate-100 transition-colors hover:bg-raised/60 focus-visible:-outline-offset-2"
    >
      <span
        aria-hidden="true"
        className={`chk-box flex h-6 w-6 flex-none items-center justify-center rounded-md border-2 ${
          feito ? 'border-sky-400 bg-sky-400 text-[#06202E]' : 'border-[#5B6E8F] bg-field'
        }`}
      >
        {feito && (
          <Svg className="chk-mark h-4 w-4" strokeWidth={2.6}>
            <path d="M20 6 9 17l-5-5" />
          </Svg>
        )}
      </span>
      <span className="min-w-0 flex-1 pt-0.5">
        <span
          className={`chk-text block text-sm leading-[1.4] ${
            feito ? 'text-slate-300' : 'text-slate-100'
          }`}
        >
          {L(item.texto)}
        </span>
        {item.nota && (
          <span className="chk-note mt-[3px] block text-[12.5px] leading-[1.4] text-slate-400">
            {L(item.nota)}
          </span>
        )}
      </span>
      {item.critico && (
        <span
          className={`chk-crit inline-flex h-6 flex-none items-center gap-[5px] whitespace-nowrap rounded-full border px-[9px] text-xs font-semibold ${
            feito
              ? 'border-slate-700 bg-[#1A2742] text-slate-300'
              : 'border-[#7A2530] bg-[#2B1215] text-red-300'
          }`}
        >
          <IconCritical className="h-3 w-3" />
          {L(UI.critical)}
        </span>
      )}
    </button>
  )
}

/**
 * Um grupo de itens que abre e fecha: o anel do progresso (ou o visto,
 * feito), o título e «N de M itens», «Por voo» e os críticos por fazer.
 * Fechado, os itens ficam no DOM e escondidos (e imprimem-se).
 */
export default function Grupo({ id, grupo, faseId, gi, c, checked, onToggle, aberto, onAbrir, L }) {
  const completo = c.total > 0 && c.feitos === c.total
  const pend = c.crit - c.critFeitos
  const C = 2 * Math.PI * 12
  return (
    <section
      className={`chk-grupo overflow-hidden rounded-[10px] border bg-surface ${
        aberto ? 'border-[#2C4A68]' : 'border-slate-800'
      }`}
    >
      <h3 className="m-0">
        {/* o nome do botão é só o título; o progresso e as etiquetas descrevem-no */}
        <button
          type="button"
          aria-expanded={aberto}
          aria-controls={`${id}-itens`}
          aria-labelledby={`${id}-titulo`}
          aria-describedby={[
            `${id}-resumo`,
            grupo.porVoo && `${id}-voo`,
            pend > 0 && `${id}-criticos`,
          ]
            .filter(Boolean)
            .join(' ')}
          onClick={onAbrir}
          className="chk-grupo-btn flex min-h-[64px] w-full items-center gap-3.5 px-4 py-2.5 text-left text-slate-100"
        >
          {completo ? (
            <svg
              role="img"
              aria-label={L(UI.groupDoneIcon)}
              width="30"
              height="30"
              viewBox="0 0 30 30"
              className="chk-anel flex-none"
            >
              <circle cx="15" cy="15" r="13" fill="#0D2A21" stroke="#34D399" strokeWidth="2" />
              <path
                d="m9.5 15.5 3.6 3.6 7.4-7.6"
                fill="none"
                stroke="#34D399"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              width="30"
              height="30"
              viewBox="0 0 30 30"
              className="chk-anel flex-none"
            >
              <circle cx="15" cy="15" r="12" fill="none" stroke="#1C2740" strokeWidth="3" />
              <circle
                cx="15"
                cy="15"
                r="12"
                fill="none"
                stroke="#38BDF8"
                strokeWidth="3"
                transform="rotate(-90 15 15)"
                strokeDasharray={`${((C * c.feitos) / Math.max(1, c.total)).toFixed(1)} ${C.toFixed(1)}`}
              />
            </svg>
          )}
          <span className="min-w-0 flex-1">
            <span
              id={`${id}-titulo`}
              className="chk-grupo-titulo block text-[14.5px] font-semibold"
            >
              {L(grupo.titulo)}
            </span>
            <span
              id={`${id}-resumo`}
              className={`chk-progresso mt-0.5 block text-[12.5px] tabular-nums ${
                completo ? 'text-emerald-300' : 'text-slate-400'
              }`}
            >
              {fmt(L(c.total === 1 ? UI.itemsOfOne : UI.itemsOf), { f: c.feitos, t: c.total })}
              {completo ? ` · ${L(UI.groupDone)}` : ''}
            </span>
          </span>
          {grupo.porVoo && (
            <span
              id={`${id}-voo`}
              className="chk-por-voo inline-flex h-6 flex-none items-center whitespace-nowrap rounded-full border border-[#1E2E4A] bg-[#10233A] px-[9px] text-xs font-semibold text-blue-300"
            >
              {L(UI.perFlight)}
            </span>
          )}
          {pend > 0 && (
            <span id={`${id}-criticos`} className="flex flex-none">
              <CritPill small>{critText(pend, L)}</CritPill>
            </span>
          )}
          <IconChevronDown
            className={`chk-seta h-[18px] w-[18px] flex-none text-slate-400 transition-transform ${
              aberto ? 'rotate-180' : ''
            }`}
          />
        </button>
      </h3>
      <ul
        id={`${id}-itens`}
        // só pela classe, como as fases (FasesCard): no papel os grupos saem abertos
        className={`chk-itens m-0 list-none border-t border-slate-800 p-0 ${aberto ? 'block' : 'hidden'}`}
      >
        {grupo.itens.map((item) => {
          const k = chaveItem(faseId, gi, item.ii)
          return (
            <li key={k} className="border-t border-raised first:border-t-0">
              <ItemChecklist item={item} feito={!!checked[k]} onToggle={() => onToggle(k)} L={L} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

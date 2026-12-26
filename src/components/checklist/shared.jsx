// Checklist de campo: as classes e a pastilha que mais de uma secção usa.
import { IconCritical } from './icones.jsx'

/* --------------------------- Subcomponentes --------------------------- */

/** Uma secção da página: painel com contorno e cantos de 12 px, como na prancha. */
export const CARTAO = 'chk-bloco rounded-xl border border-slate-800 bg-panel'
export const H2 = 'm-0 text-sm font-semibold text-slate-100'
/** «Voltar …»: uma ligação de acção, na cor das ligações. */
export const VOLTAR =
  'inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-[13.5px] font-medium text-sky-300 transition-colors hover:bg-raised hover:text-sky-200'

/** Pastilha vermelha dos críticos por fazer, com o octógono. */
export function CritPill({ children, small = false }) {
  return (
    <span
      className={`chk-crit-pill inline-flex flex-none items-center gap-1.5 whitespace-nowrap rounded-full border border-[#7A2530] bg-[#2B1215] font-semibold tabular-nums text-red-300 ${
        small ? 'h-6 px-[9px] text-xs' : 'h-7 px-[11px] text-[12.5px]'
      }`}
    >
      <IconCritical className={`text-red-400 ${small ? 'h-3 w-3' : 'h-3.5 w-3.5'}`} />
      {children}
    </span>
  )
}

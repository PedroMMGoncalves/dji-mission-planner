// Checklist de campo: a escolha do voo, na fase «Durante».
import { IconChevronDown } from '../Icons.jsx'
import { fmt, UI } from './textos.js'

/**
 * O voo a que se referem os grupos «Por voo», na fase Durante: uma vista
 * sobre as mesmas caixas (não há caixas por voo gravadas), com os dados do
 * voo escolhido. Um <select> nativo por cima da face do desenho: o teclado,
 * o leitor de ecrã e o seleccionador do tablet são os do sistema.
 */
export default function SeletorVoo({ voos, valor, onChange, info, L }) {
  const v = voos.find((x) => x.label === valor) ?? voos[0]
  return (
    <div className="no-print flex flex-wrap items-center gap-x-3.5 gap-y-2 pb-1 pt-0.5">
      <div className="relative flex h-11 flex-none items-center gap-2 rounded-lg border border-slate-700 bg-field px-3 text-[13.5px] font-semibold tabular-nums text-slate-100 transition-colors focus-within:border-sky-400 hover:border-slate-600">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 flex-none rounded-full"
          style={{ backgroundColor: v?.color ?? '#38BDF8' }}
        />
        <span aria-hidden="true">{fmt(L(UI.flightOption), { v: v?.label ?? '' })}</span>
        <span aria-hidden="true" className="font-normal text-slate-400">
          {fmt(L(UI.flightOf), { n: voos.length })}
        </span>
        <IconChevronDown className="h-[15px] w-[15px] text-slate-400" />
        <select
          data-testid="chk-flight-select"
          aria-label={L(UI.flightPick)}
          value={v?.label ?? ''}
          onChange={(e) => onChange(e.target.value)}
          // por cima da borda: o alvo tem os 44 px da caixa
          className="absolute -inset-px h-[calc(100%+2px)] w-[calc(100%+2px)] cursor-pointer appearance-none opacity-0"
        >
          {voos.map((x) => (
            <option key={x.label} value={x.label}>
              {fmt(L(UI.flightOption), { v: x.label })}
            </option>
          ))}
        </select>
      </div>
      <p className="m-0 min-w-[240px] flex-1 text-[12.5px] leading-[1.45] text-slate-300">
        {L(UI.perFlightNote)}
        {info && (
          <span data-testid="chk-flight-info" className="mt-1 block text-slate-400">
            {info}
          </span>
        )}
      </p>
    </div>
  )
}

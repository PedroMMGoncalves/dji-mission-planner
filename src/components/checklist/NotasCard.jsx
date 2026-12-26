// Checklist de campo: as notas de missão.
import { CAMPOS_NOTAS } from './campos.js'
import { CARTAO, H2 } from './shared.jsx'
import { UI } from './textos.js'

function CaixaNota({ label, value, onChange }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs text-slate-400">
      {label}
      <textarea
        rows={4}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="chk-fill chk-nota h-28 w-full resize-y rounded-lg border border-slate-700 bg-field px-3 py-2.5 text-[13.5px] leading-normal text-slate-100 placeholder:text-slate-400 focus:border-sky-400 focus:outline-hidden"
      />
    </label>
  )
}

/**
 * As notas de missão, uma caixa por assunto.
 * @param {{
 *   prefixo: string,
 *   L: (v: any) => string,
 *   notas: any,
 *   setNota: (...args: any[]) => any,
 * }} props
 */
export default function NotasCard({ prefixo, L, notas, setNota }) {
  return (
    <section
      aria-labelledby={`${prefixo}-notas`}
      className={`chk-notas-bloco ${CARTAO} px-5 pb-5 pt-3.5`}
    >
      <h2 id={`${prefixo}-notas`} className={`${H2} mb-3`}>
        {L(UI.notesSection)}
      </h2>
      <div className="chk-notas grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {CAMPOS_NOTAS.map((c) => (
          <CaixaNota
            key={c.key}
            label={L(c.label)}
            value={notas[c.key] ?? ''}
            onChange={(v) => setNota(c.key, v)}
          />
        ))}
      </div>
    </section>
  )
}

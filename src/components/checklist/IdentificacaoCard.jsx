// Checklist de campo: a identificação da missão.
import { IconCheckCircle } from '../Icons.jsx'
import { CAMPOS_MISSAO } from './campos.js'
import { CARTAO, H2 } from './shared.jsx'
import { UI } from './textos.js'

/** Campo da identificação da missão: o rótulo por cima e a caixa de 44 px. */
function CampoTexto({ campo, label, value, onChange, placeholder, type = 'text' }) {
  return (
    <label data-campo={campo} className="flex min-w-0 flex-col gap-1.5 text-xs text-slate-400">
      {label}
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="chk-fill h-11 w-full min-w-0 rounded-lg border border-slate-700 bg-field px-3 text-sm font-medium tabular-nums text-slate-100 scheme-dark placeholder:text-slate-400 focus:border-sky-400 focus:outline-hidden"
      />
    </label>
  )
}

/**
 * Os campos da missão (operador, missão, local, plataforma e data).
 * @param {{
 *   prefixo: string,
 *   L: (v: any) => string,
 *   missao: any,
 *   setCampoMissao: (...args: any[]) => any,
 * }} props
 */
export default function IdentificacaoCard({ prefixo, L, missao, setCampoMissao }) {
  return (
    <section aria-labelledby={`${prefixo}-missao`} className={`${CARTAO} px-5 pb-[18px] pt-4`}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 id={`${prefixo}-missao`} className={H2}>
          {L(UI.missionSection)}
        </h2>
        <span className="flex-1" />
        <span className="no-print flex items-center gap-1.5 text-[12.5px] text-slate-400">
          <IconCheckCircle className="h-[15px] w-[15px] text-emerald-400" />
          {L(UI.autosave)}
        </span>
      </div>
      <div className="chk-campos grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {CAMPOS_MISSAO.map((c) => (
          <CampoTexto
            key={c.key}
            campo={c.key}
            label={L(c.label)}
            type={c.type}
            placeholder={L(c.placeholder)}
            value={missao[c.key] ?? ''}
            onChange={(v) => setCampoMissao(c.key, v)}
          />
        ))}
      </div>
    </section>
  )
}

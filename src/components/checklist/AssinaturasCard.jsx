// Checklist de campo: as assinaturas da folha impressa.
import { ASSINATURAS } from './campos.js'
import { CARTAO, H2 } from './shared.jsx'
import { UI } from './textos.js'

/**
 * As linhas para assinar na folha impressa.
 * @param {{
 *   prefixo: string,
 *   L: (v: any) => string,
 * }} props
 */
export default function AssinaturasCard({ prefixo, L }) {
  return (
    <section
      aria-labelledby={`${prefixo}-assinaturas`}
      className={`chk-assinaturas ${CARTAO} px-5 pb-[18px] pt-3.5`}
    >
      <div className="flex items-baseline gap-2.5">
        <h2 id={`${prefixo}-assinaturas`} className={H2}>
          {L(UI.signatures)}
        </h2>
        <span className="no-print text-[12.5px] text-slate-400">{L(UI.signaturesHint)}</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-8">
        {ASSINATURAS.map((papel) => (
          <div key={papel.pt}>
            <div className="chk-linha h-10 border-b border-[#3A4A66]" />
            <p className="m-0 mt-1.5 text-[12.5px] text-slate-300">{L(papel)}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

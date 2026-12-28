// Checklist de campo: a tabela de registo (voos ou GCPs).
import { UI } from './textos.js'

/** Uma tabela de registo (voos ou GCPs): uma caixa de texto por célula, de 44 px. */
export default function Tabela({
  label,
  cols,
  linhas,
  onCell,
  onEnter = undefined,
  onLeave = undefined,
  largura,
  nomeCelula,
  separador = null,
  plano = null,
  corDe = null,
  // uma nota por baixo da primeira coluna de uma linha: {text, title} ou null
  notaDe = null,
  // impressa em branco: o que vem do plano fica escrito
  emBranco = false,
  L,
}) {
  return (
    <div className="chk-moldura overflow-x-auto rounded-[10px] border border-slate-800">
      <table
        aria-label={label}
        className="chk-tabela w-full min-w-[1100px] border-collapse text-left"
      >
        <thead>
          <tr className="bg-sunken text-xs">
            {cols.map((c, i) => (
              <th
                key={c.key}
                scope="col"
                className={`px-3 py-3 font-normal ${largura[c.key] ?? ''} ${
                  i === 0
                    ? ''
                    : c.key === separador
                      ? 'border-l border-[#2C4A68]'
                      : 'border-l border-raised'
                } ${plano && !plano.has(c.key) ? 'text-slate-200' : 'text-slate-400'}`}
              >
                {c.key === 'n' && plano ? L(UI.flightCol) : L(c.label)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha, li) => (
            <tr key={linha._id} className="border-t border-raised">
              {cols.map((c, i) => {
                const cor = c.key === 'n' && corDe ? corDe(linha) : null
                const nota = c.key === 'n' && notaDe ? notaDe(linha) : null
                return (
                  <td
                    key={c.key}
                    className={`p-0 ${
                      i === 0
                        ? ''
                        : c.key === separador
                          ? 'border-l border-[#2C4A68]'
                          : 'border-l border-raised'
                    }`}
                  >
                    <span className="flex h-11 items-center">
                      {cor && (
                        <span
                          aria-hidden="true"
                          className="chk-cor ml-3 h-2.5 w-2.5 flex-none rounded-full"
                          style={{ backgroundColor: cor }}
                        />
                      )}
                      <input
                        value={linha[c.key] ?? ''}
                        placeholder={c.key === 'n' ? String(li + 1) : undefined}
                        aria-label={nomeCelula(L(c.label), linha, li)}
                        aria-describedby={nota ? `${linha._id}-nota` : undefined}
                        onChange={(e) => onCell(li, c.key, e.target.value)}
                        onFocus={onEnter && (() => onEnter(linha))}
                        onBlur={onLeave && (() => onLeave(li, c.key))}
                        className={`${emBranco && linha[c.key] ? '' : 'chk-fill'} h-11 w-full min-w-0 bg-transparent text-[13.5px] tabular-nums placeholder:text-slate-500 focus:bg-raised focus:shadow-[inset_0_0_0_2px_#38BDF8] focus:outline-hidden ${
                          cor ? 'pl-2 pr-3' : 'px-3'
                        } ${
                          c.key === 'n'
                            ? 'font-semibold text-slate-100'
                            : plano?.has(c.key)
                              ? 'text-slate-200'
                              : 'font-medium text-slate-100'
                        }`}
                      />
                    </span>
                    {nota && (
                      <span
                        id={`${linha._id}-nota`}
                        title={nota.title}
                        data-testid="row-plan-note"
                        className="-mt-1.5 block px-3 pb-1.5 text-[11px] leading-tight text-amber-200"
                      >
                        {nota.text}
                      </span>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
          {linhas.length === 0 && (
            <tr>
              <td colSpan={cols.length} className="px-3 py-3 text-center text-xs text-slate-400">
                {L(UI.emptyRows)}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

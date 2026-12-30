import { useId, useState } from 'react'
import { useT } from '../../i18n.jsx'

/**
 * «?» (#164): a explicação fixa de um campo ou de um título, atrás de um
 * botão. O texto abre por baixo, no próprio painel, e não numa dica do rato:
 * serve o teclado, o toque e o leitor de ecrã. O que muda com a missão (um
 * valor calculado, um estado, um aviso) e o que é de segurança não vem para
 * aqui: fica à vista.
 *
 *   <Help about={t('cp.flight.stops')} text={t('cp.flight.stopsHintAll')}>
 *     <GroupLabel>{t('cp.flight.stops')}</GroupLabel>
 *   </Help>
 *
 * Os campos, os interruptores e os controlos segmentados levam a explicação
 * em `help` (ui/Field, ui/Switch, ui/Segmented), que a põe também na
 * descrição do controlo (aria-describedby, que lê o texto mesmo fechado).
 * Sem `text`, só o conteúdo.
 */

/** Onde fica o botão (classes inteiras, para o Tailwind as encontrar). */
const PLACE = {
  center: 'h-10 items-center -my-1.5 -mr-2.5',
  end: 'h-10 items-center -mr-2.5',
  // acaba onde começa a caixa do campo
  top: 'h-[34px] items-start pt-[9px] absolute -right-2.5 -top-3',
}

/**
 * `children` à esquerda, o «?» à direita e o texto por baixo. `about` é o
 * nome do que se explica (o do botão: «Explicação: Altura»); `align` põe o
 * botão ao centro da linha, ao fundo (à altura da caixa de um campo) ou em
 * cima, na linha do rótulo, sem tirar largura a uma lista de texto comprido; `id`
 * é o do texto, para o aria-describedby de um controlo de fora; `after` fica na linha, à
 * direita do botão (o campo de um título).
 * @param {{about: any, text?: any, id?: string, align?: 'center'|'end'|'top',
 *   className?: string, testId?: string, after?: any, children?: any}} props
 */
export function Help({
  about,
  text = null,
  id: idProp,
  align = 'center',
  className = '',
  testId,
  after = null,
  children = null,
}) {
  const t = useT()
  const auto = useId()
  const id = idProp ?? `${auto}-help`
  const [open, setOpen] = useState(false)
  if (text == null || text === false) return children
  return (
    <div
      className={`flex min-w-0 flex-col gap-1.5 ${align === 'top' ? 'pt-1.5' : ''} ${className}`}
    >
      <div
        className={`relative flex min-w-0 gap-1.5 ${align === 'end' ? 'items-end' : 'items-center'}`}
      >
        <div className="min-w-0 flex-1">{children}</div>
        {/* o círculo tem 22 px e o alvo 44 × 40 (no campo, com luvas): as margens
            negativas estendem-no 6 px para cada lado, metade do espaço entre os
            controlos, para não ficar por cima do alvo do vizinho */}
        <button
          type="button"
          data-testid={testId}
          aria-expanded={open}
          aria-controls={id}
          aria-label={t('ui.explain', { about })}
          onClick={() => setOpen((v) => !v)}
          className={`group flex w-11 flex-none justify-center rounded-lg ${PLACE[align]}`}
        >
          <span
            aria-hidden="true"
            className={`flex h-[22px] w-[22px] items-center justify-center rounded-full border text-[12.5px] font-semibold leading-none transition-colors ${
              open
                ? 'border-sky-400 bg-sky-400 text-[#06202E]'
                : 'border-slate-600 text-slate-300 group-hover:border-sky-400 group-hover:text-sky-200'
            }`}
          >
            ?
          </span>
        </button>
        {after}
      </div>
      <div
        id={id}
        hidden={!open}
        className="rounded-lg border border-slate-800 bg-sunken px-3 py-2 text-xs leading-relaxed text-slate-300 [&_p+p]:mt-1.5"
      >
        {text}
      </div>
    </div>
  )
}

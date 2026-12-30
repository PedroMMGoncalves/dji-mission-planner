import { unitParts } from '../../i18n/format.js'

/**
 * Uma frase em que nenhum número fica numa linha e a sua unidade na seguinte. O texto é o
 * mesmo, sem espaços especiais: lê-se, copia-se e compara-se como estava. O que não é texto
 * passa como vem.
 * @param {{children?: any}} props
 */
export function Units({ children = null }) {
  if (typeof children !== 'string') return children
  return unitParts(children).map((part, i) =>
    i % 2 ? (
      <span key={i} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  )
}

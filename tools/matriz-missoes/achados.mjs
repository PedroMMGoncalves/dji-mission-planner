/**
 * Um achado: [gravidade, classe, pormenor, medida]. A classe é estável e é o
 * que se conta; o pormenor é para ler; a medida (opcional) traz os números de
 * que as regras de aceites.mjs precisam.
 *
 *   ERRO    o motor falhou uma garantia: a verificação falha
 *   ACEITE  um ERRO conhecido e aceite (aceites.mjs)
 *   AVISO   a missão é possível, com um limite que o operador tem de saber
 *   RECUSA  a aplicação não deixa planear ou exportar esta combinação
 */
export const GRAVIDADES = ['ERRO', 'ACEITE', 'AVISO', 'RECUSA']

export const erro = (classe, pormenor = '', medida = undefined) => [
  'ERRO',
  classe,
  pormenor,
  ...(medida ? [medida] : []),
]
export const aviso = (classe, pormenor = '') => ['AVISO', classe, pormenor]
export const recusa = (classe, pormenor = '') => ['RECUSA', classe, pormenor]

/** ERRO se `grave`, senão AVISO. */
export const erroSe = (grave, classe, pormenor) => (grave ? erro : aviso)(classe, pormenor)

/** O resultado de uma combinação que a aplicação recusa. */
export const recusada = (classe, pormenor) => ({ achados: [recusa(classe, pormenor)], voos: 0 })

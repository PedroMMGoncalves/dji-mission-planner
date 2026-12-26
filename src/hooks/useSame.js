/**
 * O mesmo objecto enquanto o conteúdo for o mesmo, para o que dele depende não se
 * refazer: as opções de cada etapa da missão de área (areaPipeline/options.js)
 * calculam-se de novo a cada parâmetro, e só as que mudam refazem a sua etapa. Só
 * para objectos de dados simples (números, textos, booleanos, null e listas).
 */
import { useMemo } from 'react'

/** Os números que o JSON não guarda (NaN, os infinitos e o zero negativo) vão por extenso. */
const ODD = /^#(NaN|-?Infinity|-0)$/
const pack = (_, v) =>
  typeof v !== 'number' || (Number.isFinite(v) && !Object.is(v, -0))
    ? v
    : `#${Object.is(v, -0) ? '-0' : v}`
const unpack = (_, v) => (typeof v === 'string' && ODD.test(v) ? Number(v.slice(1)) : v)

/**
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function useSame(value) {
  const text = JSON.stringify(value, pack)
  return useMemo(() => JSON.parse(text, unpack), [text])
}

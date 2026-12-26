// Relatório da missão: os números, a data e as listas por extenso.

/* ---------------------------- Formatação ---------------------------- */

export const fin = (v) => Number.isFinite(v)
export const DASH = '—'
export const fmt = (v, d, unit) => (fin(v) ? `${v.toFixed(d)}${unit ? ` ${unit}` : ''}` : DASH)
export const fmtInt = (v) => (fin(v) ? String(Math.round(v)) : DASH)
export const fmtKm = (m) => (fin(m) ? (m / 1000).toFixed(2) : DASH)
// minutos inteiros, como nas fichas das bases (BaseFieldSheets)
export const minutes = (s) => (fin(s) ? Math.round(s / 60) : null)
// os minutos do bloco, sem a deslocação, como na antiga tabela dos blocos
export const fmtMin = (s) => (fin(s) ? (s / 60).toFixed(0) : DASH)
export const sum = (list, f) => list.reduce((a, x) => a + (fin(f(x)) ? f(x) : 0), 0)

/** A data por extenso; em português o mês com maiúscula (grafia anterior a 1990). */
export function longDate(date, lang) {
  const s = date.toLocaleDateString(lang === 'pt' ? 'pt-PT' : 'en-GB', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
  return lang === 'pt' ? s.replace(/ de (\p{Ll})/u, (_, c) => ` de ${c.toUpperCase()}`) : s
}

/** A primeira letra em minúscula (uma acção a meio da frase: «…, depois regressar»). */
export const lowerFirst = (x) => x.charAt(0).toLowerCase() + x.slice(1)

/** «a, b e c»: a lista com «e» (ou «and») antes do último. */
export function joinAnd(items, and) {
  if (items.length < 2) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')}${and}${items[items.length - 1]}`
}

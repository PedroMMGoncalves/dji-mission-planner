// Checklist de campo: as linhas dos registos, as chaves dos itens e o que abre à entrada.
import { COLS_VOO } from './campos.js'

let seq = 0
export const uid = () => `r${Date.now().toString(36)}${(seq++).toString(36)}`

export const linhaVazia = (cols) =>
  cols.reduce((acc, c) => ({ ...acc, [c.key]: '' }), { _id: uid() })
/**
 * Uma linha do registo de voos a partir de uma que outro separador gravou
 * (todas as colunas e um _id novo), como as que se lêem ao abrir.
 */
export const linhaDeVoo = (l) => ({ ...linhaVazia(COLS_VOO), ...l, _id: uid() })

export const chaveItem = (faseId, gi, ii) => `${faseId}.${gi}.${ii}`

export const hoje = () => new Date().toISOString().slice(0, 10)

/**
 * A fase que abre: a primeira com críticos por fazer, senão a primeira com
 * itens por fazer, senão a última — como no desenho, o pré-campo feito
 * (menos o que não se aplica) passa ao «Durante».
 */
export function faseInicial(fases, checked, applies) {
  const pend = fases.map((f) => {
    let crit = 0
    let todos = 0
    f.grupos.forEach((g, gi) => {
      if (!applies(g)) return
      g.itens.forEach((item) => {
        if (checked[chaveItem(f.id, gi, item.ii)]) return
        todos += 1
        if (item.critico) crit += 1
      })
    })
    return { id: f.id, crit, todos }
  })
  return (pend.find((p) => p.crit > 0) ?? pend.find((p) => p.todos > 0) ?? pend[pend.length - 1]).id
}

/** Os grupos abertos à entrada: os que têm itens por fazer (os feitos fecham). */
export function gruposAbertos(fases, checked) {
  const out = {}
  for (const f of fases)
    f.grupos.forEach((g, gi) => {
      out[`${f.id}.${gi}`] = g.itens.some(({ ii }) => !checked[chaveItem(f.id, gi, ii)])
    })
  return out
}

/** O voo a seguir: o primeiro do plano por fazer (`feitos`: matchFlightLog); feitos todos, o último. */
export function proximoVoo(plano, feitos) {
  if (plano.length === 0) return null
  return (plano.find((v) => !feitos.has(v.label)) ?? plano[plano.length - 1]).label
}

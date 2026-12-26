/**
 * Junta os resultados: contagens por modo e por classe de achado, o texto do
 * relatório e a comparação com o esperado. Só conta combinações: uma classe que
 * aparece em três voos da mesma combinação conta uma vez.
 */
import { GRAVIDADES } from './achados.mjs'
import { idDe, peso } from './combinacoes.mjs'

/** O maior valor em metros do pormenor (o primeiro de cada achado), para o pior caso. */
const metrosDe = (pormenor) => Number(/(-?[\d.]+) m\b/.exec(pormenor)?.[1] ?? NaN)

/** Uma combinação conta pela gravidade pior que tem. */
function estadoDe(achados) {
  const g = new Set(achados.map((a) => a[0]))
  if (g.has('ERRO')) return 'erros'
  if (g.has('RECUSA')) return 'recusas'
  if (g.has('AVISO')) return 'avisos'
  return g.has('ACEITE') ? 'aceites' : 'limpas'
}

/**
 * @param {any[]} casos
 * @param {any[]} resultados pela mesma ordem
 */
export function agrupar(casos, resultados) {
  const porModo = {}
  const classes = new Map()
  casos.forEach((c, i) => {
    const r = resultados[i]
    const m = (porModo[c.kind] ??= {
      n: 0,
      limpas: 0,
      aceites: 0,
      avisos: 0,
      recusas: 0,
      erros: 0,
      voos: 0,
      kmz: 0,
      validados: 0,
      ms: 0,
    })
    m.n++
    m[estadoDe(r.achados)]++
    m.voos += r.voos
    m.kmz += r.kmz
    m.validados += r.validados
    m.ms += r.ms
    const porClasse = Map.groupBy(r.achados, ([g, classe]) => `${g} ${c.kind} ${classe}`)
    for (const [chave, achados] of porClasse) {
      if (!classes.has(chave)) classes.set(chave, { n: 0, ids: [], simples: null, pior: null })
      const e = classes.get(chave)
      e.n++
      e.ids.push(idDe(c))
      if (!e.simples || peso(c) < e.simples.peso) {
        e.simples = { peso: peso(c), id: idDe(c), pormenor: achados[0][2] }
      }
      const valores = achados.map((a) => metrosDe(a[2])).filter(Number.isFinite)
      const valor = Math.max(...valores)
      if (valores.length && !(valor <= e.pior?.valor)) e.pior = { valor, id: idDe(c) }
    }
  })
  return { porModo, classes }
}

const daGravidade = (classes, g) =>
  [...classes].filter(([k]) => k.startsWith(`${g} `)).sort((a, b) => b[1].n - a[1].n)

/** O relatório, em linhas de texto. */
export function escrever({ porModo, classes }) {
  const out = ['', '=== por modo (combinações; ms: média por combinação)']
  for (const [modo, m] of Object.entries(porModo)) {
    const { ms, ...contagens } = m
    const texto = Object.entries({ ...contagens, ms: Math.round(ms / m.n) })
    out.push(`${modo.padEnd(10)} ${texto.map(([k, v]) => `${k} ${v}`).join(', ')}`)
  }
  out.push('', '=== achados (n.º de combinações; o caso mais simples; o maior valor)')
  for (const g of GRAVIDADES) {
    for (const [chave, e] of daGravidade(classes, g)) {
      out.push(`${chave} — ${e.n}`, `    ${e.simples.id}`)
      if (e.simples.pormenor) out.push(...e.simples.pormenor.split('\n').map((l) => `    ${l}`))
      if (e.pior) out.push(`    [maior: ${e.pior.valor} m em ${e.pior.id}]`)
    }
  }
  return out
}

/** O que se guarda no esperado.json: contagens, por ordem alfabética das classes. */
export function resumo({ porModo, classes }) {
  const modos = Object.entries(porModo).map(([modo, m]) => {
    const { ms: _ms, validados: _validados, ...contagens } = m
    return [modo, contagens]
  })
  const chaves = [...classes.keys()].sort()
  return {
    modos: Object.fromEntries(modos),
    achados: Object.fromEntries(chaves.map((k) => [k, classes.get(k).n])),
  }
}

/** As chaves dos ERROS: com um só, a verificação falha. */
export const erros = ({ classes }) => daGravidade(classes, 'ERRO').map(([k]) => k)

/** As diferenças entre o esperado e o obtido, em linhas de texto; vazio se são iguais. */
export function diferencas(esperado, grupos) {
  const obtido = resumo(grupos)
  const out = []
  const comparar = (titulo, antes = {}, agora = {}, exemplos = (_k) => []) => {
    const chaves = [...new Set([...Object.keys(antes), ...Object.keys(agora)])]
    for (const k of chaves.filter((x) => (antes[x] ?? 0) !== (agora[x] ?? 0))) {
      const [a, b] = [antes[k] ?? 0, agora[k] ?? 0]
      out.push(`${titulo}${k}: ${a} -> ${b} (${b > a ? '+' : ''}${b - a})`)
      out.push(...exemplos(k).map((id) => `    ${id}`))
    }
  }
  for (const modo of new Set([...Object.keys(esperado.modos), ...Object.keys(obtido.modos)])) {
    comparar(`${modo} / `, esperado.modos[modo], obtido.modos[modo])
  }
  comparar('', esperado.achados, obtido.achados, (k) => {
    const ids = grupos.classes.get(k)?.ids ?? []
    return ids.length > 5 ? [...ids.slice(0, 5), `(e mais ${ids.length - 5})`] : ids
  })
  return out
}

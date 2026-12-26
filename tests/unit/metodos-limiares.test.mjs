/**
 * A tabela de limiares do METODOS contra o código (#223). A tabela (secção
 * 15.1) é escrita à mão: aqui lê-se e compara-se com os módulos de
 * src/mission/limits/, nos dois sentidos.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, test } from 'vitest'

const raiz = new URL('../../', import.meta.url)
const ler = (caminho) => readFileSync(new URL(caminho, raiz), 'utf8').replace(/\r\n/g, '\n')
const PASTA = 'src/mission/limits/'

/** Um número escrito à portuguesa: «10 000», «0,5», «−90», «1e-8». */
const FORMATO = /^[-−]?(\d+|\d{1,3}( \d{3})+)(,\d+)?(e-?\d+)?$/
function numero(texto) {
  const s = texto.trim()
  if (!FORMATO.test(s)) throw new Error(`não é um número: «${texto}»`)
  return Number(s.replace(/ /g, '').replace('−', '-').replace(',', '.'))
}

/** O valor de uma célula: um número, um intervalo «a a b» ou uma lista «a / b / c». */
function valor(texto) {
  if (texto.startsWith('≈')) {
    const s = texto.slice(1).trim()
    return { aprox: numero(s), casas: (s.split(',')[1] ?? '').length }
  }
  if (texto.includes(' a ')) return texto.split(' a ').map(numero)
  if (texto.includes(' / ')) return texto.split(' / ').map(numero)
  return numero(texto)
}

/** As secções «15.1» e «15.2», cada uma até à seguinte. */
function seccao(doc, titulo, fim) {
  const i = doc.indexOf(titulo)
  const j = doc.indexOf(fim, i)
  if (i < 0 || j < 0) throw new Error(`falta «${titulo}» ou «${fim}» no METODOS`)
  return doc.slice(i, j)
}

const metodos = ler('docs/METODOS.md')
const limiares = seccao(metodos, '\n### 15.1 ', '\n### 15.2 ')
const regras = seccao(metodos, '\n### 15.2 ', '\n## 16. ')

/** Linhas da tabela, por módulo: nome -> { valor, unidade, grandeza }. */
const tabelas = new Map()
/** Nomes escritos mais de uma vez. */
const repetidos = []
for (const parte of limiares.split('\n#### ').slice(1)) {
  const modulo = /^`limits\/(\w+\.js)`/.exec(parte)?.[1]
  if (!modulo) throw new Error(`título sem módulo: «${parte.split('\n')[0]}»`)
  const linhas = new Map()
  const [, , ...corpo] = parte.split('\n').filter((l) => l.startsWith('|'))
  for (const linha of corpo) {
    const [nome, v, unidade, grandeza] = linha
      .slice(1, -1)
      .split('|')
      .map((c) => c.trim())
    const chave = nome.replace(/^`|`$/g, '')
    if (linhas.has(chave)) repetidos.push(chave)
    linhas.set(chave, { valor: v, unidade, grandeza })
  }
  tabelas.set(modulo, linhas)
}

const ficheiros = readdirSync(new URL(PASTA, raiz)).filter((f) => f.endsWith('.js'))
const noCodigo = new Map()
for (const f of ficheiros) {
  const fonte = ler(PASTA + f)
  const entradas = new Map()
  for (const [nome, v] of Object.entries(
    await import(`../../src/mission/limits/${f.slice(0, -3)}.js`),
  )) {
    // a unidade é a que está entre parênteses rectos no comentário da constante
    const at = fonte.search(new RegExp(`^export const ${nome}\\b`, 'm'))
    const unidade = /\[([^\]]+)\]/.exec(fonte.slice(fonte.lastIndexOf('/**', at), at))?.[1]
    const intervalo = (x) => (typeof x?.min === 'number' ? [x.min, x.max] : x)
    const simples = intervalo(v)
    if (typeof simples === 'number' || Array.isArray(simples))
      entradas.set(nome, { valor: simples, unidade })
    // um conjunto de limites tem uma linha por campo, cada um com a sua unidade
    else
      for (const [campo, x] of Object.entries(v))
        entradas.set(`${nome}.${campo}`, {
          valor: intervalo(x),
          unidade: unidade === 'conforme o campo' ? null : unidade,
        })
  }
  noCodigo.set(f, entradas)
}

describe('METODOS, secção 15', () => {
  test('uma tabela por módulo, sem linhas repetidas', () => {
    expect([...tabelas.keys()].sort()).toEqual([...ficheiros].sort())
    expect(repetidos).toEqual([])
  })

  test.each(ficheiros)('limits/%s: as mesmas constantes, com os mesmos valores', (f) => {
    const doc = tabelas.get(f) ?? new Map()
    const codigo = noCodigo.get(f)
    expect(codigo.size).toBeGreaterThan(0)
    const erros = []
    for (const nome of codigo.keys()) if (!doc.has(nome)) erros.push(`${nome}: falta no METODOS`)
    for (const [nome, linha] of doc) {
      const c = codigo.get(nome)
      if (!c) {
        erros.push(`${nome}: não existe no código`)
        continue
      }
      const lido = valor(linha.valor)
      const igual =
        typeof lido === 'object' && 'aprox' in lido
          ? typeof c.valor === 'number' &&
            c.valor.toFixed(lido.casas) === lido.aprox.toFixed(lido.casas)
          : JSON.stringify(lido) === JSON.stringify(c.valor)
      if (!igual) erros.push(`${nome}: METODOS ${linha.valor}, código ${JSON.stringify(c.valor)}`)
      if (c.unidade === undefined) erros.push(`${nome}: sem [unidade] no comentário do código`)
      else if (c.unidade === null ? !linha.unidade : linha.unidade !== c.unidade)
        erros.push(`${nome}: unidade ${linha.unidade} no METODOS, ${c.unidade} no código`)
      if (!linha.grandeza) erros.push(`${nome}: sem grandeza`)
    }
    expect(erros).toEqual([])
  })

  test('as constantes citadas nas regras existem', () => {
    const nomes = new Set([...noCodigo.values()].flatMap((m) => [...m.keys()]))
    const citadas = [...regras.matchAll(/`([A-Z][A-Z0-9]*_\w+(?:\.\w+)?)`/g)].map((m) => m[1])
    expect(citadas.length).toBeGreaterThan(20)
    expect(citadas.filter((n) => !nomes.has(n))).toEqual([])
  })
})

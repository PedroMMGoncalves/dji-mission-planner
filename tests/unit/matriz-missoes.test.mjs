/**
 * A matriz de missões (tools/matriz-missoes) corre à parte (`npm run
 * matriz:check`), porque leva mais de um minuto. Aqui ficam as garantias da
 * própria ferramenta: o subconjunto cobre o que diz que cobre, o esperado.json
 * é o deste subconjunto, e as verificações apanham o que têm de apanhar.
 */
import { readFile } from 'node:fs/promises'
import { describe, expect, test } from 'vitest'
import { ACEITES, aceitar } from '../../tools/matriz-missoes/aceites.mjs'
import { erro } from '../../tools/matriz-missoes/achados.mjs'
import { idDe, todasAsCombinacoes } from '../../tools/matriz-missoes/combinacoes.mjs'
import { lonLat } from '../../tools/matriz-missoes/formas.mjs'
import { agrupar, diferencas, erros, resumo } from '../../tools/matriz-missoes/relatorio.mjs'
import { FRAGEIS, subconjuntoCurto } from '../../tools/matriz-missoes/subconjunto.mjs'
import { VERIFICACOES_BLOCOS } from '../../tools/matriz-missoes/verificacoes-blocos.mjs'
import { criarVoo, verificarVoo } from '../../tools/matriz-missoes/verificacoes-voo.mjs'

const todas = todasAsCombinacoes()
const curta = subconjuntoCurto(todas)
const contar = (casos) => {
  const n = {}
  for (const c of casos) n[c.kind] = (n[c.kind] ?? 0) + 1
  return n
}

describe('matriz de missões: as combinações', () => {
  test('cada combinação tem o seu identificador', () => {
    expect(new Set(todas.map(idDe)).size).toBe(todas.length)
  })

  test('o subconjunto tem cada valor de cada modo, e os casos fixos', () => {
    const valores = (casos) =>
      new Set(casos.flatMap((c) => Object.entries(c).map(([k, v]) => `${c.kind} ${k}=${v}`)))
    expect([...valores(todas)].filter((v) => !valores(curta).has(v))).toEqual([])
    expect(FRAGEIS.filter((id) => !curta.some((c) => idDe(c) === id))).toEqual([])
  })

  test('na área e no magnetómetro, cada equipamento voa cada divisão e cada divisão cada forma', () => {
    const pares = (casos) =>
      new Set(
        casos
          .filter((c) => c.split && c.shape)
          .flatMap((c) => [
            `${c.kind} ${c.a} ${c.p} ${c.m} ${c.split}`,
            `${c.kind} ${c.split} ${c.shape}`,
          ]),
      )
    expect(pares(curta)).toEqual(pares(todas))
  })
})

describe('matriz de missões: o esperado', () => {
  test('é o deste subconjunto e não guarda erros', async () => {
    const url = new URL('../../docs/validacao/matriz-missoes/esperado.json', import.meta.url)
    const esperado = JSON.parse(await readFile(url, 'utf8'))
    const n = Object.fromEntries(Object.entries(esperado.modos).map(([k, m]) => [k, m.n]))
    expect(n).toEqual(contar(curta))
    expect(Object.keys(esperado.achados).filter((k) => k.startsWith('ERRO'))).toEqual([])
  })

  test('uma classe nova aparece nas diferenças, com a combinação', () => {
    const casos = curta.slice(0, 2)
    const resultado = (achados) => ({ achados, voos: 1, kmz: 1, validados: 1, ms: 1 })
    const antes = agrupar(casos, [resultado([]), resultado([])])
    const depois = agrupar(casos, [resultado([]), resultado([erro('area-por-cobrir', '9 m')])])
    expect(diferencas(resumo(antes), antes)).toEqual([])
    expect(erros(depois)).toEqual(['ERRO area area-por-cobrir'])
    expect(diferencas(resumo(antes), depois)).toEqual([
      'area / limpas: 2 -> 1 (-1)',
      'area / erros: 0 -> 1 (+1)',
      'ERRO area area-por-cobrir: 0 -> 1 (+1)',
      `    ${idDe(casos[1])}`,
    ])
  })
})

describe('matriz de missões: o que se aceita', () => {
  const c = todas.find((x) => ACEITES[0].combinacoes(x))
  const falta = (falhas, piorM) =>
    erro('area-por-cobrir', '', { falhas, piorM, espacamentoM: 24.6 })

  test('o bordo da tira com a P1 é aceite até ao tamanho conhecido', () => {
    expect(aceitar(c, falta(2, 20.5))[0]).toBe('ACEITE')
    expect(aceitar(c, falta(3, 20.5))[0]).toBe('ERRO')
    expect(aceitar(c, falta(2, 24))[0]).toBe('ERRO')
  })

  test('noutra combinação é um erro', () => {
    expect(aceitar({ ...c, angle: 45 }, falta(2, 20.5))[0]).toBe('ERRO')
  })
})

describe('matriz de missões: as verificações', () => {
  test('dois waypoints a menos de 2 m e uma coordenada não finita são erros', () => {
    const wp = (x, y) => [...lonLat([x, y]), 50]
    const classes = (wps) => [...verificarVoo(criarVoo(wps, 'v', 'M3E', 8))].map((a) => a[1])
    expect(classes([wp(0, 0), wp(100, 0), wp(200, 0)])).toEqual([])
    expect(classes([wp(0, 0), wp(100, 0), wp(101.9, 0)])).toEqual(['waypoints-a-menos-de-2m'])
    // a menos que os parâmetros peçam fotos mais perto: aí é o preflight que bloqueia
    const pedidas = criarVoo([wp(0, 0), wp(1.5, 0)], 'v', 'M3E', 8, 1.5)
    expect([...verificarVoo(pedidas)].map((a) => a.slice(0, 2))).toEqual([
      ['RECUSA', 'preflight:fotos-a-menos-de-2m'],
    ])
    expect(classes([wp(0, 0), wp(NaN, 0), wp(200, 0)])).toContain('coordenada-nao-finita')
  })

  test('um bloco sem linhas suas é um erro, menos o voo só de calibração', () => {
    const linha = (y) => [lonLat([0, y]), lonLat([0, y + 100])]
    const [cal, controlo] = [linha(0), linha(200)]
    const correr = (linhas) => {
      const b = { id: 1, strip: 1, lines: linhas, controlFrom: linhas.indexOf(controlo) }
      if (b.controlFrom < 0) delete b.controlFrom
      return VERIFICACOES_BLOCOS.flatMap((v) => [
        ...v({
          c: { split: 'blocks', angle: 0, vlos: 500 },
          r: { params: { overshoot: 20 }, blockLengthM: 500, noFly: false },
          plan: { lines: [cal, controlo], strips: null },
          blocos: [b],
          voos: [{ b, waypoints: linhas.flat() }],
          linhasCal: new Set([cal]),
        }),
      ]).map((a) => a[1])
    }
    expect(correr([cal])).toEqual([])
    expect(correr([controlo])).toEqual(['bloco-sem-linhas-suas'])
    expect(correr([cal, controlo])).toEqual(['bloco-sem-linhas-suas'])
  })
})

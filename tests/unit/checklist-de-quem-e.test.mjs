/**
 * De que missão é cada checklist gravada (R2-C1 e R2-C2): as chaves como as versões 1.3.0,
 * 1.4.2, 1.6.0 e 45940cf as escreveram (tests/fixtures/checklists-gravadas.json, tiradas do
 * armazenamento dessas versões). Nenhuma se apaga nem passa para outra missão sem se pedir.
 */
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, test } from 'vitest'
import {
  STORAGE_KEY,
  checklistKeys,
  checklistStorageKey,
  storedChecklist,
} from '../../src/data/checklistStore.js'
import {
  checklistOf,
  checklistText,
  clearChecklists,
  flightRowsOf,
  keepOtherChecklist,
  replaceChecklist,
  storeChecklist,
} from '../../src/hooks/useFlightLog.js'
import { browserVazio } from '../lib/sessao.mjs'

const GRAVADAS = JSON.parse(
  readFileSync(new URL('../fixtures/checklists-gravadas.json', import.meta.url), 'utf8'),
)
const DONA = 'Serra Évora 1'
const PARECIDA = 'serra-evora-1'
const feitos = (nome) => (flightRowsOf(nome) ?? []).filter((r) => r.fim).map((r) => r.fim)
const operador = (nome) => checklistOf(nome)?.missao?.operador ?? null
const gravar = (chaves) =>
  browserVazio(Object.fromEntries(Object.entries(chaves).map(([k, v]) => [k, JSON.stringify(v)])))
const outra = (nome) => storedChecklist(nome, checklistText).other

describe.each(Object.keys(GRAVADAS))('gravada pela %s', (versao) => {
  const [chave] = Object.keys(GRAVADAS[versao])
  let original
  beforeEach(() => {
    gravar(GRAVADAS[versao])
    original = localStorage.getItem(chave)
  })

  test('é da missão com o nome gravado dentro dela', () => {
    expect(feitos(DONA)).toEqual(['10:30', '11:30'])
    expect(operador(DONA)).toBe('Ana Teste')
  })

  test.each([PARECIDA, 'SERRA ÉVORA 1', 'Outra'])('«%s» não a recebe', (nome) => {
    expect(checklistOf(nome)).toBeNull()
  })

  test('a de nome parecido escreve a sua, e a primeira fica como estava', () => {
    expect(outra(PARECIDA)).toMatchObject({ key: chave, name: DONA })
    storeChecklist(PARECIDA, { missionName: PARECIDA, missao: { operador: 'Outro' } })
    expect(localStorage.getItem(chave)).toBe(original)
    expect(operador(PARECIDA)).toBe('Outro')
    expect(operador(DONA)).toBe('Ana Teste')
    expect(feitos(DONA)).toHaveLength(2)
    // e a de cada uma continua a ser a sua depois de a dona gravar
    storeChecklist(DONA, { ...checklistOf(DONA), notas: { anomalias: 'nova' } })
    expect(operador(PARECIDA)).toBe('Outro')
    expect(checklistOf(DONA).notas.anomalias).toBe('nova')
  })

  test('respondido noutra missão, fica guardada na dela e não se volta a perguntar', () => {
    const o = outra(PARECIDA)
    keepOtherChecklist(o)
    expect(localStorage.getItem(chave)).toBe(original)
    expect(JSON.parse(localStorage.getItem(checklistStorageKey(DONA)))).toMatchObject({
      missionName: DONA,
      missao: { operador: 'Ana Teste' },
    })
    expect(feitos(DONA)).toHaveLength(2)
    expect(outra(PARECIDA)).toBeNull()
    expect(outra('Terceira')).toBeNull()
  })

  test('guardá-la não escreve por cima da que essa missão já tem', () => {
    const o = outra(PARECIDA)
    storeChecklist(DONA, { missionName: DONA, missao: { operador: 'Mais recente' } })
    keepOtherChecklist(o)
    expect(operador(DONA)).toBe('Mais recente')
  })

  test('«Repor tudo» de uma missão só apaga a dela, e desfaz-se', () => {
    clearChecklists([PARECIDA])
    expect(localStorage.getItem(chave)).toBe(original)
    const desfaz = clearChecklists([DONA])
    expect(checklistOf(DONA)).toBeNull()
    desfaz()
    expect(feitos(DONA)).toHaveLength(2)
  })

  test('abrir um ficheiro na de nome parecido, e desfazer, não toca na primeira', () => {
    const desfaz = replaceChecklist(PARECIDA, { missionName: PARECIDA, voos: [] })
    expect(localStorage.getItem(chave)).toBe(original)
    desfaz()
    expect(checklistOf(PARECIDA)).toBeNull()
    expect(localStorage.getItem(chave)).toBe(original)
  })
})

describe('sem nome gravado', () => {
  test('com alguma coisa escrita pergunta-se; vazia não é de ninguém', () => {
    const escrita = { missao: { missao: '' }, checked: { 'pre.0.0': true } }
    gravar({ [STORAGE_KEY]: escrita })
    expect(checklistOf('norte')).toBeNull()
    expect(outra('norte')).toMatchObject({ key: STORAGE_KEY, name: '' })
    keepOtherChecklist(outra('norte'))
    expect(outra('norte')).not.toBeNull()
    clearChecklists(['norte'])
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toEqual(escrita)

    gravar({ [STORAGE_KEY]: { missao: { missao: '' }, checked: { a: false } } })
    expect(outra('norte')).toBeNull()
  })
})

test('as chaves de uma missão são só as dela', () => {
  browserVazio()
  const ler = (k) => localStorage.getItem(k)
  expect(checklistKeys('norte', ler)).toEqual([`${STORAGE_KEY}:norte`])
  localStorage.setItem(STORAGE_KEY, '{"missao":{"missao":"norte"}}')
  expect(checklistKeys('norte', ler)).toEqual([`${STORAGE_KEY}:norte`, STORAGE_KEY])
  localStorage.setItem(`${STORAGE_KEY}:norte`, '{"missionName":"Norte"}')
  expect(checklistKeys('norte', ler)).toEqual([`${STORAGE_KEY}:norte~norte`, STORAGE_KEY])
})

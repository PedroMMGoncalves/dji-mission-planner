/**
 * Mudar o nome da missão com a checklist preenchida pergunta se ela vai para o nome novo
 * (src/hooks/missionRename.js), pelos hooks verdadeiros: com itens marcados e nenhum voo feito
 * a página abria vazia, sem se dizer.
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { checklistStorageKey } from '../../src/data/checklistStore.js'
import { rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

let s
beforeEach(async () => {
  s = await abrirSessao()
  await s.abrir({
    version: 2,
    missionName: 'sessao',
    drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
    battery: { usefulMin: 28 },
    ring: rect(0, 0, 1200, 800),
    areaOrigin: 'draw',
    params: { altitude: 100, angle: 90, speed: 10, spacingMode: 'manual', manualSpacing: 40 },
    split: { mode: 'tiles', tileSize: 400 },
  })
})
afterEach(() => s.fechar())

const chave = (nome) => checklistStorageKey(nome, (k) => localStorage.getItem(k))
const lida = (nome) => JSON.parse(localStorage.getItem(chave(nome)) ?? 'null')
const grava = (nome, mais) =>
  localStorage.setItem(
    chave(nome),
    JSON.stringify({ missionName: nome, missao: { missao: nome, operador: '' }, ...mais }),
  )
const muda = (nome) => s.act(() => s.painel.setMissionName(nome))
const pergunta = () => s.flown.question?.rename ?? null
const responde = (r) => s.act(() => s.flown.answer(r))
const itens = { checked: { 'pre.bateria': true, 'pre.helices': true } }

describe('com itens marcados e nenhum voo feito', () => {
  beforeEach(() => grava('sessao', itens))

  test('pergunta, e «Cancelar» deixa o nome', async () => {
    await muda('campo norte')
    expect(pergunta()).toEqual({
      from: 'sessao',
      to: 'campo norte',
      flights: 0,
      items: 2,
      taken: false,
    })
    await responde(false)
    expect([s.missionName, lida('campo norte')]).toEqual(['sessao', null])
  })

  test('levar: uma cópia no nome novo, e a do antigo fica', async () => {
    const antes = lida('sessao')
    await muda('campo norte')
    await responde('carry')
    expect(s.missionName).toBe('campo norte')
    expect(lida('campo norte')).toMatchObject({
      ...itens,
      missionName: 'campo norte',
      missao: { missao: 'campo norte' },
    })
    expect(lida('sessao')).toEqual(antes)
    // voltar ao nome antigo: as duas dizem o mesmo, nada se perde
    await muda('sessao')
    expect([pergunta(), s.missionName]).toEqual([null, 'sessao'])
  })

  test('começar vazia: a do nome antigo fica guardada', async () => {
    await muda('campo norte')
    await responde(true)
    expect([s.missionName, lida('campo norte')]).toEqual(['campo norte', null])
    expect(lida('sessao')).toMatchObject(itens)
  })

  test('o nome novo já tem a sua: não se leva nem se escreve por cima', async () => {
    grava('cheia', { checked: { 'pre.bateria': true }, notas: { geral: 'x' } })
    const dela = lida('cheia')
    await muda('cheia')
    expect(pergunta()).toMatchObject({ taken: true })
    await responde('carry')
    expect([s.missionName, lida('cheia')]).toEqual(['cheia', dela])
  })

  test('a meio da escrita espera-se pelo fim', async () => {
    let espera
    await s.act(() => (espera = s.flown.fields.hold(() => s.painel.setMissionName('c'))))
    expect([espera, pergunta(), s.missionName]).toEqual([true, null, 'sessao'])
    await s.act(() => s.flown.fields.commit(null, () => s.painel.setMissionName('campo')))
    expect(pergunta()?.to).toBe('campo')
  })

  test('só espaços, ou os acentos de outra forma, não são outro nome', async () => {
    await muda('sessao ')
    expect([pergunta(), s.missionName]).toEqual([null, 'sessao '])
  })

  test('o Ctrl+Z volta ao nome e desfaz a cópia; o Ctrl+Y leva-a outra vez', async () => {
    await muda('campo norte')
    await responde('carry')
    await s.act(() => s.geom.undoEdit())
    expect([s.missionName, lida('campo norte')]).toEqual(['sessao', null])
    await s.act(() => s.geom.redoEdit())
    expect(s.missionName).toBe('campo norte')
    expect(lida('campo norte')).toMatchObject(itens)
  })
})

test('com voos feitos, os voos vão com a checklist', async () => {
  const voo = s.dia.log.plan[0].label
  await s.act(() => s.dia.mark(voo))
  await muda('outra')
  expect(s.flown.question).toMatchObject({ total: 1, lost: 1, rename: { flights: 1 } })
  await responde('carry')
  expect([...s.dia.done]).toEqual([voo])
})

test('sem nada escrito não se pergunta', async () => {
  await muda('livre')
  expect([pergunta(), s.missionName]).toEqual([null, 'livre'])
})

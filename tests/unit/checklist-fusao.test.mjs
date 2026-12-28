/**
 * A checklist aberta em dois separadores: antes de gravar, cada um junta o que o
 * outro escreveu (mergeChecklist). O estado vazio com que uma página abre nunca
 * fica por cima do que lá está.
 */
import { describe, expect, test } from 'vitest'
import { mergeChecklist } from '../../src/data/checklist.js'

const vazia = () => ({
  checked: {},
  missao: { operador: '', local: '', missao: 'evora' },
  voos: [{ _id: 'a', n: '', fim: '' }],
  gcps: [{ _id: 'b', n: '' }],
  notas: { anomalias: '' },
})
const cheia = {
  missionName: 'evora',
  checked: { 'pre.0.0': true, 'pre.0.1': true },
  missao: { operador: 'Ana', local: 'Évora', missao: 'evora' },
  voos: [{ n: 'A-1', fim: '10:20' }],
  gcps: [{ n: '1', lat: '38.1' }],
  notas: { anomalias: 'vento' },
}

describe('mergeChecklist', () => {
  test('uma página por mexer fica com tudo o que o outro separador gravou', () => {
    const base = vazia()
    const out = mergeChecklist(base, cheia, base)
    expect(out.checked).toEqual(cheia.checked)
    expect(out.missao).toEqual(cheia.missao)
    expect(out.notas).toEqual(cheia.notas)
    expect(out.gcps).toBe(cheia.gcps)
    expect(out.voos.map((l) => [l.n, l.fim])).toEqual([['A-1', '10:20']])
  })

  test('o que a página mudou fica, e o resto vem de lá', () => {
    const base = vazia()
    const local = {
      ...base,
      checked: { 'pre.0.1': false, 'pre.0.2': true },
      missao: { ...base.missao, operador: 'Rui' },
      gcps: [{ _id: 'b', n: '7' }],
    }
    const out = mergeChecklist(local, cheia, base)
    expect(out.checked).toEqual({ 'pre.0.0': true, 'pre.0.1': false, 'pre.0.2': true })
    expect(out.missao).toEqual({ operador: 'Rui', local: 'Évora', missao: 'evora' })
    expect(out.gcps).toBe(local.gcps)
  })

  test('sem nada novo lá, as partes são as mesmas (não há outra gravação)', () => {
    const base = vazia()
    const local = { ...base, checked: { x: true } }
    for (const la of [null, undefined, { voos: [] }, { gcps: [{ n: '' }], checked: 3 }]) {
      const out = mergeChecklist(local, la, base)
      for (const k of Object.keys(local)) expect(out[k]).toBe(local[k])
    }
    expect(mergeChecklist({ checked: {} }, cheia, null)).toEqual({ checked: cheia.checked })
  })
})

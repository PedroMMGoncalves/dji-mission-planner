/**
 * A nota «valores corrigidos» do cartão 1 (#264): cada campo com o nome que tem
 * na interface, em PT e em EN; o nome no ficheiro só para os que não têm outro.
 */
import { describe, expect, test } from 'vitest'
import DICT, { translate } from '../../src/i18n.jsx'
import {
  FIELD_NAMES,
  ITEM_NAMES,
  correctedField,
} from '../../src/components/panel/correctedField.js'
import {
  ANCHOR_RULES,
  BATTERY_RULES,
  CUSTOM_RULES,
  PARAM_RULES,
  SPLIT_RULES,
  TERRAIN_RULES,
  TUNING_RULES,
} from '../../src/mission/projectFields.js'

const em = (lang) => (key, vars) => translate(lang, key, vars)
const [pt, en] = [em('pt'), em('en')]
const diz = (field, from, to, t = pt) => {
  const { name, change } = correctedField({ field, from, to }, t)
  return `${name}: ${change}`
}

describe('a nota dos valores corrigidos', () => {
  test('o nome da interface, nas duas línguas', () => {
    expect(diz('split.slackPct', 90, 30)).toBe('Folga por voo: 90 → 30')
    expect(diz('split.slackPct', 90, 30, en)).toBe(`${en('cp.split.slackPct')}: 90 → 30`)
    expect(diz('safety.finishAction', 'x', 'goHome')).toBe('No fim da missão: «x» → «goHome»')
    expect(diz('anchor.width', 'x', 300)).toBe('Forma centrada num ponto · Largura: «x» → 300')
    expect(diz('modeMemory.params.speed', -1, 10)).toBe(
      'O que se lembrava do outro tipo de missão · Velocidade: -1 → 10',
    )
    expect(diz('modeMemory.splitMode', 'x', 'none')).toMatch(/· Divisão em voos: /)
  })

  test('os elementos de uma lista, pelo número ou id', () => {
    expect(diz('bases.0', {}, null)).toBe('Base n.º 1 do ficheiro: {} → retirado')
    expect(diz('bases.1.label', '', 'B')).toBe('Base n.º 2 do ficheiro · nome: «» → «B»')
    expect(diz('bases.1.radiusM', 'x', null)).toMatch(/Raio da zona: «x» → o do equipamento$/)
    expect(diz('inspectPoints.2.heightM', 'x', 30)).toBe(
      'Ponto de inspecção n.º 3 do ficheiro · altura: «x» → 30',
    )
    expect(diz('blockBase.7', 'b9', null)).toBe('Base escolhida para o bloco 7: «b9» → retirado')
    expect(diz('payloadTuning.L3.rateKhz', 1, 350)).toMatch(/L3.* · Taxa de impulsos: 1 → 350$/)
    expect(diz('gcpConfig.manual.GCP2', 'x', null)).toBe('Posição do GCP GCP2: «x» → retirado')
  })

  test('o que fica: automático, o do equipamento ou retirado', () => {
    expect(diz('gcpConfig.count', -1, null)).toMatch(/→ automático$/)
    expect(diz('safety.rthHeightM', 'x', null, en)).toMatch(/→ automatic$/)
    expect(diz('modeMemory.battery.usefulMin', 'x', null)).toMatch(/→ o do equipamento$/)
    expect(correctedField({ field: 'areaOrigin', from: 'anchor', to: 'draw' }, pt)).toEqual({
      name: DICT['cards.correctedDrawn'].pt,
      change: null,
    })
  })

  test('sem nome na interface, null: o cartão mostra o do ficheiro', () => {
    for (const field of ['params.zz', 'bases.0.id', 'payloadTuning.X9.rateKhz', 'zz.1'])
      expect(correctedField({ field, from: 1, to: 2 }, pt).name, field).toBeNull()
  })

  test('as tabelas só têm campos que existem e textos com tradução', () => {
    const textos = [FIELD_NAMES, ITEM_NAMES].flatMap((t) => Object.values(t).flatMap(Object.values))
    for (const k of textos) {
      expect(DICT[k]?.pt, k).toBeTruthy()
      expect(DICT[k]?.en, k).toBeTruthy()
    }
    const regras = {
      params: PARAM_RULES,
      split: SPLIT_RULES,
      battery: BATTERY_RULES,
      terrainFollow: TERRAIN_RULES,
      anchor: ANCHOR_RULES,
      custom: CUSTOM_RULES,
    }
    for (const [parte, regra] of Object.entries(regras))
      for (const campo of Object.keys(FIELD_NAMES[parte]))
        if (campo !== 'self') expect(regra, parte).toHaveProperty(campo)
    expect(Object.keys(ITEM_NAMES.payloadTuning).sort()).toEqual(Object.keys(TUNING_RULES).sort())
  })
})

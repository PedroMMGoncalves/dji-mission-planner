/**
 * O erro de um plano em texto (#171, src/mission/planError.js): os códigos de
 * todos os motores, em português e em inglês, sem uma {variável} por
 * preencher nem o código em bruto, no painel e dentro da frase do preflight.
 * Os códigos lêem-se do código-fonte: um erro novo sem texto falha aqui.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { translate } from '../../src/i18n.jsx'
import { DEFAULT_CUSTOM_SENSOR, PAYLOADS } from '../../src/data/drones.js'
import { followErrorText, planErrorText } from '../../src/mission/planError.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { MAX_CIRCLES, generateCircularPlan } from '../../src/utils/circular.js'
import { composeCellPlans, rectangleFromAnchor, resolveSensor } from '../../src/utils/geo.js'

const read = (p) => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')
const codesIn = (src) => [...new Set([...src.matchAll(/error: '([a-z-]+)'/g)].map((m) => m[1]))]

const circular = read('utils/circular.js')
// os módulos de geo.js
const geo = readdirSync(new URL('../../src/utils/geo/', import.meta.url))
  .map((f) => read(`utils/geo/${f}`))
  .join('\n')
const CODES = {
  // (too-many-cells é das células, com o seu aviso próprio)
  area: codesIn(geo + read('mission/areaPipeline/plan.js')).filter((c) => c !== 'too-many-cells'),
  corridor: codesIn(read('utils/corridor.js')),
  // os do seguimento de terreno, depois do plano, são de followErrorText
  circular: codesIn(circular.slice(0, circular.indexOf('export function applyCircularTerrain'))),
  face: codesIn(read('utils/faceMode.js')),
  orbit: codesIn(read('utils/orbit.js')),
}
const PLAN_KEY = {
  area: 'plan',
  corridor: 'corridorPlan',
  circular: 'circularPlan',
  face: 'facePlan',
  orbit: 'orbitPlan',
}
const LANGS = ['pt', 'en']
const tr = (lang) => (key, vars) => translate(lang, key, vars)

describe('planErrorText', () => {
  test('cada código de cada motor tem texto, nas duas línguas, sem {variáveis} por preencher', () => {
    for (const [mode, codes] of Object.entries(CODES)) {
      expect(codes.length, mode).toBeGreaterThan(1)
      for (const error of codes)
        for (const lang of LANGS) {
          const text = planErrorText(mode, { error, count: 552, cells: [2, 5] }, tr(lang))
          expect(text, `${mode}/${error}/${lang}`).not.toBe(error)
          expect(text, `${mode}/${error}/${lang}`).not.toMatch(/[{}]/)
        }
    }
  })

  test('a frase do preflight leva o texto do painel, também sem {variáveis}', () => {
    for (const [mode, codes] of Object.entries(CODES))
      for (const error of codes)
        for (const lang of LANGS) {
          const plan = { error, count: 552, cells: [2, 5] }
          const said = planErrorText(mode, plan, tr(lang))
          const [item] = preflightFor(mode, { [PLAN_KEY[mode]]: plan, planErrorText: said })
          expect(item).toMatchObject({ level: 'block', code: 'plan-error' })
          const text = translate(lang, `preflight.${item.code}`, item.params)
          expect(text).toContain(said)
          expect(text).not.toMatch(/[{}]/)
        }
  })

  test('com os planos a sério: círculos a mais e células sem faixas dizem os números', () => {
    const sensor = resolveSensor(PAYLOADS.P1, DEFAULT_CUSTOM_SENSOR)
    const grande = rectangleFromAnchor([-8, 39.5], 2000, 1500, 0)
    const plan = generateCircularPlan(grande, { sensor, radiusM: 30, overlapPct: 50, altitude: 60 })
    expect(plan.error).toBe('too-many-circles')
    const said = planErrorText('circular', plan, tr('pt'))
    expect(said).toContain(String(plan.count))
    expect(said).toContain(String(MAX_CIRCLES))
    // a lista das células vinha de um campo que o plano não tem
    const cells = composeCellPlans(grande, [{ stats: {} }, null, null])
    expect(planErrorText('area', cells, tr('pt'))).toMatch(/células 2, 3 da grelha/)
  })

  test('sem erro é null, e um código sem texto fica à vista', () => {
    expect(planErrorText('face', null, tr('pt'))).toBeNull()
    expect(planErrorText('face', { stats: {} }, tr('pt'))).toBeNull()
    expect(planErrorText('orbit', { error: 'novo' }, tr('pt'))).toBe('novo')
    // os números em falta não deixam a {variável}
    expect(planErrorText('circular', { error: 'too-many-circles' }, tr('pt'))).not.toMatch(/[{}]/)
    expect(planErrorText('area', { error: 'cell-uncovered' }, tr('en'))).not.toMatch(/[{}]/)
  })
})

describe('followErrorText', () => {
  test('o erro do seguimento de terreno, em cada modo que o tem', () => {
    const casos = [
      ['area', { error: 'terrain-failed', detail: 'x' }],
      ['area', { error: 'terrain-failed' }],
      ['corridor', { error: 'terrain-not-loaded' }],
      ['corridor', { error: 'ref-outside-terrain' }],
      ['circular', { error: 'terrain-nodata', emptyCircles: 3 }],
      ['circular', { error: 'terrain-not-loaded' }],
    ]
    for (const [mode, res] of casos)
      for (const lang of LANGS) {
        const text = followErrorText(mode, res, tr(lang))
        expect(text, `${mode}/${res.error}`).not.toBe(res.error)
        expect(text, `${mode}/${res.error}`).not.toMatch(/[{}]/)
      }
    expect(followErrorText('circular', casos[4][1], tr('pt'))).toMatch(/relevo: 3\./)
    expect(followErrorText('area', null, tr('pt'))).toBeNull()
    expect(followErrorText('corridor', { error: 'novo' }, tr('pt'))).toBe('novo')
  })
})

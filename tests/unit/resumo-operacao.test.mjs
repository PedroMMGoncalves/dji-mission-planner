/**
 * Resumo operacional do painel de estatisticas (src/mission/opsSummary.js):
 * voos, bases, baterias, voo mais longo contra o tempo util e tempo total.
 */
import { describe, expect, test } from 'vitest'
import { setsNeededText } from '../../src/components/StatsPanel.jsx'
import { translate } from '../../src/i18n.jsx'
import { OPS_NEAR_FRAC, batteriesFor, opsSummary } from '../../src/mission/opsSummary.js'
import { aggregatePlans } from '../../src/utils/geo.js'

describe('resumo operacional', () => {
  test('voos com transito por bloco: o mais longo, o total e o nivel', () => {
    const r = opsSummary({
      blocks: [
        { id: 1, timeS: 1200 },
        { id: 2, timeS: 1300 },
        { id: 3, timeS: 600 },
      ],
      byBlock: {
        1: { flightLabel: 'A-1', transitS: 60 },
        2: { flightLabel: 'A-2', transitS: 100 },
        3: { flightLabel: 'B-3', transitS: 40 },
      },
      usefulMin: 25,
      bases: 2,
      sets: { sets: 2, short: true },
    })
    expect(r.flights).toBe(3)
    expect(r.bases).toBe(2)
    expect(r.longest).toMatchObject({ label: 'A-2', timeS: 1400, routeS: 1300 })
    expect(r.totalS).toBe(1260 + 1400 + 640)
    expect(r.usefulS).toBe(1500)
    expect(r.level).toBe('near') // 1400/1500 = 0,93
    expect(r.sets).toBe(2)
    expect(r.short).toBe(true)
  })

  test('niveis: ok abaixo de 90 %, perto acima, acima de 100 % passa', () => {
    const lvl = (t) => opsSummary({ singleTimeS: t, usefulMin: 10 }).level
    expect(lvl(600 * OPS_NEAR_FRAC - 1)).toBe('ok')
    expect(lvl(600 * OPS_NEAR_FRAC + 1)).toBe('near')
    expect(lvl(601)).toBe('over')
  })

  test('missao sem divisao: um voo com o transito da base', () => {
    const r = opsSummary({ singleTimeS: 900, singleTransitS: 120, usefulMin: 25 })
    expect(r.flights).toBe(1)
    expect(r.longest.timeS).toBe(1020)
    expect(r.longest.label).toBeNull()
    expect(r.totalS).toBe(1020)
  })

  test('o transito do bloco cai para o do proprio bloco, e sem tempo util nao ha nivel', () => {
    const r = opsSummary({ blocks: [{ id: 7, timeS: 100, transitS: 50 }] })
    expect(r.longest.timeS).toBe(150)
    expect(r.usefulS).toBeNull()
    expect(r.longestFrac).toBeNull()
    expect(r.level).toBe('ok')
    expect(r.sets).toBeNull()
    expect(r.short).toBe(false)
  })

  test('sem plano nao ha resumo', () => {
    expect(opsSummary({})).toBeNull()
    expect(opsSummary({ blocks: [], singleTimeS: null })).toBeNull()
  })
})

describe('conjuntos necessários (o que o painel de métricas escreve)', () => {
  const conjuntos = (ops) => setsNeededText((k, v) => translate('pt', k, v), ops)
  const uma = (timeS, extra) => {
    const n = batteriesFor([{ timeS }], 35)
    return opsSummary({
      singleTimeS: timeS,
      usefulMin: 35,
      sets: { flights: n, sets: null, short: false, ...extra },
    })
  }

  test('uma fachada de 89 min com 35 min por bateria pede 3, e não 1', () => {
    const ops = uma(89 * 60)
    expect([ops.flights, ops.needed]).toEqual([1, 3])
    expect(conjuntos(ops)).toMatch(/3 necessários/)
    expect(conjuntos(uma(89 * 60, { sets: 2, short: true }))).toMatch(/3 necessários · 2 na equipa/)
    expect(conjuntos(uma(89 * 60, { sets: 2, capacity: 4 }))).toMatch(/3 necessários · 4 por dia/)
    expect(conjuntos(uma(20 * 60))).toMatch(/1 necessário/)
  })

  test('a mesma conta do resumo do projecto: uma rota, ou partida em voos', () => {
    const casos = [
      [{ timeS: 89 * 60 }],
      [{ timeS: 34 * 60, transitS: 120 }],
      [{ timeS: 1200, transitS: 60 }, { timeS: 2500, transitS: 60 }, { timeS: 300 }],
    ]
    for (const voos of casos) {
      const plano =
        voos.length > 1
          ? { flightTimeS: 1, blocks: voos }
          : { flightTimeS: voos[0].timeS, transitS: voos[0].transitS }
      expect(aggregatePlans([plano], { batteryMin: 35 }).batteries).toBe(batteriesFor(voos, 35))
    }
    expect(batteriesFor(casos[2], 35)).toBe(4)
    expect(batteriesFor([{ timeS: NaN }, { timeS: 9e9 }], null)).toBe(2)
  })
})

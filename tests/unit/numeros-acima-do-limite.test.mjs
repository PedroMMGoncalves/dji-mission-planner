/**
 * Um valor que passa um limite nunca se escreve igual a ele: «120 m excede os 120 m» não diz nada.
 * As linhas com poucos cruzamentos, quando são muitas, pedem controlo mais apertado.
 */
import { describe, expect, test } from 'vitest'
import { shownOver } from '../../src/data/drones.js'
import { inspectSight } from '../../src/mission/inspectSight.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { preflightActionsFor } from '../../src/mission/preflightActions.js'
import { M_PER_DEG_LAT } from '../../src/utils/units.js'

const rota = [
  [-8, 38],
  [-7.99, 38],
]
const area = (extra) =>
  preflightArea({ plan: { waypoints: rota }, speed: 8, batteryMin: 40, vlosM: 500, ...extra })
const de = (items, code) => items.find((i) => i.code === code)

describe('um valor acima do limite', () => {
  test('mostra a décima que falta', () => {
    expect(shownOver(120.3, 120)).toBe(120.3)
    expect(shownOver(120.02, 120)).toBe(120.1)
    expect(shownOver(131.4, 120)).toBe(131)
    expect(shownOver(119.6, 120)).toBe(120)
  })
  test('na altura da categoria aberta', () => {
    const item = de(area({ aglMaxM: 120.3 }), 'open-category-agl')
    expect(item.params).toEqual({ max: 120.3, cap: 120 })
  })
  test('no alcance dos pontos de inspecção', () => {
    const route = [[-8, 38 + 500.2 / M_PER_DEG_LAT]]
    const said = inspectSight(route, { base: { label: 'A' }, worstM: 500.2, vlosM: 500 })
    expect(said.params.m).toBe(500.2)
  })
})

describe('linhas com menos de dois cruzamentos', () => {
  const mag = (underCrossed) => ({
    ...{ altitudeM: 40, spacingM: 40, controlEvery: 5 },
    ...{ surveyLines: 20, underCrossed },
  })
  const codigos = (n) => area({ magnetometer: mag(n) }).map((i) => i.code)
  test('poucas são linhas das pontas; muitas pedem mais controlo', () => {
    expect(codigos(3)).toContain('mag-control-few')
    expect(codigos(9)).toContain('mag-control-wide')
    expect(codigos(9)).not.toContain('mag-control-few')
  })
  test('o aviso leva ao desenho do levantamento', () => {
    const acções = (code) => preflightActionsFor({ code }, { missionMode: 'area' })
    expect(acções('mag-control-wide')).toHaveLength(1)
    expect(acções('mag-control-wide')).toEqual(acções('mag-control-few'))
  })
})

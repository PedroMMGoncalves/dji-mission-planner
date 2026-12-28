/**
 * Quando as zonas a não sobrevoar, com a faixa à volta, tapam a área toda, não há plano: a
 * razão são elas, e não uma área por definir. E não há «pedaço maior» com linhas.
 */
import { expect, test } from 'vitest'
import { noFlyInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { noFlyPlan } from '../../src/mission/noFly.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { em, rect } from '../lib/limiares.mjs'

const AREA = rect(0, 0, 100, 100)
const dito = (split, holes = [rect(20, 20, 60, 60)], strip = 20) => {
  const zonas = noFlyPlan(AREA, holes, split, strip)
  const noFly = noFlyInput(zonas, {
    isArea: true,
    waypoints: null,
    breaks: null,
    baseOf: () => null,
    sensor: { type: 'camera' },
    overshootM: strip,
    flightOfIndex: null,
  })
  return { zonas, items: preflightFor('area', { zones: {}, plan: null, noFly }) }
}

test('a área toda tapada: bloqueia com as zonas e a faixa, e não «defina a área»', () => {
  const longe = [em(5000, 0), em(5050, 0), em(5050, 50)]
  const split = {
    noFlyZones: [0],
    noFlyMarginM: 30,
    outsideZones: [longe],
    zoneNumbers: { inside: [4], outside: [7], last: 7 },
  }
  const { zonas, items } = dito(split)
  expect(zonas.ring).toBeNull()
  expect(items.map((i) => [i.level, i.code])).toEqual([['block', 'nofly-area-gone']])
  // só as que tapam, pelo número que têm no mapa; a de longe não
  expect(items[0].params).toEqual({ zones: 'Z4', margin: 30, strip: 59 })
})

test('sem área, ou com a área livre, fica o de sempre', () => {
  expect(preflightFor('area', { zones: {}, plan: null }).map((i) => i.code)).toEqual(['no-plan'])
  const { zonas, items } = dito({ noFlyZones: [0], noFlyMarginM: 1 }, [rect(45, 45, 5, 5)], 0)
  expect(zonas.goneBy).toEqual([])
  expect(items.map((i) => i.code)).toEqual(['no-plan'])
})

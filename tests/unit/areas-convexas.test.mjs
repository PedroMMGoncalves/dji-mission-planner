/**
 * Numa área convexa nenhuma ligação sai da área: a ordem e o sentido das linhas
 * são os de sempre, com câmara, LiDAR e magnetómetro, com prolongamento, margem,
 * fiada de amarração e linhas de controlo. Os valores (areas-convexas.json) são
 * da versão 41bfe02, anterior à procura de ligações por dentro da célula.
 */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { cases, routeM } from '../fixtures/areas-convexas.mjs'

const EXPECTED = JSON.parse(
  readFileSync(new URL('../fixtures/areas-convexas.json', import.meta.url), 'utf8'),
)

test('há um valor para cada caso', () => {
  expect(cases().map(([name]) => name)).toEqual(Object.keys(EXPECTED))
})

test.each(cases())('%s: a mesma ordem e o mesmo sentido', (name, project) => {
  const got = routeM(planMissionFromProject(project, { vlosM: 500 }).planOk)
  const want = EXPECTED[name].split(' ').map(Number)
  expect(got.length).toBe(want.length)
  // 1 m: o arredondamento
  const off = got.map((v, i) => Math.abs(v - want[i]))
  expect(Math.max(...off)).toBeLessThanOrEqual(1)
})
